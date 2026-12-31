import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Hammer, LocateFixed, Lock, Move, Sparkles, Sprout, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  ESSAY_TOWN_BUILDINGS,
  ESSAY_TOWN_DECORATIONS,
  ESSAY_TOWN_DEFAULT_PLOTS,
  ESSAY_TOWN_PLOT_ITEM,
  ESSAY_TOWN_PRODUCTS,
  ESSAY_TOWN_RESIDENTS,
  ESSAY_TOWN_SEEDS,
  ESSAY_TOWN_WARDROBE,
  ESSAY_TOWN_ZONES
} from '../../constants/essayTownData';
import { ESSAY_TOWN_PALETTE as P, ESSAY_TOWN_SPRITES, IsoSpriteOrFallback } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v2 PER-ZONE FULL-SCREEN WATERCOLOR MAP
// - Strict sequential zone unlock preview overlay
// - Fixed pond duck horizontal facing + calm gliding butterflies
// - Enriched Zone 2 (Autumn Valley) & Zone 3 (Harbor) scenery
// - Interactive Crop Plots (plant/grow/harvest) & Factory Craft timers (manual click, 0 passive Xu)
// - Buy-to-Bag Placement Ghost & Drag-and-Drop Move mode
// Exact pixel-matched cover camera (ZERO green void borders).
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
  if (seedId === 'wheat') return 'plot_wheat_ready';
  if (seedId === 'potato') return 'plot_potato_ready';
  if (seedId === 'sugarcane') return 'plot_wheat_ready';
  if (seedId === 'cotton') return 'plot_potato_ready';
  return 'plot_tomato_ready';
}

// Exported cute Animal Crossing Chibi Avatar SVG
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

// Per-zone calibrated placements matching each dedicated 1800x1050 backdrop
const ZONE1_FACTORIES = {
  juice_factory: { x: 452, y: 248, w: 192, h: 191, sprite: 'factory_juice', worker: 'worker_farmer', wx: 150, wy: 120 },
  can_factory: { x: 660, y: 288, w: 190, h: 186, sprite: 'factory_can', worker: 'worker_engineer', wx: 146, wy: 118 },
  bakery_factory: { x: 422, y: 432, w: 185, h: 186, sprite: 'factory_bakery', worker: 'worker_chef', wx: 142, wy: 118 },
  dairy_factory: { x: 1190, y: 268, w: 185, h: 184, sprite: 'factory_dairy', worker: 'worker_basket', wx: 144, wy: 116 },
  fries_factory: { x: 652, y: 638, w: 184, h: 174, sprite: 'factory_fries', worker: 'worker_chef', wx: 142, wy: 112 },
  candy_factory: { x: 1228, y: 695, w: 178, h: 168, sprite: 'factory_candy', worker: 'worker_basket', wx: 138, wy: 108 },
  tailor_factory: { x: 1408, y: 472, w: 176, h: 171, sprite: 'factory_tailor', worker: 'worker_engineer', wx: 136, wy: 110 }
};

const ZONE2_LANDMARKS = {
  zone2_tea_house: { x: 350, y: 315, w: 295, h: 276, sprite: 'zone2_tea_house', worker: 'worker_basket', wx: 238, wy: 172 },
  zone2_jam_house: { x: 1055, y: 365, w: 295, h: 275, sprite: 'zone2_jam_house', worker: 'worker_chef', wx: 236, wy: 172 }
};

const ZONE3_LANDMARKS = {
  zone3_cargo_ship: { x: 490, y: 155, w: 320, h: 335, sprite: 'zone3_cargo_ship', worker: 'worker_engineer', wx: 256, wy: 210, isBoat: true },
  zone3_harbor_market: { x: 1090, y: 475, w: 296, h: 290, sprite: 'zone3_harbor_market', worker: 'worker_basket', wx: 234, wy: 184 }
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
  butterflyA: 'M 250 520 Q 430 390 640 460 Q 470 590 250 520',
  butterflyB: 'M 980 510 Q 1190 410 1370 520 Q 1190 640 980 510',
  butterflyC: 'M 620 790 Q 820 690 1000 810 Q 800 905 620 790',
  seagullA: 'M -80 180 Q 420 90 960 210 T 1880 140',
  seagullB: 'M 1880 260 Q 1300 160 760 250 T -80 190'
};

