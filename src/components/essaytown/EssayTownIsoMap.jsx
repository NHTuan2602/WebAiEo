import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Grid3X3,
  Hammer,
  LocateFixed,
  Lock,
  Move,
  Package,
  RotateCw,
  Sparkles,
  Sprout,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import {
  ESSAY_TOWN_BUILDINGS,
  ESSAY_TOWN_DECORATIONS,
  ESSAY_TOWN_DEFAULT_PLOTS,
  ESSAY_TOWN_FACTORY_LEVELS,
  ESSAY_TOWN_LIBRARY_LANDMARK,
  ESSAY_TOWN_MAP_NODES,
  ESSAY_TOWN_PLOT_ITEM,
  ESSAY_TOWN_PRODUCTS,
  ESSAY_TOWN_RESIDENTS,
  ESSAY_TOWN_RESOURCES,
  ESSAY_TOWN_SEEDS,
  ESSAY_TOWN_STARTER_HOUSES,
  ESSAY_TOWN_WARDROBE,
  ESSAY_TOWN_ZONES,
  formatGrowDuration,
  snapEssayTownCoord,
  validateEssayTownPlacement
} from '../../constants/essayTownData';
import { ESSAY_TOWN_PALETTE as P, ESSAY_TOWN_SPRITES, IsoSpriteOrFallback } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v2 PER-ZONE FULL-SCREEN WATERCOLOR MAP
// - ZERO wooden empty fences: unbuilt items stay hidden until constructed/bought!
// - 1 Pre-Built Starter House per Zone (draggable, opens active essay)
// - Fence-free tileable crop plots (128x80) that snap tightly edge-to-edge
// - Live Green/Red collision & bounds checking + Grid Snap toggle
// - Removed fluttering butterflies (calm duck with horizontal scale flip remains)
// Zero em-dash policy in all strings.
// ==========================================

const WORLD_W = 1800;
const WORLD_H = 1050;
const WORLD_ASPECT = WORLD_W / WORLD_H;
const MIN_ZOOM = 1.0;
const MAX_ZOOM = 2.0;
const DEFAULT_ZOOM = 1.08;

const ZONE_BG_KEYS = {
  zone_1: 'world_map_v2_bg',
  zone_2: 'world_zone2_autumn_bg',
  zone_3: 'world_zone3_harbor_bg',
  zone_4: 'world_zone4_sakura_bg'
};

function getCoverDims(vw, vh) {
  const safeW = Math.max(1, vw || 1280);
  const safeH = Math.max(1, vh || 720);
  if ((safeW / safeH) > WORLD_ASPECT) {
    return { renderW: safeW, renderH: safeW / WORLD_ASPECT };
  }
  return { renderW: safeH * WORLD_ASPECT, renderH: safeH };
}

function clampCam(next, vw, vh) {
  const safeW = Math.max(1, vw || 1280);
  const safeH = Math.max(1, vh || 720);
  const { renderW, renderH } = getCoverDims(safeW, safeH);
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((next.zoom ?? DEFAULT_ZOOM).toFixed(2))));
  const maxPanX = Math.max(0, (renderW * zoom - safeW) / 2);
  const maxPanY = Math.max(0, (renderH * zoom - safeH) / 2);
  return {
    x: Math.max(-maxPanX, Math.min(maxPanX, next.x ?? 0)),
    y: Math.max(-maxPanY, Math.min(maxPanY, next.y ?? 0)),
    zoom
  };
}

