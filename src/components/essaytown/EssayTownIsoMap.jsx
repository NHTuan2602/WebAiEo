import { useMemo, useState } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { ESSAY_TOWN_PLOT_COSTS, ESSAY_TOWN_WARDROBE } from '../../constants/essayTownData';
import { ESSAY_TOWN_PALETTE as P, IsoSpriteOrFallback } from './essayTownSprites';

function formatTimerShort(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function FarmPlotBadge({ x, y, plot, index, nowMs, productKind = 'tomato', showCost = true }) {
  if (!plot || !plot.unlocked) {
    const cost = ESSAY_TOWN_PLOT_COSTS[index] ?? 85;
    return (
      <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
        <rect x="-34" y="-12" width="68" height="24" rx="8" fill="#b87d4b" stroke={P.outline} strokeWidth="2.2" />
        <text x="0" y="4" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#fff8e7">
          {showCost ? `Mở · ${cost} Xu` : 'Chưa mở'}
        </text>
      </g>
    );
  }
  if (plot.state === 'empty') {
    return <CozyStatusBubble x={x} y={y - 6} type="task" />;
  }
  if (plot.state === 'planted') {
    return (
      <g transform={`translate(${x}, ${y - 6})`} style={{ pointerEvents: 'none' }}>
        <g className="et-bob">
          <polygon points="-4,10 4,10 0,18" fill="#38bdf8" stroke={P.outline} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="0" cy="0" r="13.5" fill="#38bdf8" stroke={P.outline} strokeWidth="2.2" />
          <path d="M0 -7 Q6 1 0 7 Q-6 1 0 -7 Z" fill="#e0f2fe" stroke={P.outline} strokeWidth="1.6" />
        </g>
      </g>
    );
  }
  const remainMs = Math.max(0, (plot.readyAtMs || 0) - nowMs);
  if (remainMs > 0) {
    return (
      <g transform={`translate(${x}, ${y - 4})`} style={{ pointerEvents: 'none' }}>
        <rect x="-30" y="-12" width="60" height="24" rx="10" fill="#14532d" stroke="#fff8e7" strokeWidth="2" />
        <rect x="-31" y="-13" width="62" height="26" rx="11" fill="none" stroke={P.outline} strokeWidth="1.8" />
        <text x="0" y="4" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#dcfce7">
          {formatTimerShort(remainMs)}
        </text>
      </g>
    );
  }
  return <CozyStatusBubble x={x} y={y - 6} type="harvest" product={productKind} />;
}

function FactoryLevelBadge({ x, y, level = 1 }) {
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <rect x="-22" y="-10" width="44" height="20" rx="8" fill={level >= 3 ? '#fde047' : '#fff8e7'} stroke={P.outline} strokeWidth="2" />
      <text x="0" y="4" textAnchor="middle" fontSize="10" fontWeight="900" fill={P.outline}>
        Lv.{level}
      </text>
    </g>
  );
}

// ==========================================
// REGION DEFINITIONS & ROAD GRAPH
// ==========================================
const TOMATO_IDS = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', 't10', 't11', 't12'];
const WHEAT_IDS = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'];

const REGIONS = [
  { id: 'tomato_education', shortLabel: 'Vùng 1: Cà chua', title: 'Tomato Farm', total: 12, unlockCost: 0 },
  { id: 'wheat_environment', shortLabel: 'Vùng 2: Bánh mì', title: 'Bakery Valley', total: 8, unlockCost: 85 },
  { id: 'dairy_cheese', shortLabel: 'Vùng 3: Phô mai', title: 'Dairy Farm', total: 0, unlockCost: 220, preview: true },
  { id: 'coffee_cafe', shortLabel: 'Vùng 4: Cà phê', title: 'Pumpkin & Cafe', total: 0, unlockCost: 380, preview: true }
];

const TOMATO_ROAD_NODES = {
  plots_top: { x: 300, y: 248 },
  tomato_entry: { x: 378, y: 392 },
  tomato_mid: { x: 560, y: 455 },
  tomato_exit: { x: 742, y: 425 },
  truck_stop: { x: 855, y: 492 },
  plots_bot: { x: 280, y: 505 }
};

const TOMATO_ZONE_TO_NODE = {
  tomato_field: 'plots_top',
  juice_factory: 'tomato_entry',
  can_factory: 'tomato_exit',
  delivery_truck: 'truck_stop'
};

const WHEAT_ZONE_TO_NODE = {
  wheat_field: 'plots_top',
  bakery: 'tomato_mid',
  delivery_truck: 'truck_stop'
};

const ZONE_META = {
  tomato_field: { title: 'Ruộng Cà chua', hint: 'Bấm để dọn cỏ, gieo trồng & thu hoạch' },
  juice_factory: { title: 'Xưởng Cắt Mái: Ép Cà chua', hint: 'Bấm để xây & chạy băng chuyền rửa / ép nước' },
  can_factory: { title: 'Dây Chuyền Đóng Lon & Xuất Hàng', hint: 'Bấm để đóng hộp & đẩy thùng ra xe tải' },
  delivery_truck: { title: 'Xe Tải Giao Hàng', hint: 'Bấm để bán nông sản & mở vùng đất mới' },
  wheat_field: { title: 'Ruộng Lúa mì Vàng', hint: 'Bấm để trồng & thu hoạch lúa mì (Vùng 2)' },
  bakery: { title: 'Lò Bánh Mì Khổng Lồ', hint: 'Bấm để chạy băng chuyền xay bột & nướng bánh' }
};

const GRASS_TUFTS = [
  [70, 125], [160, 155], [405, 118], [725, 125], [960, 150], [1045, 225],
  [85, 315], [1035, 365], [115, 560], [450, 610], [670, 615], [995, 585]
];

const DAISY_SPOTS = [
  [125, 185, '#fff8e7'], [340, 145, '#fde68a'], [825, 140, '#fff8e7'], [980, 210, '#fde68a'],
  [145, 425, '#fff8e7'], [945, 395, '#fde68a'], [395, 575, '#fff8e7'], [780, 585, '#fde68a']
];

const TREES_BACK = [
  [88, 138, 1.0], [178, 108, 0.88], [935, 118, 0.92], [1032, 162, 1.02]
];