function StatusBubble({ cx, cy, variant }) {
  if (variant === 'ready') {
    return (
      <g transform={`translate(${cx}, ${cy})`} className="et-bubble-bounce" style={{ pointerEvents: 'none' }}>
        <circle cx="0" cy="0" r="16" fill="#fde047" stroke={P.outline} strokeWidth="2.6" />
        <text x="0" y="6" textAnchor="middle" fontSize="16" fontWeight="900" fill={P.outline}>!</text>
      </g>
    );
  }
  if (variant === 'collect') {
    return (
      <g transform={`translate(${cx}, ${cy - 8})`} className="et-bubble-bounce" style={{ pointerEvents: 'none' }}>
        <rect x="-46" y="-15" width="92" height="28" rx="14" fill="#fde047" stroke={P.outline} strokeWidth="2.6" />
        <text x="0" y="4" textAnchor="middle" fontSize="11.5" fontWeight="900" fill={P.outline}>Thu hoạch!</text>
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
      <g transform={`translate(${cx}, ${cy})`} className="et-bubble-bounce" style={{ pointerEvents: 'none' }}>
        <circle cx="0" cy="0" r="19" fill="#4ade80" stroke={P.outline} strokeWidth="2.8" />
        <path d="M-6 2 L-1 7 L7 -5" fill="none" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
  }
  return (
    <g transform={`translate(${cx}, ${cy})`} style={{ pointerEvents: 'none' }}>
      <circle cx="0" cy="0" r="13.5" fill="#fff8e7" stroke={P.outline} strokeWidth="2.2" opacity="0.95" />
      <rect x="-5" y="-1" width="10" height="7" rx="1.8" fill="#a47148" stroke={P.outline} strokeWidth="1.5" />
      <path d="M-3 -1 V-4 A3 3 0 0 1 3 -4 V-1" fill="none" stroke={P.outline} strokeWidth="1.7" />
    </g>
  );
}

function TimerPill({ cx, cy, label, color = '#1e293b' }) {
  return (
    <g transform={`translate(${cx}, ${cy})`} style={{ pointerEvents: 'none' }}>
      <rect x="-36" y="-11" width="72" height="22" rx="11" fill={color} stroke="#fff8e7" strokeWidth="1.8" />
      <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fef08a">{label}</text>
    </g>
  );
}

// Clean cleared construction/pasture plot with wooden fence posts & corner sign
function EmptyFencedLot({ x, y, w, h, level = null, highlight = false, kind = 'factory' }) {
  const cx = x + w / 2;
  const cy = y + h * 0.62;
  const rx = w * 0.41;
  const ry = Math.min(48, h * 0.25);
  const top = { x: cx, y: cy - ry };
  const right = { x: cx + rx, y: cy };
  const bottom = { x: cx, y: cy + ry };
  const left = { x: cx - rx, y: cy };
  const postH = 15;
  const gateL = { x: cx - rx * 0.24, y: cy + ry * 0.76 };
  const gateR = { x: cx + rx * 0.24, y: cy + ry * 0.76 };
  const posts = [
    top,
    { x: (top.x + right.x) / 2, y: (top.y + right.y) / 2 },
    right,
    { x: (right.x + bottom.x) / 2, y: (right.y + bottom.y) / 2 },
    gateR,
    gateL,
    { x: (left.x + bottom.x) / 2, y: (left.y + bottom.y) / 2 },
    left,
    { x: (top.x + left.x) / 2, y: (top.y + left.y) / 2 }
  ];
  const signText = kind === 'pasture' ? '+' : (level ? `Lv.${level}` : '+');
  const patchFill = highlight
    ? 'rgba(250, 224, 130, 0.56)'
    : kind === 'pasture'
      ? 'rgba(196, 214, 146, 0.45)'
      : 'rgba(222, 206, 152, 0.56)';
  return (
    <g>
      <polygon
        points={`${top.x},${top.y} ${right.x},${right.y} ${bottom.x},${bottom.y} ${left.x},${left.y}`}
        fill={patchFill}
        stroke={highlight ? '#d97706' : '#8d6e63'}
        strokeWidth={highlight ? 2.6 : 1.8}
        strokeDasharray="6 5"
      />
      {/* Back wooden rails */}
      <path
        d={`M${left.x},${left.y - 5} L${top.x},${top.y - 5} L${right.x},${right.y - 5} M${left.x},${left.y - 10} L${top.x},${top.y - 10} L${right.x},${right.y - 10}`}
        fill="none"
        stroke={P.fenceWood}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={`M${left.x},${left.y - 10} L${top.x},${top.y - 10} L${right.x},${right.y - 10}`}
        fill="none"
        stroke={P.outline}
        strokeWidth="1"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.55"
      />
      {/* Front side rails with open gate gap */}
      <path
        d={`M${left.x},${left.y - 5} L${gateL.x},${gateL.y - 5} M${left.x},${left.y - 10} L${gateL.x},${gateL.y - 10} M${gateR.x},${gateR.y - 5} L${right.x},${right.y - 5} M${gateR.x},${gateR.y - 10} L${right.x},${right.y - 10}`}
        fill="none"
        stroke={P.fenceWood}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Wooden fence posts */}
      {posts.map((pt, i) => (
        <g key={i}>
          <rect x={pt.x - 2.6} y={pt.y - postH} width="5.2" height={postH + 2} rx="1.4" fill="#c89460" stroke={P.outline} strokeWidth="1.2" />
          <line x1={pt.x - 2} y1={pt.y - postH + 2} x2={pt.x + 2} y2={pt.y - postH + 2} stroke="#f3d5a5" strokeWidth="1.1" />
        </g>
      ))}
      {/* Corner wooden lot signpost */}
      <g transform={`translate(${gateR.x + 14}, ${gateR.y - 12})`} style={{ pointerEvents: 'none' }}>
        <rect x="-2" y="0" width="4" height="14" rx="1" fill="#8d6e63" stroke={P.outline} strokeWidth="1.1" />
        <rect x="-18" y="-14" width="36" height="17" rx="4" fill={highlight ? '#fef08a' : '#fff3d8'} stroke={P.outline} strokeWidth="1.5" />
        <text x="0" y="-2" textAnchor="middle" fontSize="9.5" fontWeight="900" fill={P.outline}>{signText}</text>
      </g>
    </g>
  );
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

function CropWateringActionFx({ x, y }) {
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <ellipse cx="22" cy="54" rx="17" ry="5.5" fill={P.shadow} />
      <g className="et-gather-lean">
        <IsoSpriteOrFallback spriteKey="worker_farmer" x={0} y={0} width={50} height={58} />
        <g transform="translate(38, 28)" className="et-water-tilt">
          <rect x="-6" y="-4" width="12" height="10" rx="2.5" fill="#38bdf8" stroke={P.outline} strokeWidth="1.6" />
          <path d="M-3 -4 Q0 -11 5 -4" fill="none" stroke={P.outline} strokeWidth="1.5" />
          <line x1="6" y1="0" x2="14" y2="4" stroke={P.outline} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      </g>
      <circle cx="52" cy="40" r="2.8" fill="#38bdf8" className="et-drop-1" />
      <circle cx="57" cy="42" r="2.5" fill="#7dd3fc" className="et-drop-2" />
      <circle cx="54" cy="39" r="2.4" fill="#0ea5e9" className="et-drop-3" />
      <g transform="translate(56, 54)" className="et-sprout-pop">
        <path d="M0 0 Q-5 -6 -8 -2 Q-4 2 0 0 M0 0 Q5 -6 8 -2 Q4 2 0 0" fill="#4ade80" stroke={P.outline} strokeWidth="1.2" />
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
      <g transform="translate(-8, 36)" className="et-egg-arc">
        <ellipse cx="0" cy="0" rx="5.5" ry="7" fill="#fffdf7" stroke={P.outline} strokeWidth="1.6" />
        <ellipse cx="-1.8" cy="-2" rx="1.6" ry="2.4" fill="#fde68a" opacity="0.6" />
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

function Butterfly({ path, dur, color }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      <animateMotion dur={dur} repeatCount="indefinite" path={path} />
      <g className="et-butterfly-wing">
        <ellipse cx="-4.2" cy="-2.2" rx="4.6" ry="3.4" fill={color} stroke={P.outline} strokeWidth="1.1" transform="rotate(-24, -4.2, -2.2)" />
        <ellipse cx="4.2" cy="-2.2" rx="4.6" ry="3.4" fill={color} stroke={P.outline} strokeWidth="1.1" transform="rotate(24, 4.2, -2.2)" />
        <ellipse cx="-3.1" cy="2.6" rx="2.9" ry="2.2" fill={color} stroke={P.outline} strokeWidth="0.9" />
        <ellipse cx="3.1" cy="2.6" rx="2.9" ry="2.2" fill={color} stroke={P.outline} strokeWidth="0.9" />
        <line x1="0" y1="-4.5" x2="0" y2="4.5" stroke={P.outline} strokeWidth="1.3" strokeLinecap="round" />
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
    if (actionFx.type === 'plant' && activeZoneId === 'zone_1') { cx = 262; cy = 548; }
    else if (actionFx.type === 'deliver' && activeZoneId === 'zone_1') { cx = 1020; cy = 838; }
    else {
      const lay = ZONE1_FACTORIES[actionFx.buildingId] || ZONE2_LANDMARKS[actionFx.buildingId] || ZONE3_LANDMARKS[actionFx.buildingId];
      if (lay) { cx = lay.x + lay.w / 2; cy = lay.y - 12; }
      else { cx = 900; cy = 480; }
    }
  }
  return (
    <g transform={`translate(${cx}, ${cy})`} className="et-burst-rise" style={{ pointerEvents: 'none' }}>
      <rect x="-86" y="-20" width="172" height="32" rx="16" fill="#fef08a" stroke={P.outline} strokeWidth="2.6" />
      <text x="0" y="1" textAnchor="middle" fontSize="13" fontWeight="900" fill={P.outline}>
        {actionFx.label}
      </text>
    </g>
  );
}

export default function EssayTownIsoMap({
  actionFx = null,
  activeEssayId = '',
  canDeliverActive = false,
  dockOpen = false,
  essays = [],
  isVisitMode = false,
  moveMode = false,
  nowMs = 0,
  onCancelPlace = null,
  onCollectFactory = null,
  onHarvestPlot = null,
  onMoveLayout = null,
  onPlaceItem = null,
  onPlantPlot = null,
  onSelectBuilding = null,
  onSelectResident = null,
  onSelectShop = null,
  onSelectTruck = null,
  onStartFactoryCraft = null,
  onToggleMoveMode = null,
  onUnlockZone = null,
  placingItemId = null,
  town = null,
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
  const [movingTarget, setMovingTarget] = useState(null); // { kind, id, w, h, x, y }
  const movingTargetRef = useRef(null);
  const [ghostWorldPos, setGhostWorldPos] = useState({ x: 900, y: 520 });
  const [tooltip, setTooltip] = useState(null);
  const [seedPickerPlot, setSeedPickerPlot] = useState(null); // plot object
  const [factoryMenu, setFactoryMenu] = useState(null); // building object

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
      x: Math.max(100, Math.min(1700, Math.round(rx * WORLD_W))),
      y: Math.max(110, Math.min(940, Math.round(ry * WORLD_H)))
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
    }, 0);
    return () => clearTimeout(timer);
  }, [dockOpen, viewedZoneId, vpSize.vw, vpSize.vh]);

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

  // Sequential prerequisite check for locked zone overlay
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
    return ESSAY_TOWN_DECORATIONS.find(d => d.id === itemId) || { id: itemId, label: itemId, w: 100, h: 100 };
  };

  const placingMeta = placingItemId ? getPlacedMeta(placingItemId) : null;

  const startMovingEntity = (e, kind, id, w, h, curX, curY) => {
    if (!moveMode || isVisitMode || isViewedZoneLocked) return false;
    e.stopPropagation();
    const t = { kind, id, w, h, x: curX, y: curY };
    movingTargetRef.current = t;
    setMovingTarget(t);
    return true;
  };

  const handlePointerDown = (e) => {
    if (placingItemId && !isVisitMode && !isViewedZoneLocked) {
      const world = clientToWorld(e.clientX, e.clientY);
      const w = placingMeta?.w || 120;
      const h = placingMeta?.h || 100;
      onPlaceItem?.(placingItemId, viewedZoneId, Math.round(world.x - w / 2), Math.round(world.y - h / 2));
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    setDragging(true);
    dragStartRef.current = { px: e.clientX, py: e.clientY, cx: cam.x, cy: cam.y, moved: false };
  };

  const handlePointerMove = (e) => {
    if (placingItemId) {
      const world = clientToWorld(e.clientX, e.clientY);
      setGhostWorldPos(world);
      return;
    }
    if (movingTargetRef.current) {
      const world = clientToWorld(e.clientX, e.clientY);
      const next = {
        ...movingTargetRef.current,
        x: Math.max(80, Math.min(1720, Math.round(world.x - movingTargetRef.current.w / 2))),
        y: Math.max(80, Math.min(970, Math.round(world.y - movingTargetRef.current.h / 2)))
      };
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
      onMoveLayout?.(done.kind, done.id, done.x, done.y);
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
    const isBuilding = Number(plot.readyBuildAtMs || 0) > effectiveNow;
    if (isBuilding) return;
    if (plot.seedId) {
      if (Number(plot.readyAtMs || 0) <= effectiveNow) {
        onHarvestPlot?.(plot.id, plot.x + 74, plot.y - 6);
      }
      return;
    }
    setFactoryMenu(null);
    setSeedPickerPlot(plot);
  };

  const handleFactoryClick = (b) => {
    if (isVisitMode) return;
    const isBuilt = unlockedFactories.has(b.id);
    if (!isBuilt) {
      onSelectBuilding?.(b);
      return;
    }
    const job = factoryJobs[b.id];
    if (job) {
      if (Number(job.readyAtMs || 0) <= effectiveNow) {
        const lay = ZONE1_FACTORIES[b.id] || ZONE2_LANDMARKS[b.id] || ZONE3_LANDMARKS[b.id];
        onCollectFactory?.(b.id, lay ? lay.x + lay.w / 2 : 900, lay ? lay.y - 12 : 480);
      } else {
        setSeedPickerPlot(null);
        setFactoryMenu(b);
      }
      return;
    }
    setSeedPickerPlot(null);
    setFactoryMenu(b);
  };

  const renderFactoryGroup = (b, baseLay) => {
    if (!baseLay) return null;
    const pos = getItemPos(b.id, baseLay.x, baseLay.y);
    const lay = { ...baseLay, x: pos.x, y: pos.y };
    const isBuilt = unlockedFactories.has(b.id);
    const matchingEssay = essays.find(e => e.id === b.essayId);
    const isActiveTarget = b.essayId === activeEssayId;
    const isTutorialSpotlight = tutorialTarget === b.id;
    const job = factoryJobs[b.id];
    const isCrafting = Boolean(job && Number(job.readyAtMs || 0) > effectiveNow);
    const isReadyToCollect = Boolean(job && Number(job.readyAtMs || 0) <= effectiveNow);
    const badge = isReadyToCollect ? 'collect' : isBuilt ? 'done' : (isActiveTarget || matchingEssay?.unlocked || isTutorialSpotlight ? 'ready' : 'locked');
    return (
      <g
        key={b.id}
        className={moveMode ? 'cursor-move' : 'cursor-pointer'}
        onPointerDown={e => startMovingEntity(e, 'building', b.id, lay.w, lay.h, lay.x, lay.y)}
        onClick={handleSpriteClick(() => handleFactoryClick(b))}
        onMouseEnter={e => showTip(
          b.label,
          isReadyToCollect
            ? 'Thành phẩm đã xong! Bấm để thu hoạch'
            : isCrafting
              ? `Đang chế biến (${formatTimer(job.readyAtMs, effectiveNow)})`
              : isBuilt
                ? `Lv.${b.level} · Bấm để chế biến hoặc xem bài luận`
                : `Lv.${b.level} · ${matchingEssay?.shortTitle || 'Khóa'} (bấm mở bài)`,
          e
        )}
        onMouseLeave={hideTip}
      >
        {(isActiveTarget || isTutorialSpotlight || moveMode) && !isVisitMode && (
          <ellipse
            cx={lay.x + lay.w / 2}
            cy={lay.y + lay.h * 0.72}
            rx={lay.w * (isTutorialSpotlight ? 0.56 : 0.5)}
            ry={lay.h * (isTutorialSpotlight ? 0.3 : 0.25)}
            fill={moveMode ? '#38bdf8' : '#fde047'}
            opacity={moveMode ? 0.26 : (isTutorialSpotlight ? 0.48 : 0.32)}
            stroke={moveMode ? '#0284c7' : (isTutorialSpotlight ? '#f59e0b' : '#d97706')}
            strokeWidth="4"
            strokeDasharray={moveMode ? '8 6' : undefined}
            className={isTutorialSpotlight ? 'et-pulse-ring' : ''}
          />
        )}
        <g className={isBuilt ? (lay.isBoat ? 'et-boat-bob' : 'et-factory-work') : ''}>
          {isBuilt ? (
            <IsoSpriteOrFallback
              spriteKey={lay.sprite}
              x={lay.x}
              y={lay.y}
              width={lay.w}
              height={lay.h}
            />
          ) : (
            <EmptyFencedLot
              x={lay.x}
              y={lay.y}
              w={lay.w}
              h={lay.h}
              level={b.level}
              highlight={isActiveTarget || isTutorialSpotlight}
              kind="factory"
            />
          )}
        </g>
        {isBuilt && (
          <g style={{ pointerEvents: 'none' }}>
            {!lay.isBoat && (
              <>
                <circle cx={lay.x + lay.w * 0.52} cy={lay.y + 18} r="7.5" fill="#ffffff" className="et-smoke-1" />
                <circle cx={lay.x + lay.w * 0.48} cy={lay.y + 14} r="6.5" fill="#fffdf7" className="et-smoke-2" />
                <circle cx={lay.x + lay.w * 0.55} cy={lay.y + 16} r="7" fill="#ffffff" className="et-smoke-3" />
                <FactoryCogwheel cx={lay.x + 28} cy={lay.y + lay.h - 26} />
              </>
            )}
            <g transform={`translate(${lay.x + lay.wx}, ${lay.y + lay.wy})`} className="et-work-arm">
              <IsoSpriteOrFallback spriteKey={lay.worker} x={0} y={0} width={52} height={58} />
            </g>
          </g>
        )}
        {isCrafting && <TimerPill cx={lay.x + lay.w / 2} cy={lay.y + 20} label={`⏱ ${formatTimer(job.readyAtMs, effectiveNow)}`} color="#0f172a" />}
        {isTutorialSpotlight && (
          <g transform={`translate(${lay.x + lay.w / 2}, ${lay.y - 42})`} className="et-bubble-bounce" style={{ pointerEvents: 'none' }}>
            <rect x="-66" y="-18" width="132" height="28" rx="14" fill="#fde047" stroke={P.outline} strokeWidth="2.6" />
            <text x="0" y="1" textAnchor="middle" fontSize="12" fontWeight="900" fill={P.outline}>Bấm vào đây!</text>
          </g>
        )}
        <StatusBubble cx={lay.x + lay.w / 2} cy={lay.y - 6} variant={badge} />
      </g>
    );
  };

  const renderInteractivePlot = (plot) => {
    const isMovingThis = movingTarget && movingTarget.kind === 'plot' && movingTarget.id === plot.id;
    const px = isMovingThis ? movingTarget.x : plot.x;
    const py = isMovingThis ? movingTarget.y : plot.y;
    const isBuilding = Number(plot.readyBuildAtMs || 0) > effectiveNow;
    const isGrowing = Boolean(plot.seedId && Number(plot.readyAtMs || 0) > effectiveNow);
    const isReady = Boolean(plot.seedId && Number(plot.readyAtMs || 0) <= effectiveNow);
    const sprite = isBuilding || !plot.seedId
      ? 'plot_weeds'
      : isReady
        ? getReadyPlotSprite(plot.seedId)
        : 'plot_tomato_growing';
    const seedMeta = plot.seedId ? ESSAY_TOWN_SEEDS[plot.seedId] : null;
    const tipTitle = isBuilding
      ? 'Thửa ruộng đang xây'
      : isReady
        ? `${seedMeta?.label || 'Cây trồng'} đã chín!`
        : isGrowing
          ? `Đang trồng ${seedMeta?.label || 'cây'}`
          : 'Ô đất trống';
    const tipSub = isBuilding
      ? `Hoàn thiện sau ${formatTimer(plot.readyBuildAtMs, effectiveNow)}`
      : isReady
        ? 'Bấm để thu hoạch (+2 nông sản, 0 Xu tự động)'
        : isGrowing
          ? `Còn ${formatTimer(plot.readyAtMs, effectiveNow)} nữa chín`
          : (isVisitMode ? 'Chưa gieo hạt' : 'Bấm để chọn hạt giống gieo');

    return (
      <g
        key={plot.id}
        className={moveMode ? 'cursor-move' : 'cursor-pointer'}
        onPointerDown={e => startMovingEntity(e, 'plot', plot.id, 148, 104, px, py)}
        onClick={handleSpriteClick(() => handlePlotClick(plot))}
        onMouseEnter={e => showTip(tipTitle, tipSub, e)}
        onMouseLeave={hideTip}
      >
        {moveMode && (
          <rect x={px - 4} y={py - 4} width="156" height="112" rx="16" fill="#38bdf8" opacity="0.22" stroke="#0284c7" strokeWidth="3" strokeDasharray="8 6" />
        )}
        <IsoSpriteOrFallback spriteKey={sprite} x={px} y={py} width={148} height={104} opacity={isBuilding ? 0.65 : 1} />
        {isBuilding && <TimerPill cx={px + 74} cy={py + 12} label={`🔨 ${formatTimer(plot.readyBuildAtMs, effectiveNow)}`} color="#7c2d12" />}
        {isGrowing && <TimerPill cx={px + 74} cy={py + 12} label={`⏱ ${formatTimer(plot.readyAtMs, effectiveNow)}`} color="#166534" />}
        {isReady && <StatusBubble cx={px + 74} cy={py + 4} variant="collect" />}
        {!isBuilding && !plot.seedId && !isVisitMode && (
          <g transform={`translate(${px + 74}, ${py + 52})`} style={{ pointerEvents: 'none' }}>
            <circle cx="0" cy="0" r="14" fill="#fff9ec" stroke={P.outline} strokeWidth="2.2" opacity="0.9" />
            <text x="0" y="5" textAnchor="middle" fontSize="16" fontWeight="900" fill="#15803d">+</text>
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
        onPointerDown={e => startMovingEntity(e, 'placed', it.uid, w, h, px, py)}
        onMouseEnter={e => showTip(meta.label, isBuilding ? `Đang xây (${formatTimer(it.readyBuildAtMs, effectiveNow)})` : 'Vật phẩm trang trí tự đặt', e)}
        onMouseLeave={hideTip}
      >
        {moveMode && (
          <rect x={px - 4} y={py - 4} width={w + 8} height={h + 8} rx="14" fill="#38bdf8" opacity="0.22" stroke="#0284c7" strokeWidth="3" strokeDasharray="8 6" />
        )}
        <IsoSpriteOrFallback spriteKey={it.itemId} x={px} y={py} width={w} height={h} opacity={isBuilding ? 0.6 : 1} />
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
        @keyframes etButterflyWing { 0%, 100% { transform: scaleX(1); } 50% { transform: scaleX(0.58); } }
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
        .et-bob-slow { animation: etBob 2.6s ease-in-out infinite; }
        .et-boat-bob { animation: etBoatBob 3.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center bottom; }
        .et-bubble-bounce { animation: etBubble 1.7s ease-in-out infinite; }
        .et-smoke-1 { animation: etSmoke1 2.6s ease-out infinite; }
        .et-smoke-2 { animation: etSmoke2 2.6s ease-out 0.9s infinite; }
        .et-smoke-3 { animation: etSmoke1 2.6s ease-out 1.7s infinite; }
        .et-spin-slow { animation: etSpin 5.5s linear infinite; transform-origin: 0 0; }
        .et-ripple { animation: etRipple 3.2s ease-out infinite; transform-origin: center; }
        .et-ripple-delay { animation: etRipple 3.2s ease-out 1.6s infinite; transform-origin: center; }
        .et-butterfly-wing { animation: etButterflyWing 0.55s ease-in-out infinite; transform-origin: center; }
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

            {/* Interactive Zone 1 Plots */}
            {zonePlots.map(renderInteractivePlot)}

            {/* Ambient farmer watering only when a plot is planted or a factory exists */}
            {(zonePlots.some(p => Boolean(p.seedId)) || unlockedFactories.size > 0) && (
              <CropWateringActionFx x={288} y={608} />
            )}

            {/* Pastures: empty wooden fence until player buys animals */}
            {PASTURE_LAYOUT.map(pt => {
              const count = Number(livestock[pt.id] || 0);
              const pos = getItemPos(`pasture_${pt.id}`, pt.x, pt.y);
              return (
                <g
                  key={pt.id}
                  className={moveMode ? 'cursor-move' : 'cursor-pointer'}
                  onPointerDown={e => startMovingEntity(e, 'pasture', `pasture_${pt.id}`, pt.w, pt.h, pos.x, pos.y)}
                  onClick={handleSpriteClick(() => !isVisitMode && onSelectShop?.('seeds'))}
                  onMouseEnter={e => showTip(pt.label, count > 0 ? (isVisitMode ? `Số lượng: ${count}` : `Hiện nuôi: ${count} con (bấm mua thêm)`) : 'Bãi trống (bấm mua vật nuôi)', e)}
                  onMouseLeave={hideTip}
                >
                  {count > 0 ? (
                    <IsoSpriteOrFallback spriteKey={pt.sprite} x={pos.x} y={pos.y} width={pt.w} height={pt.h} />
                  ) : (
                    <EmptyFencedLot x={pos.x} y={pos.y} w={pt.w} h={pt.h} kind="pasture" />
                  )}
                </g>
              );
            })}

            {Number(livestock.chicken || 0) > 0 && <EggCollectActionFx x={1068} y={120} />}
            {Number(livestock.cow || 0) > 0 && <MilkCollectActionFx x={1224} y={158} />}
            {Number(livestock.sheep || 0) > 0 && <WoolCollectActionFx x={1118} y={266} />}

            {/* User-placed decorations in Zone 1 */}
            {zonePlacedItems.map(renderPlacedDecoration)}

            {/* 7 Zone 1 Factories */}
            {ESSAY_TOWN_BUILDINGS.filter(b => (b.zoneId || 'zone_1') === 'zone_1').map(b => renderFactoryGroup(b, ZONE1_FACTORIES[b.id]))}

            {/* 5 Animal Crossing Residents */}
            {ESSAY_TOWN_RESIDENTS.map(r => {
              const baseLay = RESIDENT_LAYOUT[r.id];
              if (!baseLay) return null;
              const pos = getItemPos(r.id, baseLay.x, baseLay.y);
              const lay = { ...baseLay, x: pos.x, y: pos.y };
              const isJoined = unlockedResidents.has(r.id);
              const isActiveTarget = r.essayId === activeEssayId;
              const matchingEssay = essays.find(e => e.id === r.essayId);
              const badge = isJoined ? 'done' : (isActiveTarget || matchingEssay?.unlocked ? 'ready' : 'locked');
              return (
                <g
                  key={r.id}
                  className={moveMode ? 'cursor-move' : 'cursor-pointer'}
                  onPointerDown={e => startMovingEntity(e, 'resident', r.id, lay.w, lay.h, lay.x, lay.y)}
                  onClick={handleSpriteClick(() => !isVisitMode && onSelectResident?.(r))}
                  onMouseEnter={e => showTip(
                    `${r.name} · ${r.role}`,
                    isJoined ? `Lv.${r.level} · Đã gia nhập thị trấn` : `Lv.${r.level} · Hoàn thành Bài ${r.level}`,
                    e
                  )}
                  onMouseLeave={hideTip}
                >
                  {(isActiveTarget || moveMode) && !isVisitMode && (
                    <ellipse
                      cx={lay.x + lay.w / 2}
                      cy={lay.y + lay.h * 0.78}
                      rx={lay.w * 0.5}
                      ry={lay.h * 0.22}
                      fill={moveMode ? '#38bdf8' : '#fde047'}
                      opacity={moveMode ? 0.26 : 0.32}
                      stroke={moveMode ? '#0284c7' : '#d97706'}
                      strokeWidth="3.5"
                      strokeDasharray={moveMode ? '8 6' : undefined}
                    />
                  )}
                  <g className={isJoined ? 'et-bob-slow' : ''}>
                    {isJoined ? (
                      <IsoSpriteOrFallback
                        spriteKey={lay.sprite}
                        x={lay.x}
                        y={lay.y}
                        width={lay.w}
                        height={lay.h}
                      />
                    ) : (
                      <EmptyFencedLot
                        x={lay.x}
                        y={lay.y}
                        w={lay.w}
                        h={lay.h}
                        level={r.level}
                        highlight={isActiveTarget}
                        kind="resident"
                      />
                    )}
                  </g>
                  <StatusBubble cx={lay.x + lay.w / 2} cy={lay.y - 6} variant={badge} />
                </g>
              );
            })}

            {/* Town Archway & Delivery Truck */}
            <g
              className="cursor-pointer"
              onClick={handleSpriteClick(() => !isVisitMode && onSelectTruck?.())}
              onMouseEnter={e => showTip(
                'Cổng Thị Trấn & Xe Giao Hàng',
                canDeliverActive ? 'Sẵn sàng giao đơn hàng & lên Level!' : 'Bấm mở Cửa hàng / Bán nông sản',
                e
              )}
              onMouseLeave={hideTip}
            >
              <IsoSpriteOrFallback spriteKey="town_archway" x={820} y={818} width={196} height={195} />
              <text fontSize="9.8" fontWeight="900" fill="#4e342e" stroke="#f6e2b8" strokeWidth="1.8" paintOrder="stroke" letterSpacing="0.55" style={{ pointerEvents: 'none' }}>
                <textPath href="#etArchSignPath" startOffset="50%" textAnchor="middle">ESSAYTOWN</textPath>
              </text>
              <g className={canDeliverActive || unlockedFactories.size > 0 ? 'et-truck-idle' : ''}>
                <IsoSpriteOrFallback spriteKey="delivery_truck" x={958} y={862} width={132} height={128} />
                {(canDeliverActive || unlockedFactories.size > 0) && (
                  <circle cx="972" cy="965" r="5" fill="#f8fafc" className="et-smoke-1" style={{ pointerEvents: 'none' }} />
                )}
              </g>
              {canDeliverActive && !isVisitMode && <StatusBubble cx={1024} cy={852} variant="deliver" />}
            </g>

            {/* Calm wide-arc gliding butterflies */}
            <Butterfly path={AMBIENT_PATHS.butterflyA} dur="20s" color="#fde047" />
            <Butterfly path={AMBIENT_PATHS.butterflyB} dur="24s" color="#bae6fd" />
            <Butterfly path={AMBIENT_PATHS.butterflyC} dur="22s" color="#fbcfe8" />
          </>
        )}

        {/* ========== ZONE 2: THUNG LŨNG ĐỒI CHÈ & NHO (MÙA THU) ========== */}
        {viewedZoneId === 'zone_2' && (
          <>
            {Number(livestock.sheep || 0) > 0 && (
              <>
                <IsoSpriteOrFallback spriteKey="pasture_sheep" x={1125} y={195} width={158} height={108} />
                <WoolCollectActionFx x={1212} y={214} />
              </>
            )}
            <g
              className="cursor-pointer et-truck-idle"
              onClick={handleSpriteClick(() => !isVisitMode && onSelectShop?.('market'))}
              onMouseEnter={e => showTip('Xe Giao Hàng Đồi Thu', 'Bấm để bán nông sản & trà xanh', e)}
              onMouseLeave={hideTip}
            >
              <IsoSpriteOrFallback spriteKey="delivery_truck" x={805} y={792} width={140} height={134} />
            </g>
            {zonePlots.map(renderInteractivePlot)}
            {zonePlots.some(p => Boolean(p.seedId)) && <CropWateringActionFx x={340} y={655} />}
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
            <g
              className="cursor-pointer et-truck-idle"
              onClick={handleSpriteClick(() => !isVisitMode && onSelectShop?.('market'))}
              onMouseEnter={e => showTip('Xe Giao Hàng Bến Cảng', 'Bấm để bán thùng hàng & hải sản', e)}
              onMouseLeave={hideTip}
            >
              <IsoSpriteOrFallback spriteKey="delivery_truck" x={710} y={775} width={140} height={134} />
            </g>
            {zonePlots.map(renderInteractivePlot)}
            {(unlockedFactories.has('zone3_harbor_market') || Number(livestock.chicken || 0) > 0) && (
              <EggCollectActionFx x={905} y={615} />
            )}
            {zonePlacedItems.map(renderPlacedDecoration)}
            {ESSAY_TOWN_BUILDINGS.filter(b => b.zoneId === 'zone_3').map(b => renderFactoryGroup(b, ZONE3_LANDMARKS[b.id]))}
            <Seagull path={AMBIENT_PATHS.seagullA} dur="18s" />
            <Seagull path={AMBIENT_PATHS.seagullB} dur="22s" />
          </>
        )}

        {/* ========== ZONE 4: LÀNG HOA ANH ĐÀO (COMING SOON) ========== */}
        {viewedZoneId === 'zone_4' && <FallingParticles kind="sakura" />}

        {/* Placement Ghost Preview */}
        {placingItemId && !isViewedZoneLocked && (
          <g style={{ pointerEvents: 'none' }}>
            <rect
              x={ghostWorldPos.x - (placingMeta?.w || 120) / 2 - 6}
              y={ghostWorldPos.y - (placingMeta?.h || 100) / 2 - 6}
              width={(placingMeta?.w || 120) + 12}
              height={(placingMeta?.h || 100) + 12}
              rx="16"
              fill="#fde047"
              opacity="0.25"
              stroke="#15803d"
              strokeWidth="3.5"
              strokeDasharray="10 6"
            />
            <IsoSpriteOrFallback
              spriteKey={placingMeta?.sprite || placingItemId}
              x={ghostWorldPos.x - (placingMeta?.w || 120) / 2}
              y={ghostWorldPos.y - (placingMeta?.h || 100) / 2}
              width={placingMeta?.w || 120}
              height={placingMeta?.h || 100}
              opacity={0.78}
            />
          </g>
        )}

        <ActionBurst actionFx={actionFx} activeZoneId={viewedZoneId} />
      </svg>

      {/* Active Placement Mode Banner */}
      {placingItemId && !isViewedZoneLocked && (
        <div
          className="absolute top-[64px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2 rounded-2xl bg-[#fef08a] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_6px_18px_rgba(0,0,0,0.28)]"
          onPointerDown={e => e.stopPropagation()}
        >
          <Hammer className="w-4 h-4 text-[#b45309]" />
          <span>Đang đặt: {placingMeta?.label} - Chạm vị trí trên bản đồ để xây</span>
          <button
            type="button"
            onClick={onCancelPlace}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-[#4e342e] hover:bg-rose-50"
          >
            <X className="w-3.5 h-3.5" /> Hủy
          </button>
        </div>
      )}

      {/* Move Mode Banner */}
      {moveMode && !placingItemId && !isViewedZoneLocked && (
        <div
          className="absolute top-[64px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-[#bae6fd] border-2 border-[#0369a1] text-xs font-extrabold text-[#0c4a6e] shadow-[0_6px_18px_rgba(0,0,0,0.25)]"
          onPointerDown={e => e.stopPropagation()}
        >
          <Move className="w-4 h-4" />
          <span>Chế độ Di chuyển: Kéo thả nhà máy, cư dân, ruộng hoặc trang trí</span>
          <button
            type="button"
            onClick={onToggleMoveMode}
            className="px-2.5 py-1 rounded-xl bg-white border border-[#0369a1]"
          >
            Xong
          </button>
        </div>
      )}

      {/* Inline Seed Picker Popover for Empty Plot */}
      {seedPickerPlot && !isVisitMode && !moveMode && !placingItemId && (
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-[310px] max-w-[92vw] rounded-2xl border-2 border-[#4e342e] bg-[#fff9ec] p-4 space-y-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.35)] text-[#4e342e]"
          style={{ backgroundColor: 'rgba(255, 249, 236, 0.98)' }}
          onPointerDown={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold flex items-center gap-1.5"><Sprout className="w-4 h-4 text-[#16a34a]" /> Chọn hạt gieo trồng</h3>
            <button type="button" onClick={() => setSeedPickerPlot(null)} className="p-1 rounded-lg hover:bg-[#fef0ca]"><X className="w-4 h-4" /></button>
          </div>
          <div className="space-y-1.5">
            {Object.values(ESSAY_TOWN_SEEDS).map(s => {
              const qty = Number(town?.seeds?.[s.id] || 0);
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={qty < 1}
                  onClick={() => {
                    onPlantPlot?.(seedPickerPlot.id, s.id);
                    setSeedPickerPlot(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl border-2 border-[#4e342e]/25 bg-white hover:bg-[#dcfce7] disabled:opacity-45 text-xs font-bold"
                >
                  <span>{s.label} ({s.growSeconds}s)</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#fef0ca] border border-[#4e342e]/30 tabular-nums">Có: {qty}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => { setSeedPickerPlot(null); onSelectShop?.('seeds'); }}
            className="w-full py-1.5 rounded-xl bg-[#fde047] border-2 border-[#4e342e] text-xs font-extrabold"
          >
            Mua thêm hạt giống
          </button>
        </div>
      )}

      {/* Inline Factory Action Popover */}
      {factoryMenu && !isVisitMode && !moveMode && !placingItemId && (() => {
        const b = factoryMenu;
        const job = factoryJobs[b.id];
        const inProd = ESSAY_TOWN_PRODUCTS[b.inputProductId];
        const outProd = ESSAY_TOWN_PRODUCTS[b.productId];
        const haveIn = Number(town?.inventory?.[b.inputProductId] || 0);
        const isCrafting = Boolean(job && Number(job.readyAtMs || 0) > effectiveNow);
        return (
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-[330px] max-w-[92vw] rounded-2xl border-2 border-[#4e342e] bg-[#fff9ec] p-4 space-y-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.35)] text-[#4e342e]"
            style={{ backgroundColor: 'rgba(255, 249, 236, 0.98)' }}
            onPointerDown={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">{b.label} (Lv.{b.level})</h3>
              <button type="button" onClick={() => setFactoryMenu(null)} className="p-1 rounded-lg hover:bg-[#fef0ca]"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-2.5 rounded-xl bg-[#fef3c7] border border-[#d97706]/40 text-xs font-semibold space-y-0.5">
              <p>Nguyên liệu: <strong>1x {inProd?.label || b.inputProductId}</strong> (Kho: {haveIn})</p>
              <p>Thành phẩm: <strong>1x {outProd?.label || b.productId}</strong> · Thời gian: {b.craftSeconds || 40}s</p>
              <p className="text-[11px] text-[#92400e]">Không tự sinh Xu: thu hoạch xong mang ra Xe tải bán!</p>
            </div>
            {isCrafting ? (
              <div className="py-2 rounded-xl bg-[#e0f2fe] border border-[#0369a1] text-center text-xs font-extrabold text-[#0c4a6e]">
                Đang chế biến... còn {formatTimer(job.readyAtMs, effectiveNow)}
              </div>
            ) : (
              <button
                type="button"
                disabled={haveIn < 1}
                onClick={() => {
                  onStartFactoryCraft?.(b.id);
                  setFactoryMenu(null);
                }}
                className="w-full py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-45 border-2 border-[#14532d] text-white text-xs font-extrabold"
              >
                {haveIn < 1 ? `Cần 1 ${inProd?.label || 'nguyên liệu'}` : `Chế biến ngay (${b.craftSeconds || 40}s)`}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setFactoryMenu(null);
                onSelectBuilding?.(b);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#fde047] hover:bg-yellow-300 border-2 border-[#4e342e] text-xs font-extrabold"
            >
              <BookOpen className="w-3.5 h-3.5" /> Mở / Viết lại Bài Luận
            </button>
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
            <Move className="w-3.5 h-3.5" /> {moveMode ? 'Đang xếp' : 'Di chuyển'}
          </button>
        )}
      </div>
    </div>
  );
}
