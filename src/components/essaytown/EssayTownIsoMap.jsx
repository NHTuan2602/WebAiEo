import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { ESSAY_TOWN_WARDROBE } from '../../constants/essayTownData';
import { ESSAY_TOWN_PALETTE as P, IsoSpriteOrFallback } from './essayTownSprites';

// ==========================================
// 2:1 ISOMETRIC GEOMETRY & ROAD GRAPH
// ==========================================
const isoPt = (cx, cy, u, v) => [cx + (u - v), cy + (u + v) * 0.5];
const isoPoly = (pts) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

// Road junction nodes aligned precisely to the cream dirt road network
const ROAD_NODES = {
  hall: { x: 560, y: 175 },
  top_mid: { x: 560, y: 235 },
  top_left: { x: 355, y: 270 },
  top_right: { x: 755, y: 295 },
  mid_hub: { x: 525, y: 345 },
  mid_left: { x: 315, y: 395 },
  mid_right: { x: 735, y: 405 },
  bot_hub: { x: 530, y: 465 },
  entrance: { x: 360, y: 520 },
  bot_right: { x: 725, y: 515 }
};

const ROAD_ADJ = {
  hall: ['top_mid'],
  top_mid: ['hall', 'top_left', 'top_right', 'mid_hub'],
  top_left: ['top_mid', 'mid_left'],
  top_right: ['top_mid', 'mid_right'],
  mid_hub: ['top_mid', 'mid_left', 'mid_right', 'bot_hub'],
  mid_left: ['top_left', 'mid_hub', 'entrance'],
  mid_right: ['top_right', 'mid_hub', 'bot_right'],
  bot_hub: ['mid_hub', 'entrance', 'bot_right'],
  entrance: ['mid_left', 'bot_hub'],
  bot_right: ['mid_right', 'bot_hub']
};

const ZONE_TO_NODE = {
  tomato_field: 'top_left',
  juice_factory: 'mid_hub',
  can_factory: 'top_right',
  delivery_truck: 'entrance',
  wheat_field: 'mid_left',
  bakery: 'mid_left'
};