// ==========================================
// MYSTERY FARM SQUISHY BEAN-CHIBI AVATAR
// Wide marshmallow head, simple wide-set dot eyes, stubby round bean torso, thick #4e342e outline.
// ==========================================
export function ChibiAvatarSvg({ avatar = {}, size = 50, pose = 'idle', className = '' }) {
  const skinHex = (ESSAY_TOWN_WARDROBE.skins.find(s => s.id === avatar?.skin) || ESSAY_TOWN_WARDROBE.skins[0]).hex;
  const hairHex = (ESSAY_TOWN_WARDROBE.hairColors.find(h => h.id === avatar?.hairColor) || ESSAY_TOWN_WARDROBE.hairColors[0]).hex;
  const outfit = ESSAY_TOWN_WARDROBE.outfits.find(o => o.id === avatar?.outfit) || ESSAY_TOWN_WARDROBE.outfits[0];
  const hairStyle = avatar?.hairStyle || 'bob';
  const acc = avatar?.accessory || 'none';
  const ink = P.outline;
  const isFarmerPlaid = outfit.id === 'farmer';

  return (
    <svg width={size} height={size} viewBox="0 0 64 68" className={className} aria-hidden="true">
      {/* Ground shadow */}
      <ellipse cx="32" cy="61" rx="15" ry="5" fill={ink} opacity="0.24" />

      {/* Stubby little boots */}
      <ellipse cx="24" cy="56" rx="5.2" ry="4" fill="#7a5030" stroke={ink} strokeWidth="2.1" />
      <ellipse cx="40" cy="56" rx="5.2" ry="4" fill="#7a5030" stroke={ink} strokeWidth="2.1" />

      {/* Compact round bean torso */}
      <path
        d="M17 41 C17 34, 47 34, 47 41 L48 52 C48 56, 16 56, 16 52 Z"
        fill={isFarmerPlaid ? '#d96b52' : outfit.color}
        stroke={ink}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Cozy plaid lines for farmer overalls */}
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

      {/* Stubby arms matching pose */}
      {pose === 'carry' ? (
        <g>
          <ellipse cx="18" cy="46" rx="4.6" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" />
          <ellipse cx="46" cy="46" rx="4.6" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" />
          {/* Wooden harvest basket held in front */}
          <rect x="20" y="42" width="24" height="12" rx="3" fill="#c9935d" stroke={ink} strokeWidth="2" />
          <circle cx="27" cy="42" r="3.6" fill="#ef4444" stroke={ink} strokeWidth="1.3" />
          <circle cx="32" cy="41" r="3.8" fill="#dc2626" stroke={ink} strokeWidth="1.3" />
          <circle cx="37" cy="42" r="3.6" fill="#ef4444" stroke={ink} strokeWidth="1.3" />
        </g>
      ) : pose === 'work' ? (
        <g>
          <ellipse cx="15" cy="43" rx="4.8" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" transform="rotate(-22 15 43)" />
          <ellipse cx="49" cy="46" rx="4.8" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" transform="rotate(20 49 46)" />
        </g>
      ) : (
        <g>
          <ellipse cx="14.5" cy="46" rx="4.5" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" />
          <ellipse cx="49.5" cy="46" rx="4.5" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" />
        </g>
      )}

      {/* Back hair */}
      {hairStyle === 'ponytail' && (
        <ellipse cx="50" cy="24" rx="6.5" ry="9" fill={hairHex} stroke={ink} strokeWidth="2.1" transform="rotate(20 50 24)" />
      )}
      {hairStyle === 'bob' && (
        <rect x="11" y="13" width="42" height="25" rx="14" fill={hairHex} stroke={ink} strokeWidth="2.3" />
      )}
      {hairStyle === 'bun' && (
        <circle cx="32" cy="8.5" r="7.5" fill={hairHex} stroke={ink} strokeWidth="2.1" />
      )}

      {/* Squishy marshmallow bean head */}
      <rect x="13" y="12" width="38" height="27.5" rx="14" fill={skinHex} stroke={ink} strokeWidth="2.5" />

      {/* Soft rounded bangs */}
      <path
        d="M13 24 C13 10, 51 10, 51 24 C47 17.5, 42 18, 38 20 C34 15.5, 29 16, 25 20 C21 17.5, 16.5 18, 13 24 Z"
        fill={hairHex}
        stroke={ink}
        strokeWidth="2.1"
        strokeLinejoin="round"
      />

      {/* Mystery Farm signature wide-set simple dot eyes & rosy ovals */}
      <circle cx="24" cy="27.5" r="2.3" fill={ink} />
      <circle cx="40" cy="27.5" r="2.3" fill={ink} />
      <ellipse cx="19.5" cy="31" rx="3" ry="1.6" fill="#fca5a5" opacity="0.85" />
      <ellipse cx="44.5" cy="31" rx="3" ry="1.6" fill="#fca5a5" opacity="0.85" />
      <path d="M29.5 32 Q32 34.5 34.5 32" fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" />

      {/* Cute hats & accessories */}
      {acc === 'glasses' && (
        <g fill="none" stroke={ink} strokeWidth="1.9">
          <circle cx="24" cy="27.5" r="5" />
          <circle cx="40" cy="27.5" r="5" />
          <line x1="29" y1="27.5" x2="35" y2="27.5" />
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
    </svg>
  );
}

// ==========================================
// REUSABLE COZY UI PRIMITIVES (BUBBLES, GEARS, BELTS)
// ==========================================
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
        <polygon points="-4,10 4,10 0,18" fill={bg} stroke={P.outline} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="0" cy="0" r="13.5" fill={bg} stroke={P.outline} strokeWidth="2.2" />
        <circle cx="0" cy="0" r="10.2" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.55" />
        {type === 'task' && (
          <g>
            <rect x="-2.2" y="-7.5" width="4.4" height="9.5" rx="2" fill={P.outline} />
            <circle cx="0" cy="5.8" r="2.2" fill={P.outline} />
          </g>
        )}
        {(type === 'happy' || type === 'happy_blue') && (
          <g>
            <circle cx="-4" cy="-2" r="1.7" fill={P.outline} />
            <circle cx="4" cy="-2" r="1.7" fill={P.outline} />
            <path d="M-5.5 2.6 Q0 7.2 5.5 2.6" fill="none" stroke={P.outline} strokeWidth="2" strokeLinecap="round" />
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
        {type === 'harvest' && product === 'bread' && (
          <g>
            <ellipse cx="0" cy="1" rx="6.5" ry="4.5" fill="#e6a84c" stroke={P.outline} strokeWidth="1.5" />
            <line x1="-2.5" y1="-1" x2="-1" y2="3" stroke={P.outline} strokeWidth="1.2" />
            <line x1="1.5" y1="-1" x2="3" y2="3" stroke={P.outline} strokeWidth="1.2" />
          </g>
        )}
      </g>
    </g>
  );
}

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

function GearCog({ cx, cy, r = 10, fill = '#cbd5e1', speed = '5s', reverse = false }) {
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      <g className={reverse ? 'et-spin-rev' : 'et-spin'} style={{ animationDuration: speed }}>
        {[0, 45, 90, 135].map(deg => (
          <rect
            key={deg}
            x={-r * 0.25}
            y={-r * 1.18}
            width={r * 0.5}
            height={r * 2.36}
            rx="2"
            fill={fill}
            stroke={P.outline}
            strokeWidth="1.4"
            transform={`rotate(${deg})`}
          />
        ))}
        <circle cx="0" cy="0" r={r * 0.8} fill={fill} stroke={P.outline} strokeWidth="1.6" />
        <circle cx="0" cy="0" r={r * 0.32} fill="#785032" stroke={P.outline} strokeWidth="1.2" />
      </g>
    </g>
  );
}

