import { useMemo, useState } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { ESSAY_TOWN_PLOT_COSTS, ESSAY_TOWN_WARDROBE } from '../../constants/essayTownData';
import { ESSAY_TOWN_PALETTE as P, ESSAY_TOWN_SPRITES } from './essayTownSprites';

// ==========================================
// REGION METADATA & PIXEL-CALIBRATED COORDINATES (1120x680)
// Visually verified against verify_tomato_align.png & verify_bakery_align.png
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

// Inner-fence isometric diamonds [N, E, S, W] + grass mask cap for tall vines + hitbox + badge anchor
const TOMATO_PLOT_ZONES = [
  {
    poly: [[176, 68], [304, 152], [160, 224], [24, 150]],
    vineMask: { cx: 165, cy: 112, rx: 122, ry: 72, fill: '#b4c572' },
    hit: { x: 24, y: 58, w: 286, h: 170 },
    bx: 168, by: 76,
    heroTarget: [242, 205]
  },
  {
    poly: [[202, 464], [328, 532], [176, 622], [16, 540]],
    vineMask: { cx: 172, cy: 500, rx: 126, ry: 68, fill: '#b5c673' },
    hit: { x: 16, y: 452, w: 316, h: 175 },
    bx: 176, by: 468,
    heroTarget: [262, 560]
  },
  {
    poly: [[880, 62], [1036, 146], [910, 212], [762, 132]],
    vineMask: { cx: 898, cy: 100, rx: 118, ry: 66, fill: '#b3c470' },
    hit: { x: 758, y: 48, w: 284, h: 170 },
    bx: 898, by: 66,
    heroTarget: [818, 202]
  },
  {
    poly: [[1052, 240], [1118, 278], [1016, 418], [886, 336]],
    vineMask: { cx: 1020, cy: 286, rx: 104, ry: 70, fill: '#b4c572' },
    hit: { x: 882, y: 230, w: 236, h: 194 },
    bx: 998, by: 256,
    heroTarget: [872, 368]
  }
];

const WHEAT_PLOT_ZONES = [
  {
    poly: [[266, 72], [384, 132], [256, 204], [132, 138]],
    vineMask: null,
    hit: { x: 128, y: 66, w: 260, h: 144 },
    bx: 260, by: 82,
    heroTarget: [322, 198]
  },
  {
    poly: [[136, 434], [254, 502], [134, 578], [22, 502]],
    vineMask: null,
    hit: { x: 18, y: 426, w: 242, h: 158 },
    bx: 138, by: 444,
    heroTarget: [258, 526]
  },
  {
    poly: [[792, 62], [898, 120], [788, 186], [682, 126]],
    vineMask: null,
    hit: { x: 678, y: 56, w: 224, h: 136 },
    bx: 790, by: 72,
    heroTarget: [754, 196]
  },
  {
    poly: [[1012, 272], [1118, 328], [992, 412], [878, 348]],
    vineMask: null,
    hit: { x: 874, y: 264, w: 244, h: 154 },
    bx: 998, by: 280,
    heroTarget: [868, 368]
  }
];