function findRoadPath(startKey, goalKey) {
  if (!startKey || !goalKey || startKey === goalKey) return [goalKey || 'top_left'];
  const queue = [[startKey]];
  const seen = new Set([startKey]);
  while (queue.length > 0) {
    const path = queue.shift();
    const last = path[path.length - 1];
    for (const next of ROAD_ADJ[last] || []) {
      if (next === goalKey) return [...path, next];
      if (!seen.has(next)) {
        seen.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return [goalKey];
}

// Cozy decorative tufts & tiny flowers (deterministic positions, zero render-time randomness)
const GRASS_TUFTS = [
  [85, 110], [160, 175], [220, 95], [405, 115], [710, 120], [875, 130], [985, 185],
  [90, 290], [140, 445], [88, 560], [210, 595], [485, 620], [640, 620], [910, 595],
  [1020, 470], [995, 315], [1060, 225], [60, 415], [420, 595], [815, 600], [935, 250]
];

const DAISY_SPOTS = [
  [125, 145, '#fff8e7'], [265, 125, '#fde68a'], [355, 150, '#fff8e7'], [785, 145, '#fff8e7'],
  [930, 165, '#fde68a'], [120, 355, '#fff8e7'], [175, 520, '#fde68a'], [440, 635, '#fff8e7'],
  [890, 540, '#fff8e7'], [985, 385, '#fde68a'], [75, 215, '#fde68a'], [1045, 545, '#fff8e7']
];

const PERIMETER_TREES = [
  [92, 185, 1.0], [178, 132, 0.9], [285, 108, 0.85], [420, 92, 0.82],
  [795, 96, 0.88], [915, 138, 1.0], [1015, 208, 0.96], [1038, 355, 0.92],
  [1005, 525, 1.0], [88, 495, 0.95], [135, 592, 0.88]
];

const BUSH_SPOTS = [
  [218, 228], [676, 178], [860, 265], [160, 390], [938, 438], [655, 590], [295, 610]
];

const STUMP_SPOTS = [
  [148, 262], [866, 342], [952, 588]
];

const ZONE_META = {
  tomato_field: { title: 'Ruộng Cà chua', hint: 'Bấm để dọn cỏ, gieo trồng & thu hoạch' },
  juice_factory: { title: 'Xưởng Nước ép Cà chua', hint: 'Bấm để xây & chạy dây chuyền ép nước' },
  can_factory: { title: 'Xưởng Đóng lon Cà chua', hint: 'Bấm để xây & vận hành băng chuyền đóng lon' },
  delivery_truck: { title: 'Xe Tải Giao Hàng', hint: 'Bấm để bán nông sản & mở xưởng mới' },
  wheat_field: { title: 'Lúa mì & Tiệm Bánh mì', hint: 'Bấm để mở/dịch chuỗi Environment' },
  dairy_locked: { title: 'Trại Sữa & Xưởng Phô mai', hint: 'Khu mở rộng sắp ra mắt (220 Xu)' },
  cafe_locked: { title: 'Đồn điền & Quán Cà phê', hint: 'Khu mở rộng sắp ra mắt (380 Xu)' }
};

// ==========================================
// UPGRADED WARM-OUTLINE CHIBI AVATAR
// ==========================================
export function ChibiAvatarSvg({ avatar = {}, size = 48, className = '' }) {
  const skinHex = (ESSAY_TOWN_WARDROBE.skins.find(s => s.id === avatar?.skin) || ESSAY_TOWN_WARDROBE.skins[0]).hex;
  const hairHex = (ESSAY_TOWN_WARDROBE.hairColors.find(h => h.id === avatar?.hairColor) || ESSAY_TOWN_WARDROBE.hairColors[0]).hex;
  const outfit = ESSAY_TOWN_WARDROBE.outfits.find(o => o.id === avatar?.outfit) || ESSAY_TOWN_WARDROBE.outfits[0];
  const hairStyle = avatar?.hairStyle || 'bob';
  const acc = avatar?.accessory || 'none';
  const ink = P.outline;

  return (
    <svg width={size} height={size} viewBox="0 0 60 72" className={className} aria-hidden="true">
      <ellipse cx="30" cy="65" rx="14" ry="5" fill={ink} opacity="0.24" />
      {/* Boots */}
      <rect x="20" y="57" width="8.5" height="7" rx="3.5" fill="#7a5030" stroke={ink} strokeWidth="1.6" />
      <rect x="31.5" y="57" width="8.5" height="7" rx="3.5" fill="#7a5030" stroke={ink} strokeWidth="1.6" />
      {/* Body */}
      <path d="M18 40 C18 35, 42 35, 42 40 L44 56 C44 59, 16 59, 16 56 Z" fill={outfit.color} stroke={ink} strokeWidth="2.1" />
      <path d="M23 41 L37 41 L38 56 L22 56 Z" fill={outfit.accent} opacity="0.92" />
      <circle cx="25" cy="43.5" r="1.6" fill="#fde047" />
      <circle cx="35" cy="43.5" r="1.6" fill="#fde047" />
      {/* Hands */}
      <circle cx="15" cy="47" r="4.3" fill={skinHex} stroke={ink} strokeWidth="1.8" />
      <circle cx="45" cy="47" r="4.3" fill={skinHex} stroke={ink} strokeWidth="1.8" />
      {/* Back hair */}
      {hairStyle === 'ponytail' && (
        <ellipse cx="45" cy="24" rx="6" ry="9" fill={hairHex} stroke={ink} strokeWidth="1.8" transform="rotate(18 45 24)" />
      )}
      {hairStyle === 'bob' && (
        <rect x="12.5" y="15.5" width="35" height="23" rx="12" fill={hairHex} stroke={ink} strokeWidth="1.9" />
      )}
      {hairStyle === 'bun' && (
        <circle cx="30" cy="8" r="7" fill={hairHex} stroke={ink} strokeWidth="1.9" />
      )}
      {/* Chibi Head */}
      <circle cx="30" cy="24.5" r="14.5" fill={skinHex} stroke={ink} strokeWidth="2.2" />
      <path d="M15.5 23 C15.5 10, 44.5 10, 44.5 23 C40 17, 21.5 17, 15.5 23 Z" fill={hairHex} stroke={ink} strokeWidth="1.8" />
      {/* Eyes & blush */}
      <circle cx="24" cy="26.5" r="2.3" fill={ink} />
      <circle cx="36" cy="26.5" r="2.3" fill={ink} />
      <circle cx="24.8" cy="25.6" r="0.8" fill="#ffffff" />
      <circle cx="36.8" cy="25.6" r="0.8" fill="#ffffff" />
      <ellipse cx="20.5" cy="29.5" rx="2.5" ry="1.3" fill="#fca5a5" opacity="0.8" />
      <ellipse cx="39.5" cy="29.5" rx="2.5" ry="1.3" fill="#fca5a5" opacity="0.8" />
      <path d="M26.5 31.5 Q30 35 33.5 31.5" fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
      {/* Accessories */}
      {acc === 'glasses' && (
        <g fill="none" stroke={ink} strokeWidth="1.8">
          <circle cx="24" cy="26.5" r="4.8" />
          <circle cx="36" cy="26.5" r="4.8" />
          <line x1="28.8" y1="26.5" x2="31.2" y2="26.5" />
        </g>
      )}
      {acc === 'straw_hat' && (
        <g>
          <ellipse cx="30" cy="13.5" rx="20" ry="5.5" fill="#fde047" stroke={ink} strokeWidth="2" />
          <path d="M18.5 13.5 C18.5 3.5, 41.5 3.5, 41.5 13.5 Z" fill="#facc15" stroke={ink} strokeWidth="2" />
          <rect x="18.5" y="10.5" width="23" height="3.2" fill={P.roofRed} stroke={ink} strokeWidth="1" />
        </g>
      )}
      {acc === 'chef_hat' && (
        <g>
          <rect x="20" y="9" width="20" height="7" rx="2" fill="#fff8e7" stroke={ink} strokeWidth="1.8" />
          <circle cx="24" cy="7" r="5" fill="#fff8e7" stroke={ink} strokeWidth="1.8" />
          <circle cx="30" cy="5.5" r="5.5" fill="#fff8e7" stroke={ink} strokeWidth="1.8" />
          <circle cx="36" cy="7" r="5" fill="#fff8e7" stroke={ink} strokeWidth="1.8" />
        </g>
      )}
      {acc === 'crown' && (
        <path d="M19 14 L21 4.5 L27 10.5 L30 2.5 L33 10.5 L39 4.5 L41 14 Z" fill="#facc15" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
      )}
    </svg>
  );
}

// ==========================================
// REUSABLE COZY ISOMETRIC PRIMITIVES
// ==========================================
function IsoFenceRail({ x1, y1, x2, y2 }) {
  return (
    <g>
      <line x1={x1} y1={y1 - 14} x2={x2} y2={y2 - 14} stroke={P.outline} strokeWidth="6.5" strokeLinecap="round" />
      <line x1={x1} y1={y1 - 14} x2={x2} y2={y2 - 14} stroke={P.fenceWood} strokeWidth="3.5" strokeLinecap="round" />
      <line x1={x1} y1={y1 - 6} x2={x2} y2={y2 - 6} stroke={P.outline} strokeWidth="6.5" strokeLinecap="round" />
      <line x1={x1} y1={y1 - 6} x2={x2} y2={y2 - 6} stroke="#b37e4e" strokeWidth="3.5" strokeLinecap="round" />
    </g>
  );
}

function IsoFencePost({ x, y }) {
  return (
    <g>
      <rect x={x - 4} y={y - 22} width="8" height="22" rx="1.5" fill={P.fenceWood} stroke={P.outline} strokeWidth="2" />
      <rect x={x - 4.5} y={y - 23} width="9" height="4" rx="1" fill="#c9935d" stroke={P.outline} strokeWidth="1.5" />
    </g>
  );
}

function IsoWoodenFencePlot({ cx, cy, sizeU = 68, sizeV = 56, groundFill = '#94c45c', children }) {
  const n = isoPt(cx, cy, -sizeU / 2, -sizeV / 2);
  const e = isoPt(cx, cy, sizeU / 2, -sizeV / 2);
  const s = isoPt(cx, cy, sizeU / 2, sizeV / 2);
  const w = isoPt(cx, cy, -sizeU / 2, sizeV / 2);

  return (
    <g>
      <polygon points={isoPoly([n, e, s, w])} fill={P.outline} opacity="0.18" transform="translate(4, 7)" />
      <polygon points={isoPoly([n, e, s, w])} fill={groundFill} stroke={P.outline} strokeWidth="2.2" />
      {/* Back fences */}
      <IsoFenceRail x1={w[0]} y1={w[1]} x2={n[0]} y2={n[1]} />
      <IsoFenceRail x1={n[0]} y1={n[1]} x2={e[0]} y2={e[1]} />
      <IsoFencePost x={n[0]} y={n[1]} />
      <IsoFencePost x={w[0]} y={w[1]} />
      <IsoFencePost x={e[0]} y={e[1]} />
      {/* Plot interior props */}
      {children}
      {/* Front fences with cozy gap at bottom edge */}
      <IsoFenceRail x1={w[0]} y1={w[1]} x2={s[0]} y2={s[1]} />
      <IsoFenceRail x1={s[0]} y1={s[1]} x2={e[0]} y2={e[1]} />
      <IsoFencePost x={s[0]} y={s[1]} />
    </g>
  );
}

function IsoOpenRoofWorkshop({
  cx,
  cy,
  u = 92,
  v = 72,
  wallH = 30,
  floorFill = '#e9cfa0',
  wallOuter = P.roofRed,
  wallShade = P.roofDark,
  wallInner = '#f8e6c1',
  children
}) {
  const n = isoPt(cx, cy, -u / 2, -v / 2);
  const e = isoPt(cx, cy, u / 2, -v / 2);
  const s = isoPt(cx, cy, u / 2, v / 2);
  const w = isoPt(cx, cy, -u / 2, v / 2);
  const up = (pt, h = wallH) => [pt[0], pt[1] - h];

  return (
    <g>
      {/* Unified directional drop shadow */}
      <polygon points={isoPoly([n, e, s, w])} fill={P.outline} opacity="0.2" transform="translate(8, 10)" />
      {/* Floor base */}
      <polygon points={isoPoly([n, e, s, w])} fill={floorFill} stroke={P.outline} strokeWidth="2.2" />
      {/* Back-left inner wall */}
      <polygon points={isoPoly([w, n, up(n), up(w)])} fill={wallInner} stroke={P.outline} strokeWidth="2" />
      {/* Back-right inner wall */}
      <polygon points={isoPoly([n, e, up(e), up(n)])} fill="#edd6a9" stroke={P.outline} strokeWidth="2" />
      {/* Wall top rims (back) */}
      <line x1={up(w)[0]} y1={up(w)[1]} x2={up(n)[0]} y2={up(n)[1]} stroke={P.outline} strokeWidth="7" strokeLinecap="round" />
      <line x1={up(w)[0]} y1={up(w)[1]} x2={up(n)[0]} y2={up(n)[1]} stroke={P.roadFill} strokeWidth="3.5" strokeLinecap="round" />
      <line x1={up(n)[0]} y1={up(n)[1]} x2={up(e)[0]} y2={up(e)[1]} stroke={P.outline} strokeWidth="7" strokeLinecap="round" />
      <line x1={up(n)[0]} y1={up(n)[1]} x2={up(e)[0]} y2={up(e)[1]} stroke={P.roadFill} strokeWidth="3.5" strokeLinecap="round" />
      {/* Interior floor machinery & crates */}
      {children}
      {/* Front-left cutaway terracotta outer wall (lower height for open-roof visibility) */}
      <polygon points={isoPoly([w, s, up(s, 17), up(w, 22)])} fill={wallOuter} stroke={P.outline} strokeWidth="2.1" />
      {/* Subtle plank stripes on front-left wall */}
      <line x1={w[0] + (s[0] - w[0]) * 0.3} y1={w[1] + (s[1] - w[1]) * 0.3 - 19} x2={w[0] + (s[0] - w[0]) * 0.3} y2={w[1] + (s[1] - w[1]) * 0.3} stroke={P.outline} strokeWidth="1.2" opacity="0.45" />
      <line x1={w[0] + (s[0] - w[0]) * 0.65} y1={w[1] + (s[1] - w[1]) * 0.65 - 18} x2={w[0] + (s[0] - w[0]) * 0.65} y2={w[1] + (s[1] - w[1]) * 0.65} stroke={P.outline} strokeWidth="1.2" opacity="0.45" />
      {/* Front-right cutaway terracotta wall with open doorway */}
      <polygon points={isoPoly([s, e, up(e, 22), up(s, 17)])} fill={wallShade} stroke={P.outline} strokeWidth="2.1" />
      {/* Doorway cutout */}
      <polygon
        points={isoPoly([
          [s[0] + (e[0] - s[0]) * 0.25, s[1] + (e[1] - s[1]) * 0.25],
          [s[0] + (e[0] - s[0]) * 0.55, s[1] + (e[1] - s[1]) * 0.55],
          [s[0] + (e[0] - s[0]) * 0.55, s[1] + (e[1] - s[1]) * 0.55 - 13],
          [s[0] + (e[0] - s[0]) * 0.25, s[1] + (e[1] - s[1]) * 0.25 - 14]
        ])}
        fill="#5c3a21"
        stroke={P.outline}
        strokeWidth="1.6"
      />
      {/* Cream cutaway rims (front) */}
      <line x1={up(w, 22)[0]} y1={up(w, 22)[1]} x2={up(s, 17)[0]} y2={up(s, 17)[1]} stroke={P.outline} strokeWidth="6.5" strokeLinecap="round" />
      <line x1={up(w, 22)[0]} y1={up(w, 22)[1]} x2={up(s, 17)[0]} y2={up(s, 17)[1]} stroke={P.roadFill} strokeWidth="3.2" strokeLinecap="round" />
      <line x1={up(s, 17)[0]} y1={up(s, 17)[1]} x2={up(e, 22)[0]} y2={up(e, 22)[1]} stroke={P.outline} strokeWidth="6.5" strokeLinecap="round" />
      <line x1={up(s, 17)[0]} y1={up(s, 17)[1]} x2={up(e, 22)[0]} y2={up(e, 22)[1]} stroke={P.roadFill} strokeWidth="3.2" strokeLinecap="round" />
    </g>
  );
}

// Bouncy circular status bubble (zero clutter text)
function CozyStatusBubble({ x, y, type = 'task', product = 'tomato', className = 'et-bob' }) {
  const palette = {
    task: '#fde047',
    harvest: '#fff8e7',
    happy: '#34d399',
    happy_blue: '#38bdf8',
    effort: '#fb923c'
  };
  const bg = palette[type] || '#fff8e7';

  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <g className={className}>
        {/* Tail */}
        <polygon points="-4,10 4,10 0,18" fill={bg} stroke={P.outline} strokeWidth="2" strokeLinejoin="round" />
        {/* Circle */}
        <circle cx="0" cy="0" r="13.5" fill={bg} stroke={P.outline} strokeWidth="2.2" />
        <circle cx="0" cy="0" r="10.5" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.55" />
        {type === 'task' && (
          <g>
            <rect x="-2.2" y="-7.5" width="4.4" height="9.5" rx="2" fill={P.outline} />
            <circle cx="0" cy="5.8" r="2.2" fill={P.outline} />
          </g>
        )}
        {(type === 'happy' || type === 'happy_blue') && (
          <g>
            <circle cx="-4" cy="-2.2" r="1.7" fill={P.outline} />
            <circle cx="4" cy="-2.2" r="1.7" fill={P.outline} />
            <path d="M-5.5 2.5 Q0 7.5 5.5 2.5" fill="none" stroke={P.outline} strokeWidth="2" strokeLinecap="round" />
          </g>
        )}
        {type === 'effort' && (
          <g>
            <circle cx="-4" cy="-2" r="1.6" fill={P.outline} />
            <circle cx="4" cy="-2" r="1.6" fill={P.outline} />
            <path d="M-4 4 Q0 2 4 4" fill="none" stroke={P.outline} strokeWidth="1.8" strokeLinecap="round" />
            <path d="M8 -8 Q11 -4 8 -2 Q5 -4 8 -8 Z" fill="#38bdf8" stroke={P.outline} strokeWidth="1" />
          </g>
        )}
        {type === 'harvest' && product === 'tomato' && (
          <g>
            <circle cx="0" cy="1.5" r="6" fill="#ef4444" stroke={P.outline} strokeWidth="1.6" />
            <path d="M-3 -3.5 Q0 -7 3 -3.5" fill="#22c55e" stroke={P.outline} strokeWidth="1" />
          </g>
        )}
        {type === 'harvest' && product === 'juice' && (
          <g>
            <rect x="-4" y="-3" width="8" height="9" rx="2" fill="#fb923c" stroke={P.outline} strokeWidth="1.5" />
            <rect x="-2.2" y="-7" width="4.4" height="4" rx="1" fill="#fde047" stroke={P.outline} strokeWidth="1.2" />
          </g>
        )}
        {type === 'harvest' && product === 'can' && (
          <g>
            <rect x="-4.5" y="-5" width="9" height="10.5" rx="2" fill="#ef4444" stroke={P.outline} strokeWidth="1.5" />
            <line x1="-4.5" y1="-2" x2="4.5" y2="-2" stroke="#cbd5e1" strokeWidth="2.2" />
          </g>
        )}
        {type === 'harvest' && product === 'coin' && (
          <g>
            <circle cx="0" cy="0" r="6.5" fill="#facc15" stroke={P.outline} strokeWidth="1.6" />
            <text x="0" y="3.5" textAnchor="middle" fontSize="9" fontWeight="900" fill={P.outline}>$</text>
          </g>
        )}
      </g>
    </g>
  );
}

// Compact green circular pie progress gauge matching reference factory dials
function CozyPieProgress({ x, y, pct = 0.72 }) {
  const r = 9.5;
  const circ = 2 * Math.PI * r;
  const dash = circ * Math.max(0.15, Math.min(1, pct));
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <circle cx="0" cy="0" r="12.5" fill="#14532d" stroke="#fff8e7" strokeWidth="2" />
      <circle cx="0" cy="0" r="13.5" fill="none" stroke={P.outline} strokeWidth="1.6" />
      <circle
        cx="0"
        cy="0"
        r={r}
        fill="none"
        stroke="#22c55e"
        strokeWidth="5"
        strokeDasharray={`${dash} ${circ}`}
        transform="rotate(-90)"
        className="et-pie-spin"
      />
      <circle cx="0" cy="0" r="2.8" fill="#dcfce7" />
    </g>
  );
}

// Compact wooden lock price plaque for expansion plots
function WoodenLockPlaque({ x, y, priceText = '85 Xu' }) {
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <rect x="-36" y="-12" width="72" height="24" rx="8" fill="#b87d4b" stroke={P.outline} strokeWidth="2.2" />
      <rect x="-33" y="-9" width="66" height="6" rx="3" fill="#d49a68" opacity="0.55" />
      {/* Mini lock */}
      <g transform="translate(-22, 0)">
        <path d="M-3 -1 L-3 -4.5 A3 3 0 0 1 3 -4.5 L3 -1" fill="none" stroke="#fff8e7" strokeWidth="1.8" />
        <rect x="-4.5" y="-1.5" width="9" height="7" rx="1.8" fill="#fde047" stroke={P.outline} strokeWidth="1.3" />
      </g>
      <text x="6" y="4" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#fff8e7">
        {priceText}
      </text>
    </g>
  );
}

