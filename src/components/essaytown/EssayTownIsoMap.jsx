import { useMemo, useState } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { ESSAY_TOWN_PLOT_COSTS, ESSAY_TOWN_WARDROBE } from '../../constants/essayTownData';
import { ESSAY_TOWN_PALETTE as P, ESSAY_TOWN_SPRITES } from './essayTownSprites';

// ==========================================
// REGION METADATA & CALIBRATED COORDINATES (1120x680)
// ==========================================
const TOMATO_IDS = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', 't10', 't11', 't12'];
const WHEAT_IDS = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'];

const REGIONS = [
  { id: 'tomato_education', shortLabel: 'Vùng 1: Cà chua', total: 12, unlockCost: 0 },
  { id: 'wheat_environment', shortLabel: 'Vùng 2: Bánh mì', total: 8, unlockCost: 85 },
  { id: 'dairy_cheese', shortLabel: 'Vùng 3: Phô mai', total: 0, unlockCost: 220, preview: true },
  { id: 'coffee_cafe', shortLabel: 'Vùng 4: Cà phê', total: 0, unlockCost: 380, preview: true }
];

const ZONE_META = {
  tomato_field: { title: 'Ruộng Cà chua', hint: 'Bấm để Mở / Gieo / Tưới / Thu hoạch' },
  juice_factory: { title: 'Máy Ép Nước Cà chua', hint: 'Bấm để chế biến & nâng cấp cấp độ' },
  can_factory: { title: 'Máy Đóng Lon & Xuất Hàng', hint: 'Bấm để đóng lon & xuất thùng ra xe tải' },
  delivery_truck: { title: 'Xe Tải Giao Hàng', hint: 'Bấm để bán nông sản kiếm Xu' },
  wheat_field: { title: 'Ruộng Lúa mì Vàng', hint: 'Bấm để Mở / Gieo / Tưới / Thu hoạch' },
  bakery: { title: 'Lò Bánh Mì Khổng Lồ', hint: 'Bấm để nướng bánh & nâng cấp lò' }
};

const TOMATO_PLOT_ZONES = [
  { x: 35, y: 65, w: 265, h: 175, bx: 168, by: 80 },
  { x: 25, y: 410, w: 280, h: 205, bx: 165, by: 422 },
  { x: 750, y: 36, w: 325, h: 192, bx: 912, by: 62 },
  { x: 870, y: 225, w: 245, h: 220, bx: 992, by: 242 }
];

const WHEAT_PLOT_ZONES = [
  { x: 118, y: 62, w: 270, h: 168, bx: 252, by: 76 },
  { x: 18, y: 415, w: 240, h: 190, bx: 138, by: 430 },
  { x: 682, y: 52, w: 215, h: 145, bx: 790, by: 64 },
  { x: 875, y: 238, w: 235, h: 180, bx: 992, by: 250 }
];