function formatTimer(readyAtMs, nowMs) {
  const diff = Math.max(0, Math.ceil((Number(readyAtMs || 0) - nowMs) / 1000));
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getReadyPlotSprite(seedId) {
  if (seedId === 'wheat' || seedId === 'sugarcane') return 'plot_soil_wheat';
  return 'plot_soil_tomato';
}

export function ChibiAvatarSvg({ avatar = {}, size = 64, className = '' }) {
  const skinHex = ESSAY_TOWN_WARDROBE.skins.find(s => s.id === avatar.skin)?.hex || '#fde0c8';
  const hairHex = ESSAY_TOWN_WARDROBE.hairColors.find(h => h.id === avatar.hairColor)?.hex || '#5d4037';
  const outfitColor = ESSAY_TOWN_WARDROBE.outfits.find(o => o.id === avatar.outfit)?.color || '#4f7cac';
  const isFemale = avatar.gender !== 'male';

  return (
    <svg viewBox="0 0 80 96" width={size} height={size * 1.2} className={className} aria-label="Nhân vật EssayTown">
      <ellipse cx="40" cy="88" rx="18" ry="5.5" fill={P.shadow} />
      <rect x="26" y="54" width="28" height="24" rx="11" fill={outfitColor} stroke={P.outline} strokeWidth="2.5" />
      {avatar.outfit === 'farmer' && (
        <path d="M29 60 H51 V76 Q40 80 29 76 Z" fill="#3a608a" stroke={P.outline} strokeWidth="2" />
      )}
      {avatar.outfit === 'apron' && (
        <rect x="31" y="58" width="18" height="19" rx="5" fill="#fff8e7" stroke={P.outline} strokeWidth="1.8" />
      )}
      {avatar.outfit === 'chef' && (
        <>
          <circle cx="36" cy="63" r="1.8" fill={P.outline} />
          <circle cx="44" cy="63" r="1.8" fill={P.outline} />
          <circle cx="36" cy="70" r="1.8" fill={P.outline} />
          <circle cx="44" cy="70" r="1.8" fill={P.outline} />
        </>
      )}
      <ellipse cx="33" cy="82" rx="6" ry="4.5" fill="#7a5030" stroke={P.outline} strokeWidth="2" />
      <ellipse cx="47" cy="82" rx="6" ry="4.5" fill="#7a5030" stroke={P.outline} strokeWidth="2" />
      <circle cx="22" cy="63" r="6" fill={skinHex} stroke={P.outline} strokeWidth="2.2" />
      <circle cx="58" cy="63" r="6" fill={skinHex} stroke={P.outline} strokeWidth="2.2" />
      {isFemale && (
        <ellipse cx="40" cy="36" rx="23" ry="20" fill={hairHex} stroke={P.outline} strokeWidth="2.4" />
      )}
      <circle cx="40" cy="36" r="20" fill={skinHex} stroke={P.outline} strokeWidth="2.5" />
      <ellipse cx="29" cy="41" rx="4" ry="2.4" fill="#f7a8a8" opacity="0.72" />
      <ellipse cx="51" cy="41" rx="4" ry="2.4" fill="#f7a8a8" opacity="0.72" />
      <ellipse cx="32.5" cy="36" rx="2.9" ry="3.7" fill={P.outline} />
      <ellipse cx="47.5" cy="36" rx="2.9" ry="3.7" fill={P.outline} />
      <circle cx="31.5" cy="34.6" r="1.1" fill="#ffffff" />
      <circle cx="46.5" cy="34.6" r="1.1" fill="#ffffff" />
      <ellipse cx="40" cy="39" rx="2.2" ry="1.6" fill="#e58c78" />
      <path d="M36.5 44 Q40 47.5 43.5 44" fill="none" stroke={P.outline} strokeWidth="2" strokeLinecap="round" />
      {avatar.hairStyle === 'bun' ? (
        <>
          <circle cx="40" cy="14" r="8" fill={hairHex} stroke={P.outline} strokeWidth="2.2" />
          <path d="M21 32 Q26 16 40 16 Q54 16 59 32 Q50 25 40 28 Q30 25 21 32 Z" fill={hairHex} stroke={P.outline} strokeWidth="2.2" />
        </>
      ) : avatar.hairStyle === 'spiky' ? (
        <path d="M20 32 L24 18 L32 22 L38 13 L45 21 L54 16 L60 32 Q48 25 40 27 Q31 24 20 32 Z" fill={hairHex} stroke={P.outline} strokeWidth="2.2" />
      ) : avatar.hairStyle === 'wavy' ? (
        <path d="M19 35 Q20 15 40 15 Q60 15 61 35 Q54 25 46 29 Q40 22 33 29 Q26 25 19 35 Z" fill={hairHex} stroke={P.outline} strokeWidth="2.2" />
      ) : (
        <path d="M20 34 Q21 16 40 16 Q59 16 60 34 Q52 27 40 27 Q28 27 20 34 Z" fill={hairHex} stroke={P.outline} strokeWidth="2.2" />
      )}
      {avatar.accessory === 'straw_hat' && (
        <g>
          <ellipse cx="40" cy="19" rx="26" ry="7" fill="#f3d078" stroke={P.outline} strokeWidth="2.2" />
          <path d="M26 19 Q28 7 40 7 Q52 7 54 19 Z" fill="#f6db8d" stroke={P.outline} strokeWidth="2.2" />
          <rect x="27" y="15" width="26" height="4" rx="2" fill="#e15f41" stroke={P.outline} strokeWidth="1.2" />
        </g>
      )}
      {avatar.accessory === 'chef_hat' && (
        <g>
          <path d="M27 20 Q22 10 31 8 Q35 2 45 7 Q56 6 53 20 Z" fill="#ffffff" stroke={P.outline} strokeWidth="2.2" />
          <rect x="27" y="17" width="26" height="5" rx="2" fill="#f1f5f9" stroke={P.outline} strokeWidth="1.5" />
        </g>
      )}
      {avatar.accessory === 'glasses' && (
        <g fill="none" stroke={P.outline} strokeWidth="2">
          <circle cx="32.5" cy="36" r="6" fill="rgba(255,255,255,0.22)" />
          <circle cx="47.5" cy="36" r="6" fill="rgba(255,255,255,0.22)" />
          <line x1="38.5" y1="36" x2="41.5" y2="36" />
        </g>
      )}
      {avatar.accessory === 'flower_pin' && (
        <g transform="translate(54, 21)">
          <circle cx="0" cy="-4" r="3" fill="#ffffff" stroke={P.outline} strokeWidth="1.2" />
          <circle cx="4" cy="0" r="3" fill="#ffffff" stroke={P.outline} strokeWidth="1.2" />
          <circle cx="0" cy="4" r="3" fill="#ffffff" stroke={P.outline} strokeWidth="1.2" />
          <circle cx="-4" cy="0" r="3" fill="#ffffff" stroke={P.outline} strokeWidth="1.2" />
          <circle cx="0" cy="0" r="2.6" fill="#facc15" stroke={P.outline} strokeWidth="1" />
        </g>
      )}
    </svg>
  );
}

const ZONE1_FACTORIES = {
  juice_factory: { x: 452, y: 248, w: 192, h: 191, sprite: 'factory_juice', worker: 'worker_farmer', wx: 150, wy: 120 },
  can_factory: { x: 660, y: 288, w: 190, h: 186, sprite: 'factory_can', worker: 'worker_engineer', wx: 146, wy: 118 },
  bakery_factory: { x: 422, y: 432, w: 185, h: 186, sprite: 'factory_bakery', worker: 'worker_chef', wx: 142, wy: 118 },
  dairy_factory: { x: 1190, y: 268, w: 185, h: 184, sprite: 'factory_dairy', worker: 'worker_basket', wx: 144, wy: 116 },
  fries_factory: { x: 652, y: 638, w: 184, h: 174, sprite: 'factory_fries', worker: 'worker_chef', wx: 142, wy: 112 },
  candy_factory: { x: 1228, y: 695, w: 178, h: 168, sprite: 'factory_candy', worker: 'worker_basket', wx: 138, wy: 108 },
  tailor_factory: { x: 1408, y: 472, w: 176, h: 171, sprite: 'factory_tailor', worker: 'worker_engineer', wx: 136, wy: 110 },
  wind_mill_factory: { x: 268, y: 315, w: 160, h: 186, sprite: 'factory_windmill_mill', worker: 'worker_farmer', wx: 118, wy: 118 },
  roastery_factory: { x: 1388, y: 240, w: 158, h: 168, sprite: 'factory_roastery', worker: 'worker_chef', wx: 122, wy: 108 },
  grand_station_factory: { x: 842, y: 585, w: 174, h: 162, sprite: 'factory_station', worker: 'worker_engineer', wx: 130, wy: 102 }
};

const ZONE2_LANDMARKS = {
  zone2_tea_house: { x: 350, y: 315, w: 295, h: 276, sprite: 'zone2_tea_house', worker: 'worker_basket', wx: 238, wy: 172 },
  zone2_jam_house: { x: 1165, y: 335, w: 295, h: 275, sprite: 'zone2_jam_house', worker: 'worker_chef', wx: 236, wy: 172 }
};

const ZONE3_LANDMARKS = {
  zone3_cargo_ship: { x: 430, y: 185, w: 320, h: 335, sprite: 'zone3_cargo_ship', worker: 'worker_engineer', wx: 256, wy: 210, isBoat: true },
  zone3_harbor_market: { x: 1095, y: 515, w: 296, h: 290, sprite: 'zone3_harbor_market', worker: 'worker_basket', wx: 234, wy: 184 }
};

const RESIDENT_LAYOUT = {
  res_milo: { x: 525, y: 808, w: 152, h: 169, sprite: 'resident_milo' },
  res_pip: { x: 1088, y: 742, w: 148, h: 141, sprite: 'resident_pip' },
  res_bina: { x: 1412, y: 642, w: 146, h: 157, sprite: 'resident_bina' },
  res_barnaby: { x: 1574, y: 602, w: 142, h: 139, sprite: 'resident_barnaby' },
  res_flora: { x: 1405, y: 782, w: 140, h: 144, sprite: 'resident_flora' }
};

const PASTURE_LAYOUT = [
  { id: 'chicken', label: 'Chuồng Gà', x: 952, y: 96, w: 150, h: 109, sprite: 'pasture_chicken' },
  { id: 'cow', label: 'Chuồng Bò sữa', x: 1122, y: 138, w: 162, h: 108, sprite: 'pasture_cow' },
  { id: 'sheep', label: 'Trại Cừu bông', x: 1032, y: 248, w: 150, h: 102, sprite: 'pasture_sheep' }
];

const AMBIENT_PATHS = {
  pondDuck: 'M 1075 605 Q 1165 575 1240 620 Q 1155 655 1075 605',
  seagullA: 'M -80 180 Q 420 90 960 210 T 1880 140',
  seagullB: 'M 1880 260 Q 1300 160 760 250 T -80 190'
};

function StatusBubble({ cx, cy, variant }) {
  if (variant === 'ready') {
    return (
      <g transform={`translate(${cx}, ${cy})`} style={{ pointerEvents: 'none' }}>
        <g className="et-bubble-bounce">
          <circle cx="0" cy="0" r="16" fill="#fde047" stroke={P.outline} strokeWidth="2.6" />
          <text x="0" y="6" textAnchor="middle" fontSize="16" fontWeight="900" fill={P.outline}>!</text>
        </g>
      </g>
    );
  }
  if (variant === 'collect') {
    return (
      <g transform={`translate(${cx}, ${cy - 8})`} style={{ pointerEvents: 'none' }}>
        <g className="et-bubble-bounce">
          <rect x="-46" y="-15" width="92" height="28" rx="14" fill="#fde047" stroke={P.outline} strokeWidth="2.6" />
          <text x="0" y="4" textAnchor="middle" fontSize="11.5" fontWeight="900" fill={P.outline}>Thu hoạch!</text>
        </g>
      </g>
    );
  }
  if (variant === 'done') {
    return (
      <g transform={`translate(${cx}, ${cy})`} style={{ pointerEvents: 'none' }}>
        <circle cx="0" cy="0" r="13.5" fill="#4ade80" stroke={P.outline} strokeWidth="2.3" />
        <path d="M-5.5 0 L-1.2 4.5 L6 -4" fill="none" stroke={P.outline} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
  }
  if (variant === 'deliver') {
    return (
      <g transform={`translate(${cx}, ${cy})`} style={{ pointerEvents: 'none' }}>
        <g className="et-bubble-bounce">
          <circle cx="0" cy="0" r="19" fill="#4ade80" stroke={P.outline} strokeWidth="2.8" />
          <path d="M-6 2 L-1 7 L7 -5" fill="none" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>
    );
  }
  return null;
}

function TimerPill({ cx, cy, label, color = '#1e293b' }) {
  return (
    <g transform={`translate(${cx}, ${cy})`} style={{ pointerEvents: 'none' }}>
      <rect x="-36" y="-11" width="72" height="22" rx="11" fill={color} stroke="#fff8e7" strokeWidth="1.8" />
      <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fef08a">{label}</text>
    </g>
  );
}

// Mirrors ONLY sprite artwork horizontally around its center X (keeps UI pills/text readable)
function FlipWrap({ flipped, cx, children }) {
  if (!flipped) return children;
  return <g transform={`translate(${cx * 2}, 0) scale(-1, 1)`}>{children}</g>;
}

function FactoryCogwheel({ cx, cy }) {
  return (
    <g transform={`translate(${cx}, ${cy})`} style={{ pointerEvents: 'none' }}>
      <circle cx="0" cy="0" r="11.5" fill="#fef0ca" stroke={P.outline} strokeWidth="2" />
      <g className="et-spin-slow">
        <path
          d="M-2 -8 H2 L2.8 -5.4 L5.5 -6.2 L7.2 -3.4 L5 -1.4 V1.4 L7.2 3.4 L5.5 6.2 L2.8 5.4 L2 8 H-2 L-2.8 5.4 L-5.5 6.2 L-7.2 3.4 L-5 1.4 V-1.4 L-7.2 -3.4 L-5.5 -6.2 L-2.8 -5.4 Z"
          fill="#f59e0b"
          stroke={P.outline}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <circle cx="0" cy="0" r="2.6" fill="#fff8e7" stroke={P.outline} strokeWidth="1.2" />
      </g>
    </g>
  );
}

// Conveyor belts ONLY on factories that have painted isometric conveyors (juice_factory, can_factory)
const FACTORY_CONVEYOR_PATHS = {
  juice_factory: { pts: [[0.53, 0.46], [0.76, 0.58], [0.55, 0.71]], kind: 'tomato_juice', hasPaintedBelt: true, fx: null },
  can_factory: { pts: [[0.25, 0.58], [0.45, 0.69]], kind: 'canned_tomato', hasPaintedBelt: true, fx: 'steam' }
};

const WORKSHOP_ACTIVITY_BADGE = {
  juice_factory: '🧃',
  can_factory: '🥫',
  bakery_factory: '🔥',
  dairy_factory: '🧀',
  fries_factory: '🍟',
  candy_factory: '🍬',
  tailor_factory: '🧵',
  zone2_tea_house: '🍵',
  zone2_jam_house: '🫐',
  zone3_cargo_ship: '⚓',
  zone3_harbor_market: '🍣'
};

function BeltItemSprite({ kind = 'tomato' }) {
  if (kind === 'tomato_juice') {
    return (
      <g transform="translate(0, -3) scale(0.82)">
        <ellipse cx="0" cy="9" rx="5.5" ry="2.2" fill={P.shadow} />
        <rect x="-4.8" y="-5" width="9.6" height="13" rx="3" fill="#dc2626" stroke={P.outline} strokeWidth="1.6" />
        <rect x="-2.4" y="-10" width="4.8" height="5.5" rx="1.2" fill="#f8fafc" stroke={P.outline} strokeWidth="1.4" />
        <rect x="-2.8" y="-11.5" width="5.6" height="2.4" rx="0.8" fill="#a16207" stroke={P.outline} strokeWidth="1.1" />
        <rect x="-3.8" y="-0.5" width="7.6" height="4.8" rx="0.8" fill="#fef3c7" stroke={P.outline} strokeWidth="0.9" />
        <circle cx="0" cy="1.9" r="1.6" fill="#ef4444" />
      </g>
    );
  }
  if (kind === 'canned_tomato') {
    return (
      <g transform="translate(0, -2) scale(0.82)">
        <ellipse cx="0" cy="8.5" rx="6" ry="2.4" fill={P.shadow} />
        <rect x="-5.8" y="-6.5" width="11.6" height="14" rx="2" fill="#cbd5e1" stroke={P.outline} strokeWidth="1.6" />
        <rect x="-5.8" y="-2.5" width="11.6" height="6.8" fill="#dc2626" stroke={P.outline} strokeWidth="1.2" />
        <ellipse cx="0" cy="-6.5" rx="5.8" ry="2" fill="#e2e8f0" stroke={P.outline} strokeWidth="1.4" />
        <circle cx="0" cy="1" r="2.2" fill="#fef08a" stroke={P.outline} strokeWidth="0.8" />
        <circle cx="0" cy="1" r="1.1" fill="#ef4444" />
      </g>
    );
  }
  return (
    <g transform="translate(0, -1) scale(0.82)">
      <ellipse cx="0" cy="6.5" rx="6.5" ry="2.4" fill={P.shadow} />
      <circle cx="0" cy="0" r="6" fill="#ef4444" stroke={P.outline} strokeWidth="1.5" />
      <path d="M-2.5 -5.5 L0 -3 L2.5 -5.5 L1 -8 L-1 -8 Z" fill="#22c55e" stroke={P.outline} strokeWidth="0.9" />
    </g>
  );
}

// Localized authentic crafting FX for artisan workshops (NO floating conveyors!)
function WorkshopWorkingFx({ buildingId, x, y, w, h }) {
  if (buildingId === 'bakery_factory') {
    const ox = x + w * 0.40;
    const oy = y + h * 0.42;
    return (
      <g style={{ pointerEvents: 'none' }}>
        <ellipse cx={ox} cy={oy} rx="14" ry="10" fill="#fb923c" opacity="0.48" className="et-sprout-pop" />
        <circle cx={ox - 4} cy={oy - 14} r="5.5" fill="#fffdf7" className="et-smoke-1" />
        <circle cx={ox + 5} cy={oy - 18} r="4.5" fill="#fef3c7" className="et-smoke-2" />
      </g>
    );
  }
  if (buildingId === 'dairy_factory') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <circle cx={x + w * 0.33} cy={y + h * 0.40} r="5" fill="#f8fafc" className="et-smoke-1" />
        <circle cx={x + w * 0.30} cy={y + h * 0.36} r="4.2" fill="#e0f2fe" className="et-smoke-2" />
        <text x={x + w * 0.48} y={y + h * 0.38} fontSize="13" fill="#fde047" stroke={P.outline} strokeWidth="0.7" className="et-sprout-pop">✦</text>
      </g>
    );
  }
  if (buildingId === 'fries_factory') {
    const fx = x + w * 0.31;
    const fy = y + h * 0.46;
    return (
      <g style={{ pointerEvents: 'none' }}>
        <circle cx={fx - 6} cy={fy} r="3" fill="#fde047" className="et-drop-1" />
        <circle cx={fx + 5} cy={fy - 2} r="2.6" fill="#facc15" className="et-drop-2" />
        <circle cx={fx} cy={fy - 10} r="5.5" fill="#fffdf7" className="et-smoke-1" />
        <circle cx={fx + 7} cy={fy - 14} r="4.5" fill="#fef3c7" className="et-smoke-2" />
      </g>
    );
  }
  if (buildingId === 'candy_factory') {
    const cx = x + w * 0.21;
    const cy = y + h * 0.48;
    return (
      <g style={{ pointerEvents: 'none' }}>
        <circle cx={cx - 4} cy={cy} r="3.4" fill="#f472b6" className="et-smoke-1" />
        <circle cx={cx + 5} cy={cy - 2} r="3" fill="#fbcfe8" className="et-smoke-2" />
        <text x={cx + 10} y={cy - 10} fontSize="12" fill="#fde047" stroke={P.outline} strokeWidth="0.6" className="et-sprout-pop">✦</text>
      </g>
    );
  }
  if (buildingId === 'tailor_factory') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <text x={x + w * 0.31} y={y + h * 0.56} fontSize="13" fill="#c4b5fd" stroke={P.outline} strokeWidth="0.6" className="et-sprout-pop">✦</text>
        <text x={x + w * 0.46} y={y + h * 0.46} fontSize="11" fill="#fde047" stroke={P.outline} strokeWidth="0.6" className="et-sprout-pop" style={{ animationDelay: '0.6s' }}>✦</text>
      </g>
    );
  }
  if (buildingId === 'zone2_tea_house') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <circle cx={x + w * 0.26} cy={y + h * 0.62} r="5.5" fill="#dcfce7" className="et-smoke-1" />
        <circle cx={x + w * 0.28} cy={y + h * 0.58} r="4.5" fill="#f0fdf4" className="et-smoke-2" />
        <circle cx={x + w * 0.24} cy={y + h * 0.60} r="4.2" fill="#bbf7d0" className="et-smoke-3" />
      </g>
    );
  }
  if (buildingId === 'zone2_jam_house') {
    const jx = x + w * 0.56;
    const jy = y + h * 0.60;
    return (
      <g style={{ pointerEvents: 'none' }}>
        <circle cx={jx - 4} cy={jy} r="3.6" fill="#c084fc" className="et-smoke-1" />
        <circle cx={jx + 5} cy={jy - 2} r="3.2" fill="#f3e8ff" className="et-smoke-2" />
        <circle cx={jx} cy={jy - 6} r="5" fill="#fffdf7" className="et-smoke-3" />
      </g>
    );
  }
  if (buildingId === 'zone3_cargo_ship') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <circle cx={x + w * 0.68} cy={y + h * 0.64} r="10" fill="#fef08a" opacity="0.45" className="et-sprout-pop" />
        <text x={x + w * 0.64} y={y + h * 0.56} fontSize="14" fill="#fde047" stroke={P.outline} strokeWidth="0.7" className="et-sprout-pop">✦</text>
      </g>
    );
  }
  if (buildingId === 'zone3_harbor_market') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <circle cx={x + w * 0.44} cy={y + h * 0.54} r="5" fill="#fffdf7" className="et-smoke-1" />
        <text x={x + w * 0.36} y={y + h * 0.48} fontSize="13" fill="#fde047" stroke={P.outline} strokeWidth="0.7" className="et-sprout-pop">✦</text>
        <text x={x + w * 0.52} y={y + h * 0.50} fontSize="11" fill="#fb7185" stroke={P.outline} strokeWidth="0.6" className="et-sprout-pop" style={{ animationDelay: '0.5s' }}>✦</text>
      </g>
    );
  }
  if (buildingId === 'wind_mill_factory') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <g transform={`translate(${Math.round(x + w * 0.5)}, ${Math.round(y + h * 0.36)})`}>
          <g className="et-spin-slow">
            <line x1="-22" y1="0" x2="22" y2="0" stroke={P.outline} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="0" y1="-22" x2="0" y2="22" stroke={P.outline} strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="0" cy="0" r="4" fill="#fde047" stroke={P.outline} strokeWidth="1.5" />
          </g>
        </g>
      </g>
    );
  }
  if (buildingId === 'roastery_factory') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <circle cx={x + w * 0.48} cy={y + h * 0.24} r="5.5" fill="#fffdf7" className="et-smoke-1" />
        <circle cx={x + w * 0.54} cy={y + h * 0.18} r="4.5" fill="#fde68a" className="et-smoke-2" />
      </g>
    );
  }
  if (buildingId === 'grand_station_factory') {
    return (
      <g style={{ pointerEvents: 'none' }}>
        <g transform={`translate(${Math.round(x + w * 0.5)}, ${Math.round(y + h * 0.28)})`}>
          <g className="et-pulse-ring">
            <circle cx="0" cy="0" r="7" fill="#fde047" opacity="0.65" />
          </g>
        </g>
      </g>
    );
  }
  return null;
}

// Clean isometric rolling interior conveyor aligned to each watercolor factory sprite (5 AM style)
function FactoryConveyorFx({ buildingId, x, y, w, h, level = 1 }) {
  const cfg = FACTORY_CONVEYOR_PATHS[buildingId];
  if (!cfg || !Array.isArray(cfg.pts) || cfg.pts.length < 2) return null;
  const coords = cfg.pts.map(([px, py]) => [Math.round(x + px * w), Math.round(y + py * h)]);
  const d = coords.map(([cx, cy], idx) => `${idx === 0 ? 'M' : 'L'} ${cx} ${cy}`).join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];
  const safeLv = Math.max(1, Number(level || 1));
  const count = Math.min(4, 1 + safeLv);
  const dur = safeLv >= 3 ? 2.0 : safeLv === 2 ? 2.6 : 3.3;

  return (
    <g style={{ pointerEvents: 'none' }}>
      <path
        d={d}
        fill="none"
        stroke={cfg.hasPaintedBelt ? '#fefce8' : '#fef3c7'}
        strokeWidth={cfg.hasPaintedBelt ? '2.4' : '2'}
        strokeDasharray={cfg.hasPaintedBelt ? '5 9' : '4 9'}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={cfg.hasPaintedBelt ? '0.82' : '0.62'}
        className="et-belt-scroll"
      />
      {cfg.hasPaintedBelt && (
        <>
          <circle cx={first[0]} cy={first[1]} r="2.6" fill="#e2e8f0" stroke={P.outline} strokeWidth="1" opacity="0.8" />
          <circle cx={last[0]} cy={last[1]} r="2.6" fill="#e2e8f0" stroke={P.outline} strokeWidth="1" opacity="0.8" />
        </>
      )}
      {Array.from({ length: count }).map((_, i) => (
        <g key={i}>
          <animateMotion
            dur={`${dur}s`}
            begin={`${-(dur / count) * i}s`}
            repeatCount="indefinite"
            path={d}
          />
          <g className={cfg.fx === 'puff' ? 'et-sprout-pop' : undefined}>
            <BeltItemSprite kind={cfg.kind} />
            {cfg.fx === 'steam' && (
              <circle cx="0" cy="-12" r="2.2" fill="#fff8e7" opacity="0.8" className="et-smoke-1" />
            )}
            {cfg.fx === 'sparkle' && (
              <text x="6" y="-8" fontSize="8" fill="#fde047" stroke={P.outline} strokeWidth="0.5" className="et-sprout-pop">✦</text>
            )}
          </g>
        </g>
      ))}
    </g>
  );
}