// Helper NPC worker strolling gently along the cream road loop
function HelperWorkerSvg({ spriteKey, avatar, bubbleType = 'happy_blue', duration = 11, delay = 0 }) {
  return (
    <g
      className={spriteKey === 'worker_male' ? 'et-stroll-a' : 'et-stroll-b'}
      style={{ animationDuration: `${duration}s`, animationDelay: `${delay}s`, pointerEvents: 'none' }}
    >
      <g className="et-bob" style={{ animationDuration: '0.85s' }}>
        <IsoSpriteOrFallback
          spriteKey={spriteKey}
          x={-18}
          y={-40}
          width={36}
          height={44}
          fallback={
            <g transform="translate(-19, -46)">
              <ChibiAvatarSvg avatar={avatar} size={38} />
            </g>
          }
        />
        <CozyStatusBubble x={0} y={-50} type={bubbleType} className="" />
      </g>
    </g>
  );
}

// ==========================================
// COZY LANDMARK FALLBACKS (MAIN HALL & WATER TOWER)
// ==========================================
function MainHallFallback() {
  return (
    <g>
      {/* Ground shadow */}
      <ellipse cx="560" cy="142" rx="88" ry="30" fill={P.outline} opacity="0.2" />
      {/* Base hedge & yard */}
      <ellipse cx="486" cy="134" rx="22" ry="12" fill="#6fb042" stroke={P.outline} strokeWidth="2" />
      <ellipse cx="634" cy="134" rx="22" ry="12" fill="#6fb042" stroke={P.outline} strokeWidth="2" />
      {/* Main 2-story cream body */}
      <rect x="492" y="72" width="136" height="66" rx="3" fill={P.wallCream} stroke={P.outline} strokeWidth="2.4" />
      <polygon points="492,72 560,34 628,72" fill={P.wallCream} stroke={P.outline} strokeWidth="2.4" />
      {/* Terracotta shingle roof */}
      <polygon points="480,76 560,24 640,76 626,82 560,38 494,82" fill={P.roofRed} stroke={P.outline} strokeWidth="2.5" strokeLinejoin="round" />
      <polygon points="494,76 560,34 626,76" fill="none" stroke={P.roofDark} strokeWidth="1.5" opacity="0.5" />
      {/* Gable dormer & clock */}
      <rect x="543" y="22" width="34" height="34" rx="3" fill={P.wallCream} stroke={P.outline} strokeWidth="2.2" />
      <polygon points="536,26 560,8 584,26" fill={P.roofRed} stroke={P.outline} strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="560" cy="39" r="9.5" fill="#fff8e7" stroke={P.outline} strokeWidth="2" />
      <line x1="560" y1="39" x2="560" y2="33" stroke={P.outline} strokeWidth="1.8" strokeLinecap="round" />
      <line x1="560" y1="39" x2="564.5" y2="41" stroke={P.outline} strokeWidth="1.8" strokeLinecap="round" />
      {/* Shuttered Windows */}
      {[[506, 86], [596, 86], [506, 112], [596, 112]].map(([wx, wy], i) => (
        <g key={i}>
          <rect x={wx} y={wy} width="18" height="17" rx="2" fill="#8ecae6" stroke={P.outline} strokeWidth="1.8" />
          <line x1={wx + 9} y1={wy} x2={wx + 9} y2={wy + 17} stroke={P.outline} strokeWidth="1.2" />
          <rect x={wx - 4} y={wy} width="4" height="17" fill="#689f38" stroke={P.outline} strokeWidth="1.2" />
          <rect x={wx + 18} y={wy} width="4" height="17" fill="#689f38" stroke={P.outline} strokeWidth="1.2" />
        </g>
      ))}
      {/* Front Door & Steps */}
      <rect x="544" y="102" width="32" height="36" rx="3" fill={P.fenceWood} stroke={P.outline} strokeWidth="2.1" />
      <line x1="560" y1="102" x2="560" y2="138" stroke={P.outline} strokeWidth="1.5" />
      <circle cx="556" cy="121" r="1.8" fill="#fde047" />
      <circle cx="564" cy="121" r="1.8" fill="#fde047" />
      <rect x="537" y="136" width="46" height="7" rx="2" fill="#dfcb9b" stroke={P.outline} strokeWidth="1.8" />
    </g>
  );
}