function AnimatedBeltItems({ x1, y1, x2, y2, count = 3, duration = 2.6, kind = 'tomato', active = true }) {
  if (!active) return null;
  return (
    <g style={{ pointerEvents: 'none' }}>
      {Array.from({ length: count }).map((_, i) => {
        const delay = `${-(duration / count) * i}s`;
        const style = {
          '--et-x1': `${x1}px`,
          '--et-y1': `${y1}px`,
          '--et-x2': `${x2}px`,
          '--et-y2': `${y2}px`,
          animationDuration: `${duration}s`,
          animationDelay: delay
        };
        return (
          <g key={i} className="et-conveyor-item" style={style}>
            {kind === 'tomato' && (
              <g transform="translate(0, -5)">
                <circle cx="0" cy="0" r="7.5" fill="#ef4444" stroke={P.outline} strokeWidth="2" />
                <circle cx="-2.2" cy="-2" r="2" fill="#fca5a5" opacity="0.65" />
                <path d="M-3.5 -5.5 Q0 -9.5 3.5 -5.5" fill="#22c55e" stroke={P.outline} strokeWidth="1.2" />
              </g>
            )}
            {kind === 'juice' && (
              <g transform="translate(0, -7)">
                <rect x="-5.5" y="-5" width="11" height="14" rx="2.6" fill="#fb923c" stroke={P.outline} strokeWidth="1.9" />
                <rect x="-3" y="-9" width="6" height="4.5" rx="1.2" fill="#fde047" stroke={P.outline} strokeWidth="1.4" />
                <line x1="-3.5" y1="2" x2="3.5" y2="2" stroke="#fff8e7" strokeWidth="2" />
              </g>
            )}
            {kind === 'crate' && (
              <g transform="translate(0, -7)">
                <rect x="-9" y="-8" width="18" height="15" rx="2.5" fill="#d49a68" stroke={P.outline} strokeWidth="2" />
                <line x1="-9" y1="-1" x2="9" y2="-1" stroke={P.outline} strokeWidth="1.3" />
                <rect x="-6" y="-6" width="12" height="3.5" rx="1" fill="#ef4444" opacity="0.9" />
              </g>
            )}
            {kind === 'wheat' && (
              <g transform="translate(0, -6)">
                <ellipse cx="0" cy="0" rx="9" ry="5.5" fill="#eab308" stroke={P.outline} strokeWidth="1.8" />
                <line x1="-3" y1="-4" x2="-3" y2="4" stroke={P.outline} strokeWidth="1.3" />
                <line x1="2" y1="-4" x2="2" y2="4" stroke={P.outline} strokeWidth="1.3" />
              </g>
            )}
            {kind === 'dough' && (
              <g transform="translate(0, -5)">
                <ellipse cx="0" cy="0" rx="8" ry="6" fill="#fef3c7" stroke={P.outline} strokeWidth="1.9" />
              </g>
            )}
            {kind === 'bread' && (
              <g transform="translate(0, -6)">
                <ellipse cx="0" cy="0" rx="9.5" ry="6.5" fill="#e6a84c" stroke={P.outline} strokeWidth="2" />
                <line x1="-3.5" y1="-3.5" x2="-1.2" y2="2.5" stroke={P.outline} strokeWidth="1.4" />
                <line x1="2" y1="-3.5" x2="4.2" y2="2.5" stroke={P.outline} strokeWidth="1.4" />
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

function ConveyorTrack({ x1, y1, x2, y2, width = 18, active = true, legs = false }) {
  return (
    <g>
      {legs && (
        <g stroke={P.outline} strokeWidth="4.5" strokeLinecap="round">
          <line x1={x1 + (x2 - x1) * 0.25} y1={y1 + (y2 - y1) * 0.25 + 6} x2={x1 + (x2 - x1) * 0.25} y2={y1 + (y2 - y1) * 0.25 + 22} />
          <line x1={x1 + (x2 - x1) * 0.78} y1={y1 + (y2 - y1) * 0.78 + 6} x2={x1 + (x2 - x1) * 0.78} y2={y1 + (y2 - y1) * 0.78 + 22} />
        </g>
      )}
      <line x1={x1} y1={y1 + 5} x2={x2} y2={y2 + 5} stroke={P.outline} strokeWidth={width + 6} strokeLinecap="round" opacity="0.26" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={P.outline} strokeWidth={width + 6} strokeLinecap="round" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#69625d" strokeWidth={width} strokeLinecap="round" />
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="#f4e2b8"
        strokeWidth={width - 7}
        strokeDasharray="8 10"
        strokeLinecap="round"
        className={active ? 'et-belt' : ''}
      />
    </g>
  );
}

function CuteCow({ x, y, flip = false }) {
  return (
    <g transform={`translate(${x}, ${y}) ${flip ? 'scale(-1, 1)' : ''}`}>
      <ellipse cx="0" cy="12" rx="16" ry="5.5" fill={P.outline} opacity="0.18" />
      <rect x="-12" y="4" width="4.5" height="8" rx="2" fill="#fff8e7" stroke={P.outline} strokeWidth="1.8" />
      <rect x="6" y="4" width="4.5" height="8" rx="2" fill="#fff8e7" stroke={P.outline} strokeWidth="1.8" />
      <ellipse cx="0" cy="0" rx="15" ry="10.5" fill="#fff8e7" stroke={P.outline} strokeWidth="2.1" />
      <ellipse cx="-4" cy="-2" rx="5.5" ry="4" fill="#6d4c41" />
      <ellipse cx="7" cy="2" rx="4" ry="3" fill="#6d4c41" />
      <circle cx="13" cy="-5" r="7.5" fill="#fff8e7" stroke={P.outline} strokeWidth="2.1" />
      <ellipse cx="16.5" cy="-2.5" rx="4.5" ry="3" fill="#fbcfe8" stroke={P.outline} strokeWidth="1.6" />
      <circle cx="12" cy="-7" r="1.4" fill={P.outline} />
      <circle cx="15" cy="-7" r="1.4" fill={P.outline} />
    </g>
  );
}

// ==========================================
// REGION 1: GIANT CUTAWAY TOMATO FACTORY DIORAMA
// ==========================================
function TomatoRegionDiorama({
  tomatoPlots = [],
  juiceFactory = { level: 1, state: 'idle' },
  canFactory = { level: 1, state: 'idle' },
  nowMs = 0,
  inventory,
  onPlotClick,
  onSelectZone,
  setHoveredZone,
  onClickLockedNext,
  showNextRegionCta,
  isVisitMode = false
}) {
  const juiceLvl = Number(juiceFactory?.level || 1);
  const canLvl = Number(canFactory?.level || 1);
  const juiceBusy = juiceFactory?.state === 'processing' && (juiceFactory?.readyAtMs || 0) > nowMs;
  const juiceReady = juiceFactory?.state === 'processing' && (juiceFactory?.readyAtMs || 0) <= nowMs;
  const canBusy = canFactory?.state === 'processing' && (canFactory?.readyAtMs || 0) > nowMs;
  const canReady = canFactory?.state === 'processing' && (canFactory?.readyAtMs || 0) <= nowMs;

  const plotPositions = [
    { x: 64, y: 158, w: 224, h: 164, bx: 176, by: 166 },
    { x: 80, y: 398, w: 224, h: 164, bx: 192, by: 406 },
    { x: 774, y: 156, w: 218, h: 160, bx: 883, by: 164 },
    { x: 742, y: 342, w: 192, h: 142, bx: 838, by: 348 }
  ];

  const getPlotSprite = (plot) => {
    if (!plot || !plot.unlocked) return 'plot_weeds';
    if (plot.state === 'empty') return 'plot_weeds';
    if (plot.state === 'planted') return 'plot_tomato_growing';
    if ((plot.readyAtMs || 0) > nowMs) return 'plot_tomato_growing';
    return 'plot_tomato_ready';
  };

  const beltSpeedJuice = juiceLvl >= 3 ? 1.5 : juiceLvl === 2 ? 2.1 : 2.9;
  const beltSpeedCan = canLvl >= 3 ? 1.6 : canLvl === 2 ? 2.2 : 3.0;

  return (
    <g>
      {/* Cream dirt roads curving around the Giant Tomato Factory */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {[
          'M180,275 Q340,260 400,375 Q440,468 560,468 Q710,468 855,495 L985,525',
          'M270,515 Q420,475 560,468',
          'M180,275 L90,235',
          'M855,495 L920,385'
        ].map((d, i) => (
          <path key={`tr-e-${i}`} d={d} stroke={P.roadGrassEdge} strokeWidth="48" />
        ))}
        {[
          'M180,275 Q340,260 400,375 Q440,468 560,468 Q710,468 855,495 L985,525',
          'M270,515 Q420,475 560,468',
          'M180,275 L90,235',
          'M855,495 L920,385'
        ].map((d, i) => (
          <path key={`tr-s-${i}`} d={d} stroke={P.roadEdge} strokeWidth="40" />
        ))}
        {[
          'M180,275 Q340,260 400,375 Q440,468 560,468 Q710,468 855,495 L985,525',
          'M270,515 Q420,475 560,468',
          'M180,275 L90,235',
          'M855,495 L920,385'
        ].map((d, i) => (
          <path key={`tr-m-${i}`} d={d} stroke={P.roadFill} strokeWidth="32" />
        ))}
      </g>

      {/* 4 REAL CLICKABLE TOMATO PLOTS (Using .webp sprites + Live Timers) */}
      {plotPositions.map((pos, idx) => {
        const plot = tomatoPlots[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
        return (
          <g
            key={idx}
            data-et-interactive="true"
            className="cursor-pointer"
            opacity={plot.unlocked ? 1 : 0.72}
            onClick={() => (onPlotClick ? onPlotClick('tomato_education', idx) : onSelectZone?.('tomato_field'))}
            onMouseEnter={() => setHoveredZone('tomato_field')}
            onMouseLeave={() => setHoveredZone(null)}
          >
            <IsoSpriteOrFallback spriteKey={getPlotSprite(plot)} x={pos.x} y={pos.y} width={pos.w} height={pos.h} fallback={null} />
            <FarmPlotBadge x={pos.bx} y={pos.by} plot={plot} index={idx} nowMs={nowMs} productKind="tomato" showCost={!isVisitMode} />
          </g>
        );
      })}

      {/* Stacked wooden crates beside the tomato entrance */}
      <g transform="translate(342, 336)">
        <rect x="0" y="0" width="24" height="20" rx="3" fill="#c9935d" stroke={P.outline} strokeWidth="2" />
        <rect x="26" y="4" width="22" height="18" rx="3" fill="#b87d4b" stroke={P.outline} strokeWidth="2" />
      </g>

      {/* ================================================== */}
      {/* CENTERPIECE: GIANT CUTAWAY RED TOMATO FACTORY      */}
      {/* ================================================== */}
      <g transform="translate(560, 320)">
        {/* Ground shadow under giant tomato */}
        <ellipse cx="6" cy="148" rx="192" ry="52" fill={P.outline} opacity="0.24" />

        {/* Exterior giant glossy red tomato shell */}
        <ellipse cx="0" cy="10" rx="188" ry="145" fill="#d94235" stroke={P.outline} strokeWidth="4" />
        {/* Soft warm top highlight */}
        <path d="M-128 -78 Q-40 -142 98 -105" fill="none" stroke="#ff8a75" strokeWidth="16" strokeLinecap="round" opacity="0.35" />

        {/* Lush 5-leaf green calyx crown on top */}
        <g transform="translate(0, -132)">
          <path d="M0 0 C-30 -28, -76 -16, -86 12 C-52 8, -28 18, -12 22 Z" fill="#5da637" stroke={P.outline} strokeWidth="3.2" strokeLinejoin="round" />
          <path d="M0 0 C30 -28, 76 -16, 86 12 C52 8, 28 18, 12 22 Z" fill="#6fb042" stroke={P.outline} strokeWidth="3.2" strokeLinejoin="round" />
          <path d="M0 0 C-18 -38, 18 -38, 0 0 Z" fill="#7fc24f" stroke={P.outline} strokeWidth="3" />
          <path d="M-8 10 C-30 28, -22 50, -4 52 C6 34, 8 22, 0 10 Z" fill="#7fc24f" stroke={P.outline} strokeWidth="3" strokeLinejoin="round" />
          <path d="M8 10 C30 28, 22 50, 4 52 C-6 34, -8 22, 0 10 Z" fill="#5da637" stroke={P.outline} strokeWidth="3" strokeLinejoin="round" />
          {/* Curved stem */}
          <path d="M-5 4 C-8 -28, 14 -40, 22 -30 C10 -24, 6 -12, 8 6 Z" fill="#4f8f2c" stroke={P.outline} strokeWidth="3" strokeLinejoin="round" />
        </g>

        {/* Sliced-open juicy red inner rim with golden seeds */}
        <ellipse cx="0" cy="24" rx="154" ry="118" fill="#ea5d49" stroke={P.outline} strokeWidth="3.2" />
        {[
          [-136, -6], [-130, -32], [-116, -54], [-96, -70],
          [136, -6], [130, -32], [116, -54], [96, -70],
          [-128, 52], [128, 52]
        ].map(([sx, sy], i) => (
          <ellipse key={`seed-${i}`} cx={sx} cy={sy} rx="4.5" ry="2.6" fill="#fde08a" transform={`rotate(${sx * 0.25} ${sx} ${sy})`} />
        ))}

        {/* Warm wooden factory floor cutaway interior */}
        <path
          d="M-136 22 C-136 -56, 136 -56, 136 22 C136 106, -136 106, -136 22 Z"
          fill="#eed2a4"
          stroke={P.outline}
          strokeWidth="3"
        />
        {/* Wooden floor plank lines */}
        <g stroke="#d2b17f" strokeWidth="1.6" opacity="0.75">
          {[-18, 6, 30, 54, 78].map(fy => (
            <line key={fy} x1="-122" y1={fy} x2="122" y2={fy} />
          ))}
        </g>

        {/* ---- STATION 1 & 2: JUICE WASH & PRESS (Level-scaled animated conveyors) ---- */}
        <g
          data-et-interactive="true"
          className={`cursor-pointer ${juiceBusy ? 'et-vibrate' : ''}`}
          onClick={() => onSelectZone?.('juice_factory')}
          onMouseEnter={() => setHoveredZone('juice_factory')}
          onMouseLeave={() => setHoveredZone(null)}
        >
          <ConveyorTrack x1={-222} y1={42} x2={-118} y2={24} width={18} active legs />
          <AnimatedBeltItems
            x1={-222}
            y1={42}
            x2={-118}
            y2={24}
            count={Math.min(4, 1 + juiceLvl)}
            duration={beltSpeedJuice}
            kind="tomato"
            active
          />

          <rect x="-118" y="4" width="46" height="32" rx="5" fill="#d9e4ec" stroke={P.outline} strokeWidth="2.4" />
          <rect x="-110" y="10" width="30" height="18" rx="3" fill="#7dd3fc" stroke={P.outline} strokeWidth="1.6" />
          <path d="M-95 4 L-95 -8 Q-95 -14 -86 -10" fill="none" stroke={P.outline} strokeWidth="3.5" strokeLinecap="round" />

          <ConveyorTrack x1={-72} y1={22} x2={-18} y2={4} width={16} active />
          <AnimatedBeltItems
            x1={-72}
            y1={22}
            x2={-18}
            y2={4}
            count={Math.min(3, juiceLvl + 1)}
            duration={Math.max(1.4, beltSpeedJuice - 0.3)}
            kind="tomato"
            active
          />

          <rect x="-22" y="-34" width="52" height="58" rx="7" fill="#f7f2e7" stroke={P.outline} strokeWidth="2.8" />
          <rect x="-14" y="-24" width="36" height="22" rx="4" fill="#fb923c" stroke={P.outline} strokeWidth="2" />
          <circle cx="-4" cy="10" r="3.2" fill={juiceBusy ? '#22c55e' : '#facc15'} stroke={P.outline} strokeWidth="1.2" />
          <circle cx="8" cy="10" r="3.2" fill="#ef4444" stroke={P.outline} strokeWidth="1.2" />
          <GearCog cx={-28} cy={-16} r={9.5} fill="#cbd5e1" speed={juiceBusy ? '2.2s' : '4.5s'} />
          <GearCog cx={35} cy={-20} r={8} fill="#fde08a" speed={juiceBusy ? '2.0s' : '4.0s'} reverse />
          <FactoryLevelBadge x={4} y={-44} level={juiceLvl} />

          {juiceBusy && (
            <g>
              <circle cx="14" cy="-58" r="6" fill="#fff8e7" className="et-steam" />
              <g transform="translate(4, -68)">
                <rect x="-26" y="-10" width="52" height="20" rx="8" fill="#14532d" stroke="#fff8e7" strokeWidth="1.8" />
                <text x="0" y="4" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#dcfce7">
                  {formatTimerShort((juiceFactory?.readyAtMs || 0) - nowMs)}
                </text>
              </g>
            </g>
          )}
          {juiceReady && <CozyStatusBubble x={4} y={-68} type="harvest" product="juice" />}

          <rect x="-76" y="48" width="60" height="28" rx="4" fill="#c9935d" stroke={P.outline} strokeWidth="2.3" />
          <circle cx="-58" cy="56" r="4.5" fill="#ef4444" stroke={P.outline} strokeWidth="1.3" />
          <circle cx="-46" cy="58" r="4.5" fill="#dc2626" stroke={P.outline} strokeWidth="1.3" />
          <circle cx="-32" cy="56" r="4.5" fill="#ef4444" stroke={P.outline} strokeWidth="1.3" />
          <g transform="translate(-44, 62)">
            <g className="et-bob" style={{ animationDuration: juiceBusy ? '0.75s' : '1.35s' }}>
              <ChibiAvatarSvg
                avatar={{ skin: 'light', hairStyle: 'short', hairColor: 'brown', outfit: 'farmer', accessory: 'none' }}
                pose="work"
                size={46}
              />
            </g>
          </g>
        </g>

        {/* ---- STATION 3: CANNING, BOXING & EXTERIOR EXIT CONVEYOR ---- */}
        <g
          data-et-interactive="true"
          className={`cursor-pointer ${canBusy ? 'et-vibrate' : ''}`}
          onClick={() => onSelectZone?.('can_factory')}
          onMouseEnter={() => setHoveredZone('can_factory')}
          onMouseLeave={() => setHoveredZone(null)}
        >
          <ConveyorTrack x1={30} y1={10} x2={82} y2={24} width={16} active />
          <AnimatedBeltItems
            x1={30}
            y1={10}
            x2={82}
            y2={24}
            count={Math.min(3, canLvl + 1)}
            duration={Math.max(1.5, beltSpeedCan - 0.3)}
            kind="juice"
            active
          />

          <rect x="64" y="-12" width="48" height="46" rx="6" fill="#fff8e7" stroke={P.outline} strokeWidth="2.6" />
          <rect x="72" y="-2" width="32" height="16" rx="3" fill="#ef4444" stroke={P.outline} strokeWidth="1.8" />
          <rect x="72" y="18" width="32" height="6" rx="2" fill="#94a3b8" />
          <FactoryLevelBadge x={88} y={-24} level={canLvl} />

          <rect x="26" y="48" width="54" height="26" rx="4" fill="#b87d4b" stroke={P.outline} strokeWidth="2.2" />
          {[34, 46, 58, 70].map(jx => (
            <rect key={jx} x={jx} y="38" width="9" height="13" rx="2" fill="#ef4444" stroke={P.outline} strokeWidth="1.4" />
          ))}

          <g transform="translate(88, 42)">
            <g className="et-bob" style={{ animationDuration: canBusy ? '0.85s' : '1.4s' }}>
              <ChibiAvatarSvg
                avatar={{ skin: 'fair', hairStyle: 'bob', hairColor: 'blonde', outfit: 'chef', accessory: 'chef_hat' }}
                pose="work"
                size={44}
              />
            </g>
          </g>

          <ConveyorTrack x1={110} y1={38} x2={228} y2={88} width={18} active legs />
          <AnimatedBeltItems
            x1={110}
            y1={38}
            x2={228}
            y2={88}
            count={Math.min(4, 1 + canLvl)}
            duration={beltSpeedCan}
            kind="crate"
            active
          />

          {canBusy && (
            <g transform="translate(88, -48)">
              <rect x="-26" y="-10" width="52" height="20" rx="8" fill="#14532d" stroke="#fff8e7" strokeWidth="1.8" />
              <text x="0" y="4" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#dcfce7">
                {formatTimerShort((canFactory?.readyAtMs || 0) - nowMs)}
              </text>
            </g>
          )}
          {canReady && <CozyStatusBubble x={88} y={-48} type="harvest" product="can" />}
        </g>

        {/* Exit ramp crates ready for the cream truck */}
        <g transform="translate(218, 86)">
          <rect x="0" y="0" width="24" height="20" rx="3" fill="#c9935d" stroke={P.outline} strokeWidth="2" />
          <rect x="20" y="8" width="22" height="18" rx="3" fill="#b87d4b" stroke={P.outline} strokeWidth="2" />
        </g>
      </g>

      {/* Cream Vintage Delivery Truck (real .webp!) at exit conveyor */}
      <g
        data-et-interactive="true"
        className="cursor-pointer"
        onClick={() => onSelectZone?.('delivery_truck')}
        onMouseEnter={() => setHoveredZone('delivery_truck')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <g className="et-bob" style={{ animationDuration: '2.8s' }}>
          <ellipse cx="892" cy="542" rx="68" ry="22" fill={P.outline} opacity="0.22" />
          <IsoSpriteOrFallback spriteKey="delivery_truck" x={800} y={405} width={182} height={162} fallback={null} />
        </g>
        {Object.values(inventory || {}).some(v => (Number(v) || 0) > 0) && (
          <CozyStatusBubble x={895} y={402} type="harvest" product="coin" />
        )}
      </g>

      {/* Wooden ESSAYTOWN entrance gate sign */}
      <g transform="translate(560, 560)">
        <ellipse cx="0" cy="24" rx="54" ry="11" fill={P.outline} opacity="0.2" />
        <rect x="-42" y="2" width="8" height="22" rx="2" fill={P.fenceDark} stroke={P.outline} strokeWidth="2" />
        <rect x="34" y="2" width="8" height="22" rx="2" fill={P.fenceDark} stroke={P.outline} strokeWidth="2" />
        <rect x="-54" y="-20" width="108" height="26" rx="7" fill={P.fenceWood} stroke={P.outline} strokeWidth="2.5" />
        <rect x="-48" y="-15" width="96" height="16" rx="3.5" fill="#b87d4b" />
        <text x="0" y="-3" textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#fff8e7" letterSpacing="0.8">
          TOMATO FARM
        </text>
      </g>

      {/* Pulsing CTA button when Region 1 (12/12) is complete & Region 2 is locked */}
      {showNextRegionCta && (
        <g
          data-et-interactive="true"
          className="cursor-pointer et-bob"
          transform="translate(940, 290)"
          onClick={() => onClickLockedNext?.('wheat_environment')}
        >
          <rect x="-86" y="-20" width="172" height="40" rx="14" fill="#fde047" stroke={P.outline} strokeWidth="2.8" />
          <text x="0" y="4" textAnchor="middle" fontSize="11.5" fontWeight="900" fill={P.outline}>
            Thăng Cấp Vùng 2 (+30 Xu)
          </text>
        </g>
      )}
    </g>
  );
}

// ==========================================
// REGION 2: GIANT CUTAWAY BREAD-LOAF BAKERY DIORAMA
// ==========================================
function BakeryRegionDiorama({
  wheatUnlocked,
  wheatProgress,
  bakeryBuilt,
  onSelectZone,
  setHoveredZone,
  onClickUnlock
}) {
  const wheatStage = wheatProgress >= 3 ? 'tall' : wheatProgress >= 1 ? 'sprout' : 'empty';

  return (
    <g>
      {/* Warm golden valley tint */}
      <rect x="-700" y="-450" width="2520" height="1600" fill="#d9e28c" opacity="0.35" />

      {/* Cream dirt roads */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {['M195,295 Q360,295 435,385 L560,468 L855,495', 'M180,505 L560,468'].map((d, i) => (
          <path key={`wr-e-${i}`} d={d} stroke="#a6ba64" strokeWidth="48" />
        ))}
        {['M195,295 Q360,295 435,385 L560,468 L855,495', 'M180,505 L560,468'].map((d, i) => (
          <path key={`wr-s-${i}`} d={d} stroke={P.roadEdge} strokeWidth="40" />
        ))}
        {['M195,295 Q360,295 435,385 L560,468 L855,495', 'M180,505 L560,468'].map((d, i) => (
          <path key={`wr-m-${i}`} d={d} stroke={P.roadFill} strokeWidth="32" />
        ))}
      </g>

      {/* Wooden-fenced Wheat Field Plot */}
      <g
        data-et-interactive="true"
        className="cursor-pointer"
        onClick={() => (wheatUnlocked ? onSelectZone?.('wheat_field') : onClickUnlock?.('wheat_environment'))}
        onMouseEnter={() => setHoveredZone('wheat_field')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <g transform="translate(175, 290)">
          <polygon points="0,-58 108,0 0,58 -108,0" fill="#8b5a33" stroke={P.outline} strokeWidth="3.2" />
          {wheatUnlocked ? (
            wheatStage === 'empty' ? (
              <g>
                <ellipse cx="-26" cy="-4" rx="18" ry="8" fill="#6d4323" />
                <ellipse cx="22" cy="10" rx="22" ry="9" fill="#6d4323" />
              </g>
            ) : (
              [-55, -28, 0, 28, 55].map((wx, i) => (
                <g key={i} className="et-sway" style={{ animationDelay: `${i * 0.25}s` }}>
                  <rect
                    x={wx - 6}
                    y={wheatStage === 'tall' ? -28 : -10}
                    width="12"
                    height={wheatStage === 'tall' ? 38 : 18}
                    rx="4"
                    fill={wheatStage === 'tall' ? '#f0c050' : '#7fc24f'}
                    stroke={P.outline}
                    strokeWidth="1.8"
                  />
                </g>
              ))
            )
          ) : (
            <g>
              <ellipse cx="-22" cy="2" rx="18" ry="11" fill="#eab308" stroke={P.outline} strokeWidth="2.2" />
              <ellipse cx="22" cy="-6" rx="16" ry="10" fill="#facc15" stroke={P.outline} strokeWidth="2.2" />
            </g>
          )}
        </g>
        {wheatUnlocked && wheatProgress < 4 && <CozyStatusBubble x={175} y={208} type="task" />}
      </g>

      {/* Spinning wooden windmill landmark */}
      <g transform="translate(880, 250)">
        <ellipse cx="0" cy="68" rx="34" ry="12" fill={P.outline} opacity="0.2" />
        <polygon points="-24,68 -14,-16 14,-16 24,68" fill={P.wallCream} stroke={P.outline} strokeWidth="2.6" />
        <polygon points="-20,-16 0,-36 20,-16" fill={P.roofRed} stroke={P.outline} strokeWidth="2.4" />
        <g transform="translate(0, -10)">
          <g className={wheatUnlocked ? 'et-spin' : ''} style={{ animationDuration: '6s' }}>
            <rect x="-4" y="-44" width="8" height="88" rx="2.5" fill={P.fenceWood} stroke={P.outline} strokeWidth="1.8" />
            <rect x="-44" y="-4" width="88" height="8" rx="2.5" fill={P.fenceWood} stroke={P.outline} strokeWidth="1.8" />
          </g>
          <circle cx="0" cy="0" r="6" fill="#fde047" stroke={P.outline} strokeWidth="2" />
        </g>
      </g>

      {/* GIANT CUTAWAY GOLDEN BREAD-LOAF BAKERY */}
      <g
        data-et-interactive="true"
        className={`cursor-pointer ${bakeryBuilt ? 'et-vibrate' : ''}`}
        transform="translate(560, 325)"
        onClick={() => (wheatUnlocked ? onSelectZone?.('bakery') : onClickUnlock?.('wheat_environment'))}
        onMouseEnter={() => setHoveredZone('bakery')}
        onMouseLeave={() => setHoveredZone(null)}
      >
        <ellipse cx="6" cy="140" rx="192" ry="50" fill={P.outline} opacity="0.22" />
        {/* Bread crust dome */}
        <path
          d="M-178 46 C-182 -102, -92 -136, 0 -136 C92 -136, 182 -102, 178 46 C178 118, 120 138, 0 138 C-120 138, -178 118, -178 46 Z"
          fill="#d98a38"
          stroke={P.outline}
          strokeWidth="4"
        />
        {/* Golden score marks on top crust */}
        <path d="M-85 -98 Q-65 -114 -45 -96" fill="none" stroke="#f7cf86" strokeWidth="10" strokeLinecap="round" opacity="0.7" />
        <path d="M-18 -110 Q4 -124 24 -108" fill="none" stroke="#f7cf86" strokeWidth="10" strokeLinecap="round" opacity="0.7" />
        <path d="M50 -98 Q70 -114 90 -96" fill="none" stroke="#f7cf86" strokeWidth="10" strokeLinecap="round" opacity="0.7" />

        {/* Cutaway soft cream interior floor */}
        <path
          d="M-144 38 C-144 -56, 144 -56, 144 38 C144 102, -144 102, -144 38 Z"
          fill="#f8ebd1"
          stroke={P.outline}
          strokeWidth="3"
        />

        {/* Multi-stage bakery conveyors */}
        <ConveyorTrack x1={-215} y1={42} x2={-100} y2={26} width={18} active={wheatUnlocked} legs />
        <AnimatedBeltItems x1={-215} y1={42} x2={-100} y2={26} count={3} duration={2.5} kind="wheat" active={wheatUnlocked} />

        {wheatUnlocked ? (
          <g>
            {/* Flour mill hopper */}
            <rect x="-108" y="-12" width="46" height="48" rx="6" fill="#fff8e7" stroke={P.outline} strokeWidth="2.4" />
            <GearCog cx={-84} cy={-20} r={9} fill="#e6a84c" speed={bakeryBuilt ? '2.8s' : '5.2s'} />
            <ConveyorTrack x1={-60} y1={22} x2={-8} y2={8} width={16} active />
            <AnimatedBeltItems x1={-60} y1={22} x2={-8} y2={8} count={bakeryBuilt ? 3 : 2} duration={bakeryBuilt ? 1.9 : 3.2} kind="dough" active />

            {/* Glowing brick bread oven */}
            <rect x="-18" y="-26" width="76" height="58" rx="14" fill="#c2593f" stroke={P.outline} strokeWidth="2.8" />
            <path d="M-2 32 L-2 2 C-2 -14, 42 -14, 42 2 L42 32 Z" fill="#fb923c" stroke={P.outline} strokeWidth="2.2" />
            <path d="M8 32 L8 12 C8 4, 32 4, 32 12 L32 32 Z" fill="#fde047" />
            {bakeryBuilt ? (
              <>
                <circle cx="20" cy="-36" r="7" fill="#fff8e7" className="et-steam" />
                <CozyPieProgress x={54} y={-32} pct={0.76} />
              </>
            ) : (
              <CozyStatusBubble x={54} y={-34} type="task" />
            )}

            {/* Bean-chibi Baker */}
            <g transform="translate(88, 36)">
              <g className="et-bob" style={{ animationDuration: bakeryBuilt ? '0.9s' : '1.4s' }}>
                <ChibiAvatarSvg
                  avatar={{ skin: 'light', hairStyle: 'bun', hairColor: 'brown', outfit: 'chef', accessory: 'chef_hat' }}
                  pose="work"
                  size={48}
                />
              </g>
            </g>

            {/* Exterior Exit Conveyor carrying warm golden loaves */}
            <ConveyorTrack x1={58} y1={26} x2={220} y2={86} width={18} active legs />
            <AnimatedBeltItems x1={58} y1={26} x2={220} y2={86} count={bakeryBuilt ? 4 : 2} duration={bakeryBuilt ? 2.1 : 3.5} kind="bread" active />
          </g>
        ) : (
          <g>
            <rect x="-66" y="4" width="132" height="54" rx="12" fill="#b87d4b" opacity="0.28" stroke={P.outline} strokeDasharray="6 4" strokeWidth="2" />
          </g>
        )}
      </g>

      {/* Cream delivery truck waiting at exit */}
      <g className="et-bob" style={{ animationDuration: '2.8s' }}>
        <IsoSpriteOrFallback spriteKey="delivery_truck" x={800} y={405} width={182} height={162} fallback={null} />
      </g>

      {/* Locked overlay card prompting instant unlock of Region 2 */}
      {!wheatUnlocked && (
        <g data-et-interactive="true" className="cursor-pointer" transform="translate(560, 345)" onClick={() => onClickUnlock?.('wheat_environment')}>
          <rect x="-152" y="-44" width="304" height="88" rx="18" fill="#fff8e7" stroke={P.outline} strokeWidth="3.5" />
          <text x="0" y="-10" textAnchor="middle" fontSize="15" fontWeight="900" fill={P.outline}>
            Vùng 2: Lúa mì &amp; Lò Bánh mì
          </text>
          <rect x="-82" y="6" width="164" height="28" rx="12" fill="#fde047" stroke={P.outline} strokeWidth="2.2" />
          <text x="0" y="24" textAnchor="middle" fontSize="12" fontWeight="900" fill={P.outline}>
            Mở khóa ngay · 85 Xu
          </text>
        </g>
      )}

      {/* Region Sign */}
      <g transform="translate(560, 560)">
        <rect x="-54" y="-20" width="108" height="26" rx="7" fill={P.fenceWood} stroke={P.outline} strokeWidth="2.5" />
        <text x="0" y="-3" textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#fff8e7" letterSpacing="0.8">
          BAKERY VALLEY
        </text>
      </g>
    </g>
  );
}

// ==========================================
// REGION 3 & 4 PREVIEW DIORAMAS (CHEESE WHEEL & PUMPKIN CAFE)
// ==========================================
function CheesePreviewDiorama() {
  return (
    <g>
      <CuteCow x={190} y={280} />
      <CuteCow x={900} y={320} flip />
      <CuteCow x={235} y={485} />
      {/* Giant Cutaway Golden Cheese Wheel */}
      <g transform="translate(560, 325)">
        <ellipse cx="4" cy="138" rx="182" ry="48" fill={P.outline} opacity="0.22" />
        <path d="M-168 -24 C-168 -116, 168 -116, 168 -24 L168 62 C168 128, -168 128, -168 62 Z" fill="#f0b440" stroke={P.outline} strokeWidth="4" />
        <ellipse cx="0" cy="-24" rx="168" ry="62" fill="#f8d268" stroke={P.outline} strokeWidth="3.2" />
        <path d="M-126 16 C-126 -38, 126 -38, 126 16 C126 92, -126 92, -126 16 Z" fill="#f8ebd1" stroke={P.outline} strokeWidth="3" />
        <ConveyorTrack x1={-90} y1={34} x2={165} y2={68} width={16} active />
        <AnimatedBeltItems x1={-90} y1={34} x2={165} y2={68} count={3} duration={2.8} kind="crate" active />
        <rect x="-45" y="-12" width="76" height="46" rx="8" fill="#e2e8f0" stroke={P.outline} strokeWidth="2.4" />
        <g transform="translate(62, 22)"><ChibiAvatarSvg avatar={{ outfit: 'chef', accessory: 'chef_hat' }} pose="work" size={44} /></g>
      </g>
      <g transform="translate(560, 338)">
        <rect x="-126" y="-32" width="252" height="64" rx="16" fill="#fff8e7" opacity="0.96" stroke={P.outline} strokeWidth="3" />
        <text x="0" y="-4" textAnchor="middle" fontSize="14" fontWeight="900" fill={P.outline}>Vùng 3: Trại Sữa &amp; Phô mai</text>
        <text x="0" y="18" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#7a5030">Sắp ra mắt · Mở khóa 220 Xu</text>
      </g>
    </g>
  );
}

function PumpkinCafePreviewDiorama() {
  return (
    <g>
      <rect x="-700" y="-450" width="2520" height="1600" fill="#c7b56b" opacity="0.32" />
      <g transform="translate(560, 325)">
        <ellipse cx="4" cy="142" rx="188" ry="48" fill={P.outline} opacity="0.22" />
        {/* Giant Cutaway Pumpkin Coffee Roaster House */}
        <ellipse cx="0" cy="8" rx="176" ry="132" fill="#e07a32" stroke={P.outline} strokeWidth="4" />
        <path d="M-12 -118 C-16 -156, 18 -164, 24 -144 C10 -138, 12 -120, 12 -114 Z" fill="#6b5028" stroke={P.outline} strokeWidth="3" />
        <path d="M-126 16 C-126 -54, 126 -54, 126 16 C126 98, -126 98, -126 16 Z" fill="#f3dfc1" stroke={P.outline} strokeWidth="3" />
        {/* Two-floor timber deck */}
        <line x1="-114" y1="14" x2="114" y2="14" stroke={P.outline} strokeWidth="5" />
        <ConveyorTrack x1={-198} y1={72} x2={-44} y2={58} width={15} active />
        <ConveyorTrack x1={48} y1={58} x2={198} y2={78} width={15} active />
        <AnimatedBeltItems x1={48} y1={58} x2={198} y2={78} count={3} duration={2.8} kind="crate" active />
        <g transform="translate(-52, 2)"><ChibiAvatarSvg avatar={{ outfit: 'engineer', hairColor: 'blonde' }} pose="work" size={40} /></g>
      </g>
      <g transform="translate(560, 338)">
        <rect x="-132" y="-32" width="264" height="64" rx="16" fill="#fff8e7" opacity="0.96" stroke={P.outline} strokeWidth="3" />
        <text x="0" y="-4" textAnchor="middle" fontSize="14" fontWeight="900" fill={P.outline}>Vùng 4: Bí ngô &amp; Quán Cà phê</text>
        <text x="0" y="18" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#7a5030">Sắp ra mắt · Mở khóa 380 Xu</text>
      </g>
    </g>
  );
}

// ==========================================
// MAIN MULTI-REGION COZY DIORAMA COMPONENT
// ==========================================
export default function EssayTownIsoMap({
  activeRegionId = 'tomato_education',
  activeZone = 'tomato_field',
  avatar = {},
  buildingsBuilt = ['tomato_field'],
  factories = {},
  inventory = {},
  isVisitMode = false,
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

  const currentRegion = onSelectRegion ? activeRegionId : (regionOverride || activeRegionId || 'tomato_education');

  const tomatoDone = useMemo(() => TOMATO_IDS.filter(id => (sentenceScores?.[id] || 0) >= 1).length, [sentenceScores]);
  const wheatDone = useMemo(() => WHEAT_IDS.filter(id => (sentenceScores?.[id] || 0) >= 1).length, [sentenceScores]);

  const wheatUnlocked = unlockedChains.includes('wheat_environment');
  const bakeryBuilt = buildingsBuilt.includes('bakery') || (sentenceScores?.w4 || 0) >= 1;
  const tomatoMastered = Boolean(regionMastery?.tomato_education?.isMastered);

  const targetNodeKey = currentRegion === 'wheat_environment'
    ? (WHEAT_ZONE_TO_NODE[activeZone] || 'plots_top')
    : (TOMATO_ZONE_TO_NODE[activeZone] || 'plots_top');
  const playerPos = TOMATO_ROAD_NODES[targetNodeKey] || TOMATO_ROAD_NODES.plots_top;
  const workerBubbleType = lastGradeScore !== null && lastGradeScore < 6 ? 'effort' : 'happy';

  const switchRegion = (rid) => {
    if (!onSelectRegion) setRegionOverride(rid);
    onSelectRegion?.(rid);
  };

  const tooltipContent = useMemo(() => {
    if (!hoveredZone || !ZONE_META[hoveredZone]) return null;
    const meta = ZONE_META[hoveredZone];
    let badge = '';
    if (hoveredZone === 'tomato_field') badge = `${regionMastery?.tomato_education?.plotsUnlocked || 1}/4 ô ruộng`;
    else if (hoveredZone === 'juice_factory') badge = `Lv.${factories?.juice_factory?.level || 1}/3`;
    else if (hoveredZone === 'can_factory') badge = `Lv.${factories?.can_factory?.level || 1}/3`;
    else if (hoveredZone === 'wheat_field' || hoveredZone === 'bakery') badge = wheatUnlocked ? `${wheatDone}/8 câu` : 'Cần Max Vùng 1';
    return { ...meta, badge };
  }, [hoveredZone, regionMastery, factories, wheatDone, wheatUnlocked]);

  return (
    <div className="et-map relative w-full h-[460px] sm:h-[540px] lg:h-[590px] rounded-2xl border-2 border-[#4e342e]/35 overflow-hidden select-none bg-[#a9d674] shadow-[0_6px_0_rgba(78,52,46,0.18)]">
      <style>{`
        @keyframes et-bob {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4px); }
        }
        @keyframes et-sway {
          0%, 100% { transform: rotate(-2deg); }
          50% { transform: rotate(2deg); }
        }
        @keyframes et-vibrate {
          0%, 100% { transform: translate(0px, 0px); }
          30% { transform: translate(-0.8px, 0.5px); }
          70% { transform: translate(0.8px, -0.5px); }
        }
        @keyframes et-steam {
          0% { transform: translateY(0px) scale(0.7); opacity: 0.78; }
          100% { transform: translateY(-24px) scale(1.4); opacity: 0; }
        }
        @keyframes et-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes et-spin-rev {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes et-belt {
          from { stroke-dashoffset: 0; }
          to { stroke-dashoffset: -36; }
        }
        @keyframes et-conveyor-slide {
          0% { transform: translate(var(--et-x1), var(--et-y1)); opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { transform: translate(var(--et-x2), var(--et-y2)); opacity: 0; }
        }
        @keyframes et-pie-spin {
          from { stroke-dashoffset: 0; }
          to { stroke-dashoffset: -30; }
        }
        @keyframes et-helper-walk {
          0% { transform: translate(235px, 270px); }
          50% { transform: translate(495px, 472px); }
          100% { transform: translate(235px, 270px); }
        }
        .et-bob { animation: et-bob 1.4s ease-in-out infinite; }
        .et-sway { transform-box: fill-box; transform-origin: bottom center; animation: et-sway 3s ease-in-out infinite; }
        .et-vibrate { animation: et-vibrate 0.3s linear infinite; }
        .et-steam { animation: et-steam 2.2s ease-out infinite; }
        .et-spin { transform-box: fill-box; transform-origin: center; animation: et-spin 5s linear infinite; }
        .et-spin-rev { transform-box: fill-box; transform-origin: center; animation: et-spin-rev 5s linear infinite; }
        .et-belt { animation: et-belt 0.7s linear infinite; }
        .et-conveyor-item { animation: et-conveyor-slide linear infinite; }
        .et-pie-spin { animation: et-pie-spin 2.2s linear infinite; }
        .et-helper-walk { animation: et-helper-walk 11s ease-in-out infinite; }
      `}</style>

      {/* Top Floating Cozy Game HUD Slot */}
      {topHud && <div className="absolute top-3 left-3 right-3 z-30 pointer-events-none">{topHud}</div>}

      {/* Bottom-Left Region Progression Bar (Zoom removed per request) */}
      <div
        className="absolute bottom-3 left-3 right-3 z-30 flex flex-wrap items-center gap-1.5"
        data-et-interactive="true"
      >
        {REGIONS.map(reg => {
          const isCurrent = currentRegion === reg.id;
          const isUnlocked = reg.id === 'tomato_education' || (reg.id === 'wheat_environment' && wheatUnlocked);
          const countLabel = reg.id === 'tomato_education'
            ? `${tomatoDone}/12`
            : reg.id === 'wheat_environment'
              ? (wheatUnlocked ? `${wheatDone}/8` : (tomatoMastered ? 'Thăng cấp!' : 'Max V1'))
              : `${reg.unlockCost} Xu`;
          return (
            <button
              key={reg.id}
              type="button"
              onClick={() => switchRegion(reg.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold border-2 border-[#4e342e] shadow-[0_2px_0_#4e342e] transition-all ${
                isCurrent
                  ? 'bg-[#fde047] text-[#4e342e] -translate-y-0.5'
                  : 'bg-[#fff8e7]/95 hover:bg-[#fef3d6] text-[#4e342e]'
              }`}
            >
              {!isUnlocked && <Lock className="w-3 h-3 shrink-0" />}
              <span>{reg.shortLabel}</span>
              <span className="text-[11px] opacity-80">{countLabel}</span>
              {isCurrent && reg.id === 'tomato_education' && tomatoMastered && !wheatUnlocked && (
                <ArrowRight className="w-3 h-3 text-[#b45309]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Hover Tooltip Pill */}
      {tooltipContent && (
        <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-1.5 rounded-full bg-[#fff8e7]/95 border-2 border-[#4e342e] shadow-[0_3px_0_#4e342e] text-xs text-[#4e342e] flex items-center gap-2 whitespace-nowrap">
          <span className="font-extrabold">{tooltipContent.title}</span>
          {tooltipContent.badge && (
            <span className="px-2 py-0.5 rounded-full bg-[#fde047] border border-[#4e342e] font-bold text-[11px]">
              {tooltipContent.badge}
            </span>
          )}
          <span className="hidden sm:inline opacity-80">{tooltipContent.hint}</span>
        </div>
      )}

      {/* Full-Bleed Static Diorama SVG Viewport (no zoom/pan) */}
      <div className="w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 1120 680" preserveAspectRatio="xMidYMid meet" className="w-full h-full">
          {/* Oversized warm pastel grass background */}
          <rect x="-700" y="-450" width="2520" height="1600" fill={P.grassBase} />
          <g opacity="0.42" fill={P.grassShade}>
            {[-4, -2, 0, 2, 4, 6, 8].map(i => (
              <polygon key={i} points={`${-500 + i * 240},-300 ${-380 + i * 240},-300 ${650 + i * 240},1050 ${530 + i * 240},1050`} />
            ))}
          </g>
          {GRASS_TUFTS.map(([gx, gy], idx) => (
            <path key={`t-${idx}`} d={`M${gx - 4},${gy} L${gx - 6},${gy - 7} M${gx},${gy} L${gx},${gy - 9} M${gx + 4},${gy} L${gx + 6},${gy - 7}`} stroke="#7ca84c" strokeWidth="2.1" strokeLinecap="round" />
          ))}
          {DAISY_SPOTS.map(([dx, dy, col], idx) => (
            <g key={`d-${idx}`} transform={`translate(${dx}, ${dy})`}>
              <circle cx="0" cy="0" r="3.4" fill={col} stroke={P.outline} strokeWidth="1" />
              <circle cx="0" cy="0" r="1.2" fill="#f59e0b" />
            </g>
          ))}
          {TREES_BACK.map(([tx, ty, sc], i) => (
            <g key={`tb-${i}`} transform={`translate(${tx}, ${ty}) scale(${sc})`} className="et-sway" style={{ animationDelay: `${i * 0.4}s` }}>
              <ellipse cx="4" cy="18" rx="18" ry="8" fill={P.outline} opacity="0.18" />
              <rect x="-6" y="-2" width="12" height="20" rx="3" fill={P.fenceWood} stroke={P.outline} strokeWidth="2.1" />
              <circle cx="0" cy="-16" r="22" fill="#6fb042" stroke={P.outline} strokeWidth="2.2" />
              <circle cx="-8" cy="-21" r="10" fill="#a2d96c" opacity="0.72" />
            </g>
          ))}

          {/* Active Region Diorama */}
          {currentRegion === 'tomato_education' && (
            <TomatoRegionDiorama
              canFactory={factories?.can_factory}
              inventory={inventory}
              isVisitMode={isVisitMode}
              juiceFactory={factories?.juice_factory}
              nowMs={nowMs}
              onClickLockedNext={onClickLockedZone}
              onPlotClick={isVisitMode ? null : onPlotClick}
              onSelectZone={onSelectZone}
              setHoveredZone={setHoveredZone}
              showNextRegionCta={!isVisitMode && tomatoMastered && !wheatUnlocked}
              tomatoPlots={plots?.tomato_education || []}
            />
          )}
          {currentRegion === 'wheat_environment' && (
            <BakeryRegionDiorama
              bakeryBuilt={bakeryBuilt}
              onClickUnlock={onClickLockedZone}
              onSelectZone={onSelectZone}
              setHoveredZone={setHoveredZone}
              wheatProgress={wheatDone}
              wheatUnlocked={wheatUnlocked}
            />
          )}
          {currentRegion === 'dairy_cheese' && <CheesePreviewDiorama />}
          {currentRegion === 'coffee_cafe' && <PumpkinCafePreviewDiorama />}

          {/* Strolling Helper Bean-Chibi Worker carrying a basket of tomatoes */}
          {(currentRegion === 'tomato_education' || currentRegion === 'wheat_environment') && (
            <g className="et-helper-walk" style={{ pointerEvents: 'none' }}>
              <g className="et-bob" style={{ animationDuration: '0.85s' }}>
                <g transform="translate(-22, -52)">
                  <ChibiAvatarSvg
                    avatar={{ skin: 'light', hairStyle: 'short', hairColor: 'brown', outfit: 'farmer', accessory: 'straw_hat' }}
                    pose="carry"
                    size={44}
                  />
                </g>
                <CozyStatusBubble x={0} y={-62} type="happy_blue" className="" />
              </g>
            </g>
          )}

          {/* Main Player Customized Bean-Chibi Avatar */}
          {(currentRegion === 'tomato_education' || currentRegion === 'wheat_environment') && (
            <g
              transform={`translate(${playerPos.x}, ${playerPos.y})`}
              style={{ transition: 'transform 0.55s ease-in-out', pointerEvents: 'none' }}
            >
              <g className="et-bob" style={{ animationDuration: '1.15s' }}>
                <g transform="translate(-26, -62)">
                  <ChibiAvatarSvg avatar={avatar} pose="idle" size={52} />
                </g>
                <CozyStatusBubble x={0} y={-74} type={workerBubbleType} className="" />
              </g>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
