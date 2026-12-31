import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, Lock, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import {
  ESSAY_TOWN_BUILDINGS,
  ESSAY_TOWN_DECORATIONS,
  ESSAY_TOWN_RESIDENTS,
  ESSAY_TOWN_WARDROBE,
  ESSAY_TOWN_ZONES
} from '../../constants/essayTownData';
import { ESSAY_TOWN_PALETTE as P, ESSAY_TOWN_SPRITES, IsoSpriteOrFallback } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v2 PER-ZONE FULL-SCREEN WATERCOLOR MAP
// 4 Dedicated Themed Screens:
// - zone_1: Nông Trại Nắng Ấm (7 factories, 5 residents, 5 crop plots, 3 pastures, 6 decos)
// - zone_2: Thung Lũng Đồi Chè & Nho - Mùa Thu (Tea Greenhouse Lv.13, Jam House Lv.14, falling leaves)
// - zone_3: Bến Cảng Hải Âu - Phố Biển (Cargo Ship Lv.15, Harbor Market Lv.16, gliding seagulls)
// - zone_4: Làng Hoa Anh Đào (Coming Soon preview with drifting sakura petals)
// Exact pixel-matched cover camera (ZERO green void borders) + dark-mist lock preview when locked.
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

const CROP_PLOT_LAYOUT = [
  { id: 'tomato', label: 'Ruộng Cà chua', x: 188, y: 558, w: 148, h: 104, sprite: 'plot_tomato_ready', seedKey: 'tomato' },
  { id: 'wheat', label: 'Đồng Lúa mì', x: 186, y: 678, w: 148, h: 104, sprite: 'plot_wheat_ready', seedKey: 'wheat' },
  { id: 'potato', label: 'Ruộng Khoai tây', x: 342, y: 648, w: 148, h: 104, sprite: 'plot_potato_ready', seedKey: 'potato' },
  { id: 'sugarcane', label: 'Vườn Mía ngọt', x: 344, y: 762, w: 142, h: 100, sprite: 'plot_tomato_growing', seedKey: 'sugarcane' },
  { id: 'cotton', label: 'Đồi Bông vải', x: 498, y: 738, w: 134, h: 96, sprite: 'plot_weeds', seedKey: 'cotton' }
];

const PASTURE_LAYOUT = [
  { id: 'chicken', label: 'Chuồng Gà', x: 952, y: 96, w: 150, h: 109, sprite: 'pasture_chicken' },
  { id: 'cow', label: 'Chuồng Bò sữa', x: 1122, y: 138, w: 162, h: 108, sprite: 'pasture_cow' },
  { id: 'sheep', label: 'Trại Cừu bông', x: 1032, y: 248, w: 150, h: 102, sprite: 'pasture_sheep' }
];

const AMBIENT_PATHS = {
  pondDuck: 'M 1075 605 Q 1165 575 1240 620 Q 1155 655 1075 605',
  butterflyA: 'M 330 480 Q 390 440 430 500 Q 380 545 330 480',
  butterflyB: 'M 1110 535 Q 1175 490 1235 535 Q 1175 585 1110 535',
  butterflyC: 'M 710 830 Q 775 795 815 845 Q 755 885 710 830',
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
      <g className="et-wing-flap">
        <ellipse cx="-3.5" cy="-1.5" rx="4" ry="2.6" fill={color} stroke={P.outline} strokeWidth="1" transform="rotate(-20, -3.5, -1.5)" />
        <ellipse cx="3.5" cy="-1.5" rx="4" ry="2.6" fill={color} stroke={P.outline} strokeWidth="1" transform="rotate(20, 3.5, -1.5)" />
        <line x1="0" y1="-3" x2="0" y2="3" stroke={P.outline} strokeWidth="1.2" strokeLinecap="round" />
      </g>
    </g>
  );
}