function WaterTowerFallback() {
  return (
    <g transform="translate(765, 130)">
      <ellipse cx="0" cy="70" rx="34" ry="12" fill={P.outline} opacity="0.2" />
      {/* X-braced timber stilts */}
      <line x1="-22" y1="12" x2="-26" y2="68" stroke={P.outline} strokeWidth="7" strokeLinecap="round" />
      <line x1="-22" y1="12" x2="-26" y2="68" stroke={P.fenceWood} strokeWidth="3.5" strokeLinecap="round" />
      <line x1="22" y1="12" x2="26" y2="68" stroke={P.outline} strokeWidth="7" strokeLinecap="round" />
      <line x1="22" y1="12" x2="26" y2="68" stroke={P.fenceWood} strokeWidth="3.5" strokeLinecap="round" />
      <line x1="0" y1="14" x2="0" y2="72" stroke={P.outline} strokeWidth="7" strokeLinecap="round" />
      <line x1="0" y1="14" x2="0" y2="72" stroke="#855834" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="-24" y1="30" x2="24" y2="54" stroke={P.outline} strokeWidth="3.2" />
      <line x1="24" y1="30" x2="-24" y2="54" stroke={P.outline} strokeWidth="3.2" />
      {/* Platform deck */}
      <rect x="-32" y="8" width="64" height="8" rx="2.5" fill={P.fenceWood} stroke={P.outline} strokeWidth="2" />
      {/* Wooden barrel tank */}
      <rect x="-27" y="-34" width="54" height="44" rx="5" fill={P.roofRed} stroke={P.outline} strokeWidth="2.4" />
      <line x1="-27" y1="-22" x2="27" y2="-22" stroke={P.outline} strokeWidth="2.2" />
      <line x1="-27" y1="-4" x2="27" y2="-4" stroke={P.outline} strokeWidth="2.2" />
      <line x1="-10" y1="-34" x2="-10" y2="10" stroke={P.outline} strokeWidth="1.2" opacity="0.35" />
      <line x1="10" y1="-34" x2="10" y2="10" stroke={P.outline} strokeWidth="1.2" opacity="0.35" />
      {/* Conical roof */}
      <polygon points="-34,-32 0,-56 34,-32" fill={P.roofDark} stroke={P.outline} strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx="0" cy="-58" r="3" fill="#fde047" stroke={P.outline} strokeWidth="1.6" />
    </g>
  );
}