const REGION_ZONE_TARGETS = {
  tomato_education: {
    default: [452, 434],
    tomato_field: [258, 210],
    juice_factory: [468, 424],
    can_factory: [646, 392],
    delivery_truck: [835, 558]
  },
  wheat_environment: {
    default: [478, 422],
    wheat_field: [322, 198],
    bakery: [618, 412],
    delivery_truck: [792, 560]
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
  // u across N->E / W->S, v across N->W / E->S
  const [N, E, S, W] = poly;
  const x = (1 - u) * (1 - v) * N[0] + u * (1 - v) * E[0] + u * v * S[0] + (1 - u) * v * W[0];
  const y = (1 - u) * (1 - v) * N[1] + u * (1 - v) * E[1] + u * v * S[1] + (1 - u) * v * W[1];
  return [x, y];
}

// ==========================================
// BEAN-CHIBI AVATAR (Shared vector artwork for Onboarding, Wardrobe, Friends & Live Map Hero!)
// ==========================================
function ChibiAvatarArtwork({ avatar = {}, animated = false }) {
  const skinHex = (ESSAY_TOWN_WARDROBE.skins.find(s => s.id === avatar?.skin) || ESSAY_TOWN_WARDROBE.skins[0]).hex;
  const hairHex = (ESSAY_TOWN_WARDROBE.hairColors.find(h => h.id === avatar?.hairColor) || ESSAY_TOWN_WARDROBE.hairColors[0]).hex;
  const outfit = ESSAY_TOWN_WARDROBE.outfits.find(o => o.id === avatar?.outfit) || ESSAY_TOWN_WARDROBE.outfits[0];
  const hairStyle = avatar?.hairStyle || 'bob';
  const acc = avatar?.accessory || 'none';
  const ink = P.outline;
  const isFarmerPlaid = outfit.id === 'farmer';

  return (
    <g className={animated ? 'et-hero-waddle' : undefined}>
      <ellipse cx="32" cy="61" rx="15" ry="5" fill={ink} opacity="0.24" />
      <g className={animated ? 'et-step-l' : undefined}>
        <ellipse cx="24" cy="56" rx="5.2" ry="4" fill="#7a5030" stroke={ink} strokeWidth="2.1" />
      </g>
      <g className={animated ? 'et-step-r' : undefined}>
        <ellipse cx="40" cy="56" rx="5.2" ry="4" fill="#7a5030" stroke={ink} strokeWidth="2.1" />
      </g>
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
      <g className={animated ? 'et-arm-l' : undefined}>
        <ellipse cx="14.5" cy="46" rx="4.5" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" />
      </g>
      <g className={animated ? 'et-arm-r' : undefined}>
        <ellipse cx="49.5" cy="46" rx="4.5" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" />
      </g>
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
      <g className={animated ? 'et-eye-blink' : undefined}>
        <circle cx="24" cy="27.5" r="2.3" fill={ink} />
        <circle cx="40" cy="27.5" r="2.3" fill={ink} />
      </g>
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
    </g>
  );
}

export function ChibiAvatarSvg({ avatar = {}, size = 50, animated = false, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 68" className={className} aria-hidden="true">
      <ChibiAvatarArtwork avatar={avatar} animated={animated} />
    </svg>
  );
}

// Live customized Player Hero rendered directly inside the diorama SVG!
function LiveHeroCharacter({ avatar = {}, x = 452, y = 434, label = 'Bạn', bubbleType = 'happy', fxBadge = null }) {
  const scale = 1.06;
  return (
    <g
      style={{
        transform: `translate(${x}px, ${y}px)`,
        transition: 'transform 0.9s cubic-bezier(0.34, 1.2, 0.64, 1)',
        pointerEvents: 'none'
      }}
    >
      {/* Golden Hero Spotlight Ring */}
      <ellipse cx="0" cy="14" rx="25" ry="9" fill="#fde047" opacity="0.45" className="et-hero-ring" />
      <ellipse cx="0" cy="14" rx="20" ry="7" fill="none" stroke="#f59e0b" strokeWidth="2.2" />

      {/* Custom Player Vector Bean-Chibi */}
      <g transform={`translate(${-32 * scale}, ${-52 * scale}) scale(${scale})`}>
        <ChibiAvatarArtwork avatar={avatar} animated />
      </g>

      {/* Name / Role Pill under Hero */}
      <g transform="translate(0, 26)">
        <rect x="-24" y="-9" width="48" height="17" rx="8" fill="#fde047" stroke={P.outline} strokeWidth="1.9" />
        <text x="0" y="3" textAnchor="middle" fontSize="9.5" fontWeight="900" fill={P.outline}>
          {label}
        </text>
      </g>

      {/* Mood Bubble */}
      <CozyStatusBubble x={24} y={-50} type={bubbleType} className="et-bob" />

      {/* Temporary Action FX Floating Badge */}
      {fxBadge && (
        <g key={fxBadge.ts} className="et-fx-float" transform="translate(0, -68)">
          <rect x="-34" y="-12" width="68" height="24" rx="10" fill="#fff8e7" stroke="#f59e0b" strokeWidth="2.2" />
          <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#b45309">
            {fxBadge.text}
          </text>
        </g>
      )}
    </g>
  );
}

// ==========================================
// 5-STAGE PROGRESSIVE CROP GROWTH OVERLAY INSIDE EACH FENCE
// 1. Locked: overgrown weeds/stump
// 2. Empty: bare raked dry soil (ZERO plants)
// 3. Planted: dark mounds + seeds waiting for water
// 4. Growing (0-99%): sprouts (<35%) -> leafy bushes (35-69%) -> blossoms/ripening (70-99%)
// 5. Ready (100%): transparent -> reveals full illustrated ripe harvest!
// ==========================================
function PlotSoilStageOverlay({ zone, plot, nowMs, kind = 'tomato' }) {
  const { poly, vineMask } = zone;
  const cx = poly.reduce((s, p) => s + p[0], 0) / 4;
  const cy = poly.reduce((s, p) => s + p[1], 0) / 4;

  // Ready 100%: hide soil overlay completely so full illustrated ripe harvest shines!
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

  // Generate 3x3 isometric planting spot coordinates inside the diamond
  const spots = [];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      spots.push(bilerpDiamond(poly, 0.22 + c * 0.28, 0.22 + r * 0.28));
    }
  }

  // Softly mask tall tomato vines peeking above fence for non-ready states
  const renderMask = () => vineMask ? (
    <ellipse cx={vineMask.cx} cy={vineMask.cy} rx={vineMask.rx} ry={vineMask.ry} fill={vineMask.fill} opacity="0.96" />
  ) : null;

  // Wooden back-rail hint so soil plot keeps cozy fenced framing after vineMask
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

  // STATE 1: LOCKED (overgrown wild grass & stumps)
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
        {/* Cute wood stump in middle */}
        <g transform={`translate(${cx}, ${cy + 4})`}>
          <ellipse cx="0" cy="4" rx="14" ry="8" fill="#7a5030" stroke={P.outline} strokeWidth="2" />
          <ellipse cx="0" cy="0" rx="12" ry="6" fill="#c79563" stroke={P.outline} strokeWidth="1.8" />
          <ellipse cx="0" cy="0" rx="6" ry="3" fill="none" stroke="#8a5a32" strokeWidth="1.2" />
        </g>
      </g>
    );
  }

  // STATE 2: EMPTY (bare raked brown soil, ZERO plants!)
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

  // STATE 3: PLANTED (seed mounds waiting for water)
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

  // STATE 4: GROWING (0% -> 99% progressive 3-phase plants inside wet watered soil)
  const remainMs = Math.max(0, (plot.readyAtMs || 0) - nowMs);
  const totalDur = Math.max(1000, Number(plot.durationMs) || 15000);
  const pct = Math.max(0, Math.min(1, 1 - remainMs / totalDur));

  return (
    <g style={{ pointerEvents: 'none' }}>
      {renderMask()}
      {renderBackFence()}
      {/* Wet rich dark brown watered soil */}
      <polygon points={polyStr(poly)} fill="#8b5c34" stroke="#5c3a1e" strokeWidth="2.5" />
      {spots.map(([sx, sy], idx) => {
        if (pct < 0.35) {
          // Phase A: Tiny emerging green sprouts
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
          // Phase B: Taller leafy bushes / green stalks
          return kind === 'wheat' ? (
            <g key={idx} transform={`translate(${sx}, ${sy})`}>
              <ellipse cx="0" cy="3" rx="9" ry="4.5" fill="#5e3a1c" opacity="0.7" />
              <path d="M-5 3 Q-8 -12 -10 -18 M0 3 Q0 -16 0 -22 M5 3 Q8 -12 10 -18" fill="none" stroke="#4d7c0f" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M-3 2 Q-6 -9 -8 -14 M3 2 Q6 -9 8 -14" fill="none" stroke="#84cc16" strokeWidth="2.2" strokeLinecap="round" />
            </g>
          ) : (
            <g key={idx} transform={`translate(${sx}, ${sy})`}>
              <ellipse cx="0" cy="4" rx="10" ry="5" fill="#5e3a1c" opacity="0.7" />
              <line x1="0" y1="2" x2="0" y2="-22" stroke="#7a5030" strokeWidth="2.5" />
              <circle cx="-5" cy="-8" r="7" fill="#22c55e" stroke="#14532d" strokeWidth="1.4" />
              <circle cx="5" cy="-10" r="6.5" fill="#4ade80" stroke="#14532d" strokeWidth="1.4" />
              <circle cx="0" cy="-16" r="7.2" fill="#16a34a" stroke="#14532d" strokeWidth="1.4" />
            </g>
          );
        }
        // Phase C: Blossoms & ripening fruit!
        return kind === 'wheat' ? (
          <g key={idx} transform={`translate(${sx}, ${sy})`}>
            <ellipse cx="0" cy="4" rx="10" ry="5" fill="#5e3a1c" opacity="0.6" />
            <path d="M-5 3 Q-8 -12 -10 -22 M0 3 Q0 -18 0 -26 M5 3 Q8 -12 10 -22" fill="none" stroke="#a3e635" strokeWidth="3.5" strokeLinecap="round" />
            <ellipse cx="-10" cy="-21" rx="3.2" ry="6" fill="#eab308" stroke={P.outline} strokeWidth="1" transform="rotate(-15 -10 -21)" />
            <ellipse cx="0" cy="-25" rx="3.4" ry="6.5" fill="#facc15" stroke={P.outline} strokeWidth="1" />
            <ellipse cx="10" cy="-21" rx="3.2" ry="6" fill="#eab308" stroke={P.outline} strokeWidth="1" transform="rotate(15 10 -21)" />
          </g>
        ) : (
          <g key={idx} transform={`translate(${sx}, ${sy})`}>
            <ellipse cx="0" cy="4" rx="10" ry="5" fill="#5e3a1c" opacity="0.65" />
            <line x1="0" y1="2" x2="0" y2="-28" stroke="#7a5030" strokeWidth="2.8" />
            <circle cx="-6" cy="-10" r="7.5" fill="#16a34a" stroke="#14532d" strokeWidth="1.4" />
            <circle cx="6" cy="-12" r="7" fill="#22c55e" stroke="#14532d" strokeWidth="1.4" />
            <circle cx="0" cy="-20" r="8" fill="#15803d" stroke="#14532d" strokeWidth="1.4" />
            <circle cx="-4" cy="-16" r="3.4" fill="#fb923c" stroke={P.outline} strokeWidth="1.1" />
            <circle cx="5" cy="-10" r="3.2" fill="#facc15" stroke={P.outline} strokeWidth="1.1" />
            <circle cx="1" cy="-24" r="2.8" fill="#fde047" />
          </g>
        );
      })}
    </g>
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
        <text x="0" y="2.5" textAnchor="middle" fontSize="10" fontWeight="800" fill={P.outline}>
          Đất trống
        </text>
        <CozyStatusBubble x={0} y={-28} type="task" />
      </g>
    );
  }
  if (plot.state === 'planted') {
    return (
      <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
        <rect x="-36" y="-11" width="72" height="20" rx="8" fill="#e0f2fe" stroke={P.outline} strokeWidth="1.8" opacity="0.96" />
        <text x="0" y="2.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#0369a1">
          Cần tưới
        </text>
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
        <text x="0" y="0" textAnchor="middle" fontSize="11" fontWeight="900" fill="#dcfce7">
          {formatTimerShort(remainMs)}
        </text>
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

// Guaranteed smooth 60 FPS CSS transform conveyor items seated dead-center on belt rails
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
              <g transform="translate(0, -1)">
                <ellipse cx="0" cy="6" rx="7" ry="2.8" fill={P.outline} opacity="0.32" />
                <circle cx="0" cy="-1" r="8" fill="#ef4444" stroke={P.outline} strokeWidth="2" />
                <circle cx="-2.4" cy="-3.2" r="2.1" fill="#fca5a5" opacity="0.72" />
                <path d="M-3.8 -7.2 Q0 -11.5 3.8 -7.2" fill="#22c55e" stroke={P.outline} strokeWidth="1.2" />
              </g>
            )}
            {kind === 'juice' && (
              <g transform="translate(0, -1)">
                <ellipse cx="0" cy="7.5" rx="6" ry="2.5" fill={P.outline} opacity="0.28" />
                <rect x="-5.5" y="-6.5" width="11" height="14" rx="2.8" fill="#fb923c" stroke={P.outline} strokeWidth="1.8" />
                <rect x="-3" y="-10" width="6" height="4.2" rx="1.2" fill="#fde047" stroke={P.outline} strokeWidth="1.3" />
                <line x1="-3.5" y1="1" x2="3.5" y2="1" stroke="#fff8e7" strokeWidth="2" />
              </g>
            )}
            {kind === 'crate' && (
              <g transform="translate(0, -1)">
                <ellipse cx="0" cy="8.5" rx="10.5" ry="3.8" fill={P.outline} opacity="0.3" />
                <rect x="-10" y="-8.5" width="20" height="17" rx="2.8" fill="#d49a68" stroke={P.outline} strokeWidth="2" />
                <line x1="-10" y1="-0.5" x2="10" y2="-0.5" stroke={P.outline} strokeWidth="1.3" />
                <rect x="-6.5" y="-6.5" width="13" height="3.8" rx="1" fill="#ef4444" opacity="0.92" />
              </g>
            )}
            {kind === 'wheat' && (
              <g transform="translate(0, -1)">
                <ellipse cx="0" cy="5.5" rx="9" ry="3" fill={P.outline} opacity="0.26" />
                <ellipse cx="0" cy="-1" rx="9.5" ry="5.5" fill="#eab308" stroke={P.outline} strokeWidth="1.8" />
                <line x1="-3" y1="-5" x2="-3" y2="3" stroke={P.outline} strokeWidth="1.2" />
                <line x1="2.5" y1="-5" x2="2.5" y2="3" stroke={P.outline} strokeWidth="1.2" />
              </g>
            )}
            {kind === 'dough' && (
              <g transform="translate(0, -1)">
                <ellipse cx="0" cy="4.5" rx="7.5" ry="2.6" fill={P.outline} opacity="0.24" />
                <ellipse cx="0" cy="-1" rx="8" ry="5.5" fill="#fef3c7" stroke={P.outline} strokeWidth="1.8" />
              </g>
            )}
            {kind === 'bread' && (
              <g transform="translate(0, -1)">
                <ellipse cx="0" cy="6.5" rx="9.5" ry="3.2" fill={P.outline} opacity="0.26" />
                <ellipse cx="0" cy="-1" rx="10.5" ry="6.5" fill="#e6a84c" stroke={P.outline} strokeWidth="2" />
                <line x1="-3.5" y1="-4.5" x2="-1.2" y2="2" stroke={P.outline} strokeWidth="1.4" />
                <line x1="2" y1="-4.5" x2="4" y2="2" stroke={P.outline} strokeWidth="1.4" />
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

// Lively squash-and-stretch animated Mystery Farm bean-chibi helper worker (.webp)
function IllustratedWorker({ spriteKey, x, y, size = 72, bubbleType = null, duration = '1.0s', delay = '0s', flip = false }) {
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <g className={flip ? 'et-waddle-flip' : 'et-waddle'} style={{ animationDuration: duration, animationDelay: delay }}>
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
// Aspect-ratio locked (1120/680) + preserveAspectRatio="xMidYMid meet" -> 1:1 exact coordinates!
// NO zoom / pan controls.
// ==========================================
export default function EssayTownIsoMap({
  activeRegionId = 'tomato_education',
  avatar = {},
  factories = {},
  inventory = {},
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

  // Compute live Hero position from lastAction
  const heroCoords = useMemo(() => {
    const regTargets = REGION_ZONE_TARGETS[currentRegion] || REGION_ZONE_TARGETS.tomato_education;
    if (lastAction && lastAction.regionId === currentRegion) {
      const plotZones = currentRegion === 'wheat_environment' ? WHEAT_PLOT_ZONES : TOMATO_PLOT_ZONES;
      if (typeof lastAction.plotIndex === 'number' && plotZones[lastAction.plotIndex]) {
        return plotZones[lastAction.plotIndex].heroTarget;
      }
      if (lastAction.zone && regTargets[lastAction.zone]) {
        return regTargets[lastAction.zone];
      }
    }
    return regTargets.default;
  }, [currentRegion, lastAction]);

  const activeFxBadge = lastAction && (nowMs - (lastAction.ts || 0) < 2600) && lastAction.text
    ? lastAction
    : null;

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
    <div className="et-map relative w-full aspect-[1120/680] max-h-[640px] mx-auto rounded-2xl border-2 border-[#4e342e]/40 overflow-hidden select-none bg-[#b3c572] shadow-[0_6px_0_rgba(78,52,46,0.2)]">
      <style>{`
        @keyframes et-bob {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4.5px); }
        }
        @keyframes et-waddle {
          0%, 100% { transform: translateY(0px) rotate(-3deg) scale(1, 1); }
          25% { transform: translateY(-4.5px) rotate(0deg) scale(0.96, 1.05); }
          50% { transform: translateY(0px) rotate(3deg) scale(1.04, 0.96); }
          75% { transform: translateY(-4.5px) rotate(0deg) scale(0.96, 1.05); }
        }
        @keyframes et-hero-waddle {
          0%, 100% { transform: translateY(0px) rotate(-2.5deg) scale(1, 1); }
          25% { transform: translateY(-3.5px) rotate(0deg) scale(0.97, 1.04); }
          50% { transform: translateY(0px) rotate(2.5deg) scale(1.03, 0.97); }
          75% { transform: translateY(-3.5px) rotate(0deg) scale(0.97, 1.04); }
        }
        @keyframes et-step-l {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-3px); }
        }
        @keyframes et-step-r {
          0%, 100% { transform: translateY(-3px); }
          50% { transform: translateY(0px); }
        }
        @keyframes et-arm-l {
          0%, 100% { transform: translateY(0px) rotate(-8deg); transform-origin: 18px 44px; }
          50% { transform: translateY(-2px) rotate(12deg); transform-origin: 18px 44px; }
        }
        @keyframes et-arm-r {
          0%, 100% { transform: translateY(-2px) rotate(12deg); transform-origin: 46px 44px; }
          50% { transform: translateY(0px) rotate(-8deg); transform-origin: 46px 44px; }
        }
        @keyframes et-eye-blink {
          0%, 92%, 100% { transform: scaleY(1); transform-origin: 32px 27.5px; }
          95% { transform: scaleY(0.12); transform-origin: 32px 27.5px; }
        }
        @keyframes et-sparkle {
          0%, 100% { transform: scale(0.6); opacity: 0.35; }
          50% { transform: scale(1.3); opacity: 1; }
        }
        @keyframes et-steam {
          0% { transform: translateY(0px) scale(0.75); opacity: 0.85; }
          100% { transform: translateY(-28px) scale(1.55); opacity: 0; }
        }
        @keyframes et-hero-ring {
          0%, 100% { transform: scale(1); opacity: 0.45; }
          50% { transform: scale(1.12); opacity: 0.72; }
        }
        @keyframes et-fx-float {
          0% { transform: translate(0px, -64px) scale(0.8); opacity: 0; }
          15% { transform: translate(0px, -78px) scale(1.06); opacity: 1; }
          85% { transform: translate(0px, -96px) scale(1); opacity: 1; }
          100% { transform: translate(0px, -110px) scale(0.9); opacity: 0; }
        }
        @keyframes et-conveyor-slide {
          0% { transform: translate(var(--et-x1), var(--et-y1)); opacity: 0; }
          8% { opacity: 1; }
          92% { opacity: 1; }
          100% { transform: translate(var(--et-x2), var(--et-y2)); opacity: 0; }
        }
        @keyframes et-road-walk-a {
          0% { transform: translate(310px, 558px) scaleX(1); }
          48% { transform: translate(735px, 592px) scaleX(1); }
          50% { transform: translate(735px, 592px) scaleX(-1); }
          98% { transform: translate(310px, 558px) scaleX(-1); }
          100% { transform: translate(310px, 558px) scaleX(1); }
        }
        @keyframes et-road-walk-b {
          0% { transform: translate(332px, 162px) scaleX(-1); }
          48% { transform: translate(118px, 315px) scaleX(-1); }
          50% { transform: translate(118px, 315px) scaleX(1); }
          98% { transform: translate(332px, 162px) scaleX(1); }
          100% { transform: translate(332px, 162px) scaleX(-1); }
        }
        .et-bob { animation: et-bob 1.3s ease-in-out infinite; }
        .et-waddle { animation: et-waddle 0.95s ease-in-out infinite; transform-origin: center bottom; }
        .et-waddle-flip { animation: et-waddle 0.95s ease-in-out infinite; transform-origin: center bottom; }
        .et-hero-waddle { animation: et-hero-waddle 1.05s ease-in-out infinite; transform-origin: 32px 58px; }
        .et-step-l { animation: et-step-l 0.52s ease-in-out infinite; }
        .et-step-r { animation: et-step-r 0.52s ease-in-out infinite; }
        .et-arm-l { animation: et-arm-l 0.95s ease-in-out infinite; }
        .et-arm-r { animation: et-arm-r 0.95s ease-in-out infinite; }
        .et-eye-blink { animation: et-eye-blink 4.2s ease-in-out infinite; }
        .et-sparkle { animation: et-sparkle 1.6s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
        .et-hero-ring { animation: et-hero-ring 2s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
        .et-fx-float { animation: et-fx-float 2.4s ease-out forwards; }
        .et-steam { animation: et-steam 2.3s ease-out infinite; }
        .et-conveyor-item { animation: et-conveyor-slide linear infinite; }
        .et-walk-a { animation: et-road-walk-a 14s ease-in-out infinite; }
        .et-walk-b { animation: et-road-walk-b 12s ease-in-out infinite; }
        .et-hotspot { fill: #fde047; fill-opacity: 0; stroke: #fde047; stroke-width: 0; transition: all 0.16s ease; }
        .et-hotspot:hover { fill-opacity: 0.14; stroke-width: 3; stroke-dasharray: 8 6; }
      `}</style>

      {/* Top Floating Cozy Game HUD Slot */}
      {topHud && <div className="absolute top-2.5 left-2.5 right-2.5 z-30 pointer-events-none">{topHud}</div>}

      {/* Bottom Region Progression Bar (NO ZOOM) */}
      <div
        className="absolute bottom-2.5 left-2.5 right-2.5 z-30 flex flex-wrap items-center gap-1.5"
        data-et-interactive="true"
      >
        {REGIONS.map(reg => {
          const isCurrent = currentRegion === reg.id;
          const isUnlocked = reg.id === 'tomato_education' || (reg.id === 'wheat_environment' && wheatUnlocked);
          const countLabel = reg.id === 'tomato_education'
            ? `${tomatoDone}/12`
            : reg.id === 'wheat_environment'
              ? (wheatUnlocked ? `${wheatDone}/8` : (tomatoMastered ? 'Mở ngay!' : 'Max V1'))
              : `${reg.unlockCost} Xu`;
          return (
            <button
              key={reg.id}
              type="button"
              onClick={() => switchRegion(reg.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold border-2 border-[#4e342e] shadow-[0_2px_0_#4e342e] transition-all ${
                isCurrent
                  ? 'bg-[#fde047] text-[#4e342e] -translate-y-0.5'
                  : 'bg-[#fff8e7]/95 hover:bg-[#fef3d6] text-[#4e342e]'
              }`}
            >
              {!isUnlocked && <Lock className="w-3 h-3 shrink-0" />}
              <span>{reg.shortLabel}</span>
              <span className="text-[10px] sm:text-[11px] opacity-80">{countLabel}</span>
              {isCurrent && reg.id === 'tomato_education' && tomatoMastered && !wheatUnlocked && (
                <ArrowRight className="w-3 h-3 text-[#b45309]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Hover Tooltip Pill */}
      {tooltipContent && (
        <div className="absolute bottom-12 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-1.5 rounded-full bg-[#fff8e7]/95 border-2 border-[#4e342e] shadow-[0_3px_0_#4e342e] text-xs text-[#4e342e] flex items-center gap-2 whitespace-nowrap">
          <span className="font-extrabold">{tooltipContent.title}</span>
          {tooltipContent.badge && (
            <span className="px-2 py-0.5 rounded-full bg-[#fde047] border border-[#4e342e] font-bold text-[11px]">
              {tooltipContent.badge}
            </span>
          )}
          <span className="hidden sm:inline opacity-80">{tooltipContent.hint}</span>
        </div>
      )}

      {/* 1:1 Aspect-Matched Illustrated Diorama Scene + Calibrated Dynamic Layers */}
      <svg viewBox="0 0 1120 680" preserveAspectRatio="xMidYMid meet" className="w-full h-full block">
        <image href={activeSceneHref} x="0" y="0" width="1120" height="680" preserveAspectRatio="xMidYMid meet" />

        {/* ============ REGION 1: TOMATO FARM ============ */}
        {currentRegion === 'tomato_education' && (
          <g>
            {/* 4 Progressive 5-Stage Crop Overlays inside the exact wooden fences */}
            {TOMATO_PLOT_ZONES.map((z, idx) => {
              const plot = plots?.tomato_education?.[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
              return <PlotSoilStageOverlay key={`tp-soil-${idx}`} zone={z} plot={plot} nowMs={nowMs} kind="tomato" />;
            })}

            {/* 3 Visually Calibrated Animated Conveyor Belts (verified on verify_tomato_align.png) */}
            <AnimatedBeltItems
              x1={250} y1={321} x2={318} y2={357}
              count={Math.min(4, 1 + juiceLvl)}
              duration={juiceLvl >= 3 ? 1.7 : juiceLvl === 2 ? 2.2 : 2.9}
              kind="tomato"
            />
            <AnimatedBeltItems
              x1={576} y1={366} x2={632} y2={336}
              count={Math.min(3, 1 + canLvl)}
              duration={canLvl >= 3 ? 1.6 : canLvl === 2 ? 2.1 : 2.8}
              kind="juice"
            />
            <AnimatedBeltItems
              x1={688} y1={456} x2={816} y2={522}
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

            {/* Lively Mystery-Farm Bean-Chibi Helper Workers */}
            <IllustratedWorker spriteKey="worker_chef" x={668} y={376} size={62} duration="1.05s" delay="-0.35s" />
            <g className="et-walk-a" style={{ pointerEvents: 'none' }}>
              <IllustratedWorker spriteKey="worker_basket" x={0} y={0} size={66} duration="0.82s" bubbleType="happy_blue" />
            </g>
            <g className="et-walk-b" style={{ pointerEvents: 'none' }}>
              <IllustratedWorker spriteKey="worker_farmer" x={0} y={0} size={62} duration="0.92s" delay="-0.25s" />
            </g>

            {/* LIVE Customized Player Hero Character (walks to acted plot/factory!) */}
            <LiveHeroCharacter
              avatar={avatar}
              x={heroCoords[0]}
              y={heroCoords[1]}
              label={isVisitMode ? 'Khách' : 'Bạn'}
              bubbleType={playerBubbleType}
              fxBadge={activeFxBadge}
            />

            {/* 4 Clickable Farm Plot Hotspots + Live Timer / Progress Badges */}
            {TOMATO_PLOT_ZONES.map((z, idx) => {
              const plot = plots?.tomato_education?.[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
              return (
                <g key={`tp-${idx}`}>
                  <polygon
                    points={polyStr(z.poly)}
                    className="et-hotspot cursor-pointer"
                    data-et-interactive="true"
                    onClick={() => (isVisitMode ? null : (onPlotClick ? onPlotClick('tomato_education', idx) : onSelectZone?.('tomato_field')))}
                    onMouseEnter={() => setHoveredZone('tomato_field')}
                    onMouseLeave={() => setHoveredZone(null)}
                  />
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

            {/* Fallback Mastery CTA if player somehow maxed before auto-unlock */}
            {!isVisitMode && tomatoMastered && !wheatUnlocked && (
              <g
                className="cursor-pointer et-bob"
                data-et-interactive="true"
                transform="translate(560, 128)"
                onClick={() => onClickLockedZone?.('wheat_environment')}
              >
                <rect x="-126" y="-22" width="252" height="44" rx="16" fill="#fde047" stroke={P.outline} strokeWidth="3" />
                <text x="0" y="5" textAnchor="middle" fontSize="13" fontWeight="900" fill={P.outline}>
                  Sang Vùng 2 ngay (+30 Xu)
                </text>
              </g>
            )}
          </g>
        )}

        {/* ============ REGION 2: BAKERY VALLEY ============ */}
        {currentRegion === 'wheat_environment' && (
          <g>
            {/* 4 Progressive 5-Stage Wheat Plot Overlays */}
            {wheatUnlocked && WHEAT_PLOT_ZONES.map((z, idx) => {
              const plot = plots?.wheat_environment?.[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
              return <PlotSoilStageOverlay key={`wp-soil-${idx}`} zone={z} plot={plot} nowMs={nowMs} kind="wheat" />;
            })}

            {/* 3 Visually Calibrated Bakery Conveyor Belts (verified on verify_bakery_align.png) */}
            <AnimatedBeltItems
              x1={142} y1={272} x2={318} y2={368}
              count={Math.min(4, 1 + bakeryLvl)}
              duration={bakeryLvl >= 3 ? 1.8 : 2.8}
              kind="wheat"
            />
            <AnimatedBeltItems
              x1={466} y1={370} x2={584} y2={312}
              count={Math.min(3, 1 + bakeryLvl)}
              duration={bakeryLvl >= 3 ? 1.7 : 2.6}
              kind="dough"
            />
            <AnimatedBeltItems
              x1={622} y1={476} x2={766} y2={554}
              count={Math.min(4, 1 + bakeryLvl)}
              duration={bakeryLvl >= 3 ? 1.8 : 2.7}
              kind="bread"
            />

            {/* Lively Helper Bakers + Live Customized Player Hero */}
            <IllustratedWorker spriteKey="worker_chef" x={635} y={405} size={66} duration="0.98s" bubbleType={wheatUnlocked ? 'happy' : null} />
            <IllustratedWorker spriteKey="worker_engineer" x={450} y={425} size={62} duration="1.1s" delay="-0.3s" />
            {wheatUnlocked && (
              <LiveHeroCharacter
                avatar={avatar}
                x={heroCoords[0]}
                y={heroCoords[1]}
                label={isVisitMode ? 'Khách' : 'Bạn'}
                bubbleType={playerBubbleType}
                fxBadge={activeFxBadge}
              />
            )}

            {wheatUnlocked ? (
              <>
                {WHEAT_PLOT_ZONES.map((z, idx) => {
                  const plot = plots?.wheat_environment?.[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
                  return (
                    <g key={`wp-${idx}`}>
                      <polygon
                        points={polyStr(z.poly)}
                        className="et-hotspot cursor-pointer"
                        data-et-interactive="true"
                        onClick={() => (isVisitMode ? null : (onPlotClick ? onPlotClick('wheat_environment', idx) : onSelectZone?.('wheat_field')))}
                        onMouseEnter={() => setHoveredZone('wheat_field')}
                        onMouseLeave={() => setHoveredZone(null)}
                      />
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
                <rect x="-188" y="-54" width="376" height="108" rx="20" fill="#fff8e7" opacity="0.96" stroke={P.outline} strokeWidth="3.5" />
                <text x="0" y="-14" textAnchor="middle" fontSize="15.5" fontWeight="900" fill={P.outline}>
                  Vùng 2: Lúa mì &amp; Lò Bánh mì
                </text>
                <text x="0" y="12" textAnchor="middle" fontSize="12" fontWeight="700" fill="#6d4c41">
                  Tự động mở ngay khi Max Vùng 1 (4/4 ruộng + 2 xưởng Lv.3)
                </text>
                <text x="0" y="34" textAnchor="middle" fontSize="11.5" fontWeight="800" fill={tomatoMastered ? '#15803d' : '#b45309'}>
                  {tomatoMastered ? 'Đã đủ điều kiện! Bấm để mở (+30 Xu)' : `Hiện tại: Ruộng ${regionMastery?.tomato_education?.plotsUnlocked || 1}/4 · Ép Lv.${juiceLvl}/3 · Lon Lv.${canLvl}/3`}
                </text>
              </g>
            )}
          </g>
        )}

        {/* ============ REGION 3: DAIRY FARM PREVIEW ============ */}
        {currentRegion === 'dairy_cheese' && (
          <g>
            <IllustratedWorker spriteKey="worker_chef" x={585} y={405} size={66} duration="1.05s" />
            <IllustratedWorker spriteKey="worker_engineer" x={450} y={415} size={62} duration="1.15s" delay="-0.4s" />
            <g transform="translate(560, 340)" style={{ pointerEvents: 'none' }}>
              <rect x="-148" y="-36" width="296" height="72" rx="18" fill="#fff8e7" opacity="0.94" stroke={P.outline} strokeWidth="3" />
              <text x="0" y="-4" textAnchor="middle" fontSize="15" fontWeight="900" fill={P.outline}>
                Vùng 3: Trại Sữa &amp; Phô mai
              </text>
              <text x="0" y="19" textAnchor="middle" fontSize="12" fontWeight="700" fill="#7a5030">
                Sắp ra mắt · Tự động mở sau Vùng 2
              </text>
            </g>
          </g>
        )}

        {/* ============ REGION 4: PUMPKIN & CAFE PREVIEW ============ */}
        {currentRegion === 'coffee_cafe' && (
          <g>
            <IllustratedWorker spriteKey="worker_farmer" x={462} y={435} size={62} duration="1.08s" />
            <IllustratedWorker spriteKey="worker_basket" x={630} y={290} size={58} duration="1.12s" delay="-0.5s" />
            <g style={{ pointerEvents: 'none' }}>
              <circle cx="496" cy="238" r="8" fill="#fff8e7" className="et-steam" />
            </g>
            <g transform="translate(560, 340)" style={{ pointerEvents: 'none' }}>
              <rect x="-158" y="-36" width="316" height="72" rx="18" fill="#fff8e7" opacity="0.94" stroke={P.outline} strokeWidth="3" />
              <text x="0" y="-4" textAnchor="middle" fontSize="15" fontWeight="900" fill={P.outline}>
                Vùng 4: Bí ngô &amp; Quán Cà phê
              </text>
              <text x="0" y="19" textAnchor="middle" fontSize="12" fontWeight="700" fill="#7a5030">
                Sắp ra mắt · Tự động mở sau Vùng 3
              </text>
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