function Seagull({ path, dur }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      <animateMotion dur={dur} repeatCount="indefinite" path={path} />
      <path d="M-12 2 Q-6 -7 0 0 Q6 -7 12 2" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" className="et-wing-flap" />
      <path d="M-12 2 Q-6 -7 0 0 Q6 -7 12 2" fill="none" stroke={P.outline} strokeWidth="1.4" strokeLinecap="round" className="et-wing-flap" />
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
  let cx = 548;
  let cy = 240;
  if (actionFx.type === 'plant' && activeZoneId === 'zone_1') { cx = 262; cy = 548; }
  else if (actionFx.type === 'deliver' && activeZoneId === 'zone_1') { cx = 1020; cy = 838; }
  else {
    const lay = ZONE1_FACTORIES[actionFx.buildingId] || ZONE2_LANDMARKS[actionFx.buildingId] || ZONE3_LANDMARKS[actionFx.buildingId];
    if (lay) {
      cx = lay.x + lay.w / 2;
      cy = lay.y - 12;
    } else {
      cx = 900;
      cy = 480;
    }
  }
  return (
    <g transform={`translate(${cx}, ${cy})`} className="et-burst-rise" style={{ pointerEvents: 'none' }}>
      <rect x="-82" y="-20" width="164" height="32" rx="16" fill="#fef08a" stroke={P.outline} strokeWidth="2.6" />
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
  completedZone1Count = 0,
  dockOpen = false,
  essays = [],
  isVisitMode = false,
  onSelectBuilding = null,
  onSelectResident = null,
  onSelectShop = null,
  onSelectTruck = null,
  onUnlockZone = null,
  town = null,
  tutorialTarget = null,
  viewedZoneId = 'zone_1'
}) {
  const containerRef = useRef(null);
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
  const [tooltip, setTooltip] = useState(null);

  const resetCamera = useCallback(() => {
    const targetX = dockOpen && vpSize.vw >= 1024 ? -110 : 0;
    setCam(clampCam({ x: targetX, y: 0, zoom: DEFAULT_ZOOM }, vpSize.vw, vpSize.vh));
  }, [dockOpen, vpSize.vw, vpSize.vh]);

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

  // Re-center smoothly when dock toggles or zone switches
  const prevStateRef = useRef({ dockOpen, viewedZoneId });
  useEffect(() => {
    if (prevStateRef.current.dockOpen === dockOpen && prevStateRef.current.viewedZoneId === viewedZoneId) return;
    prevStateRef.current = { dockOpen, viewedZoneId };
    const targetX = dockOpen && vpSize.vw >= 1024 ? -110 : 0;
    const timer = setTimeout(() => {
      setCam(clampCam({ x: targetX, y: 0, zoom: DEFAULT_ZOOM }, vpSize.vw, vpSize.vh));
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

  const handlePointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    setDragging(true);
    dragStartRef.current = { px: e.clientX, py: e.clientY, cx: cam.x, cy: cam.y, moved: false };
  };

  const handlePointerMove = (e) => {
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

  const handlePointerUp = () => setDragging(false);

  const unlockedFactories = useMemo(() => new Set(town?.unlockedFactories || []), [town]);
  const unlockedResidents = useMemo(() => new Set(town?.unlockedResidents || []), [town]);
  const unlockedZones = useMemo(() => new Set(town?.unlockedZones || ['zone_1']), [town]);
  const decorationsOwned = useMemo(() => new Set(town?.decorations || town?.decorationsOwned || []), [town]);
  const livestock = town?.livestock || town?.livestockOwned || { chicken: 0, cow: 0, sheep: 0 };
  const completedCount = Number(town?.completedEssaysCount ?? (Array.isArray(town?.completedEssays) ? town.completedEssays.length : 0));

  const viewedZoneMeta = ESSAY_TOWN_ZONES.find(z => z.id === viewedZoneId) || ESSAY_TOWN_ZONES[0];
  const isViewedZoneLocked = Boolean(viewedZoneMeta.comingSoon) || !unlockedZones.has(viewedZoneId);

  const showTip = (title, sub, e) => {
    setTooltip({ title, sub, clientX: e.clientX, clientY: e.clientY });
  };
  const hideTip = () => setTooltip(null);

  const handleSpriteClick = (fn) => () => {
    if (dragStartRef.current.moved) return;
    fn?.();
  };

  const renderFactoryGroup = (b, lay) => {
    if (!lay) return null;
    const isBuilt = unlockedFactories.has(b.id);
    const matchingEssay = essays.find(e => e.id === b.essayId);
    const isActiveTarget = b.essayId === activeEssayId;
    const isTutorialSpotlight = tutorialTarget === b.id;
    const badge = isBuilt ? 'done' : (isActiveTarget || matchingEssay?.unlocked || isTutorialSpotlight ? 'ready' : 'locked');
    return (
      <g
        key={b.id}
        className="cursor-pointer"
        onClick={handleSpriteClick(() => !isVisitMode && onSelectBuilding?.(b))}
        onMouseEnter={e => showTip(
          b.label,
          isBuilt ? `Lv.${b.level} · Đang hoạt động` : `Lv.${b.level} · ${matchingEssay?.shortTitle || 'Khóa'} (bấm mở bài)`,
          e
        )}
        onMouseLeave={hideTip}
      >
        {(isActiveTarget || isTutorialSpotlight) && !isVisitMode && (
          <ellipse
            cx={lay.x + lay.w / 2}
            cy={lay.y + lay.h * 0.72}
            rx={lay.w * (isTutorialSpotlight ? 0.56 : 0.5)}
            ry={lay.h * (isTutorialSpotlight ? 0.3 : 0.25)}
            fill="#fde047"
            opacity={isTutorialSpotlight ? 0.48 : 0.32}
            stroke={isTutorialSpotlight ? '#f59e0b' : '#d97706'}
            strokeWidth="4"
            className={isTutorialSpotlight ? 'et-pulse-ring' : ''}
          />
        )}
        <g className={lay.isBoat ? 'et-boat-bob' : (isBuilt ? 'et-factory-work' : '')}>
          <IsoSpriteOrFallback
            spriteKey={lay.sprite}
            x={lay.x}
            y={lay.y}
            width={lay.w}
            height={lay.h}
            opacity={isBuilt ? 1 : (isActiveTarget || isTutorialSpotlight ? 0.94 : 0.72)}
            style={{ filter: isBuilt ? 'none' : (isActiveTarget || isTutorialSpotlight ? 'none' : 'grayscale(0.42)') }}
          />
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
            <g transform={`translate(${lay.x + lay.w * 0.28}, ${lay.y + 34})`} className="et-prod-pop">
              <circle cx="0" cy="0" r="6" fill="#fde047" stroke={P.outline} strokeWidth="1.4" />
              <circle cx="-1.5" cy="-1.5" r="2" fill="#ffffff" />
            </g>
            <g transform={`translate(${lay.x + lay.wx}, ${lay.y + lay.wy})`} className="et-work-arm">
              <IsoSpriteOrFallback spriteKey={lay.worker} x={0} y={0} width={52} height={58} />
            </g>
          </g>
        )}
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

  const { renderW, renderH } = getCoverDims(vpSize.vw, vpSize.vh);
  const bgKey = ZONE_BG_KEYS[viewedZoneId] || 'world_map_v2_bg';

  return (
    <div
      ref={containerRef}
      data-testid="essaytown-big-map"
      className={`relative w-full h-full overflow-hidden select-none touch-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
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
        @keyframes etProdPop { 0% { opacity: 0; transform: translateY(0) scale(0.5); } 30% { opacity: 1; transform: translateY(-10px) scale(1); } 100% { opacity: 0; transform: translateY(-30px) scale(0.8); } }
        @keyframes etSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes etRipple { 0% { opacity: 0.65; transform: scale(0.6); } 100% { opacity: 0; transform: scale(2.1); } }
        @keyframes etWing { 0%, 100% { transform: scaleY(1); } 50% { transform: scaleY(0.45); } }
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
        .et-prod-pop { animation: etProdPop 3.2s ease-out infinite; }
        .et-spin-slow { animation: etSpin 5.5s linear infinite; transform-origin: 0 0; }
        .et-ripple { animation: etRipple 3.2s ease-out infinite; transform-origin: center; }
        .et-ripple-delay { animation: etRipple 3.2s ease-out 1.6s infinite; transform-origin: center; }
        .et-wing-flap { animation: etWing 0.28s ease-in-out infinite; transform-origin: center; }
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

      {/* Pixel-exact cover-sized SVG (dimmed when viewing a locked/Coming Soon zone) */}
      <svg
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
          transition: dragging ? 'none' : 'transform 160ms ease-out, filter 240ms ease'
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
                <ellipse cx="0" cy="4" rx="11" ry="4.5" fill="rgba(255,255,255,0.45)" />
                <ellipse cx="0" cy="0" rx="8.5" ry="5.5" fill="#fffdf7" stroke={P.outline} strokeWidth="1.5" />
                <circle cx="6.5" cy="-5" r="4.5" fill="#fffdf7" stroke={P.outline} strokeWidth="1.5" />
                <polygon points="10,-5.5 15,-4 10,-2.5" fill="#f59e0b" stroke={P.outline} strokeWidth="0.9" />
                <circle cx="7.8" cy="-5.8" r="1" fill={P.outline} />
              </g>
            </g>

            {ESSAY_TOWN_DECORATIONS.map(d => {
              const isAlwaysVisible = d.id === 'deco_windmill' || d.id === 'deco_fountain';
              const isOwned = decorationsOwned.has(d.id);
              if (!isAlwaysVisible && !isOwned) return null;
              return (
                <g
                  key={d.id}
                  className="cursor-pointer"
                  opacity={isOwned || completedCount >= 2 ? 1 : 0.8}
                  onClick={handleSpriteClick(() => !isVisitMode && onSelectShop?.('deco'))}
                  onMouseEnter={e => showTip(d.label, isOwned ? 'Đã đặt trong thị trấn' : 'Mở Cửa Hàng Trang Trí để đặt', e)}
                  onMouseLeave={hideTip}
                >
                  <IsoSpriteOrFallback spriteKey={d.id} x={d.x} y={d.y} width={d.w || 100} height={d.h || 100} />
                </g>
              );
            })}

            {CROP_PLOT_LAYOUT.map((f, idx) => {
              const seedQty = Number(town?.seeds?.[f.seedKey] || 0);
              const hasAnyCrop = seedQty > 0 || completedCount >= idx + 1;
              const displaySprite = hasAnyCrop ? f.sprite : (idx === 4 ? 'plot_weeds' : 'plot_tomato_growing');
              return (
                <g
                  key={f.id}
                  className="cursor-pointer"
                  opacity={hasAnyCrop ? 1 : 0.82}
                  onClick={handleSpriteClick(() => !isVisitMode && onSelectShop?.('seeds'))}
                  onMouseEnter={e => showTip(f.label, isVisitMode ? 'Khu trồng trọt' : `Kho hạt: ${seedQty} (bấm mở cửa hàng)`, e)}
                  onMouseLeave={hideTip}
                >
                  <IsoSpriteOrFallback spriteKey={displaySprite} x={f.x} y={f.y} width={f.w} height={f.h} />
                </g>
              );
            })}

            <CropWateringActionFx x={288} y={608} />

            {PASTURE_LAYOUT.map(pt => {
              const count = Number(livestock[pt.id] || 0);
              return (
                <g
                  key={pt.id}
                  className="cursor-pointer"
                  opacity={count > 0 ? 1 : 0.72}
                  style={{ filter: count > 0 ? 'none' : 'grayscale(0.28)' }}
                  onClick={handleSpriteClick(() => !isVisitMode && onSelectShop?.('seeds'))}
                  onMouseEnter={e => showTip(pt.label, isVisitMode ? `Số lượng: ${count}` : `Hiện nuôi: ${count} con (bấm mua thêm)`, e)}
                  onMouseLeave={hideTip}
                >
                  <IsoSpriteOrFallback spriteKey={pt.sprite} x={pt.x} y={pt.y} width={pt.w} height={pt.h} />
                </g>
              );
            })}

            {Number(livestock.chicken || 0) > 0 && <EggCollectActionFx x={1068} y={120} />}
            {Number(livestock.cow || 0) > 0 && <MilkCollectActionFx x={1224} y={158} />}
            {Number(livestock.sheep || 0) > 0 && <WoolCollectActionFx x={1118} y={266} />}

            {ESSAY_TOWN_BUILDINGS.filter(b => (b.zoneId || 'zone_1') === 'zone_1').map(b => renderFactoryGroup(b, ZONE1_FACTORIES[b.id]))}

            {ESSAY_TOWN_RESIDENTS.map(r => {
              const lay = RESIDENT_LAYOUT[r.id];
              if (!lay) return null;
              const isJoined = unlockedResidents.has(r.id);
              const isActiveTarget = r.essayId === activeEssayId;
              const matchingEssay = essays.find(e => e.id === r.essayId);
              const badge = isJoined ? 'done' : (isActiveTarget || matchingEssay?.unlocked ? 'ready' : 'locked');
              return (
                <g
                  key={r.id}
                  className="cursor-pointer"
                  onClick={handleSpriteClick(() => !isVisitMode && onSelectResident?.(r))}
                  onMouseEnter={e => showTip(
                    `${r.name} · ${r.role}`,
                    isJoined ? `Lv.${r.level} · Đã gia nhập thị trấn` : `Lv.${r.level} · Hoàn thành Bài ${r.level}`,
                    e
                  )}
                  onMouseLeave={hideTip}
                >
                  {isActiveTarget && !isVisitMode && (
                    <ellipse cx={lay.x + lay.w / 2} cy={lay.y + lay.h * 0.78} rx={lay.w * 0.5} ry={lay.h * 0.22} fill="#fde047" opacity="0.32" stroke="#d97706" strokeWidth="3.5" />
                  )}
                  <g className={isJoined ? 'et-bob-slow' : ''}>
                    <IsoSpriteOrFallback
                      spriteKey={lay.sprite}
                      x={lay.x}
                      y={lay.y}
                      width={lay.w}
                      height={lay.h}
                      opacity={isJoined ? 1 : (isActiveTarget ? 0.9 : 0.65)}
                      style={{ filter: isJoined ? 'none' : (isActiveTarget ? 'saturate(0.88)' : 'grayscale(0.42)') }}
                    />
                  </g>
                  <StatusBubble cx={lay.x + lay.w / 2} cy={lay.y - 6} variant={badge} />
                </g>
              );
            })}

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

            <Butterfly path={AMBIENT_PATHS.butterflyA} dur="9s" color="#fde047" />
            <Butterfly path={AMBIENT_PATHS.butterflyB} dur="11s" color="#bae6fd" />
            <Butterfly path={AMBIENT_PATHS.butterflyC} dur="10s" color="#fbcfe8" />
          </>
        )}

        {/* ========== ZONE 2: THUNG LŨNG ĐỒI CHÈ & NHO (MÙA THU) ========== */}
        {viewedZoneId === 'zone_2' && (
          <>
            <IsoSpriteOrFallback spriteKey="plot_wheat_ready" x={235} y={635} width={170} height={120} opacity="0.92" />
            <IsoSpriteOrFallback spriteKey="plot_potato_ready" x={1255} y={655} width={170} height={120} opacity="0.92" />
            <IsoSpriteOrFallback spriteKey="deco_wooden_bench" x={765} y={665} width={96} height={92} opacity="0.95" />
            {ESSAY_TOWN_BUILDINGS.filter(b => b.zoneId === 'zone_2').map(b => renderFactoryGroup(b, ZONE2_LANDMARKS[b.id]))}
            <FallingParticles kind="autumn" />
          </>
        )}

        {/* ========== ZONE 3: BẾN CẢNG HẢI ÂU (PHỐ BIỂN) ========== */}
        {viewedZoneId === 'zone_3' && (
          <>
            <ellipse cx="640" cy="435" rx="95" ry="26" fill="none" stroke="#ffffff" strokeWidth="2.5" className="et-ripple" style={{ pointerEvents: 'none' }} />
            <ellipse cx="725" cy="465" rx="75" ry="20" fill="none" stroke="#e0f2fe" strokeWidth="2" className="et-ripple-delay" style={{ pointerEvents: 'none' }} />
            {ESSAY_TOWN_BUILDINGS.filter(b => b.zoneId === 'zone_3').map(b => renderFactoryGroup(b, ZONE3_LANDMARKS[b.id]))}
            <Seagull path={AMBIENT_PATHS.seagullA} dur="18s" />
            <Seagull path={AMBIENT_PATHS.seagullB} dur="22s" />
          </>
        )}

        {/* ========== ZONE 4: LÀNG HOA ANH ĐÀO (COMING SOON) ========== */}
        {viewedZoneId === 'zone_4' && <FallingParticles kind="sakura" />}

        <ActionBurst actionFx={actionFx} activeZoneId={viewedZoneId} />
      </svg>

      {/* Dark-Mist Lock / Coming Soon Card when viewing an unopened zone */}
      {isViewedZoneLocked && (
        <div
          data-testid="essaytown-zone-locked-overlay"
          className="absolute inset-0 z-10 flex items-center justify-center p-4 pointer-events-none"
        >
          <div
            className="pointer-events-auto max-w-md w-full rounded-2xl border-[3px] border-[#4e342e] bg-[#fff9ec] p-5 text-center space-y-3 shadow-[0_12px_36px_rgba(20,12,8,0.45)] text-[#4e342e]"
            style={{ backgroundColor: 'rgba(255, 249, 236, 0.97)' }}
          >
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fef3c7] border border-[#d97706] text-xs font-extrabold text-[#92400e]">
              {viewedZoneMeta.comingSoon ? <Sparkles className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{viewedZoneMeta.comingSoon ? 'Coming Soon · Mùa cập nhật tới' : 'Vùng đất chưa mở khóa'}</span>
            </div>
            <h2 className="text-lg font-extrabold">{viewedZoneMeta.name}</h2>
            <p className="text-xs font-semibold text-[#6d4c41]">{viewedZoneMeta.desc}</p>
            {!viewedZoneMeta.comingSoon && (
              <>
                <div className="p-2.5 rounded-xl bg-[#fef3c7] border border-[#d97706]/40 text-xs font-bold space-y-0.5">
                  <p>Điều kiện: {completedZone1Count}/{viewedZoneMeta.requiredEssays || 12} bài Vùng 1</p>
                  <p>Chi phí mở: {viewedZoneMeta.unlockCost} Xu (hiện có {town?.coins ?? 0} Xu)</p>
                </div>
                {!isVisitMode && (
                  <button
                    type="button"
                    onClick={() => onUnlockZone?.(viewedZoneMeta.id)}
                    className="w-full py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] border-2 border-[#14532d] text-white text-xs font-extrabold shadow-[0_3px_0_#14532d]"
                  >
                    Mở khóa ngay ({viewedZoneMeta.unlockCost} Xu)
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
            left: Math.min((typeof window !== 'undefined' ? window.innerWidth - 230 : 800), tooltip.clientX + 14),
            top: Math.max(12, tooltip.clientY - 56)
          }}
        >
          <p className="text-xs font-extrabold text-[#fff8e7] leading-tight whitespace-nowrap">{tooltip.title}</p>
          <p className="text-[11px] font-semibold text-[#fde68a] leading-tight whitespace-nowrap">{tooltip.sub}</p>
        </div>
      )}

      {/* Camera Controls (bottom-left) */}
      <div className="absolute bottom-3 left-3 flex items-center gap-1.5 z-20">
        <button type="button" onClick={() => zoomBy(0.14)} className="p-2 rounded-xl bg-[#fff9ec]/95 border-2 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca] shadow-[0_2px_0_#4e342e]" title="Phóng to">
          <ZoomIn className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => zoomBy(-0.14)} className="p-2 rounded-xl bg-[#fff9ec]/95 border-2 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca] shadow-[0_2px_0_#4e342e]" title="Thu nhỏ">
          <ZoomOut className="w-4 h-4" />
        </button>
        <button type="button" onClick={resetCamera} className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#fff9ec]/95 border-2 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca] text-xs font-extrabold shadow-[0_2px_0_#4e342e]" title="Đưa về trung tâm">
          <LocateFixed className="w-3.5 h-3.5" /> Căn giữa
        </button>
      </div>
    </div>
  );
}