function BuilderWorker({ x, y, flip = false }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <ellipse cx="14" cy="36" rx="10" ry="3.5" fill={P.shadow} />
      <g transform={flip ? 'translate(28, 0) scale(-1, 1)' : undefined}>
        {/* Body */}
        <rect x="6" y="18" width="16" height="14" rx="5" fill="#f97316" stroke={P.outline} strokeWidth="1.8" />
        <rect x="9" y="21" width="10" height="10" rx="2" fill="#1e40af" stroke={P.outline} strokeWidth="1.2" />
        {/* Head */}
        <circle cx="14" cy="12" r="8.5" fill="#fde0c8" stroke={P.outline} strokeWidth="1.8" />
        <circle cx="11.5" cy="12.5" r="1.3" fill={P.outline} />
        <circle cx="16.5" cy="12.5" r="1.3" fill={P.outline} />
        {/* Yellow hard hat */}
        <path d="M5 10 Q14 0 23 10 Z" fill="#facc15" stroke={P.outline} strokeWidth="1.8" />
        <rect x="4" y="9" width="20" height="3.5" rx="1.6" fill="#eab308" stroke={P.outline} strokeWidth="1.3" />
        {/* Swinging hammer arm (nested transform avoids CSS override) */}
        <g transform="translate(21, 21)">
          <g className="et-hammer-swing">
            <rect x="-1.5" y="-10" width="3" height="12" rx="1" fill="#a16207" stroke={P.outline} strokeWidth="1.1" />
            <rect x="-5" y="-13" width="10" height="5" rx="1.2" fill="#94a3b8" stroke={P.outline} strokeWidth="1.2" />
          </g>
        </g>
      </g>
    </g>
  );
}

// Animated scaffolding, hazard barrier, dust puffs & chibi crew while constructing
function ConstructionSiteFx({ x, y, w, h, big = false }) {
  const sx = Math.round(x + w * 0.08);
  const sy = Math.round(y + h * 0.14);
  const sw = Math.round(w * 0.84);
  const sh = Math.round(h * 0.68);
  return (
    <g style={{ pointerEvents: 'none' }}>
      {/* Dust puffs at base */}
      <circle cx={sx + sw * 0.25} cy={sy + sh} r="8" fill="#fef3c7" stroke="#d6d3d1" strokeWidth="1" className="et-dust-puff" />
      <circle cx={sx + sw * 0.72} cy={sy + sh - 2} r="9" fill="#f5f5f4" stroke="#d6d3d1" strokeWidth="1" className="et-dust-puff" style={{ animationDelay: '0.6s' }} />
      {/* Wooden scaffolding poles & cross braces */}
      <g opacity="0.92">
        <line x1={sx} y1={sy} x2={sx} y2={sy + sh} stroke="#92400e" strokeWidth="4" strokeLinecap="round" />
        <line x1={sx + sw} y1={sy} x2={sx + sw} y2={sy + sh} stroke="#92400e" strokeWidth="4" strokeLinecap="round" />
        <line x1={sx} y1={sy + sh * 0.34} x2={sx + sw} y2={sy + sh * 0.34} stroke="#b45309" strokeWidth="3.5" strokeLinecap="round" />
        <line x1={sx} y1={sy + sh * 0.68} x2={sx + sw} y2={sy + sh * 0.68} stroke="#b45309" strokeWidth="3.5" strokeLinecap="round" />
        <line x1={sx} y1={sy} x2={sx + sw} y2={sy + sh * 0.68} stroke="#d97706" strokeWidth="2" strokeDasharray="5 4" />
        <line x1={sx + sw} y1={sy} x2={sx} y2={sy + sh * 0.68} stroke="#d97706" strokeWidth="2" strokeDasharray="5 4" />
      </g>
      {/* Yellow/black hazard barrier */}
      <g transform={`translate(${sx + sw * 0.14}, ${sy + sh - 6})`}>
        <rect x="0" y="0" width={Math.max(46, sw * 0.72)} height="8" rx="3" fill="#facc15" stroke={P.outline} strokeWidth="1.6" />
        <line x1="6" y1="4" x2={Math.max(40, sw * 0.72 - 6)} y2="4" stroke="#1e293b" strokeWidth="4.5" strokeDasharray="8 8" />
      </g>
      {/* Chibi construction crew */}
      <BuilderWorker x={sx - 6} y={sy + sh - 30} />
      {big && <BuilderWorker x={sx + sw - 22} y={sy + sh - 32} flip />}
      {/* Gold spark stars */}
      <text x={sx + sw * 0.42} y={sy + 12} fontSize="13" fill="#facc15" stroke={P.outline} strokeWidth="0.6" className="et-sprout-pop">✦</text>
      {big && <text x={sx + sw * 0.68} y={sy + sh * 0.45} fontSize="12" fill="#fde047" stroke={P.outline} strokeWidth="0.6" className="et-sprout-pop" style={{ animationDelay: '0.5s' }}>✦</text>}
    </g>
  );
}

function CropWateringActionFx({ x, y }) {
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <ellipse cx="22" cy="54" rx="17" ry="5.5" fill={P.shadow} />
      <g className="et-gather-lean">
        <IsoSpriteOrFallback spriteKey="worker_farmer" x={0} y={0} width={50} height={58} />
        <g transform="translate(38, 28)">
          <g className="et-water-tilt">
            <rect x="-6" y="-4" width="12" height="10" rx="2.5" fill="#38bdf8" stroke={P.outline} strokeWidth="1.6" />
            <path d="M-3 -4 Q0 -11 5 -4" fill="none" stroke={P.outline} strokeWidth="1.5" />
            <line x1="6" y1="0" x2="14" y2="4" stroke={P.outline} strokeWidth="2.4" strokeLinecap="round" />
          </g>
        </g>
      </g>
      <circle cx="52" cy="40" r="2.8" fill="#38bdf8" className="et-drop-1" />
      <circle cx="57" cy="42" r="2.5" fill="#7dd3fc" className="et-drop-2" />
      <circle cx="54" cy="39" r="2.4" fill="#0ea5e9" className="et-drop-3" />
      <g transform="translate(56, 54)">
        <g className="et-sprout-pop">
          <path d="M0 0 Q-5 -6 -8 -2 Q-4 2 0 0 M0 0 Q5 -6 8 -2 Q4 2 0 0" fill="#4ade80" stroke={P.outline} strokeWidth="1.2" />
        </g>
      </g>
    </g>
  );
}

function EggCollectActionFx({ x, y }) {
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <ellipse cx="22" cy="54" rx="16" ry="5" fill={P.shadow} />
      <g className="et-gather-lean">
        <IsoSpriteOrFallback spriteKey="worker_basket" x={0} y={0} width={48} height={56} />
      </g>
      <g transform="translate(-8, 36)">
        <g className="et-egg-arc">
          <ellipse cx="0" cy="0" rx="5.5" ry="7" fill="#fffdf7" stroke={P.outline} strokeWidth="1.6" />
          <ellipse cx="-1.8" cy="-2" rx="1.6" ry="2.4" fill="#fde68a" opacity="0.6" />
        </g>
      </g>
    </g>
  );
}

function MilkCollectActionFx({ x, y }) {
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <g className="et-milk-rise">
        <rect x="-7" y="-8" width="14" height="17" rx="4" fill="#f8fafc" stroke={P.outline} strokeWidth="1.8" />
        <rect x="-5" y="-12" width="10" height="4" rx="1.5" fill="#93c5fd" stroke={P.outline} strokeWidth="1.4" />
        <rect x="-5" y="-2" width="10" height="7" fill="#bae6fd" opacity="0.7" />
      </g>
    </g>
  );
}

function WoolCollectActionFx({ x, y }) {
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <g className="et-milk-rise" style={{ animationDelay: '0.8s' }}>
        <circle cx="-4" cy="0" r="5" fill="#f8fafc" stroke={P.outline} strokeWidth="1.4" />
        <circle cx="4" cy="0" r="5" fill="#ffffff" stroke={P.outline} strokeWidth="1.4" />
        <circle cx="0" cy="-4" r="5.5" fill="#f1f5f9" stroke={P.outline} strokeWidth="1.4" />
      </g>
    </g>
  );
}

function Seagull({ path, dur }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      <animateMotion dur={dur} repeatCount="indefinite" path={path} />
      <path d="M-12 2 Q-6 -7 0 0 Q6 -7 12 2" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" className="et-seagull-wing" />
      <path d="M-12 2 Q-6 -7 0 0 Q6 -7 12 2" fill="none" stroke={P.outline} strokeWidth="1.4" strokeLinecap="round" className="et-seagull-wing" />
    </g>
  );
}

function FallingParticles({ kind }) {
  const items = [
    { x: 240, y: 120, d: '0s', c: kind === 'sakura' ? '#fbcfe8' : '#f59e0b' },
    { x: 520, y: 60, d: '1.4s', c: kind === 'sakura' ? '#f9a8d4' : '#ea580c' },
    { x: 840, y: 150, d: '2.6s', c: kind === 'sakura' ? '#fce7f3' : '#eab308' },
    { x: 1120, y: 90, d: '0.8s', c: kind === 'sakura' ? '#f472b6' : '#f97316' },
    { x: 1410, y: 130, d: '2.0s', c: kind === 'sakura' ? '#fbcfe8' : '#d97706' },
    { x: 690, y: 210, d: '3.2s', c: kind === 'sakura' ? '#f9a8d4' : '#f59e0b' },
    { x: 1280, y: 190, d: '3.8s', c: kind === 'sakura' ? '#fce7f3' : '#ea580c' }
  ];
  return (
    <g style={{ pointerEvents: 'none' }}>
      {items.map((it, idx) => (
        <ellipse
          key={idx}
          cx={it.x}
          cy={it.y}
          rx={kind === 'sakura' ? 6 : 8}
          ry={kind === 'sakura' ? 4 : 4.5}
          fill={it.c}
          stroke={P.outline}
          strokeWidth="0.9"
          opacity="0.85"
          className="et-leaf-fall"
          style={{ animationDelay: it.d }}
        />
      ))}
    </g>
  );
}

function ActionBurst({ actionFx, activeZoneId }) {
  if (!actionFx) return null;
  let cx = actionFx.x ?? 548;
  let cy = actionFx.y ?? 240;
  if (actionFx.x == null) {
    if (actionFx.type === 'plant' && activeZoneId === 'zone_1') { cx = 320; cy = 560; }
    else if (actionFx.type === 'deliver' && activeZoneId === 'zone_1') { cx = 1020; cy = 838; }
    else {
      const lay = ZONE1_FACTORIES[actionFx.buildingId] || ZONE2_LANDMARKS[actionFx.buildingId] || ZONE3_LANDMARKS[actionFx.buildingId];
      if (lay) { cx = lay.x + lay.w / 2; cy = lay.y - 12; }
      else { cx = 900; cy = 480; }
    }
  }
  return (
    <g transform={`translate(${cx}, ${cy})`} style={{ pointerEvents: 'none' }}>
      <g className="et-burst-rise">
        <rect x="-86" y="-20" width="172" height="32" rx="16" fill="#fef08a" stroke={P.outline} strokeWidth="2.6" />
        <text x="0" y="1" textAnchor="middle" fontSize="13" fontWeight="900" fill={P.outline}>
          {actionFx.label}
        </text>
      </g>
    </g>
  );
}