// ==========================================
// MAIN COZY 2D ISOMETRIC MAP COMPONENT
// ==========================================
export default function EssayTownIsoMap({
  activeZone = 'tomato_field',
  avatar = {},
  buildingsBuilt = ['tomato_field'],
  inventory = {},
  isVisitMode = false,
  lastGradeScore = null,
  onClickLockedZone = null,
  onSelectZone = null,
  sentenceScores = {},
  topHud = null,
  unlockedChains = ['tomato_education']
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredZone, setHoveredZone] = useState(null);
  const [playerNode, setPlayerNode] = useState(ZONE_TO_NODE[activeZone] || 'top_left');
  const dragRef = useRef({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });
  const playerNodeRef = useRef(playerNode);

  useEffect(() => {
    playerNodeRef.current = playerNode;
  }, [playerNode]);

  // Step the main Chibi avatar smoothly along cream road waypoints
  const targetNode = ZONE_TO_NODE[activeZone] || 'top_left';
  useEffect(() => {
    const start = playerNodeRef.current;
    if (start === targetNode) return undefined;
    const path = findRoadPath(start, targetNode);
    const steps = path.slice(1);
    if (steps.length === 0) return undefined;
    let idx = 0;
    const timer = setInterval(() => {
      if (idx >= steps.length) {
        clearInterval(timer);
        return;
      }
      setPlayerNode(steps[idx]);
      idx += 1;
    }, 460);
    return () => clearInterval(timer);
  }, [targetNode]);

  const tomatoProgress = useMemo(
    () => ['t1', 't2', 't3', 't4', 't5', 't6'].filter(id => (sentenceScores?.[id] || 0) >= 1).length,
    [sentenceScores]
  );
  const juiceProgress = useMemo(
    () => ['t7', 't8', 't9'].filter(id => (sentenceScores?.[id] || 0) >= 1).length,
    [sentenceScores]
  );
  const canProgress = useMemo(
    () => ['t10', 't11', 't12'].filter(id => (sentenceScores?.[id] || 0) >= 1).length,
    [sentenceScores]
  );
  const wheatProgress = useMemo(
    () => ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'].filter(id => (sentenceScores?.[id] || 0) >= 1).length,
    [sentenceScores]
  );

  const juiceBuilt = buildingsBuilt.includes('juice_factory') || (sentenceScores?.t7 || 0) >= 1;
  const juiceRunning = (sentenceScores?.t8 || 0) >= 1 || (sentenceScores?.t9 || 0) >= 1;
  const canBuilt = buildingsBuilt.includes('can_factory') || (sentenceScores?.t10 || 0) >= 1;
  const canRunning = (sentenceScores?.t11 || 0) >= 1 || (sentenceScores?.t12 || 0) >= 1;
  const wheatUnlocked = unlockedChains.includes('wheat_environment');

  const totalInventoryCount = Object.values(inventory || {}).reduce((acc, v) => acc + (Number(v) || 0), 0);
  const tomatoSpriteKey = tomatoProgress < 3 ? 'plot_weeds' : tomatoProgress < 5 ? 'plot_tomato_growing' : 'plot_tomato_ready';

  const avatarCoords = ROAD_NODES[playerNode] || ROAD_NODES.top_left;
  const workerBubbleType = lastGradeScore !== null && lastGradeScore < 6 ? 'effort' : 'happy';

  const handlePointerDown = (e) => {
    if (e.target.closest?.('[data-et-interactive="true"]')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan({
      x: Math.max(-240, Math.min(240, dragRef.current.originX + dx)),
      y: Math.max(-160, Math.min(160, dragRef.current.originY + dy))
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setZoom(prev => Math.max(0.75, Math.min(1.75, Math.round((prev + delta) * 100) / 100)));
  };

  const resetCamera = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const tooltipContent = useMemo(() => {
    if (!hoveredZone) return null;
    const meta = ZONE_META[hoveredZone];
    if (!meta) return null;
    let progress = '';
    if (hoveredZone === 'tomato_field') progress = `${tomatoProgress}/6 câu`;
    else if (hoveredZone === 'juice_factory') progress = `${juiceProgress}/3 câu`;
    else if (hoveredZone === 'can_factory') progress = `${canProgress}/3 câu`;
    else if (hoveredZone === 'wheat_field') progress = wheatUnlocked ? `${wheatProgress}/8 câu` : 'Chưa mở · 85 Xu';
    else if (hoveredZone === 'delivery_truck') progress = `${totalInventoryCount} món trong kho`;
    return { ...meta, progress };
  }, [hoveredZone, tomatoProgress, juiceProgress, canProgress, wheatProgress, wheatUnlocked, totalInventoryCount]);

  return (
    <div
      className="et-map relative w-full h-[460px] sm:h-[540px] lg:h-[600px] rounded-2xl border-2 border-[#4e342e]/35 overflow-hidden select-none cursor-grab active:cursor-grabbing bg-[#a9d674] shadow-[0_6px_0_rgba(78,52,46,0.18)]"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      style={{ touchAction: 'none' }}
    >
      <style>{`
        @keyframes et-bob {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4.5px); }
        }
        @keyframes et-sway {
          0%, 100% { transform: rotate(-2deg); }
          50% { transform: rotate(2deg); }
        }
        @keyframes et-vibrate {
          0%, 100% { transform: translate(0px, 0px); }
          30% { transform: translate(-0.8px, 0.6px); }
          70% { transform: translate(0.8px, -0.6px); }
        }
        @keyframes et-steam {
          0% { transform: translateY(0px) scale(0.75); opacity: 0.78; }
          100% { transform: translateY(-24px) scale(1.45); opacity: 0; }
        }
        @keyframes et-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes et-belt {
          from { stroke-dashoffset: 0; }
          to { stroke-dashoffset: -20; }
        }
        @keyframes et-pie-spin {
          from { stroke-dashoffset: 0; }
          to { stroke-dashoffset: -32; }
        }
        @keyframes et-stroll-a {
          0% { transform: translate(560px, 235px); }
          33% { transform: translate(355px, 270px); }
          66% { transform: translate(525px, 345px); }
          100% { transform: translate(560px, 235px); }
        }
        @keyframes et-stroll-b {
          0% { transform: translate(530px, 465px); }
          33% { transform: translate(735px, 405px); }
          66% { transform: translate(525px, 345px); }
          100% { transform: translate(530px, 465px); }
        }
        .et-bob { animation: et-bob 1.5s ease-in-out infinite; }
        .et-sway { transform-box: fill-box; transform-origin: bottom center; animation: et-sway 3s ease-in-out infinite; }
        .et-vibrate { animation: et-vibrate 0.3s linear infinite; }
        .et-steam { animation: et-steam 2.3s ease-out infinite; }
        .et-spin { transform-box: fill-box; transform-origin: center; animation: et-spin 5.5s linear infinite; }
        .et-belt { animation: et-belt 0.85s linear infinite; }
        .et-pie-spin { animation: et-pie-spin 2.4s linear infinite; }
        .et-stroll-a { animation: et-stroll-a linear infinite; }
        .et-stroll-b { animation: et-stroll-b linear infinite; }
      `}</style>

      {/* Top Floating Cozy Game HUD Slot */}
      {topHud && (
        <div className="absolute top-3 left-3 right-3 z-30 pointer-events-none">
          {topHud}
        </div>
      )}

      {/* Visit mode badge */}
      {isVisitMode && (
        <div className="absolute bottom-3 left-3 z-20 px-3 py-1 rounded-full bg-[#fff8e7]/95 border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]">
          Chế độ tham quan bạn bè (Chỉ xem)
        </div>
      )}

      {/* Hover Tooltip Pill (only shows when hovering a zone, zero clutter at rest) */}
      {tooltipContent && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-1.5 rounded-full bg-[#fff8e7]/95 border-2 border-[#4e342e] shadow-[0_3px_0_#4e342e] text-xs text-[#4e342e] flex items-center gap-2 whitespace-nowrap">
          <span className="font-extrabold">{tooltipContent.title}</span>
          {tooltipContent.progress && (
            <span className="px-2 py-0.5 rounded-full bg-[#fde047] border border-[#4e342e] font-bold text-[11px]">
              {tooltipContent.progress}
            </span>
          )}
          <span className="hidden sm:inline opacity-80">{tooltipContent.hint}</span>
        </div>
      )}

      {/* Warm Cozy Camera Controls */}
      <div
        className="absolute bottom-3 right-3 z-20 flex items-center gap-1 bg-[#fff8e7]/95 border-2 border-[#4e342e] rounded-full px-1.5 py-1 shadow-[0_3px_0_#4e342e]"
        data-et-interactive="true"
      >
        <button
          type="button"
          onClick={() => setZoom(z => Math.max(0.75, Math.round((z - 0.15) * 100) / 100))}
          className="p-1 rounded-full hover:bg-[#f4e2b8] text-[#4e342e]"
          aria-label="Thu nhỏ bản đồ"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="text-xs font-extrabold tabular-nums px-1 text-[#4e342e]">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom(z => Math.min(1.75, Math.round((z + 0.15) * 100) / 100))}
          className="p-1 rounded-full hover:bg-[#f4e2b8] text-[#4e342e]"
          aria-label="Phóng to bản đồ"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="p-1 rounded-full hover:bg-[#f4e2b8] text-[#4e342e]"
          aria-label="Đặt lại góc nhìn"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Interactive Full-Bleed Pastel Grass Isometric World */}
      <div
        className="w-full h-full flex items-center justify-center transition-transform duration-150 ease-out"
        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
      >
        <svg viewBox="0 0 1120 680" preserveAspectRatio="xMidYMid slice" className="w-full h-full">
          {/* Oversized warm grass background (zero void at any zoom/pan) */}
          <rect x="-700" y="-450" width="2520" height="1600" fill={P.grassBase} />

          {/* Subtle diagonal isometric mowed grass stripes */}
          <g opacity="0.42" fill={P.grassShade}>
            {[-4, -2, 0, 2, 4, 6, 8].map(i => (
              <polygon
                key={i}
                points={`${-500 + i * 240},-300 ${-380 + i * 240},-300 ${650 + i * 240},1050 ${530 + i * 240},1050`}
              />
            ))}
          </g>

          {/* Soft grass highlights & lawn border */}
          <ellipse cx="560" cy="360" rx="465" ry="265" fill={P.grassLight} opacity="0.28" />

          {/* Tiny 3-blade grass tufts */}
          {GRASS_TUFTS.map(([gx, gy], idx) => (
            <path
              key={`tuft-${idx}`}
              d={`M${gx - 4},${gy} L${gx - 6},${gy - 7} M${gx},${gy} L${gx},${gy - 9} M${gx + 4},${gy} L${gx + 6},${gy - 7}`}
              stroke="#7ca84c"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          ))}

          {/* Tiny pastel daisy dots */}
          {DAISY_SPOTS.map(([dx, dy, color], idx) => (
            <g key={`daisy-${idx}`} transform={`translate(${dx}, ${dy})`}>
              <circle cx="0" cy="0" r="3.4" fill={color} stroke={P.outline} strokeWidth="1" />
              <circle cx="0" cy="0" r="1.2" fill="#f59e0b" />
            </g>
          ))}

          {/* Soft shrubs & tree stumps */}
          {BUSH_SPOTS.map(([bx, by], idx) => (
            <g key={`bush-${idx}`} transform={`translate(${bx}, ${by})`}>
              <ellipse cx="2" cy="8" rx="18" ry="8" fill={P.outline} opacity="0.16" />
              <circle cx="-8" cy="2" r="10" fill="#6fb042" stroke={P.outline} strokeWidth="2" />
              <circle cx="8" cy="3" r="9.5" fill="#5e9c37" stroke={P.outline} strokeWidth="2" />
              <circle cx="0" cy="-4" r="12" fill="#7fc24f" stroke={P.outline} strokeWidth="2" />
              <circle cx="-4" cy="-7" r="4" fill="#b4e187" opacity="0.65" />
            </g>
          ))}
          {STUMP_SPOTS.map(([sx, sy], idx) => (
            <g key={`stump-${idx}`} transform={`translate(${sx}, ${sy})`}>
              <ellipse cx="2" cy="6" rx="11" ry="5" fill={P.outline} opacity="0.18" />
              <rect x="-8" y="-6" width="16" height="11" rx="3" fill={P.fenceWood} stroke={P.outline} strokeWidth="2" />
              <ellipse cx="0" cy="-6" rx="8" ry="4" fill="#dfcb9b" stroke={P.outline} strokeWidth="1.8" />
              <ellipse cx="0" cy="-6" rx="3.5" ry="1.6" fill="none" stroke={P.fenceWood} strokeWidth="1.1" />
            </g>
          ))}

          {/* Cozy cream dirt road network with soft green grass border */}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            {/* Layer 1: soft grass edge */}
            {[
              'M560,150 L560,235',
              'M560,235 L355,270 L315,395 L360,520 L530,465 L725,515 L735,405 L755,295 L560,235',
              'M560,235 L525,345 L530,465',
              'M315,395 L525,345 L735,405',
              'M195,595 L360,520',
              'M560,235 L730,195'
            ].map((d, i) => (
              <path key={`edge-${i}`} d={d} stroke={P.roadGrassEdge} strokeWidth="46" />
            ))}
            {/* Layer 2: warm road shoulder */}
            {[
              'M560,150 L560,235',
              'M560,235 L355,270 L315,395 L360,520 L530,465 L725,515 L735,405 L755,295 L560,235',
              'M560,235 L525,345 L530,465',
              'M315,395 L525,345 L735,405',
              'M195,595 L360,520',
              'M560,235 L730,195'
            ].map((d, i) => (
              <path key={`shld-${i}`} d={d} stroke={P.roadEdge} strokeWidth="38" />
            ))}
            {/* Layer 3: cream main road */}
            {[
              'M560,150 L560,235',
              'M560,235 L355,270 L315,395 L360,520 L530,465 L725,515 L735,405 L755,295 L560,235',
              'M560,235 L525,345 L530,465',
              'M315,395 L525,345 L735,405',
              'M195,595 L360,520',
              'M560,235 L730,195'
            ].map((d, i) => (
              <path key={`road-${i}`} d={d} stroke={P.roadFill} strokeWidth="31" />
            ))}
          </g>

          {/* Subtle stepping pebbles on the cream road */}
          {[[560, 200], [450, 255], [648, 265], [420, 370], [630, 375], [450, 492], [620, 490], [285, 555]].map(([px, py], idx) => (
            <ellipse key={`peb-${idx}`} cx={px} cy={py} rx="6" ry="3" fill={P.roadEdge} opacity="0.7" />
          ))}

          {/* Top-back decorative trees */}
          {PERIMETER_TREES.slice(0, 6).map(([tx, ty, sc], i) => (
            <g key={`tree-b-${i}`} transform={`translate(${tx}, ${ty}) scale(${sc})`} className="et-sway" style={{ animationDelay: `${i * 0.45}s` }}>
              <ellipse cx="4" cy="18" rx="18" ry="8" fill={P.outline} opacity="0.18" />
              <rect x="-6" y="-2" width="12" height="20" rx="3" fill={P.fenceWood} stroke={P.outline} strokeWidth="2.1" />
              <circle cx="0" cy="-16" r="21" fill="#6fb042" stroke={P.outline} strokeWidth="2.2" />
              <circle cx="-8" cy="-21" r="10" fill="#a2d96c" opacity="0.75" />
            </g>
          ))}

          {/* TOP LANDMARKS: MAIN HALL & WATER TOWER */}
          <IsoSpriteOrFallback
            spriteKey="main_hall"
            x={472}
            y={12}
            width={176}
            height={146}
            fallback={<MainHallFallback />}
          />
          <IsoSpriteOrFallback
            spriteKey="water_tower"
            x={710}
            y={64}
            width={110}
            height={140}
            fallback={<WaterTowerFallback />}
          />

          {/* ZONE 1: TOMATO FIELD (Sprite-first .webp plots!) */}
          <g
            data-et-interactive="true"
            className="cursor-pointer"
            onClick={() => onSelectZone?.('tomato_field')}
            onMouseEnter={() => setHoveredZone('tomato_field')}
            onMouseLeave={() => setHoveredZone(null)}
          >
            {/* Unified soft drop shadow under plot */}
            <polygon points={isoPoly([isoPt(240, 295, -80, -68), isoPt(240, 295, 80, -68), isoPt(240, 295, 80, 68), isoPt(240, 295, -80, 68)])} fill={P.outline} opacity="0.15" transform="translate(5, 8)" />
            <IsoSpriteOrFallback
              spriteKey={tomatoSpriteKey}
              x={116}
              y={198}
              width={248}
              height={186}
              fallback={
                <IsoWoodenFencePlot cx={240} cy={292} sizeU={126} sizeV={106} groundFill={tomatoProgress < 3 ? '#9dbb61' : '#8d5b35'}>
                  {tomatoProgress >= 3 ? (
                    [0, 1, 2].map(row => (
                      <g key={row}>
                        {[0, 1, 2].map(col => {
                          const [px, py] = isoPt(240, 292, -32 + col * 32, -26 + row * 26);
                          return (
                            <g key={col} className="et-sway" style={{ animationDelay: `${(row + col) * 0.2}s` }}>
                              <circle cx={px} cy={py - 4} r="8.5" fill="#5da637" stroke={P.outline} strokeWidth="1.6" />
                              {tomatoProgress >= 5 && (
                                <>
                                  <circle cx={px - 3} cy={py - 3} r="3.2" fill="#ef4444" stroke={P.outline} strokeWidth="1" />
                                  <circle cx={px + 3} cy={py - 1} r="3" fill="#dc2626" stroke={P.outline} strokeWidth="1" />
                                </>
                              )}
                            </g>
                          );
                        })}
                      </g>
                    ))
                  ) : (
                    <>
                      <circle cx="220" cy="285" r="10" fill="#7da348" stroke={P.outline} strokeWidth="1.6" />
                      <circle cx="262" cy="296" r="12" fill="#6d913e" stroke={P.outline} strokeWidth="1.6" />
                      <rect x="234" y="274" width="14" height="10" rx="2" fill={P.fenceWood} stroke={P.outline} strokeWidth="1.6" />
                    </>
                  )}
                </IsoWoodenFencePlot>
              }
            />
            {tomatoProgress < 6 ? (
              <CozyStatusBubble x={240} y={208} type="task" />
            ) : (
              <CozyStatusBubble x={240} y={208} type="harvest" product="tomato" />
            )}
          </g>

          {/* ZONE 2: OPEN-ROOF TOMATO JUICE FACTORY */}
          <g
            data-et-interactive="true"
            className={`cursor-pointer ${juiceRunning ? 'et-vibrate' : ''}`}
            onClick={() => onSelectZone?.('juice_factory')}
            onMouseEnter={() => setHoveredZone('juice_factory')}
            onMouseLeave={() => setHoveredZone(null)}
          >
            <IsoSpriteOrFallback
              spriteKey={juiceBuilt ? 'factory_juice_active' : 'factory_juice_locked'}
              x={448}
              y={192}
              width={210}
              height={165}
              fallback={
                <IsoOpenRoofWorkshop
                  cx={552}
                  cy={285}
                  u={126}
                  v={92}
                  floorFill={juiceBuilt ? '#ead1a2' : '#d2c29d'}
                  wallOuter={juiceBuilt ? P.roofRed : P.fenceWood}
                  wallShade={juiceBuilt ? P.roofDark : P.fenceDark}
                >
                  {juiceBuilt ? (
                    <g>
                      {/* Warm wooden conveyor belt inside workshop */}
                      <line x1="504" y1="286" x2="594" y2="270" stroke={P.outline} strokeWidth="13" strokeLinecap="round" />
                      <line x1="504" y1="286" x2="594" y2="270" stroke="#94a3b8" strokeWidth="7" strokeDasharray="5 5" className={juiceRunning ? 'et-belt' : ''} strokeLinecap="round" />
                      {/* 3 compact juicer machines */}
                      {[518, 548, 578].map((mx, i) => (
                        <g key={i} transform={`translate(${mx}, ${266 - i * 4})`}>
                          <rect x="-10" y="-16" width="20" height="22" rx="3" fill="#fff8e7" stroke={P.outline} strokeWidth="1.9" />
                          <rect x="-7" y="-12" width="14" height="9" rx="2" fill="#fb923c" stroke={P.outline} strokeWidth="1.3" />
                          <circle cx="0" cy="2" r="2.2" fill={juiceRunning ? '#22c55e' : '#facc15'} />
                        </g>
                      ))}
                      {/* Tomato crates */}
                      <rect x="496" y="264" width="15" height="12" rx="2" fill="#c9935d" stroke={P.outline} strokeWidth="1.5" />
                      <circle cx="501" cy="264" r="3" fill="#ef4444" />
                      <circle cx="507" cy="264" r="3" fill="#ef4444" />
                      {juiceRunning && (
                        <>
                          <circle cx="582" cy="240" r="6" fill="#fff8e7" className="et-steam" />
                          <circle cx="588" cy="236" r="5" fill="#fff8e7" className="et-steam" style={{ animationDelay: '-1s' }} />
                        </>
                      )}
                    </g>
                  ) : (
                    <g>
                      {/* Timber construction stacks */}
                      <rect x="520" y="274" width="32" height="8" rx="2" fill="#b87d4b" stroke={P.outline} strokeWidth="1.7" />
                      <rect x="528" y="267" width="32" height="8" rx="2" fill="#c9935d" stroke={P.outline} strokeWidth="1.7" />
                      <rect x="572" y="270" width="18" height="16" rx="2" fill="#d49a68" stroke={P.outline} strokeWidth="1.7" />
                    </g>
                  )}
                </IsoOpenRoofWorkshop>
              }
            />
            {juiceRunning ? (
              <>
                <CozyPieProgress x={530} y={244} pct={0.78} />
                <CozyPieProgress x={568} y={236} pct={0.56} />
                {(inventory?.tomato_juice || 0) > 0 && (
                  <CozyStatusBubble x={595} y={214} type="harvest" product="juice" />
                )}
              </>
            ) : (
              <CozyStatusBubble x={552} y={218} type="task" />
            )}
          </g>

          {/* ZONE 3: OPEN-ROOF TOMATO CANNING FACTORY */}
          <g
            data-et-interactive="true"
            className={`cursor-pointer ${canRunning ? 'et-vibrate' : ''}`}
            onClick={() => onSelectZone?.('can_factory')}
            onMouseEnter={() => setHoveredZone('can_factory')}
            onMouseLeave={() => setHoveredZone(null)}
          >
            <IsoSpriteOrFallback
              spriteKey={canBuilt ? 'factory_can_active' : 'factory_can_locked'}
              x={748}
              y={260}
              width={210}
              height={165}
              fallback={
                <IsoOpenRoofWorkshop
                  cx={850}
                  cy={352}
                  u={126}
                  v={94}
                  floorFill={canBuilt ? '#c7dce8' : '#d2c29d'}
                  wallOuter={canBuilt ? P.roofRed : P.fenceWood}
                  wallShade={canBuilt ? P.roofDark : P.fenceDark}
                  wallInner="#f3e6ca"
                >
                  {canBuilt ? (
                    <g>
                      {/* Canning line conveyor */}
                      <line x1="798" y1="354" x2="896" y2="336" stroke={P.outline} strokeWidth="13" strokeLinecap="round" />
                      <line x1="798" y1="354" x2="896" y2="336" stroke="#cbd5e1" strokeWidth="7" strokeDasharray="5 5" className={canRunning ? 'et-belt' : ''} strokeLinecap="round" />
                      {/* White canning machine units */}
                      {[814, 846, 878].map((mx, i) => (
                        <g key={i} transform={`translate(${mx}, ${334 - i * 4})`}>
                          <rect x="-11" y="-17" width="22" height="24" rx="3" fill="#fff8e7" stroke={P.outline} strokeWidth="1.9" />
                          <rect x="-7" y="-12" width="14" height="8" rx="1.5" fill="#ef4444" stroke={P.outline} strokeWidth="1.3" />
                          <rect x="-7" y="-2" width="14" height="4" fill="#94a3b8" />
                        </g>
                      ))}
                      {/* Stacked red tomato cans */}
                      <rect x="890" y="346" width="10" height="12" rx="2" fill="#ef4444" stroke={P.outline} strokeWidth="1.4" />
                      <rect x="901" y="342" width="10" height="12" rx="2" fill="#ef4444" stroke={P.outline} strokeWidth="1.4" />
                    </g>
                  ) : (
                    <g>
                      <rect x="815" y="342" width="38" height="9" rx="2" fill="#b87d4b" stroke={P.outline} strokeWidth="1.7" />
                      <rect x="862" y="336" width="20" height="18" rx="2" fill="#d49a68" stroke={P.outline} strokeWidth="1.7" />
                    </g>
                  )}
                </IsoOpenRoofWorkshop>
              }
            />
            {canRunning ? (
              <>
                <CozyPieProgress x={826} y={310} pct={0.85} />
                <CozyPieProgress x={864} y={302} pct={0.62} />
                {(inventory?.tomato_can || 0) > 0 && (
                  <CozyStatusBubble x={894} y={280} type="harvest" product="can" />
                )}
              </>
            ) : (
              <CozyStatusBubble x={850} y={286} type="task" />
            )}
          </g>

          {/* ZONE 4: WHEAT FIELD & BAKERY (Unlockable Chain #2 - 85 Xu) */}
          <g
            data-et-interactive="true"
            className="cursor-pointer"
            onClick={() => (wheatUnlocked ? onSelectZone?.('wheat_field') : onClickLockedZone?.('wheat_environment'))}
            onMouseEnter={() => setHoveredZone('wheat_field')}
            onMouseLeave={() => setHoveredZone(null)}
          >
            <IsoSpriteOrFallback
              spriteKey={wheatUnlocked ? 'zone_bakery_active' : 'zone_bakery_locked'}
              x={135}
              y={345}
              width={210}
              height={160}
              fallback={
                <IsoWoodenFencePlot cx={240} cy={432} sizeU={112} sizeV={92} groundFill={wheatUnlocked ? '#f0d473' : '#96c260'}>
                  {wheatUnlocked ? (
                    <g>
                      {/* Golden wheat stalks */}
                      {[202, 220, 238, 256].map((wx, i) => (
                        <g key={i} className="et-sway" style={{ animationDelay: `${i * 0.25}s` }}>
                          <rect x={wx} y="422" width="7" height="22" rx="3" fill="#eab308" stroke={P.outline} strokeWidth="1.4" />
                        </g>
                      ))}
                      {/* Cute mini wooden windmill */}
                      <g transform="translate(268, 405)">
                        <polygon points="-12,26 -7,-16 7,-16 12,26" fill={P.wallCream} stroke={P.outline} strokeWidth="2" />
                        <g transform="translate(0, -10)">
                          <g className="et-spin">
                            <rect x="-3" y="-22" width="6" height="44" rx="2" fill={P.fenceWood} stroke={P.outline} strokeWidth="1.4" />
                            <rect x="-22" y="-3" width="44" height="6" rx="2" fill={P.fenceWood} stroke={P.outline} strokeWidth="1.4" />
                          </g>
                        </g>
                      </g>
                    </g>
                  ) : (
                    <g>
                      {/* Clean golden hay bales + wooden crate */}
                      <ellipse cx="222" cy="432" rx="14" ry="9" fill="#eab308" stroke={P.outline} strokeWidth="1.8" />
                      <ellipse cx="250" cy="422" rx="13" ry="8" fill="#facc15" stroke={P.outline} strokeWidth="1.8" />
                      <rect x="248" y="438" width="16" height="14" rx="2" fill="#c9935d" stroke={P.outline} strokeWidth="1.7" />
                    </g>
                  )}
                </IsoWoodenFencePlot>
              }
            />
            {wheatUnlocked ? (
              <CozyStatusBubble x={240} y={358} type="task" />
            ) : (
              <WoodenLockPlaque x={240} y={422} priceText="85 Xu" />
            )}
          </g>

          {/* EXPANSION ZONE 3: DAIRY & CHEESE (220 Xu - clean fenced pasture) */}
          <g
            data-et-interactive="true"
            className="cursor-pointer"
            onMouseEnter={() => setHoveredZone('dairy_locked')}
            onMouseLeave={() => setHoveredZone(null)}
          >
            <IsoSpriteOrFallback
              spriteKey="zone_dairy_locked"
              x={728}
              y={428}
              width={190}
              height={145}
              fallback={
                <IsoWoodenFencePlot cx={824} cy={502} sizeU={108} sizeV={86} groundFill="#96c260">
                  {/* Milk churns & wooden water trough */}
                  <rect x="795" y="488" width="34" height="14" rx="3" fill={P.fenceWood} stroke={P.outline} strokeWidth="1.8" />
                  <rect x="799" y="490" width="26" height="6" rx="2" fill="#7dd3fc" />
                  <rect x="840" y="492" width="10" height="15" rx="3" fill="#fff8e7" stroke={P.outline} strokeWidth="1.6" />
                  <rect x="853" y="496" width="10" height="15" rx="3" fill="#e2e8f0" stroke={P.outline} strokeWidth="1.6" />
                </IsoWoodenFencePlot>
              }
            />
            <WoodenLockPlaque x={824} y={492} priceText="220 Xu" />
          </g>

          {/* EXPANSION ZONE 4: COFFEE & CAFE (380 Xu - clean fenced garden) */}
          <g
            data-et-interactive="true"
            className="cursor-pointer"
            onMouseEnter={() => setHoveredZone('cafe_locked')}
            onMouseLeave={() => setHoveredZone(null)}
          >
            <IsoSpriteOrFallback
              spriteKey="zone_cafe_locked"
              x={518}
              y={472}
              width={186}
              height={142}
              fallback={
                <IsoWoodenFencePlot cx={610} cy={546} sizeU={104} sizeV={84} groundFill="#96c260">
                  {/* Coffee barrels & cute sapling */}
                  <rect x="584" y="538" width="14" height="17" rx="4" fill={P.fenceWood} stroke={P.outline} strokeWidth="1.8" />
                  <rect x="601" y="544" width="14" height="17" rx="4" fill={P.fenceDark} stroke={P.outline} strokeWidth="1.8" />
                  <circle cx="628" cy="532" r="10" fill="#5da637" stroke={P.outline} strokeWidth="1.8" />
                  <rect x="625" y="541" width="6" height="10" rx="2" fill="#c9935d" stroke={P.outline} strokeWidth="1.4" />
                </IsoWoodenFencePlot>
              }
            />
            <WoodenLockPlaque x={610} y={536} priceText="380 Xu" />
          </g>

          {/* DELIVERY BUS / TRUCK AT BOTTOM-LEFT ENTRANCE (Sprite-first .webp!) */}
          <g
            data-et-interactive="true"
            className="cursor-pointer"
            onClick={() => onSelectZone?.('delivery_truck')}
            onMouseEnter={() => setHoveredZone('delivery_truck')}
            onMouseLeave={() => setHoveredZone(null)}
          >
            <g className="et-bob" style={{ animationDuration: '2.8s' }}>
              <ellipse cx="240" cy="602" rx="68" ry="24" fill={P.outline} opacity="0.2" />
              <IsoSpriteOrFallback
                spriteKey="delivery_truck"
                x={145}
                y={462}
                width={175}
                height={158}
                fallback={
                  <g transform="translate(185, 520)">
                    <rect x="0" y="0" width="84" height="44" rx="10" fill={P.wallCream} stroke={P.outline} strokeWidth="2.4" />
                    <rect x="48" y="8" width="28" height="22" rx="5" fill="#bae6fd" stroke={P.outline} strokeWidth="2" />
                    <circle cx="20" cy="46" r="10" fill="#6b5344" stroke={P.outline} strokeWidth="2.2" />
                    <circle cx="66" cy="46" r="10" fill="#6b5344" stroke={P.outline} strokeWidth="2.2" />
                  </g>
                }
              />
            </g>
            {totalInventoryCount > 0 && (
              <CozyStatusBubble x={256} y={462} type="harvest" product="coin" />
            )}
          </g>

          {/* WOODEN ENTRANCE SIGN "ESSAYTOWN" */}
          <g transform="translate(362, 578)">
            <polygon points="-50,12 50,12 56,22 -44,22" fill={P.outline} opacity="0.2" />
            <rect x="-44" y="0" width="8" height="22" rx="2" fill={P.fenceDark} stroke={P.outline} strokeWidth="2" />
            <rect x="36" y="0" width="8" height="22" rx="2" fill={P.fenceDark} stroke={P.outline} strokeWidth="2" />
            <rect x="-52" y="-22" width="104" height="28" rx="6" fill={P.fenceWood} stroke={P.outline} strokeWidth="2.4" />
            <rect x="-47" y="-17" width="94" height="18" rx="3" fill="#b87d4b" stroke={P.outline} strokeWidth="1.2" />
            <text x="0" y="-4" textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#fff8e7" letterSpacing="0.8">
              ESSAYTOWN
            </text>
          </g>

          {/* Strolling Helper Chibi Workers along cream road loop */}
          <HelperWorkerSvg
            spriteKey="worker_male"
            avatar={{ skin: 'light', hairStyle: 'short', hairColor: 'brown', outfit: 'farmer', accessory: 'straw_hat' }}
            bubbleType="happy_blue"
            duration={13}
            delay={0}
          />
          {juiceBuilt && (
            <HelperWorkerSvg
              spriteKey="worker_female"
              avatar={{ skin: 'fair', hairStyle: 'ponytail', hairColor: 'blonde', outfit: 'chef', accessory: 'none' }}
              bubbleType="happy"
              duration={15}
              delay={-4}
            />
          )}

          {/* Main Player Chibi Avatar (reflects Wardrobe edits, walks along roads) */}
          <g
            transform={`translate(${avatarCoords.x}, ${avatarCoords.y})`}
            style={{ transition: 'transform 0.44s linear', pointerEvents: 'none' }}
          >
            <g className="et-bob" style={{ animationDuration: '1.15s' }}>
              <foreignObject x="-26" y="-64" width="52" height="66" style={{ overflow: 'visible' }}>
                <div className="flex items-center justify-center">
                  <ChibiAvatarSvg avatar={avatar} size={50} />
                </div>
              </foreignObject>
              <CozyStatusBubble x={0} y={-76} type={workerBubbleType} className="" />
            </g>
          </g>

          {/* Front-corner framing trees for depth */}
          {PERIMETER_TREES.slice(6).map(([tx, ty, sc], i) => (
            <g key={`tree-f-${i}`} transform={`translate(${tx}, ${ty}) scale(${sc})`} className="et-sway" style={{ animationDelay: `${i * 0.5}s`, pointerEvents: 'none' }}>
              <ellipse cx="4" cy="18" rx="18" ry="8" fill={P.outline} opacity="0.18" />
              <rect x="-6" y="-2" width="12" height="20" rx="3" fill={P.fenceWood} stroke={P.outline} strokeWidth="2.1" />
              <circle cx="0" cy="-16" r="22" fill="#6fb042" stroke={P.outline} strokeWidth="2.2" />
              <circle cx="-8" cy="-22" r="10" fill="#a2d96c" opacity="0.72" />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