function formatTimerShort(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ==========================================
// EXPORTED BEAN-CHIBI AVATAR (used in Wardrobe modal & Friend list cards)
// Shows illustrated Mystery Farm sprite when matching, or warm SVG preview for custom colors.
// ==========================================
export function ChibiAvatarSvg({ avatar = {}, size = 50, className = '' }) {
  const skinHex = (ESSAY_TOWN_WARDROBE.skins.find(s => s.id === avatar?.skin) || ESSAY_TOWN_WARDROBE.skins[0]).hex;
  const hairHex = (ESSAY_TOWN_WARDROBE.hairColors.find(h => h.id === avatar?.hairColor) || ESSAY_TOWN_WARDROBE.hairColors[0]).hex;
  const outfit = ESSAY_TOWN_WARDROBE.outfits.find(o => o.id === avatar?.outfit) || ESSAY_TOWN_WARDROBE.outfits[0];
  const hairStyle = avatar?.hairStyle || 'bob';
  const acc = avatar?.accessory || 'none';
  const ink = P.outline;
  const isFarmerPlaid = outfit.id === 'farmer';

  return (
    <svg width={size} height={size} viewBox="0 0 64 68" className={className} aria-hidden="true">
      <ellipse cx="32" cy="61" rx="15" ry="5" fill={ink} opacity="0.22" />
      <ellipse cx="24" cy="56" rx="5.2" ry="4" fill="#7a5030" stroke={ink} strokeWidth="2.1" />
      <ellipse cx="40" cy="56" rx="5.2" ry="4" fill="#7a5030" stroke={ink} strokeWidth="2.1" />
      <path
        d="M17 41 C17 34, 47 34, 47 41 L48 52 C48 56, 16 56, 16 52 Z"
        fill={isFarmerPlaid ? '#d96b52' : outfit.color}
        stroke={ink}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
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
      <ellipse cx="14.5" cy="46" rx="4.5" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" />
      <ellipse cx="49.5" cy="46" rx="4.5" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" />
      {hairStyle === 'ponytail' && (
        <ellipse cx="50" cy="24" rx="6.5" ry="9" fill={hairHex} stroke={ink} strokeWidth="2.1" transform="rotate(20 50 24)" />
      )}
      {hairStyle === 'bob' && (
        <rect x="11" y="13" width="42" height="25" rx="14" fill={hairHex} stroke={ink} strokeWidth="2.3" />
      )}
      {hairStyle === 'bun' && (
        <circle cx="32" cy="8.5" r="7.5" fill={hairHex} stroke={ink} strokeWidth="2.1" />
      )}
      <rect x="13" y="12" width="38" height="27.5" rx="14" fill={skinHex} stroke={ink} strokeWidth="2.5" />
      <path
        d="M13 24 C13 10, 51 10, 51 24 C47 17.5, 42 18, 38 20 C34 15.5, 29 16, 25 20 C21 17.5, 16.5 18, 13 24 Z"
        fill={hairHex}
        stroke={ink}
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="27.5" r="2.3" fill={ink} />
      <circle cx="40" cy="27.5" r="2.3" fill={ink} />
      <ellipse cx="19.5" cy="31" rx="3" ry="1.6" fill="#fca5a5" opacity="0.85" />
      <ellipse cx="44.5" cy="31" rx="3" ry="1.6" fill="#fca5a5" opacity="0.85" />
      <path d="M29.5 32 Q32 34.5 34.5 32" fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" />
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
// ILLUSTRATED OVERLAY HELPERS (BUBBLES, TIMERS, BELT ITEMS, WORKERS)
// ==========================================
function CozyStatusBubble({ x, y, type = 'task', product = 'tomato', className = 'et-bob' }) {
  const bgMap = {
    task: '#fde047',
    harvest: '#fff8e7',
    happy: '#34d399',
    happy_blue: '#38bdf8',
    effort: '#fb923c',
    water: '#38bdf8'
  };
  const bg = bgMap[type] || '#fff8e7';

  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <g className={className}>
        <polygon points="-4,10 4,10 0,18" fill={bg} stroke={P.outline} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="0" cy="0" r="14" fill={bg} stroke={P.outline} strokeWidth="2.3" />
        <circle cx="0" cy="0" r="10.5" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.55" />
        {type === 'task' && (
          <g>
            <rect x="-2.2" y="-7.5" width="4.4" height="9.5" rx="2" fill={P.outline} />
            <circle cx="0" cy="5.8" r="2.2" fill={P.outline} />
          </g>
        )}
        {type === 'water' && (
          <path d="M0 -7.5 Q6.5 1 0 7.5 Q-6.5 1 0 -7.5 Z" fill="#e0f2fe" stroke={P.outline} strokeWidth="1.7" />
        )}
        {(type === 'happy' || type === 'happy_blue') && (
          <g>
            <circle cx="-4" cy="-2" r="1.7" fill={P.outline} />
            <circle cx="4" cy="-2" r="1.7" fill={P.outline} />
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
            <circle cx="0" cy="1.5" r="6.2" fill="#ef4444" stroke={P.outline} strokeWidth="1.7" />
            <path d="M-3 -3.5 Q0 -7.5 3 -3.5" fill="#22c55e" stroke={P.outline} strokeWidth="1" />
          </g>
        )}
        {type === 'harvest' && product === 'wheat' && (
          <ellipse cx="0" cy="0.5" rx="6.5" ry="4.5" fill="#eab308" stroke={P.outline} strokeWidth="1.7" />
        )}
        {type === 'harvest' && product === 'juice' && (
          <g>
            <rect x="-4.5" y="-3" width="9" height="10" rx="2" fill="#fb923c" stroke={P.outline} strokeWidth="1.6" />
            <rect x="-2.4" y="-7.5" width="4.8" height="4.2" rx="1" fill="#fde047" stroke={P.outline} strokeWidth="1.2" />
          </g>
        )}
        {type === 'harvest' && product === 'can' && (
          <g>
            <rect x="-4.8" y="-5" width="9.6" height="11" rx="2" fill="#ef4444" stroke={P.outline} strokeWidth="1.6" />
            <line x1="-4.8" y1="-2" x2="4.8" y2="-2" stroke="#cbd5e1" strokeWidth="2.2" />
          </g>
        )}
        {type === 'harvest' && product === 'bread' && (
          <g>
            <ellipse cx="0" cy="1" rx="7" ry="4.8" fill="#e6a84c" stroke={P.outline} strokeWidth="1.6" />
            <line x1="-2.5" y1="-1" x2="-1" y2="3" stroke={P.outline} strokeWidth="1.3" />
            <line x1="1.5" y1="-1" x2="3" y2="3" stroke={P.outline} strokeWidth="1.3" />
          </g>
        )}
        {type === 'harvest' && product === 'coin' && (
          <g>
            <circle cx="0" cy="0" r="6.8" fill="#facc15" stroke={P.outline} strokeWidth="1.7" />
            <text x="0" y="3.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill={P.outline}>$</text>
          </g>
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
        <rect x="-40" y="-13" width="80" height="26" rx="10" fill="#9c6b43" stroke="#fff8e7" strokeWidth="2" />
        <rect x="-41" y="-14" width="82" height="28" rx="11" fill="none" stroke={P.outline} strokeWidth="2" />
        <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fff8e7">
          {showCost ? `Mở · ${cost} Xu` : 'Chưa mở'}
        </text>
      </g>
    );
  }
  if (plot.state === 'empty') {
    return <CozyStatusBubble x={x} y={y} type="task" />;
  }
  if (plot.state === 'planted') {
    return <CozyStatusBubble x={x} y={y} type="water" />;
  }
  const remainMs = Math.max(0, (plot.readyAtMs || 0) - nowMs);
  if (remainMs > 0) {
    return (
      <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
        <rect x="-34" y="-13" width="68" height="26" rx="11" fill="#14532d" stroke="#fff8e7" strokeWidth="2.2" />
        <rect x="-35" y="-14" width="70" height="28" rx="12" fill="none" stroke={P.outline} strokeWidth="1.9" />
        <text x="0" y="4.5" textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#dcfce7">
          {formatTimerShort(remainMs)}
        </text>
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
        <text x="0" y="4" textAnchor="middle" fontSize="10.5" fontWeight="900" fill={P.outline}>
          Lv.{level}
        </text>
      </g>
      {busy && (
        <g transform={`translate(${x}, ${y - 28})`}>
          <rect x="-28" y="-11" width="56" height="22" rx="9" fill="#14532d" stroke="#fff8e7" strokeWidth="2" />
          <text x="0" y="4" textAnchor="middle" fontSize="10" fontWeight="900" fill="#dcfce7">
            {formatTimerShort(remainMs)}
          </text>
        </g>
      )}
      {ready && <CozyStatusBubble x={x} y={y - 34} type="harvest" product={product} />}
    </g>
  );
}

// Guaranteed smooth 60 FPS CSS transform conveyor items gliding right on the illustrated belt rails
function AnimatedBeltItems({ x1, y1, x2, y2, count = 3, duration = 2.6, kind = 'tomato' }) {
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
              <g transform="translate(0, -6)">
                <ellipse cx="0" cy="6" rx="7" ry="3" fill={P.outline} opacity="0.28" />
                <circle cx="0" cy="0" r="8.5" fill="#ef4444" stroke={P.outline} strokeWidth="2" />
                <circle cx="-2.5" cy="-2.2" r="2.2" fill="#fca5a5" opacity="0.72" />
                <path d="M-4 -6.5 Q0 -11 4 -6.5" fill="#22c55e" stroke={P.outline} strokeWidth="1.3" />
              </g>
            )}
            {kind === 'juice' && (
              <g transform="translate(0, -7)">
                <rect x="-6" y="-6" width="12" height="15" rx="3" fill="#fb923c" stroke={P.outline} strokeWidth="1.9" />
                <rect x="-3.2" y="-10" width="6.4" height="4.8" rx="1.2" fill="#fde047" stroke={P.outline} strokeWidth="1.4" />
                <line x1="-4" y1="2" x2="4" y2="2" stroke="#fff8e7" strokeWidth="2" />
              </g>
            )}
            {kind === 'crate' && (
              <g transform="translate(0, -8)">
                <ellipse cx="0" cy="9" rx="11" ry="4" fill={P.outline} opacity="0.28" />
                <rect x="-11" y="-9" width="22" height="18" rx="3" fill="#d49a68" stroke={P.outline} strokeWidth="2.1" />
                <line x1="-11" y1="-1" x2="11" y2="-1" stroke={P.outline} strokeWidth="1.4" />
                <rect x="-7" y="-7" width="14" height="4" rx="1" fill="#ef4444" opacity="0.92" />
              </g>
            )}
            {kind === 'wheat' && (
              <g transform="translate(0, -7)">
                <ellipse cx="0" cy="0" rx="10" ry="6" fill="#eab308" stroke={P.outline} strokeWidth="1.9" />
                <line x1="-3.5" y1="-4.5" x2="-3.5" y2="4.5" stroke={P.outline} strokeWidth="1.3" />
                <line x1="2.5" y1="-4.5" x2="2.5" y2="4.5" stroke={P.outline} strokeWidth="1.3" />
              </g>
            )}
            {kind === 'dough' && (
              <ellipse cx="0" cy="-5" rx="8.5" ry="6.2" fill="#fef3c7" stroke={P.outline} strokeWidth="1.9" />
            )}
            {kind === 'bread' && (
              <g transform="translate(0, -7)">
                <ellipse cx="0" cy="7" rx="10" ry="3.5" fill={P.outline} opacity="0.25" />
                <ellipse cx="0" cy="0" rx="11" ry="7.2" fill="#e6a84c" stroke={P.outline} strokeWidth="2.1" />
                <line x1="-4" y1="-4" x2="-1.5" y2="3" stroke={P.outline} strokeWidth="1.5" />
                <line x1="2" y1="-4" x2="4.5" y2="3" stroke={P.outline} strokeWidth="1.5" />
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

// Illustrated Mystery Farm bean-chibi worker sprite (.webp)
function IllustratedWorker({ spriteKey, x, y, size = 76, bubbleType = null, duration = '1.1s', delay = '0s', className = '' }) {
  return (
    <g transform={`translate(${x}, ${y})`} className={className} style={{ pointerEvents: 'none' }}>
      <g className="et-bob" style={{ animationDuration: duration, animationDelay: delay }}>
        <ellipse cx="0" cy={size * 0.42} rx={size * 0.3} ry={size * 0.1} fill={P.outline} opacity="0.22" />
        <image
          href={ESSAY_TOWN_SPRITES[spriteKey]}
          x={-size / 2}
          y={-size * 0.52}
          width={size}
          height={size}
          preserveAspectRatio="xMidYMid meet"
        />
        {bubbleType && <CozyStatusBubble x={0} y={-size * 0.56} type={bubbleType} className="" />}
      </g>
    </g>
  );
}

// ==========================================
// MAIN ILLUSTRATED MULTI-REGION DIORAMA MAP
// ==========================================
export default function EssayTownIsoMap({
  activeRegionId = 'tomato_education',
  avatar = {},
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
  const tomatoMastered = Boolean(regionMastery?.tomato_education?.isMastered);

  const juiceFac = factories?.juice_factory || { level: 1, state: 'idle' };
  const canFac = factories?.can_factory || { level: 1, state: 'idle' };
  const bakeryFac = factories?.bakery || { level: 1, state: 'idle' };
  const juiceLvl = Number(juiceFac.level || 1);
  const canLvl = Number(canFac.level || 1);
  const bakeryLvl = Number(bakeryFac.level || 1);

  const juiceBusy = juiceFac.state === 'processing' && (juiceFac.readyAtMs || 0) > nowMs;
  const juiceReady = juiceFac.state === 'processing' && (juiceFac.readyAtMs || 0) <= nowMs;
  const canBusy = canFac.state === 'processing' && (canFac.readyAtMs || 0) > nowMs;
  const canReady = canFac.state === 'processing' && (canFac.readyAtMs || 0) <= nowMs;
  const bakeryBusy = bakeryFac.state === 'processing' && (bakeryFac.readyAtMs || 0) > nowMs;
  const bakeryReady = bakeryFac.state === 'processing' && (bakeryFac.readyAtMs || 0) <= nowMs;

  const hasSellableStock = Object.values(inventory || {}).some(v => (Number(v) || 0) > 0);
  const playerBubbleType = lastGradeScore !== null && lastGradeScore < 6 ? 'effort' : 'happy';
  const playerSprite = avatar?.gender === 'male' ? 'worker_farmer' : 'worker_basket';

  const switchRegion = (rid) => {
    if (!onSelectRegion) setRegionOverride(rid);
    onSelectRegion?.(rid);
  };

  const tooltipContent = useMemo(() => {
    if (!hoveredZone || !ZONE_META[hoveredZone]) return null;
    const meta = ZONE_META[hoveredZone];
    let badge = '';
    if (hoveredZone === 'tomato_field') badge = `${regionMastery?.tomato_education?.plotsUnlocked || 1}/4 ruộng`;
    else if (hoveredZone === 'juice_factory') badge = `Lv.${juiceLvl}/3`;
    else if (hoveredZone === 'can_factory') badge = `Lv.${canLvl}/3`;
    else if (hoveredZone === 'bakery') badge = `Lv.${bakeryLvl}/3`;
    else if (hoveredZone === 'wheat_field') badge = wheatUnlocked ? `${regionMastery?.wheat_environment?.plotsUnlocked || 1}/4 ruộng` : 'Cần Max Vùng 1';
    return { ...meta, badge };
  }, [hoveredZone, regionMastery, juiceLvl, canLvl, bakeryLvl, wheatUnlocked]);

  const activeSceneHref =
    currentRegion === 'wheat_environment'
      ? ESSAY_TOWN_SPRITES.scene_bakery_valley
      : currentRegion === 'dairy_cheese'
        ? ESSAY_TOWN_SPRITES.scene_dairy_farm
        : currentRegion === 'coffee_cafe'
          ? ESSAY_TOWN_SPRITES.scene_pumpkin_cafe
          : ESSAY_TOWN_SPRITES.scene_tomato_farm;

  return (
    <div className="et-map relative w-full h-[460px] sm:h-[550px] lg:h-[620px] rounded-2xl border-2 border-[#4e342e]/40 overflow-hidden select-none bg-[#a9d674] shadow-[0_6px_0_rgba(78,52,46,0.2)]">
      <style>{`
        @keyframes et-bob {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4.5px); }
        }
        @keyframes et-steam {
          0% { transform: translateY(0px) scale(0.75); opacity: 0.85; }
          100% { transform: translateY(-28px) scale(1.55); opacity: 0; }
        }
        @keyframes et-conveyor-slide {
          0% { transform: translate(var(--et-x1), var(--et-y1)); opacity: 0; }
          8% { opacity: 1; }
          92% { opacity: 1; }
          100% { transform: translate(var(--et-x2), var(--et-y2)); opacity: 0; }
        }
        @keyframes et-road-walk-a {
          0% { transform: translate(310px, 545px); }
          50% { transform: translate(740px, 578px); }
          100% { transform: translate(310px, 545px); }
        }
        @keyframes et-road-walk-b {
          0% { transform: translate(325px, 145px); }
          50% { transform: translate(115px, 315px); }
          100% { transform: translate(325px, 145px); }
        }
        .et-bob { animation: et-bob 1.3s ease-in-out infinite; }
        .et-steam { animation: et-steam 2.3s ease-out infinite; }
        .et-conveyor-item { animation: et-conveyor-slide linear infinite; }
        .et-walk-a { animation: et-road-walk-a 14s ease-in-out infinite; }
        .et-walk-b { animation: et-road-walk-b 12s ease-in-out infinite; }
        .et-hotspot { fill: #fde047; fill-opacity: 0; stroke: #fde047; stroke-width: 0; transition: all 0.16s ease; }
        .et-hotspot:hover { fill-opacity: 0.16; stroke-width: 3; stroke-dasharray: 8 6; }
      `}</style>

      {/* Top Floating Cozy Game HUD Slot */}
      {topHud && <div className="absolute top-3 left-3 right-3 z-30 pointer-events-none">{topHud}</div>}

      {/* Bottom-Left Region Progression Bar (NO ZOOM) */}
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

      {/* Hand-Illustrated Diorama Scene + Calibrated Animated Layers */}
      <svg viewBox="0 0 1120 680" preserveAspectRatio="xMidYMid slice" className="w-full h-full block">
        <image href={activeSceneHref} x="0" y="0" width="1120" height="680" preserveAspectRatio="xMidYMid slice" />

        {/* ============ REGION 1: TOMATO FARM ============ */}
        {currentRegion === 'tomato_education' && (
          <g>
            {/* 3 Pixel-Calibrated Animated Conveyor Belts */}
            <AnimatedBeltItems
              x1={236} y1={332} x2={342} y2={382}
              count={Math.min(4, 1 + juiceLvl)}
              duration={juiceLvl >= 3 ? 1.7 : juiceLvl === 2 ? 2.2 : 2.9}
              kind="tomato"
            />
            <AnimatedBeltItems
              x1={560} y1={374} x2={644} y2={336}
              count={Math.min(3, 1 + canLvl)}
              duration={canLvl >= 3 ? 1.6 : canLvl === 2 ? 2.1 : 2.8}
              kind="juice"
            />
            <AnimatedBeltItems
              x1={680} y1={454} x2={792} y2={526}
              count={Math.min(4, 1 + canLvl)}
              duration={canLvl >= 3 ? 1.8 : canLvl === 2 ? 2.3 : 3.0}
              kind="crate"
            />

            {/* Soft Steam Puffs rising from active machines */}
            {(juiceBusy || juiceLvl >= 2) && (
              <g style={{ pointerEvents: 'none' }}>
                <circle cx="526" cy="272" r="9" fill="#fff8e7" className="et-steam" />
                <circle cx="536" cy="264" r="7" fill="#fff8e7" className="et-steam" style={{ animationDelay: '-1.1s' }} />
              </g>
            )}

            {/* Illustrated Mystery-Farm Bean-Chibi Workers */}
            <IllustratedWorker spriteKey="worker_farmer" x={456} y={422} size={66} duration="1.05s" bubbleType={playerBubbleType} />
            <IllustratedWorker spriteKey="worker_chef" x={668} y={376} size={62} duration="1.15s" delay="-0.4s" />
            <g className="et-walk-a" style={{ pointerEvents: 'none' }}>
              <IllustratedWorker spriteKey="worker_basket" x={0} y={0} size={68} duration="0.9s" bubbleType="happy_blue" />
            </g>
            <g className="et-walk-b" style={{ pointerEvents: 'none' }}>
              <IllustratedWorker spriteKey={playerSprite} x={0} y={0} size={64} duration="1.0s" delay="-0.3s" />
            </g>

            {/* 4 Clickable Farm Plot Hotspots + Live Timer Badges */}
            {TOMATO_PLOT_ZONES.map((z, idx) => {
              const plot = plots?.tomato_education?.[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
              return (
                <g key={`tp-${idx}`}>
                  <rect
                    x={z.x} y={z.y} width={z.w} height={z.h} rx="18"
                    className="et-hotspot cursor-pointer"
                    data-et-interactive="true"
                    onClick={() => (isVisitMode ? null : (onPlotClick ? onPlotClick('tomato_education', idx) : onSelectZone?.('tomato_field')))}
                    onMouseEnter={() => setHoveredZone('tomato_field')}
                    onMouseLeave={() => setHoveredZone(null)}
                  />
                  {!plot.unlocked && (
                    <rect x={z.x + 8} y={z.y + 8} width={z.w - 16} height={z.h - 16} rx="14" fill="#4e342e" opacity="0.24" style={{ pointerEvents: 'none' }} />
                  )}
                  <FarmPlotBadge x={z.bx} y={z.by} plot={plot} index={idx} nowMs={nowMs} productKind="tomato" showCost={!isVisitMode} />
                </g>
              );
            })}

            {/* Juicer Press Hotspot + Level Badge */}
            <rect
              x="472" y="268" width="108" height="148" rx="14"
              className="et-hotspot cursor-pointer"
              data-et-interactive="true"
              onClick={() => onSelectZone?.('juice_factory')}
              onMouseEnter={() => setHoveredZone('juice_factory')}
              onMouseLeave={() => setHoveredZone(null)}
            />
            <FactoryBadgePill
              x={526} y={260}
              level={juiceLvl}
              busy={juiceBusy}
              ready={juiceReady}
              remainMs={(juiceFac.readyAtMs || 0) - nowMs}
              product="juice"
            />

            {/* Canning Machine Hotspot + Level Badge */}
            <rect
              x="602" y="268" width="90" height="106" rx="14"
              className="et-hotspot cursor-pointer"
              data-et-interactive="true"
              onClick={() => onSelectZone?.('can_factory')}
              onMouseEnter={() => setHoveredZone('can_factory')}
              onMouseLeave={() => setHoveredZone(null)}
            />
            <FactoryBadgePill
              x={648} y={258}
              level={canLvl}
              busy={canBusy}
              ready={canReady}
              remainMs={(canFac.readyAtMs || 0) - nowMs}
              product="can"
            />

            {/* Delivery Truck Hotspot */}
            <rect
              x="832" y="462" width="265" height="170" rx="20"
              className="et-hotspot cursor-pointer"
              data-et-interactive="true"
              onClick={() => onSelectZone?.('delivery_truck')}
              onMouseEnter={() => setHoveredZone('delivery_truck')}
              onMouseLeave={() => setHoveredZone(null)}
            />
            {hasSellableStock && !isVisitMode && <CozyStatusBubble x={962} y={456} type="harvest" product="coin" />}

            {/* Region Mastery CTA */}
            {!isVisitMode && tomatoMastered && !wheatUnlocked && (
              <g
                className="cursor-pointer et-bob"
                data-et-interactive="true"
                transform="translate(560, 128)"
                onClick={() => onClickLockedZone?.('wheat_environment')}
              >
                <rect x="-126" y="-22" width="252" height="44" rx="16" fill="#fde047" stroke={P.outline} strokeWidth="3" />
                <text x="0" y="5" textAnchor="middle" fontSize="13" fontWeight="900" fill={P.outline}>
                  Thăng Cấp sang Vùng 2 (+30 Xu)
                </text>
              </g>
            )}
          </g>
        )}

        {/* ============ REGION 2: BAKERY VALLEY ============ */}
        {currentRegion === 'wheat_environment' && (
          <g>
            {/* 3 Pixel-Calibrated Bakery Conveyor Belts */}
            <AnimatedBeltItems
              x1={138} y1={262} x2={352} y2={376}
              count={Math.min(4, 1 + bakeryLvl)}
              duration={bakeryLvl >= 3 ? 1.8 : 2.8}
              kind="wheat"
            />
            <AnimatedBeltItems
              x1={454} y1={370} x2={590} y2={316}
              count={Math.min(3, 1 + bakeryLvl)}
              duration={bakeryLvl >= 3 ? 1.7 : 2.6}
              kind="dough"
            />
            <AnimatedBeltItems
              x1={618} y1={462} x2={790} y2={548}
              count={Math.min(4, 1 + bakeryLvl)}
              duration={bakeryLvl >= 3 ? 1.8 : 2.7}
              kind="bread"
            />

            {/* Illustrated Bean-Chibi Bakers */}
            <IllustratedWorker spriteKey="worker_chef" x={635} y={405} size={68} duration="1.05s" bubbleType={wheatUnlocked ? 'happy' : null} />
            <IllustratedWorker spriteKey="worker_engineer" x={450} y={425} size={62} duration="1.2s" delay="-0.3s" />

            {wheatUnlocked ? (
              <>
                {WHEAT_PLOT_ZONES.map((z, idx) => {
                  const plot = plots?.wheat_environment?.[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
                  return (
                    <g key={`wp-${idx}`}>
                      <rect
                        x={z.x} y={z.y} width={z.w} height={z.h} rx="18"
                        className="et-hotspot cursor-pointer"
                        data-et-interactive="true"
                        onClick={() => (isVisitMode ? null : (onPlotClick ? onPlotClick('wheat_environment', idx) : onSelectZone?.('wheat_field')))}
                        onMouseEnter={() => setHoveredZone('wheat_field')}
                        onMouseLeave={() => setHoveredZone(null)}
                      />
                      {!plot.unlocked && (
                        <rect x={z.x + 8} y={z.y + 8} width={z.w - 16} height={z.h - 16} rx="14" fill="#4e342e" opacity="0.24" style={{ pointerEvents: 'none' }} />
                      )}
                      <FarmPlotBadge x={z.bx} y={z.by} plot={plot} index={idx} nowMs={nowMs} productKind="wheat" showCost={!isVisitMode} />
                    </g>
                  );
                })}
                <rect
                  x="405" y="235" width="335" height="205" rx="22"
                  className="et-hotspot cursor-pointer"
                  data-et-interactive="true"
                  onClick={() => onSelectZone?.('bakery')}
                  onMouseEnter={() => setHoveredZone('bakery')}
                  onMouseLeave={() => setHoveredZone(null)}
                />
                <FactoryBadgePill
                  x={590} y={248}
                  level={bakeryLvl}
                  busy={bakeryBusy}
                  ready={bakeryReady}
                  remainMs={(bakeryFac.readyAtMs || 0) - nowMs}
                  product="bread"
                />
              </>
            ) : (
              <g data-et-interactive="true" className="cursor-pointer" transform="translate(560, 340)" onClick={() => onClickLockedZone?.('wheat_environment')}>
                <rect x="-185" y="-52" width="370" height="104" rx="20" fill="#fff8e7" opacity="0.96" stroke={P.outline} strokeWidth="3.5" />
                <text x="0" y="-12" textAnchor="middle" fontSize="15.5" fontWeight="900" fill={P.outline}>
                  Vùng 2: Lúa mì &amp; Lò Bánh mì
                </text>
                <text x="0" y="14" textAnchor="middle" fontSize="12" fontWeight="700" fill="#6d4c41">
                  Cần nâng cấp Max Vùng 1 (4/4 ruộng + 2 xưởng Lv.3)
                </text>
                <text x="0" y="34" textAnchor="middle" fontSize="11.5" fontWeight="800" fill={tomatoMastered ? '#15803d' : '#b45309'}>
                  {tomatoMastered ? 'Đã đủ điều kiện! Bấm để thăng cấp (+30 Xu)' : `Hiện tại: Ruộng ${regionMastery?.tomato_education?.plotsUnlocked || 1}/4 · Ép Lv.${juiceLvl}/3 · Lon Lv.${canLvl}/3`}
                </text>
              </g>
            )}
          </g>
        )}

        {/* ============ REGION 3: DAIRY FARM PREVIEW ============ */}
        {currentRegion === 'dairy_cheese' && (
          <g>
            <IllustratedWorker spriteKey="worker_chef" x={585} y={405} size={66} duration="1.1s" />
            <IllustratedWorker spriteKey="worker_engineer" x={450} y={415} size={62} duration="1.25s" delay="-0.4s" />
            <g transform="translate(560, 340)" style={{ pointerEvents: 'none' }}>
              <rect x="-148" y="-36" width="296" height="72" rx="18" fill="#fff8e7" opacity="0.94" stroke={P.outline} strokeWidth="3" />
              <text x="0" y="-4" textAnchor="middle" fontSize="15" fontWeight="900" fill={P.outline}>
                Vùng 3: Trại Sữa &amp; Phô mai
              </text>
              <text x="0" y="19" textAnchor="middle" fontSize="12" fontWeight="700" fill="#7a5030">
                Sắp ra mắt · Mở khóa 220 Xu
              </text>
            </g>
          </g>
        )}

        {/* ============ REGION 4: PUMPKIN & CAFE PREVIEW ============ */}
        {currentRegion === 'coffee_cafe' && (
          <g>
            <IllustratedWorker spriteKey="worker_farmer" x={462} y={435} size={62} duration="1.15s" />
            <IllustratedWorker spriteKey="worker_basket" x={630} y={290} size={58} duration="1.2s" delay="-0.5s" />
            <g style={{ pointerEvents: 'none' }}>
              <circle cx="496" cy="238" r="8" fill="#fff8e7" className="et-steam" />
            </g>
            <g transform="translate(560, 340)" style={{ pointerEvents: 'none' }}>
              <rect x="-158" y="-36" width="316" height="72" rx="18" fill="#fff8e7" opacity="0.94" stroke={P.outline} strokeWidth="3" />
              <text x="0" y="-4" textAnchor="middle" fontSize="15" fontWeight="900" fill={P.outline}>
                Vùng 4: Bí ngô &amp; Quán Cà phê
              </text>
              <text x="0" y="19" textAnchor="middle" fontSize="12" fontWeight="700" fill="#7a5030">
                Sắp ra mắt · Mở khóa 380 Xu
              </text>
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