export default function EssayTownIsoMap({
  actionFx = null,
  canDeliverActive = false,
  canTravelNewLand = false,
  dockOpen = false,
  essays = [],
  isVisitMode = false,
  moveMode = false,
  nowMs = 0,
  onCancelPlace = null,
  onCollectFactory = null,
  onFertilizePlot = null,
  onGatherNode = null,
  onHarvestPlot = null,
  onInvalidPlacement = null,
  onMoveLayout = null,
  onOpenFishing = null,
  onOpenLibrary = null,
  onPlaceItem = null,
  onPlantPlot = null,
  onRotateLayout = null,
  onSelectBuilding = null,
  onSelectResident = null,
  onSelectShop = null,
  onSelectStarterHouse = null,
  onSelectTruck = null,
  onStartFactoryCraft = null,
  onStoreLayout = null,
  onToggleMoveMode = null,
  onTravelNewLand = null,
  onUnlockZone = null,
  onUpgradeFactory = null,
  placingItemId = null,
  town = null,
  tutorialStepId = null,
  tutorialTarget = null,
  viewedZoneId = 'zone_1'
}) {
  const containerRef = useRef(null);
  const svgRef = useRef(null);
  const [vpSize, setVpSize] = useState(() => ({
    vw: typeof window !== 'undefined' ? window.innerWidth : 1280,
    vh: typeof window !== 'undefined' ? window.innerHeight : 720
  }));

  const [cam, setCam] = useState(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const targetX = dockOpen && vw >= 1024 ? -110 : 0;
    return clampCam({ x: targetX, y: 0, zoom: DEFAULT_ZOOM }, vw, vh);
  });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ px: 0, py: 0, cx: 0, cy: 0, moved: false });
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [movingTarget, setMovingTarget] = useState(null); // { kind, id, itemId, label, w, h, x, y, valid, reason }
  const movingTargetRef = useRef(null);
  const [selectedEdit, setSelectedEdit] = useState(null); // { kind, id, itemId, label, w, h, x, y }
  const [placeFlipped, setPlaceFlipped] = useState(false);
  const [ghostWorldPos, setGhostWorldPos] = useState({ x: 900, y: 520 });
  const [tooltip, setTooltip] = useState(null);
  const [seedPickerPlot, setSeedPickerPlot] = useState(null);
  const [factoryMenu, setFactoryMenu] = useState(null);

  const resetCamera = useCallback(() => {
    const targetX = dockOpen && vpSize.vw >= 1024 ? -110 : 0;
    setCam(clampCam({ x: targetX, y: 0, zoom: DEFAULT_ZOOM }, vpSize.vw, vpSize.vh));
  }, [dockOpen, vpSize.vw, vpSize.vh]);

  const clientToWorld = useCallback((clientX, clientY) => {
    const svg = svgRef.current;
    if (!svg) return { x: 900, y: 520 };
    const rect = svg.getBoundingClientRect();
    const rx = (clientX - rect.left) / Math.max(1, rect.width);
    const ry = (clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: Math.round(rx * WORLD_W),
      y: Math.round(ry * WORLD_H)
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    const measure = () => {
      const rect = el?.getBoundingClientRect();
      const vw = Math.max(1, rect?.width || window.innerWidth || 1280);
      const vh = Math.max(1, rect?.height || window.innerHeight || 720);
      setVpSize({ vw, vh });
      setCam(prev => clampCam(prev, vw, vh));
    };
    measure();
    if (typeof ResizeObserver !== 'undefined' && el) {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const prevStateRef = useRef({ dockOpen, viewedZoneId });
  useEffect(() => {
    if (prevStateRef.current.dockOpen === dockOpen && prevStateRef.current.viewedZoneId === viewedZoneId) return;
    prevStateRef.current = { dockOpen, viewedZoneId };
    const targetX = dockOpen && vpSize.vw >= 1024 ? -110 : 0;
    const timer = setTimeout(() => {
      setCam(clampCam({ x: targetX, y: 0, zoom: DEFAULT_ZOOM }, vpSize.vw, vpSize.vh));
      setSeedPickerPlot(null);
      setFactoryMenu(null);
      setSelectedEdit(null);
    }, 0);
    return () => clearTimeout(timer);
  }, [dockOpen, viewedZoneId, vpSize.vw, vpSize.vh]);

  useEffect(() => {
    if (!moveMode) {
      const timer = setTimeout(() => setSelectedEdit(null), 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [moveMode]);

  useEffect(() => {
    const timer = setTimeout(() => setPlaceFlipped(false), 0);
    return () => clearTimeout(timer);
  }, [placingItemId]);

  useEffect(() => {
    if (!placingItemId && !(moveMode && selectedEdit)) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'r' || e.key === 'R') {
        if (placingItemId) setPlaceFlipped(f => !f);
        else if (moveMode && selectedEdit) onRotateLayout?.(selectedEdit.kind, selectedEdit.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [placingItemId, moveMode, selectedEdit, onRotateLayout]);

  const zoomBy = useCallback((delta) => {
    setCam(prev => clampCam({ ...prev, zoom: prev.zoom + delta }, vpSize.vw, vpSize.vh));
  }, [vpSize.vw, vpSize.vh]);

  const handleWheel = useCallback((e) => {
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 0.1 : -0.1);
  }, [zoomBy]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [handleWheel]);

  const effectiveNow = nowMs;
  const unlockedFactories = useMemo(() => new Set(town?.unlockedFactories || []), [town]);
  const unlockedResidents = useMemo(() => new Set(town?.unlockedResidents || []), [town]);
  const unlockedZones = useMemo(() => new Set(town?.unlockedZones || ['zone_1']), [town]);
  const livestock = town?.livestock || town?.livestockOwned || { chicken: 0, cow: 0, sheep: 0 };
  const customPositions = town?.customPositions || {};
  const factoryJobs = town?.factoryJobs || {};
  const placedItems = useMemo(() => (Array.isArray(town?.placedItems) ? town.placedItems : []), [town]);
  const plots = useMemo(() => (
    Array.isArray(town?.plots) && town.plots.length > 0 ? town.plots : ESSAY_TOWN_DEFAULT_PLOTS
  ), [town]);
  const zonePlots = useMemo(() => plots.filter(p => (p.zoneId || 'zone_1') === viewedZoneId), [plots, viewedZoneId]);
  const zonePlacedItems = useMemo(() => placedItems.filter(it => (it.zoneId || 'zone_1') === viewedZoneId), [placedItems, viewedZoneId]);

  const viewedZoneMeta = ESSAY_TOWN_ZONES.find(z => z.id === viewedZoneId) || ESSAY_TOWN_ZONES[0];
  const isViewedZoneLocked = Boolean(viewedZoneMeta.comingSoon) || !unlockedZones.has(viewedZoneId);

  const prevZoneMeta = viewedZoneMeta.requiredZoneId
    ? ESSAY_TOWN_ZONES.find(z => z.id === viewedZoneMeta.requiredZoneId)
    : null;
  const prevZoneUnlocked = !prevZoneMeta || unlockedZones.has(prevZoneMeta.id);
  const prevZoneEssays = prevZoneMeta ? essays.filter(e => e.zoneId === prevZoneMeta.id) : [];
  const completedSet = useMemo(() => new Set(town?.completedEssays || []), [town]);
  const prevZoneDoneCount = prevZoneEssays.filter(e => completedSet.has(e.id)).length;
  const prevZoneEssaysOk = prevZoneEssays.length === 0 || prevZoneDoneCount >= prevZoneEssays.length;
  const enoughCoinsForZone = Number(town?.coins ?? 0) >= Number(viewedZoneMeta.unlockCost || 0);
  const canUnlockViewedZone = !viewedZoneMeta.comingSoon && prevZoneUnlocked && prevZoneEssaysOk && enoughCoinsForZone;

  const getItemPos = (key, defX, defY) => {
    if (movingTarget && movingTarget.id === key) {
      return { x: movingTarget.x, y: movingTarget.y };
    }
    const ov = customPositions[key];
    if (ov && Number.isFinite(Number(ov.x)) && Number.isFinite(Number(ov.y))) {
      return { x: Number(ov.x), y: Number(ov.y) };
    }
    return { x: defX, y: defY };
  };

  const getPlacedMeta = (itemId) => {
    if (itemId === ESSAY_TOWN_PLOT_ITEM.id) return ESSAY_TOWN_PLOT_ITEM;
    const fac = ESSAY_TOWN_BUILDINGS.find(b => b.id === itemId);
    if (fac) {
      const lay = ZONE1_FACTORIES[fac.id] || ZONE2_LANDMARKS[fac.id] || ZONE3_LANDMARKS[fac.id];
      return { id: fac.id, label: fac.label, sprite: lay?.sprite || fac.id, w: lay?.w || 184, h: lay?.h || 180, isFactory: true };
    }
    return ESSAY_TOWN_DECORATIONS.find(d => d.id === itemId) || { id: itemId, label: itemId, w: 100, h: 100 };
  };

  const placingMeta = placingItemId ? getPlacedMeta(placingItemId) : null;
  const isPlacingPlot = placingItemId === ESSAY_TOWN_PLOT_ITEM.id;
  const isPlacingFactory = Boolean(placingMeta?.isFactory);

  const placingPlacement = useMemo(() => {
    if (!placingItemId || !placingMeta) return null;
    const rawX = Math.round(ghostWorldPos.x - (placingMeta.w || 120) / 2);
    const rawY = Math.round(ghostWorldPos.y - (placingMeta.h || 90) / 2);
    const coords = snapEnabled ? snapEssayTownCoord(rawX, rawY, isPlacingPlot) : { x: rawX, y: rawY };
    const check = validateEssayTownPlacement({
      zoneId: viewedZoneId,
      kind: isPlacingPlot ? 'plot' : isPlacingFactory ? 'building' : 'placed',
      id: placingItemId,
      x: coords.x,
      y: coords.y,
      w: placingMeta.w || 120,
      h: placingMeta.h || 90,
      profile: town
    });
    return { ...coords, w: placingMeta.w || 120, h: placingMeta.h || 90, ...check };
  }, [placingItemId, placingMeta, ghostWorldPos, snapEnabled, isPlacingPlot, isPlacingFactory, viewedZoneId, town]);

  const startMovingEntity = (e, kind, id, w, h, curX, curY, itemId = '', label = '') => {
    if (!moveMode || isVisitMode || isViewedZoneLocked) return false;
    e.stopPropagation();
    const resolvedLabel = label || (kind === 'plot' ? 'Ô đất trồng' : (kind === 'starter' ? 'Nhà Chính' : getPlacedMeta(itemId || id).label));
    const t = { kind, id, itemId: itemId || id, label: resolvedLabel, w, h, x: curX, y: curY, valid: true, reason: '' };
    movingTargetRef.current = t;
    setMovingTarget(t);
    setSelectedEdit({ kind, id, itemId: itemId || id, label: resolvedLabel, w, h, x: curX, y: curY });
    return true;
  };

  const nudgeSelectedEdit = (dx, dy) => {
    if (!selectedEdit) return;
    const nextX = selectedEdit.x + dx;
    const nextY = selectedEdit.y + dy;
    const check = validateEssayTownPlacement({
      zoneId: viewedZoneId,
      kind: selectedEdit.kind,
      id: selectedEdit.kind === 'plot' ? ESSAY_TOWN_PLOT_ITEM.id : selectedEdit.itemId,
      x: nextX,
      y: nextY,
      w: selectedEdit.w,
      h: selectedEdit.h,
      profile: town,
      excludeKey: selectedEdit.id
    });
    if (!check.ok) {
      onInvalidPlacement?.(check.reason || 'Không thể chỉnh thêm hướng này!');
      return;
    }
    setSelectedEdit(prev => (prev ? { ...prev, x: nextX, y: nextY } : null));
    onMoveLayout?.(selectedEdit.kind, selectedEdit.id, nextX, nextY);
  };

  const handlePointerDown = (e) => {
    if (placingItemId && placingPlacement && !isVisitMode && !isViewedZoneLocked) {
      if (!placingPlacement.ok) {
        onInvalidPlacement?.(placingPlacement.reason || 'Vị trí đặt không hợp lệ!');
        return;
      }
      onPlaceItem?.(placingItemId, viewedZoneId, placingPlacement.x, placingPlacement.y, placeFlipped);
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    setDragging(true);
    dragStartRef.current = { px: e.clientX, py: e.clientY, cx: cam.x, cy: cam.y, moved: false };
  };

  const handlePointerMove = (e) => {
    if (placingItemId) {
      setGhostWorldPos(clientToWorld(e.clientX, e.clientY));
      return;
    }
    if (movingTargetRef.current) {
      const cur = movingTargetRef.current;
      const world = clientToWorld(e.clientX, e.clientY);
      const rawX = Math.round(world.x - cur.w / 2);
      const rawY = Math.round(world.y - cur.h / 2);
      const coords = snapEnabled ? snapEssayTownCoord(rawX, rawY, cur.kind === 'plot') : { x: rawX, y: rawY };
      const check = validateEssayTownPlacement({
        zoneId: viewedZoneId,
        kind: cur.kind,
        id: cur.kind === 'plot' ? ESSAY_TOWN_PLOT_ITEM.id : cur.itemId,
        x: coords.x,
        y: coords.y,
        w: cur.w,
        h: cur.h,
        profile: town,
        excludeKey: cur.id
      });
      const next = { ...cur, x: coords.x, y: coords.y, valid: check.ok, reason: check.reason || '' };
      movingTargetRef.current = next;
      setMovingTarget(next);
      return;
    }
    if (tooltip) {
      setTooltip(prev => (prev ? { ...prev, clientX: e.clientX, clientY: e.clientY } : null));
    }
    if (!dragging) return;
    const dx = e.clientX - dragStartRef.current.px;
    const dy = e.clientY - dragStartRef.current.py;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragStartRef.current.moved = true;
    setCam(prev => clampCam({
      ...prev,
      x: dragStartRef.current.cx + dx,
      y: dragStartRef.current.cy + dy
    }, vpSize.vw, vpSize.vh));
  };

  const handlePointerUp = () => {
    if (movingTargetRef.current) {
      const done = movingTargetRef.current;
      movingTargetRef.current = null;
      setMovingTarget(null);
      if (!done.valid) {
        onInvalidPlacement?.(done.reason || 'Không thể đặt chồng lên vật thể khác!');
      } else {
        setSelectedEdit({ kind: done.kind, id: done.id, itemId: done.itemId, label: done.label, w: done.w, h: done.h, x: done.x, y: done.y });
        onMoveLayout?.(done.kind, done.id, done.x, done.y);
      }
    }
    setDragging(false);
  };

  const showTip = (title, sub, e) => {
    if (moveMode || placingItemId) return;
    setTooltip({ title, sub, clientX: e.clientX, clientY: e.clientY });
  };
  const hideTip = () => setTooltip(null);

  const handleSpriteClick = (fn) => () => {
    if (moveMode || placingItemId || dragStartRef.current.moved) return;
    fn?.();
  };

  const handlePlotClick = (plot) => {
    if (isVisitMode) return;
    if (Number(plot.readyBuildAtMs || 0) > effectiveNow) return;
    if (plot.seedId) {
      if (Number(plot.readyAtMs || 0) <= effectiveNow) {
        onHarvestPlot?.(plot.id, plot.x + ESSAY_TOWN_PLOT_ITEM.w / 2, plot.y - 6);
      } else {
        setFactoryMenu(null);
        setSeedPickerPlot(plot);
      }
      return;
    }
    setFactoryMenu(null);
    setSeedPickerPlot(plot);
  };

  const handleFactoryClick = (b) => {
    if (isVisitMode) return;
    if (Number(town?.factoryBuildReadyAt?.[b.id] || 0) > effectiveNow) return;
    const job = factoryJobs[b.id];
    if (job && Number(job.readyAtMs || 0) <= effectiveNow) {
      const lay = ZONE1_FACTORIES[b.id] || ZONE2_LANDMARKS[b.id] || ZONE3_LANDMARKS[b.id];
      const pos = lay ? getItemPos(b.id, lay.x, lay.y) : { x: 900, y: 480 };
      onCollectFactory?.(b.id, pos.x + (lay?.w || 160) / 2, pos.y - 12);
      return;
    }
    setSeedPickerPlot(null);
    setFactoryMenu(b);
  };

  const renderStarterHouse = (zoneId) => {
    const sh = ESSAY_TOWN_STARTER_HOUSES[zoneId];
    if (!sh) return null;
    const pos = getItemPos(sh.id, sh.x, sh.y);
    const isTut = tutorialTarget === 'starter_house_z1' && zoneId === 'zone_1';
    const isMovingThis = movingTarget && movingTarget.kind === 'starter' && movingTarget.id === sh.id;
    return (
      <g
        key={sh.id}
        className={moveMode ? 'cursor-move' : 'cursor-pointer'}
        onPointerDown={e => startMovingEntity(e, 'starter', sh.id, sh.w, sh.h, pos.x, pos.y, sh.id, sh.label)}
        onClick={handleSpriteClick(() => !isVisitMode && onSelectStarterHouse?.(zoneId))}
        onMouseEnter={e => showTip(sh.label, isVisitMode ? 'Ngôi nhà chính của thị trấn' : sh.desc, e)}
        onMouseLeave={hideTip}
      >
        {(isTut || moveMode) && !isVisitMode && (
          <ellipse
            cx={pos.x + sh.w / 2}
            cy={pos.y + sh.h * 0.78}
            rx={sh.w * 0.52}
            ry={sh.h * 0.25}
            fill={isMovingThis && !movingTarget.valid ? '#ef4444' : (moveMode ? '#38bdf8' : '#fde047')}
            opacity="0.34"
            stroke={isMovingThis && !movingTarget.valid ? '#dc2626' : (moveMode ? '#0284c7' : '#d97706')}
            strokeWidth="4"
            strokeDasharray={moveMode ? '8 6' : undefined}
            className={isTut ? 'et-pulse-ring' : ''}
          />
        )}
        <FlipWrap flipped={Boolean(customPositions[sh.id]?.flip)} cx={pos.x + sh.w / 2}>
          <IsoSpriteOrFallback spriteKey={sh.sprite} x={pos.x} y={pos.y} width={sh.w} height={sh.h} />
        </FlipWrap>
        {isTut && (
          <g transform={`translate(${pos.x + sh.w / 2}, ${pos.y - 26})`} style={{ pointerEvents: 'none' }}>
            <g className="et-bubble-bounce">
              <rect x="-66" y="-18" width="132" height="28" rx="14" fill="#fde047" stroke={P.outline} strokeWidth="2.6" />
              <text x="0" y="1" textAnchor="middle" fontSize="12" fontWeight="900" fill={P.outline}>Bấm vào đây!</text>
            </g>
          </g>
        )}
      </g>
    );
  };

  // Only render BUILT factories (NO wooden fences for unbuilt lots!)
  const renderFactoryGroup = (b, baseLay) => {
    if (!baseLay) return null;
    if (!unlockedFactories.has(b.id)) return null;
    const pos = getItemPos(b.id, baseLay.x, baseLay.y);
    const lay = { ...baseLay, x: pos.x, y: pos.y };
    const job = factoryJobs[b.id];
    const buildReadyAt = Number(town?.factoryBuildReadyAt?.[b.id] || 0);
    const isBuildingFactory = buildReadyAt > effectiveNow;
    const facLv = Math.max(1, Math.min(3, Number(town?.factoryLevels?.[b.id] || 1)));
    const isCrafting = Boolean(job && Number(job.readyAtMs || 0) > effectiveNow);
    const isReadyToCollect = Boolean(job && Number(job.readyAtMs || 0) <= effectiveNow);
    const isMovingThis = movingTarget && movingTarget.kind === 'building' && movingTarget.id === b.id;
    const isTutFactory = tutorialTarget === b.id;
    const badge = isBuildingFactory ? null : (isReadyToCollect ? 'collect' : 'done');
    return (
      <g
        key={b.id}
        className={moveMode ? 'cursor-move' : 'cursor-pointer'}
        onPointerDown={e => startMovingEntity(e, 'building', b.id, lay.w, lay.h, lay.x, lay.y, b.id, b.label)}
        onClick={handleSpriteClick(() => handleFactoryClick(b))}
        onMouseEnter={e => showTip(
          `${b.label} · Lv.${facLv}/3`,
          isBuildingFactory
            ? `Đang xây (${formatTimer(buildReadyAt, effectiveNow)})`
            : isReadyToCollect
              ? 'Thành phẩm đã xong! Bấm để thu hoạch'
              : isCrafting
                ? `Đang chế biến (${formatTimer(job.readyAtMs, effectiveNow)})`
                : 'Bấm để bỏ nguyên liệu chế biến hoặc nâng cấp',
          e
        )}
        onMouseLeave={hideTip}
      >
        {(moveMode || isTutFactory) && !isVisitMode && (
          <ellipse
            cx={lay.x + lay.w / 2}
            cy={lay.y + lay.h * 0.72}
            rx={lay.w * 0.5}
            ry={lay.h * 0.25}
            fill={isMovingThis && !movingTarget.valid ? '#ef4444' : (isTutFactory ? '#fde047' : '#38bdf8')}
            opacity={isTutFactory ? 0.42 : 0.26}
            stroke={isMovingThis && !movingTarget.valid ? '#dc2626' : (isTutFactory ? '#d97706' : '#0284c7')}
            strokeWidth="4"
            strokeDasharray={moveMode ? '8 6' : undefined}
            className={isTutFactory ? 'et-pulse-ring' : ''}
          />
        )}
        <g className={!isBuildingFactory && (isCrafting || lay.isBoat) ? (lay.isBoat ? 'et-boat-bob' : 'et-factory-work') : ''} opacity={isBuildingFactory ? 0.65 : 1}>
          <FlipWrap flipped={Boolean(customPositions[b.id]?.flip)} cx={lay.x + lay.w / 2}>
            <IsoSpriteOrFallback spriteKey={lay.sprite} x={lay.x} y={lay.y} width={lay.w} height={lay.h} />
            {!isBuildingFactory && isCrafting && (
              FACTORY_CONVEYOR_PATHS[b.id] ? (
                <FactoryConveyorFx
                  buildingId={b.id}
                  x={lay.x}
                  y={lay.y}
                  w={lay.w}
                  h={lay.h}
                  level={facLv}
                />
              ) : (
                <WorkshopWorkingFx
                  buildingId={b.id}
                  x={lay.x}
                  y={lay.y}
                  w={lay.w}
                  h={lay.h}
                />
              )
            )}
          </FlipWrap>
        </g>
        {!isBuildingFactory && isCrafting && (
          <g style={{ pointerEvents: 'none' }}>
            {!lay.isBoat && (
              <>
                <circle cx={lay.x + lay.w * 0.52} cy={lay.y + 18} r="7.5" fill="#ffffff" className="et-smoke-1" />
                <circle cx={lay.x + lay.w * 0.48} cy={lay.y + 14} r="6.5" fill="#fffdf7" className="et-smoke-2" />
                <circle cx={lay.x + lay.w * 0.55} cy={lay.y + 16} r="7" fill="#ffffff" className="et-smoke-3" />
                <FactoryCogwheel cx={lay.x + 28} cy={lay.y + lay.h - 26} />
              </>
            )}
            <g transform={`translate(${lay.x + lay.wx}, ${lay.y + lay.wy})`}>
              <g className="et-work-arm">
                <IsoSpriteOrFallback spriteKey={lay.worker} x={0} y={0} width={52} height={58} />
                <g transform="translate(26, -6)">
                  <g className="et-bubble-bounce">
                    <circle cx="0" cy="0" r="12.5" fill="#fff9ec" stroke={P.outline} strokeWidth="2" />
                    <text x="0" y="4.5" textAnchor="middle" fontSize="12">{WORKSHOP_ACTIVITY_BADGE[b.id] || '⚙'}</text>
                  </g>
                </g>
              </g>
            </g>
          </g>
        )}
        <g transform={`translate(${lay.x + lay.w - 28}, ${lay.y + 18})`} style={{ pointerEvents: 'none' }}>
          <rect x="-20" y="-10" width="40" height="20" rx="10" fill={facLv >= 3 ? '#f59e0b' : '#fff8e7'} stroke={P.outline} strokeWidth="2" />
          <text x="0" y="4" textAnchor="middle" fontSize="10" fontWeight="900" fill={P.outline}>Lv.{facLv}</text>
        </g>
        {isBuildingFactory && <ConstructionSiteFx x={lay.x} y={lay.y} w={lay.w} h={lay.h} big />}
        {isBuildingFactory && <TimerPill cx={lay.x + lay.w / 2} cy={lay.y + 20} label={`🔨 ${formatTimer(buildReadyAt, effectiveNow)}`} color="#7c2d12" />}
        {isCrafting && <TimerPill cx={lay.x + lay.w / 2} cy={lay.y + 20} label={`⏱ ${formatTimer(job.readyAtMs, effectiveNow)}`} color="#0f172a" />}
        {badge && <StatusBubble cx={lay.x + lay.w / 2} cy={lay.y - 6} variant={badge} />}
      </g>
    );
  };

  // Fence-free tileable crop plot (128x80)
  const renderInteractivePlot = (plot) => {
    const pw = ESSAY_TOWN_PLOT_ITEM.w;
    const ph = ESSAY_TOWN_PLOT_ITEM.h;
    const isMovingThis = movingTarget && movingTarget.kind === 'plot' && movingTarget.id === plot.id;
    const px = isMovingThis ? movingTarget.x : plot.x;
    const py = isMovingThis ? movingTarget.y : plot.y;
    const isBuilding = Number(plot.readyBuildAtMs || 0) > effectiveNow;
    const isGrowing = Boolean(plot.seedId && Number(plot.readyAtMs || 0) > effectiveNow);
    const isReady = Boolean(plot.seedId && Number(plot.readyAtMs || 0) <= effectiveNow);
    const totalGrowMs = Math.max(2000, Number(plot.readyAtMs || 0) - Number(plot.plantedAtMs || 0));
    const elapsedGrowMs = Math.max(0, effectiveNow - Number(plot.plantedAtMs || 0));
    const growPct = isGrowing ? Math.min(0.99, elapsedGrowMs / totalGrowMs) : (isReady ? 1 : 0);
    const isMidFlowering = isGrowing && growPct >= 0.55;
    const sprite = isBuilding || !plot.seedId
      ? 'plot_soil_empty'
      : isReady
        ? getReadyPlotSprite(plot.seedId)
        : 'plot_soil_growing';
    const seedMeta = plot.seedId ? ESSAY_TOWN_SEEDS[plot.seedId] : null;
    const tipTitle = isBuilding
      ? 'Preparing soil plot'
      : isReady
        ? `${seedMeta?.label || 'Crop'} is ripe!`
        : isGrowing
          ? `Growing ${seedMeta?.label || 'crop'} (${Math.round(growPct * 100)}%)`
          : 'Empty Farm Plot';
    const tipSub = isBuilding
      ? `Ready in ${formatTimer(plot.readyBuildAtMs, effectiveNow)}`
      : isReady
        ? 'Click to harvest (+2 crops, +XP)'
        : isGrowing
          ? `${formatTimer(plot.readyAtMs, effectiveNow)} left · Click for Speed Fertilizer`
          : (isVisitMode ? 'Empty plot' : 'Click to plant seeds');

    return (
      <g
        key={plot.id}
        className={moveMode ? 'cursor-move' : 'cursor-pointer'}
        onPointerDown={e => startMovingEntity(e, 'plot', plot.id, pw, ph, px, py, ESSAY_TOWN_PLOT_ITEM.id, 'Thửa ruộng')}
        onClick={handleSpriteClick(() => handlePlotClick(plot))}
        onMouseEnter={e => showTip(tipTitle, tipSub, e)}
        onMouseLeave={hideTip}
      >
        {moveMode && (
          <rect
            x={px - 2}
            y={py - 2}
            width={pw + 4}
            height={ph + 4}
            rx="12"
            fill={isMovingThis && !movingTarget.valid ? '#ef4444' : (selectedEdit?.id === plot.id ? '#fde047' : '#38bdf8')}
            opacity={selectedEdit?.id === plot.id ? 0.34 : 0.22}
            stroke={isMovingThis && !movingTarget.valid ? '#dc2626' : (selectedEdit?.id === plot.id ? '#d97706' : '#0284c7')}
            strokeWidth={selectedEdit?.id === plot.id ? 4 : 3}
            strokeDasharray="6 4"
          />
        )}
        {tutorialTarget === plot.id && !moveMode && (
          <rect
            x={px - 6}
            y={py - 6}
            width={pw + 12}
            height={ph + 12}
            rx="14"
            fill="#fde047"
            opacity="0.32"
            stroke="#d97706"
            strokeWidth="4"
            className="et-pulse-ring"
          />
        )}
        <FlipWrap flipped={Boolean(plot.flip)} cx={px + pw / 2}>
          <IsoSpriteOrFallback spriteKey={sprite} x={px} y={py} width={pw} height={ph} opacity={isBuilding ? 0.65 : 1} />
        </FlipWrap>
        {isMidFlowering && (
          <g transform={`translate(${px + pw / 2}, ${py + ph / 2 - 4})`} style={{ pointerEvents: 'none' }}>
            <circle cx="-18" cy="2" r="4" fill="#fde047" stroke={P.outline} strokeWidth="1.2" />
            <circle cx="0" cy="-6" r="4.2" fill="#f9a8d4" stroke={P.outline} strokeWidth="1.2" />
            <circle cx="18" cy="3" r="4" fill="#fde047" stroke={P.outline} strokeWidth="1.2" />
          </g>
        )}
        {isReady && (
          <g transform={`translate(${px + pw - 22}, ${py + 18})`} style={{ pointerEvents: 'none' }}>
            <g className="et-pulse-ring">
              <circle cx="0" cy="0" r="6" fill="#fef08a" opacity="0.85" />
            </g>
          </g>
        )}
        {isBuilding && <ConstructionSiteFx x={px} y={py} w={pw} h={ph} />}
        {isBuilding && <TimerPill cx={px + pw / 2} cy={py + 6} label={`BUILD ${formatTimer(plot.readyBuildAtMs, effectiveNow)}`} color="#7c2d12" />}
        {isGrowing && <TimerPill cx={px + pw / 2} cy={py + 6} label={`${formatTimer(plot.readyAtMs, effectiveNow)}`} color="#166534" />}
        {isReady && <StatusBubble cx={px + pw / 2} cy={py - 2} variant="collect" />}
        {!isBuilding && !plot.seedId && !isVisitMode && !moveMode && (
          <g transform={`translate(${px + pw / 2}, ${py + ph / 2})`} style={{ pointerEvents: 'none' }}>
            <circle cx="0" cy="0" r="12" fill="#fff9ec" stroke={P.outline} strokeWidth="2" opacity="0.88" />
            <text x="0" y="4.5" textAnchor="middle" fontSize="15" fontWeight="900" fill="#15803d">+</text>
          </g>
        )}
      </g>
    );
  };

  const renderPlacedDecoration = (it) => {
    const meta = getPlacedMeta(it.itemId);
    const w = meta.w || 110;
    const h = meta.h || 100;
    const isMovingThis = movingTarget && movingTarget.kind === 'placed' && movingTarget.id === it.uid;
    const px = isMovingThis ? movingTarget.x : it.x;
    const py = isMovingThis ? movingTarget.y : it.y;
    const isBuilding = Number(it.readyBuildAtMs || 0) > effectiveNow;
    return (
      <g
        key={it.uid}
        className={moveMode ? 'cursor-move' : 'cursor-pointer'}
        onPointerDown={e => startMovingEntity(e, 'placed', it.uid, w, h, px, py, it.itemId, meta.label)}
        onMouseEnter={e => showTip(meta.label, isBuilding ? `Đang xây (${formatTimer(it.readyBuildAtMs, effectiveNow)})` : 'Vật phẩm trang trí tự đặt', e)}
        onMouseLeave={hideTip}
      >
        {moveMode && (
          <rect
            x={px - 3}
            y={py - 3}
            width={w + 6}
            height={h + 6}
            rx="14"
            fill={isMovingThis && !movingTarget.valid ? '#ef4444' : '#38bdf8'}
            opacity="0.24"
            stroke={isMovingThis && !movingTarget.valid ? '#dc2626' : '#0284c7'}
            strokeWidth="3"
            strokeDasharray="6 4"
          />
        )}
        <FlipWrap flipped={Boolean(it.flip)} cx={px + w / 2}>
          <IsoSpriteOrFallback spriteKey={it.itemId} x={px} y={py} width={w} height={h} opacity={isBuilding ? 0.6 : 1} />
        </FlipWrap>
        {isBuilding && <ConstructionSiteFx x={px} y={py} w={w} h={h} />}
        {isBuilding && <TimerPill cx={px + w / 2} cy={py + 8} label={`🔨 ${formatTimer(it.readyBuildAtMs, effectiveNow)}`} color="#7c2d12" />}
      </g>
    );
  };

  const { renderW, renderH } = getCoverDims(vpSize.vw, vpSize.vh);
  const bgKey = ZONE_BG_KEYS[viewedZoneId] || 'world_map_v2_bg';

  return (
    <div
      ref={containerRef}
      data-testid="essaytown-big-map"
      className={`relative w-full h-full overflow-hidden select-none touch-none ${
        placingItemId ? 'cursor-crosshair' : moveMode ? 'cursor-move' : dragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      style={{ backgroundColor: viewedZoneId === 'zone_3' ? '#6fb9cb' : viewedZoneId === 'zone_4' ? '#e7bfd0' : P.grassShade }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => { handlePointerUp(); hideTip(); }}
    >
      <style>{`
        @keyframes etBob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes etBoatBob { 0%, 100% { transform: translateY(0) rotate(-0.9deg); } 50% { transform: translateY(-6px) rotate(1.1deg); } }
        @keyframes etBubble { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @keyframes etSmoke1 { 0% { opacity: 0.78; transform: translate(0, 0) scale(0.7); } 100% { opacity: 0; transform: translate(6px, -28px) scale(1.7); } }
        @keyframes etSmoke2 { 0% { opacity: 0.68; transform: translate(0, 0) scale(0.6); } 100% { opacity: 0; transform: translate(-5px, -32px) scale(1.9); } }
        @keyframes etSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes etRipple { 0% { opacity: 0.65; transform: scale(0.6); } 100% { opacity: 0; transform: scale(2.1); } }
        @keyframes etSeagullWing { 0%, 100% { transform: scaleY(1); } 50% { transform: scaleY(0.75); } }
        @keyframes etTruckIdle { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2.2px); } }
        @keyframes etFactoryWork { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.018); } }
        @keyframes etGatherLean { 0%, 100% { transform: rotate(0deg) translateY(0); } 50% { transform: rotate(5deg) translateY(2px); } }
        @keyframes etWaterTilt { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(22deg); } }
        @keyframes etDropFall { 0% { opacity: 0; transform: translate(0, 0); } 35% { opacity: 1; } 100% { opacity: 0; transform: translate(6px, 16px); } }
        @keyframes etSproutPop { 0%, 100% { transform: scale(0.88); } 50% { transform: scale(1.18); } }
        @keyframes etEggArc { 0% { opacity: 0; transform: translate(0, 6px) scale(0.6); } 40% { opacity: 1; transform: translate(12px, -12px) scale(1); } 100% { opacity: 0; transform: translate(24px, 0) scale(0.7); } }
        @keyframes etMilkRise { 0% { opacity: 0; transform: translateY(8px) scale(0.75); } 35% { opacity: 1; } 100% { opacity: 0; transform: translateY(-22px) scale(1); } }
        @keyframes etWorkArm { 0%, 100% { transform: translateY(0) rotate(-2deg); } 50% { transform: translateY(-3px) rotate(3deg); } }
        @keyframes etBurstRise { 0% { opacity: 0; transform: translateY(10px) scale(0.7); } 20% { opacity: 1; transform: translateY(-4px) scale(1.05); } 85% { opacity: 1; transform: translateY(-18px) scale(1); } 100% { opacity: 0; transform: translateY(-30px) scale(0.95); } }
        @keyframes etPulseRing { 0%, 100% { opacity: 0.7; stroke-width: 5; } 50% { opacity: 1; stroke-width: 8; } }
        @keyframes etLeafFall { 0% { opacity: 0; transform: translate(0, -10px) rotate(0deg); } 20% { opacity: 0.9; } 100% { opacity: 0; transform: translate(65px, 210px) rotate(220deg); } }
        @keyframes etBeltScroll { from { stroke-dashoffset: 0; } to { stroke-dashoffset: -32; } }
        @keyframes etHammerSwing { 0%, 100% { transform: rotate(-28deg); } 50% { transform: rotate(36deg); } }
        @keyframes etDustPuff { 0% { opacity: 0.72; transform: translateY(0) scale(0.6); } 100% { opacity: 0; transform: translateY(-16px) scale(1.65); } }
        .et-bob-slow { animation: etBob 2.6s ease-in-out infinite; }
        .et-boat-bob { animation: etBoatBob 3.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center bottom; }
        .et-bubble-bounce { animation: etBubble 1.7s ease-in-out infinite; }
        .et-smoke-1 { animation: etSmoke1 2.6s ease-out infinite; }
        .et-smoke-2 { animation: etSmoke2 2.6s ease-out 0.9s infinite; }
        .et-smoke-3 { animation: etSmoke1 2.6s ease-out 1.7s infinite; }
        .et-spin-slow { animation: etSpin 5.5s linear infinite; transform-origin: 0 0; }
        .et-ripple { animation: etRipple 3.2s ease-out infinite; transform-origin: center; }
        .et-ripple-delay { animation: etRipple 3.2s ease-out 1.6s infinite; transform-origin: center; }
        .et-seagull-wing { animation: etSeagullWing 0.9s ease-in-out infinite; transform-origin: center; }
        .et-truck-idle { animation: etTruckIdle 0.85s ease-in-out infinite; }
        .et-factory-work { animation: etFactoryWork 2.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center bottom; }
        .et-gather-lean { animation: etGatherLean 2.2s ease-in-out infinite; transform-box: fill-box; transform-origin: center bottom; }
        .et-water-tilt { animation: etWaterTilt 1.6s ease-in-out infinite; transform-box: fill-box; transform-origin: left center; }
        .et-drop-1 { animation: etDropFall 1.1s ease-in infinite; }
        .et-drop-2 { animation: etDropFall 1.1s ease-in 0.35s infinite; }
        .et-drop-3 { animation: etDropFall 1.1s ease-in 0.7s infinite; }
        .et-sprout-pop { animation: etSproutPop 1.6s ease-in-out infinite; transform-box: fill-box; transform-origin: center bottom; }
        .et-egg-arc { animation: etEggArc 2.4s ease-in-out infinite; }
        .et-milk-rise { animation: etMilkRise 2.8s ease-out infinite; }
        .et-work-arm { animation: etWorkArm 1.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center bottom; }
        .et-burst-rise { animation: etBurstRise 2.6s ease-out forwards; }
        .et-pulse-ring { animation: etPulseRing 1.3s ease-in-out infinite; }
        .et-leaf-fall { animation: etLeafFall 6.8s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
        .et-belt-scroll { animation: etBeltScroll 0.65s linear infinite; }
        .et-hammer-swing { animation: etHammerSwing 0.55s ease-in-out infinite; transform-origin: 0 0; }
        .et-dust-puff { animation: etDustPuff 1.3s ease-out infinite; transform-box: fill-box; transform-origin: center; }
      `}</style>

      {/* Pixel-exact cover-sized SVG */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${WORLD_W} ${WORLD_H}`}
        className="block"
        style={{
          position: 'absolute',
          width: `${renderW}px`,
          height: `${renderH}px`,
          left: `${(vpSize.vw - renderW) / 2}px`,
          top: `${(vpSize.vh - renderH) / 2}px`,
          transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.zoom})`,
          transformOrigin: 'center center',
          filter: isViewedZoneLocked ? 'brightness(0.55) saturate(0.72)' : 'none',
          transition: dragging || movingTarget ? 'none' : 'transform 160ms ease-out, filter 240ms ease'
        }}
      >
        <defs>
          <path id="etArchSignPath" d="M 887 870 Q 922 851 957 852" />
        </defs>

        <image
          href={ESSAY_TOWN_SPRITES[bgKey]}
          x="0"
          y="0"
          width={WORLD_W}
          height={WORLD_H}
          preserveAspectRatio="xMidYMid slice"
        />

        {/* Subtle snap guide dots when placing or moving fence-free plots */}
        {(isPlacingPlot || movingTarget?.kind === 'plot') && snapEnabled && !isViewedZoneLocked && (
          <g style={{ pointerEvents: 'none' }} opacity="0.5">
            {zonePlots.map(pl => {
              const offsets = [[-64, -40], [64, -40], [-64, 40], [64, 40], [-128, 0], [128, 0]];
              return offsets.map(([dx, dy], idx) => (
                <circle key={`${pl.id}_${idx}`} cx={pl.x + dx + 64} cy={pl.y + dy + 40} r="4.5" fill="#fef08a" stroke="#16a34a" strokeWidth="1.5" />
              ));
            })}
          </g>
        )}

        {/* ========== ZONE 1: NÔNG TRẠI NẮNG ẤM ========== */}
        {viewedZoneId === 'zone_1' && (
          <>
            <g style={{ pointerEvents: 'none' }}>
              <ellipse cx="1158" cy="612" rx="18" ry="8" fill="none" stroke="#ffffff" strokeWidth="2" className="et-ripple" />
              <ellipse cx="1205" cy="628" rx="14" ry="6" fill="none" stroke="#e8f7fc" strokeWidth="1.8" className="et-ripple-delay" />
              <g>
                <animateMotion dur="14s" repeatCount="indefinite" path={AMBIENT_PATHS.pondDuck} />
                <g>
                  <animateTransform
                    attributeName="transform"
                    type="scale"
                    values="1 1; 1 1; -1 1; -1 1; 1 1"
                    keyTimes="0; 0.49; 0.5; 0.99; 1"
                    dur="14s"
                    repeatCount="indefinite"
                  />
                  <ellipse cx="0" cy="4" rx="11" ry="4.5" fill="rgba(255,255,255,0.45)" />
                  <ellipse cx="0" cy="0" rx="8.5" ry="5.5" fill="#fffdf7" stroke={P.outline} strokeWidth="1.5" />
                  <circle cx="6.5" cy="-5" r="4.5" fill="#fffdf7" stroke={P.outline} strokeWidth="1.5" />
                  <polygon points="10,-5.5 15,-4 10,-2.5" fill="#f59e0b" stroke={P.outline} strokeWidth="0.9" />
                  <circle cx="7.8" cy="-5.8" r="1" fill={P.outline} />
                </g>
              </g>
            </g>

            {/* Fallback decorations when visiting NPC demo towns with decorationsOwned */}
            {isVisitMode && placedItems.length === 0 && (town?.decorationsOwned || []).map(decoId => {
              const d = ESSAY_TOWN_DECORATIONS.find(x => x.id === decoId);
              if (!d) return null;
              return (
                <IsoSpriteOrFallback key={`npc_${d.id}`} spriteKey={d.id} x={d.x} y={d.y} width={d.w || 100} height={d.h || 100} />
              );
            })}

            {/* Zone 1 Starter House (always built!) */}
            {renderStarterHouse('zone_1')}

            {/* Central Town Library (always built in Town 1, opens Essay Archive & Stats) */}
            {!isVisitMode && (
              <g
                data-testid="essaytown-library-building"
                className="cursor-pointer"
                onClick={handleSpriteClick(() => onOpenLibrary?.())}
                onMouseEnter={e => showTip(ESSAY_TOWN_LIBRARY_LANDMARK.label, ESSAY_TOWN_LIBRARY_LANDMARK.desc, e)}
                onMouseLeave={hideTip}
              >
                <IsoSpriteOrFallback
                  spriteKey={ESSAY_TOWN_LIBRARY_LANDMARK.sprite}
                  x={ESSAY_TOWN_LIBRARY_LANDMARK.x}
                  y={ESSAY_TOWN_LIBRARY_LANDMARK.y}
                  width={ESSAY_TOWN_LIBRARY_LANDMARK.w}
                  height={ESSAY_TOWN_LIBRARY_LANDMARK.h}
                />
                <g transform={`translate(${ESSAY_TOWN_LIBRARY_LANDMARK.x + ESSAY_TOWN_LIBRARY_LANDMARK.w / 2}, ${ESSAY_TOWN_LIBRARY_LANDMARK.y - 6})`} style={{ pointerEvents: 'none' }}>
                  <g className="et-bubble-bounce">
                    <rect x="-34" y="-12" width="68" height="22" rx="11" fill="#fde047" stroke={P.outline} strokeWidth="2.2" />
                    <text x="0" y="3" textAnchor="middle" fontSize="10" fontWeight="900" fill={P.outline}>LIBRARY</text>
                  </g>
                </g>
              </g>
            )}

            {/* Regenerating Resource Nodes (Wood / Stone / Grass) */}
            {!isVisitMode && ESSAY_TOWN_MAP_NODES.filter(n => n.zoneId === 'zone_1').map(node => {
              const resMeta = ESSAY_TOWN_RESOURCES[node.resourceId];
              if (!resMeta) return null;
              const respawnAt = Number(town?.nodeRespawnAt?.[node.id] || 0);
              const cooling = respawnAt > effectiveNow;
              const labelVerb = node.resourceId === 'wood' ? 'Chop' : node.resourceId === 'stone' ? 'Mine' : 'Cut';
              return (
                <g
                  key={node.id}
                  data-node-id={node.id}
                  className={cooling ? 'opacity-45 cursor-default' : 'cursor-pointer'}
                  onClick={handleSpriteClick(() => { if (!cooling) onGatherNode?.(node.id, node.x + node.w / 2, node.y + 18); })}
                  onMouseEnter={e => showTip(
                    `${labelVerb} ${resMeta.label}`,
                    cooling ? `Regrowing (${formatTimer(respawnAt, effectiveNow)})` : `Cost: -${resMeta.energyCost} Energy · +${resMeta.yieldQty} ${resMeta.label} · +${resMeta.xpReward} XP`,
                    e
                  )}
                  onMouseLeave={hideTip}
                >
                  <IsoSpriteOrFallback spriteKey={resMeta.nodeSprite} x={node.x} y={node.y} width={node.w} height={node.h} />
                  {cooling ? (
                    <TimerPill cx={node.x + node.w / 2} cy={node.y + 8} label={formatTimer(respawnAt, effectiveNow)} color="#475569" />
                  ) : (
                    <g transform={`translate(${node.x + node.w / 2}, ${node.y + node.h - 4})`} style={{ pointerEvents: 'none' }}>
                      <rect x="-24" y="-10" width="48" height="17" rx="8.5" fill="#fff9ec" stroke={P.outline} strokeWidth="1.8" />
                      <text x="0" y="2" textAnchor="middle" fontSize="9.5" fontWeight="900" fill={resMeta.color}>-{resMeta.energyCost}E</text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Fence-free interactive Zone 1 plots */}
            {zonePlots.map(renderInteractivePlot)}

            {/* Ambient farmer watering only when a plot is planted or a factory exists */}
            {(zonePlots.some(p => Boolean(p.seedId)) || unlockedFactories.size > 0) && (
              <CropWateringActionFx x={392} y={596} />
            )}

            {/* Owned pastures ONLY (hide unowned completely) */}
            {PASTURE_LAYOUT.filter(pt => Number(livestock[pt.id] || 0) > 0).map(pt => {
              const count = Number(livestock[pt.id] || 0);
              const pos = getItemPos(`pasture_${pt.id}`, pt.x, pt.y);
              return (
                <g
                  key={pt.id}
                  className={moveMode ? 'cursor-move' : 'cursor-pointer'}
                  onPointerDown={e => startMovingEntity(e, 'pasture', `pasture_${pt.id}`, pt.w, pt.h, pos.x, pos.y, `pasture_${pt.id}`, pt.label)}
                  onClick={handleSpriteClick(() => !isVisitMode && onSelectShop?.('build'))}
                  onMouseEnter={e => showTip(pt.label, `Hiện nuôi: ${count} con (bấm mở Cửa Hàng)`, e)}
                  onMouseLeave={hideTip}
                >
                  <FlipWrap flipped={Boolean(customPositions[`pasture_${pt.id}`]?.flip)} cx={pos.x + pt.w / 2}>
                    <IsoSpriteOrFallback spriteKey={pt.sprite} x={pos.x} y={pos.y} width={pt.w} height={pt.h} />
                  </FlipWrap>
                </g>
              );
            })}

            {Number(livestock.chicken || 0) > 0 && <EggCollectActionFx x={1068} y={120} />}
            {Number(livestock.cow || 0) > 0 && <MilkCollectActionFx x={1224} y={158} />}
            {Number(livestock.sheep || 0) > 0 && <WoolCollectActionFx x={1118} y={266} />}

            {zonePlacedItems.map(renderPlacedDecoration)}

            {/* Built Zone 1 factories ONLY */}
            {ESSAY_TOWN_BUILDINGS.filter(b => (b.zoneId || 'zone_1') === 'zone_1').map(b => renderFactoryGroup(b, ZONE1_FACTORIES[b.id]))}

            {/* Joined residents ONLY */}
            {ESSAY_TOWN_RESIDENTS.filter(r => unlockedResidents.has(r.id)).map(r => {
              const baseLay = RESIDENT_LAYOUT[r.id];
              if (!baseLay) return null;
              const pos = getItemPos(r.id, baseLay.x, baseLay.y);
              const lay = { ...baseLay, x: pos.x, y: pos.y };
              const isMovingThis = movingTarget && movingTarget.kind === 'resident' && movingTarget.id === r.id;
              return (
                <g
                  key={r.id}
                  className={moveMode ? 'cursor-move' : 'cursor-pointer'}
                  onPointerDown={e => startMovingEntity(e, 'resident', r.id, lay.w, lay.h, lay.x, lay.y, r.id, r.name)}
                  onClick={handleSpriteClick(() => !isVisitMode && onSelectResident?.(r))}
                  onMouseEnter={e => showTip(`${r.name} · ${r.role}`, `Lv.${r.level} · Đã gia nhập thị trấn`, e)}
                  onMouseLeave={hideTip}
                >
                  {moveMode && !isVisitMode && (
                    <ellipse
                      cx={lay.x + lay.w / 2}
                      cy={lay.y + lay.h * 0.78}
                      rx={lay.w * 0.5}
                      ry={lay.h * 0.22}
                      fill={isMovingThis && !movingTarget.valid ? '#ef4444' : '#38bdf8'}
                      opacity="0.26"
                      stroke={isMovingThis && !movingTarget.valid ? '#dc2626' : '#0284c7'}
                      strokeWidth="3.5"
                      strokeDasharray="8 6"
                    />
                  )}
                  <g className="et-bob-slow">
                    <FlipWrap flipped={Boolean(customPositions[r.id]?.flip)} cx={lay.x + lay.w / 2}>
                      <IsoSpriteOrFallback spriteKey={lay.sprite} x={lay.x} y={lay.y} width={lay.w} height={lay.h} />
                    </FlipWrap>
                  </g>
                  <StatusBubble cx={lay.x + lay.w / 2} cy={lay.y - 6} variant="done" />
                </g>
              );
            })}

            {/* Town Archway & Delivery Truck / Highway Gate to Town 2 */}
            <g
              className="cursor-pointer"
              onClick={handleSpriteClick(() => {
                if (isVisitMode) return;
                if (canTravelNewLand) onTravelNewLand?.();
                else onSelectTruck?.();
              })}
              onMouseEnter={e => showTip(
                canTravelNewLand ? 'Sunvale Highway Gate (READY!)' : 'Town Gate & Delivery Truck',
                canTravelNewLand ? '15/15 Essays complete! Click to ride to Town 2: Harbor Bay!' : (canDeliverActive ? 'Ready to deliver order & Level Up!' : 'Click to open Shop / Sell goods'),
                e
              )}
              onMouseLeave={hideTip}
            >
              <IsoSpriteOrFallback spriteKey="town_archway" x={820} y={818} width={196} height={195} />
              <text fontSize="9.8" fontWeight="900" fill="#4e342e" stroke="#f6e2b8" strokeWidth="1.8" paintOrder="stroke" letterSpacing="0.55" style={{ pointerEvents: 'none' }}>
                <textPath href="#etArchSignPath" startOffset="50%" textAnchor="middle">SUNVALE</textPath>
              </text>
              <g className={canDeliverActive || unlockedFactories.size > 0 ? 'et-truck-idle' : ''}>
                <IsoSpriteOrFallback spriteKey={canTravelNewLand ? 'roadtrip_bus' : 'delivery_truck'} x={958} y={862} width={132} height={128} />
                {(canDeliverActive || unlockedFactories.size > 0 || canTravelNewLand) && (
                  <circle cx="972" cy="965" r="5" fill="#f8fafc" className="et-smoke-1" style={{ pointerEvents: 'none' }} />
                )}
              </g>
              {canTravelNewLand && !isVisitMode ? (
                <g transform="translate(920, 810)" style={{ pointerEvents: 'none' }}>
                  <g className="et-bubble-bounce">
                    <rect x="-72" y="-14" width="144" height="26" rx="13" fill="#22c55e" stroke={P.outline} strokeWidth="2.5" />
                    <text x="0" y="3.5" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#ffffff">TRAVEL TO TOWN 2!</text>
                  </g>
                </g>
              ) : (
                canDeliverActive && !isVisitMode && <StatusBubble cx={1024} cy={852} variant="deliver" />
              )}
            </g>
          </>
        )}

        {/* ========== ZONE 2: THUNG LŨNG ĐỒI CHÈ & NHO (MÙA THU) ========== */}
        {viewedZoneId === 'zone_2' && (
          <>
            {renderStarterHouse('zone_2')}
            {Number(livestock.sheep || 0) > 0 && (
              <>
                <IsoSpriteOrFallback spriteKey="pasture_sheep" x={1170} y={680} width={158} height={108} />
                <WoolCollectActionFx x={1255} y={700} />
              </>
            )}
            <g
              className="cursor-pointer et-truck-idle"
              onClick={handleSpriteClick(() => !isVisitMode && onSelectShop?.('market'))}
              onMouseEnter={e => showTip('Xe Giao Hàng Đồi Thu', 'Bấm để bán nông sản & trà xanh', e)}
              onMouseLeave={hideTip}
            >
              <IsoSpriteOrFallback spriteKey="delivery_truck" x={495} y={780} width={140} height={134} />
            </g>
            {zonePlots.map(renderInteractivePlot)}
            {zonePlots.some(p => Boolean(p.seedId)) && <CropWateringActionFx x={392} y={625} />}
            {zonePlacedItems.map(renderPlacedDecoration)}
            {ESSAY_TOWN_BUILDINGS.filter(b => b.zoneId === 'zone_2').map(b => renderFactoryGroup(b, ZONE2_LANDMARKS[b.id]))}
            <FallingParticles kind="autumn" />
          </>
        )}

        {/* ========== ZONE 3: BẾN CẢNG HẢI ÂU (PHỐ BIỂN) ========== */}
        {viewedZoneId === 'zone_3' && (
          <>
            <ellipse cx="640" cy="435" rx="95" ry="26" fill="none" stroke="#ffffff" strokeWidth="2.5" className="et-ripple" style={{ pointerEvents: 'none' }} />
            <ellipse cx="725" cy="465" rx="75" ry="20" fill="none" stroke="#e0f2fe" strokeWidth="2" className="et-ripple-delay" style={{ pointerEvents: 'none' }} />
            {renderStarterHouse('zone_3')}
            <g
              className="cursor-pointer et-truck-idle"
              onClick={handleSpriteClick(() => !isVisitMode && onSelectShop?.('market'))}
              onMouseEnter={e => showTip('Xe Giao Hàng Bến Cảng', 'Bấm để bán cá tươi, Sushi & thùng hàng', e)}
              onMouseLeave={hideTip}
            >
              <IsoSpriteOrFallback spriteKey="delivery_truck" x={710} y={775} width={140} height={134} />
            </g>
            {/* Interactive Pier Fishing Hotspot (replaces dirt plots in Zone 3) */}
            <g
              data-testid="essaytown-fishing-pier"
              className="cursor-pointer"
              onClick={handleSpriteClick(() => !isVisitMode && !isViewedZoneLocked && onOpenFishing?.())}
              onMouseEnter={e => showTip('Cầu Cảng Câu Cá', 'Bấm để câu Cá Thu, Cá Hồi, Cá Ngừ & Tôm Hùm làm Sushi!', e)}
              onMouseLeave={hideTip}
            >
              <ellipse cx="875" cy="455" rx="22" ry="8.5" fill="none" stroke="#ffffff" strokeWidth="2.2" className="et-ripple" style={{ pointerEvents: 'none' }} />
              <ellipse cx="875" cy="455" rx="16" ry="6" fill="none" stroke="#bae6fd" strokeWidth="1.8" className="et-ripple-delay" style={{ pointerEvents: 'none' }} />
              {/* Fishing line & bobbing red-white float */}
              <line x1="986" y1="418" x2="875" y2="453" stroke="#fffdf7" strokeWidth="1.8" style={{ pointerEvents: 'none' }} />
              <g transform="translate(875, 453)" style={{ pointerEvents: 'none' }}>
                <g className="et-bob-slow">
                  <circle cx="0" cy="0" r="6.5" fill="#ef4444" stroke={P.outline} strokeWidth="1.6" />
                  <path d="M-6.5 0 A6.5 6.5 0 0 0 6.5 0 Z" fill="#fffdf7" stroke={P.outline} strokeWidth="1.6" />
                </g>
              </g>
              {/* Jumping fish glint */}
              <g transform="translate(835, 435)" style={{ pointerEvents: 'none' }}>
                <g className="et-egg-arc">
                  <ellipse cx="0" cy="0" rx="7.5" ry="3.8" fill="#7dd3fc" stroke={P.outline} strokeWidth="1.2" />
                  <polygon points="-6.5,0 -11.5,-3.2 -11.5,3.2" fill="#38bdf8" stroke={P.outline} strokeWidth="1" />
                </g>
              </g>
              {/* Chibi angler standing on pier */}
              <g transform="translate(975, 395)">
                <g className="et-work-arm">
                  <IsoSpriteOrFallback spriteKey="worker_farmer" x={0} y={0} width={58} height={66} />
                </g>
              </g>
              {/* Bouncy call-to-action pill */}
              {!isVisitMode && (
                <g transform="translate(1005, 368)" style={{ pointerEvents: 'none' }}>
                  <g className="et-bubble-bounce">
                    <rect x="-52" y="-16" width="104" height="30" rx="15" fill="#fde047" stroke={P.outline} strokeWidth="2.6" />
                    <text x="0" y="4.5" textAnchor="middle" fontSize="12.5" fontWeight="900" fill={P.outline}>🎣 Câu cá!</text>
                  </g>
                </g>
              )}
            </g>
            {zonePlacedItems.map(renderPlacedDecoration)}
            {ESSAY_TOWN_BUILDINGS.filter(b => b.zoneId === 'zone_3').map(b => renderFactoryGroup(b, ZONE3_LANDMARKS[b.id]))}
            <Seagull path={AMBIENT_PATHS.seagullA} dur="18s" />
            <Seagull path={AMBIENT_PATHS.seagullB} dur="22s" />
          </>
        )}

        {/* ========== ZONE 4: LÀNG HOA ANH ĐÀO (COMING SOON) ========== */}
        {viewedZoneId === 'zone_4' && <FallingParticles kind="sakura" />}

        {/* Live Green/Red Placement Ghost Preview */}
        {placingItemId && placingPlacement && !isViewedZoneLocked && (
          <g style={{ pointerEvents: 'none' }}>
            <rect
              x={placingPlacement.x - 4}
              y={placingPlacement.y - 4}
              width={placingPlacement.w + 8}
              height={placingPlacement.h + 8}
              rx="14"
              fill={placingPlacement.ok ? '#22c55e' : '#ef4444'}
              opacity="0.26"
              stroke={placingPlacement.ok ? '#15803d' : '#b91c1c'}
              strokeWidth="3.5"
              strokeDasharray="10 6"
            />
            <FlipWrap flipped={placeFlipped} cx={placingPlacement.x + placingPlacement.w / 2}>
              <IsoSpriteOrFallback
                spriteKey={placingMeta?.sprite || placingItemId}
                x={placingPlacement.x}
                y={placingPlacement.y}
                width={placingPlacement.w}
                height={placingPlacement.h}
                opacity={placingPlacement.ok ? 0.85 : 0.45}
              />
            </FlipWrap>
          </g>
        )}

        <ActionBurst actionFx={actionFx} activeZoneId={viewedZoneId} />
      </svg>

      {/* Active Placement Mode Banner */}
      {placingItemId && placingPlacement && !isViewedZoneLocked && (
        <div
          className={`absolute top-[102px] left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-2xl border-2 text-xs font-extrabold shadow-[0_6px_18px_rgba(0,0,0,0.28)] ${
            placingPlacement.ok
              ? 'bg-[#dcfce7] border-[#15803d] text-[#14532d]'
              : 'bg-[#fee2e2] border-[#b91c1c] text-[#991b1b]'
          }`}
          onPointerDown={e => e.stopPropagation()}
        >
          <Hammer className="w-4 h-4" />
          <span>
            {placingPlacement.ok
              ? `Đặt ${placingMeta?.label}: Hợp lệ · Chạm bản đồ để xây`
              : placingPlacement.reason}
          </span>
          <button
            type="button"
            onClick={() => setPlaceFlipped(f => !f)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border text-[11px] ${
              placeFlipped ? 'bg-[#fde047] border-[#4e342e] text-[#4e342e]' : 'bg-white border-current'
            }`}
            title="Xoay trái / phải (phím R)"
          >
            <RotateCw className="w-3 h-3" /> Xoay
          </button>
          <button
            type="button"
            onClick={() => setSnapEnabled(s => !s)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-white border border-current text-[11px]"
          >
            <Grid3X3 className="w-3 h-3" /> Lưới: {snapEnabled ? 'BẬT' : 'TẮT'}
          </button>
          <button
            type="button"
            onClick={onCancelPlace}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-[#4e342e] text-[#4e342e] hover:bg-rose-50"
          >
            <X className="w-3.5 h-3.5" /> Hủy
          </button>
        </div>
      )}

      {/* Move Mode Banner */}
      {moveMode && !placingItemId && !isViewedZoneLocked && (
        <div
          className="absolute top-[102px] left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-[#bae6fd] border-2 border-[#0369a1] text-xs font-extrabold text-[#0c4a6e] shadow-[0_6px_18px_rgba(0,0,0,0.25)]"
          onPointerDown={e => e.stopPropagation()}
        >
          <Move className="w-4 h-4" />
          <span>Kéo thả sắp xếp (tự chặn chồng nhau &amp; lấn biên)</span>
          <button
            type="button"
            onClick={() => setPlaceFlipped(f => !f)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border text-[11px] ${
              placeFlipped ? 'bg-[#fde047] border-[#4e342e] text-[#4e342e]' : 'bg-white border-current'
            }`}
            title="Xoay trái / phải (phím R)"
          >
            <RotateCw className="w-3 h-3" /> Xoay
          </button>
          <button
            type="button"
            onClick={() => setSnapEnabled(s => !s)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-white border border-[#0369a1] text-[11px]"
          >
            <Grid3X3 className="w-3 h-3" /> Lưới: {snapEnabled ? 'BẬT' : 'TẮT'}
          </button>
          <button
            type="button"
            onClick={onToggleMoveMode}
            className="px-2.5 py-1 rounded-xl bg-white border border-[#0369a1]"
          >
            Xong
          </button>
        </div>
      )}

      {/* Inline Seed Picker Popover (100% English + Speed Fertilizer) */}
      {seedPickerPlot && !isVisitMode && !moveMode && !placingItemId && (
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-[330px] max-w-[92vw] rounded-2xl border-2 border-[#4e342e] bg-[#fff9ec] p-4 space-y-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.35)] text-[#4e342e]"
          style={{ backgroundColor: 'rgba(255, 249, 236, 0.98)' }}
          onPointerDown={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold flex items-center gap-1.5"><Sprout className="w-4 h-4 text-[#16a34a]" /> Choose Seeds to Plant</h3>
            <button type="button" onClick={() => setSeedPickerPlot(null)} className="p-1 rounded-lg hover:bg-[#fef0ca]"><X className="w-4 h-4" /></button>
          </div>
          {seedPickerPlot.seedId && Number(seedPickerPlot.readyAtMs || 0) > effectiveNow ? (
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#6d4c41]">
                Growing {ESSAY_TOWN_SEEDS[seedPickerPlot.seedId]?.label || 'crop'} - ready in <strong>{formatTimer(seedPickerPlot.readyAtMs, effectiveNow)}</strong>
              </p>
              {onFertilizePlot && (
                <button
                  type="button"
                  onClick={() => {
                    onFertilizePlot(seedPickerPlot.id);
                    setSeedPickerPlot(null);
                  }}
                  className="w-full py-2 rounded-xl bg-[#22c55e] hover:bg-[#16a34a] border-2 border-[#14532d] text-white text-xs font-extrabold"
                >
                  Use Speed Fertilizer ({Number(town?.consumables?.speed_fertilizer || 0) > 0 ? `${town.consumables.speed_fertilizer} in Barn` : '30 Coins'})
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
              {Object.values(ESSAY_TOWN_SEEDS).map(s => {
                const qty = Number(town?.seeds?.[s.id] || 0);
                const tutPlantMode = tutorialStepId === 'tut_plant';
                const isTutSeed = tutPlantMode && s.id === 'tomato';
                const isTutSeedBlocked = tutPlantMode && s.id !== 'tomato';
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={qty < 1 || isTutSeedBlocked}
                    onClick={() => {
                      onPlantPlot?.(seedPickerPlot.id, s.id);
                      setSeedPickerPlot(null);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border-2 text-xs font-bold ${
                      isTutSeed
                        ? 'border-[#ca8a04] bg-[#fef9c3] ring-4 ring-[#fde047] animate-pulse'
                        : 'border-[#4e342e]/25 bg-white hover:bg-[#dcfce7] disabled:opacity-40'
                    }`}
                  >
                    <span>{s.label} ({!town?.tutorialDone && s.id === 'tomato' ? '2s' : formatGrowDuration(s.growSeconds)}) {isTutSeed ? '· Plant now!' : ''}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#fef0ca] border border-[#4e342e]/30 tabular-nums">x{qty}</span>
                  </button>
                );
              })}
            </div>
          )}
          <button
            type="button"
            disabled={tutorialStepId === 'tut_plant'}
            onClick={() => { setSeedPickerPlot(null); onSelectShop?.('seeds'); }}
            className="w-full py-1.5 rounded-xl bg-[#fde047] disabled:opacity-40 border-2 border-[#4e342e] text-xs font-extrabold"
          >
            Buy More Seeds
          </button>
        </div>
      )}

      {/* Inline Factory Action & 3-Level Upgrade Popover */}
      {factoryMenu && !isVisitMode && !moveMode && !placingItemId && (() => {
        const b = factoryMenu;
        const job = factoryJobs[b.id];
        const facLv = Math.max(1, Math.min(3, Number(town?.factoryLevels?.[b.id] || 1)));
        const tier = ESSAY_TOWN_FACTORY_LEVELS[facLv] || ESSAY_TOWN_FACTORY_LEVELS[1];
        const nextTier = facLv < 3 ? ESSAY_TOWN_FACTORY_LEVELS[facLv + 1] : null;
        const inProd = ESSAY_TOWN_PRODUCTS[b.inputProductId];
        const outProd = ESSAY_TOWN_PRODUCTS[b.productId];
        const inputQty = Math.max(1, Number(b.inputQty || 1));
        const haveIn = Number(town?.inventory?.[b.inputProductId] || 0);
        const isCrafting = Boolean(job && Number(job.readyAtMs || 0) > effectiveNow);
        const estSeconds = !town?.tutorialDone ? 2 : Math.max(5, Math.round((b.craftSeconds || 40) * tier.speedMult));
        const matchingEssay = essays.find(e => e.id === b.essayId);
        const essayProg = matchingEssay?.progress || { scoredCount: 0, total: 8, avgScore: 0, delivered: false };
        const canUpgrade = nextTier
          ? (facLv === 1 ? essayProg.scoredCount >= 4 : (essayProg.delivered && essayProg.avgScore >= 7.0))
          : false;
        return (
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-[355px] max-w-[92vw] rounded-2xl border-2 border-[#4e342e] bg-[#fff9ec] p-4 space-y-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.35)] text-[#4e342e]"
            style={{ backgroundColor: 'rgba(255, 249, 236, 0.99)' }}
            onPointerDown={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold">{b.label} · Lv.{facLv}/3</h3>
                <p className="text-[11px] font-bold text-[#92400e]">
                  Output: x{tier.outputQty} · Speed: {Math.round((1 / tier.speedMult) * 100)}%
                </p>
              </div>
              <button type="button" onClick={() => setFactoryMenu(null)} className="p-1 rounded-lg hover:bg-[#fef0ca]"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-2.5 rounded-xl bg-[#fef3c7] border border-[#d97706]/40 text-xs font-semibold space-y-0.5">
              <p>Input needed: <strong>{inputQty}x {inProd?.label || b.inputProductId}</strong> (Barn: {haveIn})</p>
              <p>Produces: <strong>{tier.outputQty}x {outProd?.label || b.productId}</strong> · Time: {estSeconds}s</p>
            </div>
            {isCrafting ? (
              <div className="py-2 rounded-xl bg-[#e0f2fe] border border-[#0369a1] text-center text-xs font-extrabold text-[#0c4a6e]">
                Crafting... {formatTimer(job.readyAtMs, effectiveNow)} remaining
              </div>
            ) : (
              <button
                type="button"
                disabled={haveIn < inputQty}
                onClick={() => {
                  onStartFactoryCraft?.(b.id);
                  setFactoryMenu(null);
                }}
                className={`w-full py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-45 border-2 border-[#14532d] text-white text-xs font-extrabold ${
                  tutorialStepId === 'tut_craft_collect' && b.id === 'juice_factory' && haveIn >= inputQty
                    ? 'ring-4 ring-[#fde047] animate-pulse'
                    : ''
                }`}
              >
                {haveIn < inputQty
                  ? `Need ${inputQty} ${inProd?.label || 'items'} (short ${inputQty - haveIn})`
                  : `Craft with ${inputQty} ${inProd?.label} (${estSeconds}s)`}
              </button>
            )}

            {/* 3-Level Factory Upgrade Section (gated by Essay!) */}
            <div className="p-2.5 rounded-xl bg-white border-2 border-[#4e342e]/20 space-y-1.5 text-xs">
              <div className="flex items-center justify-between font-extrabold">
                <span>Upgrade Factory (Lv.{facLv}/3)</span>
                <span className="text-[#0369a1] tabular-nums">{essayProg.scoredCount}/{essayProg.total || 8} sentences</span>
              </div>
              {nextTier ? (
                <>
                  <p className="text-[11px] font-semibold text-[#5d4037]">
                    Reach <strong>Lv.{nextTier.level}</strong> (x{nextTier.outputQty} output, faster): {nextTier.reqDesc}
                  </p>
                  {canUpgrade ? (
                    <button
                      type="button"
                      onClick={() => {
                        onUpgradeFactory?.(b.id);
                        setFactoryMenu(null);
                      }}
                      className="w-full py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] border-2 border-[#14532d] text-white font-extrabold"
                    >
                      Upgrade to Lv.{nextTier.level} Now!
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={tutorialStepId === 'tut_craft_collect' && b.id === 'juice_factory'}
                      onClick={() => {
                        setFactoryMenu(null);
                        onSelectBuilding?.(b);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-[#fde047] hover:bg-yellow-300 disabled:opacity-40 border-2 border-[#4e342e] font-extrabold"
                    >
                      <BookOpen className="w-3.5 h-3.5" /> Write Linked Essay to Upgrade
                    </button>
                  )}
                </>
              ) : (
                <p className="text-[11px] font-extrabold text-[#166534]">Max level Lv.3 reached (x3 output)!</p>
              )}
            </div>
          </div>
        );
      })()}

      {/* Dark-Mist Strict Sequential Lock / Coming Soon Card */}
      {isViewedZoneLocked && (
        <div
          data-testid="essaytown-zone-locked-overlay"
          className="absolute inset-0 z-10 flex items-center justify-center p-4 pointer-events-none"
        >
          <div
            className="pointer-events-auto max-w-md w-full rounded-2xl border-[3px] border-[#4e342e] bg-[#fff9ec] p-5 text-center space-y-3 shadow-[0_12px_36px_rgba(20,12,8,0.45)] text-[#4e342e]"
            style={{ backgroundColor: 'rgba(255, 249, 236, 0.97)' }}
            onPointerDown={e => e.stopPropagation()}
          >
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fef3c7] border border-[#d97706] text-xs font-extrabold text-[#92400e]">
              {viewedZoneMeta.comingSoon ? <Sparkles className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{viewedZoneMeta.comingSoon ? 'Coming Soon · Mùa cập nhật tới' : 'Vùng đất chưa mở khóa'}</span>
            </div>
            <h2 className="text-lg font-extrabold">{viewedZoneMeta.name}</h2>
            <p className="text-xs font-semibold text-[#6d4c41]">{viewedZoneMeta.desc}</p>
            {!viewedZoneMeta.comingSoon && (
              <>
                <div className="p-2.5 rounded-xl bg-[#fef3c7] border border-[#d97706]/40 text-xs font-bold space-y-1 text-left">
                  {prevZoneMeta && (
                    <p className={prevZoneUnlocked ? 'text-[#166534]' : 'text-[#9a3412]'}>
                      {prevZoneUnlocked ? '✓' : '✗'} Đã mở {prevZoneMeta.shortName}
                    </p>
                  )}
                  {prevZoneMeta && prevZoneEssays.length > 0 && (
                    <p className={prevZoneEssaysOk ? 'text-[#166534]' : 'text-[#9a3412]'}>
                      {prevZoneEssaysOk ? '✓' : '✗'} Hoàn thành {prevZoneMeta.shortName}: {prevZoneDoneCount}/{prevZoneEssays.length} bài
                    </p>
                  )}
                  <p className={enoughCoinsForZone ? 'text-[#166534]' : 'text-[#9a3412]'}>
                    {enoughCoinsForZone ? '✓' : '✗'} Chi phí mở: {viewedZoneMeta.unlockCost} Xu (hiện có {town?.coins ?? 0} Xu)
                  </p>
                </div>
                {!isVisitMode && (
                  <button
                    type="button"
                    disabled={!canUnlockViewedZone}
                    onClick={() => onUnlockZone?.(viewedZoneMeta.id)}
                    className="w-full py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:bg-stone-400 disabled:border-stone-500 disabled:shadow-none border-2 border-[#14532d] text-white text-xs font-extrabold shadow-[0_3px_0_#14532d]"
                  >
                    {canUnlockViewedZone
                      ? `Mở khóa ngay (${viewedZoneMeta.unlockCost} Xu)`
                      : !prevZoneUnlocked
                        ? `Mở khóa ${prevZoneMeta?.shortName || 'vùng trước'} trước`
                        : !prevZoneEssaysOk
                          ? `Cần xong ${prevZoneEssays.length}/${prevZoneEssays.length} bài ${prevZoneMeta?.shortName}`
                          : `Chưa đủ ${viewedZoneMeta.unlockCost} Xu`}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Floating HTML Hover Tooltip */}
      {tooltip && (
        <div
          className="fixed z-50 pointer-events-none px-3 py-1.5 rounded-xl bg-[#4e342e]/95 border border-[#fde68a]/60 text-left shadow-lg"
          style={{
            left: Math.min((typeof window !== 'undefined' ? window.innerWidth - 260 : 800), tooltip.clientX + 14),
            top: Math.max(12, tooltip.clientY - 56)
          }}
        >
          <p className="text-xs font-extrabold text-[#fff8e7] leading-tight whitespace-nowrap">{tooltip.title}</p>
          <p className="text-[11px] font-semibold text-[#fde68a] leading-tight whitespace-nowrap">{tooltip.sub}</p>
        </div>
      )}

      {/* Fine-Tune Nudge & Store Toolbar when an item is selected in Edit Layout mode */}
      {moveMode && selectedEdit && !placingItemId && !isViewedZoneLocked && (
        <div
          className="absolute bottom-14 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-[#fff9ec] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
          style={{ backgroundColor: 'rgba(255, 249, 236, 0.98)' }}
          onPointerDown={e => e.stopPropagation()}
        >
          <span className="px-2 py-0.5 rounded-lg bg-[#fef0ca] border border-[#4e342e]/30">{selectedEdit.label}</span>
          <button type="button" onClick={() => nudgeSelectedEdit(-8, 0)} className="p-1.5 rounded-lg bg-white hover:bg-[#e0f2fe] border border-[#4e342e]/40" title="Dịch trái 8px">
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => nudgeSelectedEdit(0, -8)} className="p-1.5 rounded-lg bg-white hover:bg-[#e0f2fe] border border-[#4e342e]/40" title="Dịch lên 8px">
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => nudgeSelectedEdit(0, 8)} className="p-1.5 rounded-lg bg-white hover:bg-[#e0f2fe] border border-[#4e342e]/40" title="Dịch xuống 8px">
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => nudgeSelectedEdit(8, 0)} className="p-1.5 rounded-lg bg-white hover:bg-[#e0f2fe] border border-[#4e342e]/40" title="Dịch phải 8px">
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRotateLayout?.(selectedEdit.kind, selectedEdit.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#fef08a] hover:bg-yellow-300 border border-[#4e342e]"
            title="Xoay ngang trái / phải (phím R)"
          >
            <RotateCw className="w-3.5 h-3.5" /> Xoay
          </button>
          {(selectedEdit.kind === 'plot' || selectedEdit.kind === 'placed') && (
            <button
              type="button"
              onClick={() => {
                onStoreLayout?.(selectedEdit.kind, selectedEdit.id);
                setSelectedEdit(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ffe4e6] hover:bg-rose-200 border border-[#be123c] text-[#9f1239]"
              title="Thu hồi về Túi Xây để đặt lại sau"
            >
              <Package className="w-3.5 h-3.5" /> Cất vào Túi
            </button>
          )}
        </div>
      )}

      {/* Camera & Move Controls (bottom-left) */}
      <div className="absolute bottom-3 left-3 flex items-center gap-1.5 z-20" onPointerDown={e => e.stopPropagation()}>
        <button type="button" onClick={() => zoomBy(0.14)} className="p-2 rounded-xl bg-[#fff9ec]/95 border-2 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca] shadow-[0_2px_0_#4e342e]" title="Phóng to">
          <ZoomIn className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => zoomBy(-0.14)} className="p-2 rounded-xl bg-[#fff9ec]/95 border-2 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca] shadow-[0_2px_0_#4e342e]" title="Thu nhỏ">
          <ZoomOut className="w-4 h-4" />
        </button>
        <button type="button" onClick={resetCamera} className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#fff9ec]/95 border-2 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca] text-xs font-extrabold shadow-[0_2px_0_#4e342e]" title="Đưa về trung tâm">
          <LocateFixed className="w-3.5 h-3.5" /> Căn giữa
        </button>
        {!isVisitMode && !isViewedZoneLocked && viewedZoneId === 'zone_3' && (
          <button
            type="button"
            onClick={() => onOpenFishing?.()}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#fde047] hover:bg-yellow-300 border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]"
            title="Mở mini game Câu Cá Cầu Cảng"
          >
            🎣 Câu Cá
          </button>
        )}
        {!isVisitMode && !isViewedZoneLocked && (
          <button
            type="button"
            onClick={onToggleMoveMode}
            className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border-2 text-xs font-extrabold shadow-[0_2px_0_#4e342e] ${
              moveMode
                ? 'bg-[#bae6fd] border-[#0369a1] text-[#0c4a6e]'
                : 'bg-[#fff9ec]/95 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca]'
            }`}
            title="Bật chế độ kéo thả sắp xếp bản đồ"
          >
            <Move className="w-3.5 h-3.5" /> {moveMode ? 'Đang sửa' : 'Sửa bố cục'}
          </button>
        )}
      </div>
    </div>
  );
}
