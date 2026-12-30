import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { ESSAY_TOWN_PLOT_COSTS, ESSAY_TOWN_WARDROBE } from '../../constants/essayTownData';
import { ESSAY_TOWN_PALETTE as P, ESSAY_TOWN_SPRITES } from './essayTownSprites';

// ==========================================
// REGION METADATA & PIXEL-CALIBRATED COORDINATES (1120x680)
// Visually verified against verify_tomato_align.png, verify_bakery_align.png,
// verify_tomato_roads.png & verify_bakery_roads.png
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
  delivery_truck: { title: 'Xe Tải Giao Hàng', hint: 'Bấm để mở Cửa hàng & bán nông sản kiếm Xu' },
  wheat_field: { title: 'Ruộng Lúa mì Vàng', hint: 'Bấm để Mở / Gieo / Tưới / Thu hoạch' },
  bakery: { title: 'Lò Bánh Mì Khổng Lồ', hint: 'Bấm để nướng bánh & nâng cấp lò' }
};

// Verified outdoor dirt-road waypoint graphs + doorway connections
const ROAD_GRAPHS = {
  tomato_education: {
    nodes: {
      plot0_gate: [176, 252],
      nw_road: [108, 286],
      hub_west: [118, 354],
      w_curve: [182, 408],
      plot1_gate: [256, 444],
      sw_road: [382, 520],
      south_west: [438, 608],
      south_mid: [630, 626],
      truck_gate: [814, 594],
      se_curve: [882, 444],
      east_road: [858, 386],
      plot3_gate: [838, 344],
      east_north: [844, 254],
      plot2_gate: [814, 224],
      factory_entry: [568, 522],
      factory_desk: [478, 466],
      factory_can: [598, 412]
    },
    edges: [
      ['plot0_gate', 'nw_road'],
      ['nw_road', 'hub_west'],
      ['hub_west', 'w_curve'],
      ['w_curve', 'plot1_gate'],
      ['plot1_gate', 'sw_road'],
      ['sw_road', 'south_west'],
      ['south_west', 'south_mid'],
      ['south_mid', 'truck_gate'],
      ['truck_gate', 'se_curve'],
      ['se_curve', 'east_road'],
      ['east_road', 'plot3_gate'],
      ['plot3_gate', 'east_north'],
      ['east_north', 'plot2_gate'],
      ['south_mid', 'factory_entry'],
      ['factory_entry', 'factory_desk'],
      ['factory_desk', 'factory_can']
    ],
    defaultNode: 'factory_desk',
    zoneNodes: {
      tomato_field: 'plot0_gate',
      juice_factory: 'factory_desk',
      can_factory: 'factory_can',
      delivery_truck: 'truck_gate'
    },
    plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
    patrolCarrier: ['plot0_gate', 'nw_road', 'hub_west', 'w_curve', 'plot1_gate', 'sw_road', 'south_west', 'south_mid', 'truck_gate', 'se_curve', 'east_road', 'plot3_gate', 'east_north', 'plot2_gate'],
    patrolPlanter: ['plot2_gate', 'east_north', 'plot3_gate', 'east_road', 'se_curve', 'truck_gate', 'south_mid', 'south_west', 'sw_road', 'plot1_gate', 'w_curve', 'hub_west', 'nw_road', 'plot0_gate']
  },
  wheat_environment: {
    nodes: {
      plot0_gate: [266, 224],
      plot1_gate: [298, 496],
      sw_road: [370, 560],
      south_mid: [488, 588],
      bakery_door: [568, 498],
      factory_desk: [538, 442],
      factory_oven: [602, 408],
      plot2_gate: [802, 212],
      east_top: [840, 246],
      plot3_gate: [852, 316],
      east_mid: [832, 368],
      east_south: [802, 412]
    },
    edges: [
      ['plot1_gate', 'sw_road'],
      ['sw_road', 'south_mid'],
      ['south_mid', 'bakery_door'],
      ['bakery_door', 'factory_desk'],
      ['factory_desk', 'factory_oven'],
      ['plot2_gate', 'east_top'],
      ['east_top', 'plot3_gate'],
      ['plot3_gate', 'east_mid'],
      ['east_mid', 'east_south']
    ],
    defaultNode: 'factory_desk',
    zoneNodes: {
      wheat_field: 'plot1_gate',
      bakery: 'factory_oven',
      delivery_truck: 'south_mid'
    },
    plotNodes: ['plot0_gate', 'plot1_gate', 'plot2_gate', 'plot3_gate'],
    patrolCarrier: ['plot1_gate', 'sw_road', 'south_mid', 'bakery_door', 'factory_desk', 'factory_oven'],
    patrolPlanter: ['plot2_gate', 'east_top', 'plot3_gate', 'east_mid', 'east_south']
  }
};

function findRoadPath(graph, fromNode, toNode) {
  if (!graph || !graph.nodes[toNode]) return [];
  if (!fromNode || !graph.nodes[fromNode] || fromNode === toNode) {
    return [graph.nodes[toNode]];
  }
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
    if (cur === toNode) {
      return path.map(n => graph.nodes[n]);
    }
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
      return {
        x: s.x1 + (s.x2 - s.x1) * t,
        y: s.y1 + (s.y2 - s.y1) * t,
        dx: s.x2 - s.x1
      };
    }
  }
  const last = metrics.segs[metrics.segs.length - 1];
  return { x: last.x2, y: last.y2, dx: last.x2 - last.x1 };
}

// Inner-fence isometric diamonds [N, E, S, W] + grass mask cap for tall vines + badge anchor
const TOMATO_PLOT_ZONES = [
  {
    poly: [[176, 68], [304, 152], [160, 224], [24, 150]],
    vineMask: { cx: 165, cy: 112, rx: 122, ry: 72, fill: '#b4c572' },
    bx: 168, by: 76
  },
  {
    poly: [[202, 464], [328, 532], [176, 622], [16, 540]],
    vineMask: { cx: 172, cy: 500, rx: 126, ry: 68, fill: '#b5c673' },
    bx: 176, by: 468
  },
  {
    poly: [[880, 62], [1036, 146], [910, 212], [762, 132]],
    vineMask: { cx: 898, cy: 100, rx: 118, ry: 66, fill: '#b3c470' },
    bx: 898, by: 66
  },
  {
    poly: [[1052, 240], [1118, 278], [1016, 418], [886, 336]],
    vineMask: { cx: 1020, cy: 286, rx: 104, ry: 70, fill: '#b4c572' },
    bx: 998, by: 256
  }
];

const WHEAT_PLOT_ZONES = [
  {
    poly: [[266, 72], [384, 132], [256, 204], [132, 138]],
    vineMask: null,
    bx: 260, by: 82
  },
  {
    poly: [[136, 434], [254, 502], [134, 578], [22, 502]],
    vineMask: null,
    bx: 138, by: 444
  },
  {
    poly: [[792, 62], [898, 120], [788, 186], [682, 126]],
    vineMask: null,
    bx: 790, by: 72
  },
  {
    poly: [[1012, 272], [1118, 328], [992, 412], [878, 348]],
    vineMask: null,
    bx: 998, by: 280
  }
];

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
// BEAN-CHIBI AVATAR WITH CONTEXTUAL WORK ANIMATIONS
// workMode: 'idle_work' | 'walking' | 'planting' | 'watering' | 'harvesting' | 'crafting' | 'selling'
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
    : workMode === 'walking'
      ? 'et-hero-walking'
      : workMode === 'harvesting'
        ? 'et-hero-harvest'
        : workMode === 'planting'
          ? 'et-hero-bend'
          : 'et-hero-waddle';

  const stepLClass = animated ? (workMode === 'walking' ? 'et-step-fast-l' : 'et-step-l') : undefined;
  const stepRClass = animated ? (workMode === 'walking' ? 'et-step-fast-r' : 'et-step-r') : undefined;
  const armLClass = animated ? (workMode === 'walking' ? 'et-arm-fast-l' : 'et-arm-l') : undefined;
  const armRClass = animated
    ? (workMode === 'walking'
      ? 'et-arm-fast-r'
      : (workMode === 'selling' ? 'et-arm-wave' : 'et-arm-work'))
    : undefined;

  return (
    <g className={bodyAnimClass}>
      <ellipse cx="32" cy="61" rx="15" ry="5" fill={ink} opacity="0.24" />
      <g className={stepLClass}>
        <ellipse cx="24" cy="56" rx="5.2" ry="4" fill="#7a5030" stroke={ink} strokeWidth="2.1" />
      </g>
      <g className={stepRClass}>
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
      <g className={armLClass}>
        <ellipse cx="14.5" cy="46" rx="4.5" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" />
      </g>
      <g className={armRClass}>
        <ellipse cx="49.5" cy="46" rx="4.5" ry="4" fill={skinHex} stroke={ink} strokeWidth="2" />
        {/* Contextual Hand Props */}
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

      {/* Joyfully lifted harvested produce */}
      {animated && workMode === 'harvesting' && (
        <g transform="translate(32, -2)">
          {cropKind === 'wheat' ? (
            <ellipse cx="0" cy="0" rx="8" ry="5" fill="#facc15" stroke={ink} strokeWidth="1.6" />
          ) : (
            <g>
              <circle cx="0" cy="0" r="6.8" fill="#ef4444" stroke={ink} strokeWidth="1.7" />
              <path d="M-3 -5 Q0 -9 3 -5" fill="#22c55e" stroke={ink} strokeWidth="1" />
            </g>
          )}
          <circle cx="-11" cy="-3" r="2.2" fill="#fde047" className="et-sparkle" />
          <circle cx="11" cy="-4" r="2" fill="#fff8e7" className="et-sparkle" style={{ animationDelay: '-0.4s' }} />
        </g>
      )}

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

export function ChibiAvatarSvg({ avatar = {}, size = 50, animated = false, workMode = 'idle_work', className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 68" className={className} aria-hidden="true">
      <ChibiAvatarArtwork avatar={avatar} animated={animated} workMode={workMode} />
    </svg>
  );
}

// ==========================================
// 5-STAGE PROGRESSIVE CROP GROWTH OVERLAY INSIDE EACH FENCE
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
// BUBBLES, TIMERS, BELT ITEMS & ANIMATED .WEBP HELPERS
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
                <line x1="-3.5" y1="-5" x2="-3.5" y2="3" stroke={P.outline} strokeWidth="1.2" />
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

function AutoBadge({ label, color = '#16a34a', y = -52 }) {
  return (
    <g transform={`translate(0, ${y})`} style={{ pointerEvents: 'none' }}>
      <rect x="-27" y="-9" width="54" height="17" rx="8" fill={color} stroke="#fff8e7" strokeWidth="1.8" />
      <text x="0" y="3" textAnchor="middle" fontSize="9" fontWeight="900" fill="#ffffff">
        {label}
      </text>
    </g>
  );
}

function IllustratedWorker({ spriteKey, x, y, size = 66, bubbleType = null, autoLabel = '', autoColor = '#16a34a', duration = '1.0s', delay = '0s' }) {
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <g className="et-waddle" style={{ animationDuration: duration, animationDelay: delay }}>
        <ellipse cx="0" cy={size * 0.4} rx={size * 0.28} ry={size * 0.09} fill={P.outline} opacity="0.22" />
        <image
          href={ESSAY_TOWN_SPRITES[spriteKey]}
          x={-size / 2}
          y={-size * 0.56}
          width={size}
          height={size}
          preserveAspectRatio="xMidYMid meet"
        />
        {autoLabel && <AutoBadge label={autoLabel} color={autoColor} y={-size * 0.58} />}
        {bubbleType && !autoLabel && <CozyStatusBubble x={0} y={-size * 0.56} type={bubbleType} className="" />}
      </g>
    </g>
  );
}

// ==========================================
// MAIN ILLUSTRATED MULTI-REGION DIORAMA MAP
// Smooth 60 FPS BFS Road-Path Walker + Contextual Hero Work Animations + Fixed NPC Patrols
// ==========================================
export default function EssayTownIsoMap({
  activeRegionId = 'tomato_education',
  avatar = {},
  factories = {},
  helpers = {},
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
  const [heroWorkMode, setHeroWorkMode] = useState('idle_work');
  const currentRegion = onSelectRegion ? activeRegionId : (regionOverride || activeRegionId || 'tomato_education');

  // Refs for zero-rerender 60 FPS RAF movement
  const heroGroupRef = useRef(null);
  const heroFlipRef = useRef(null);
  const heroStateRef = useRef({
    region: 'tomato_education',
    node: 'factory_desk',
    x: 478,
    y: 466,
    facing: 1,
    path: [],
    segIdx: 0,
    segDist: 0,
    walkPhase: 0,
    isWalking: false,
    arrivalWork: 'idle_work',
    lastActionTs: 0
  });

  const npcCarrierGroupRef = useRef(null);
  const npcCarrierFlipRef = useRef(null);
  const npcPlanterGroupRef = useRef(null);
  const npcPlanterFlipRef = useRef(null);
  const npcStateRef = useRef({
    carrierDist: 0,
    carrierDir: 1,
    planterDist: 0,
    planterDir: 1
  });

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

  const planterHired = Number(helpers?.auto_planter?.level || 0) >= 1 && Boolean(helpers?.auto_planter?.enabled);
  const harvesterHired = Number(helpers?.auto_harvester?.level || 0) >= 1 && Boolean(helpers?.auto_harvester?.enabled);
  const sellerHired = Number(helpers?.auto_seller?.level || 0) >= 1 && Boolean(helpers?.auto_seller?.enabled);

  // Trigger Hero BFS road-path walk when region or lastAction changes
  useEffect(() => {
    const graph = ROAD_GRAPHS[currentRegion];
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
      if (heroGroupRef.current) {
        heroGroupRef.current.setAttribute('transform', `translate(${dx}, ${dy})`);
      }
      npcStateRef.current.carrierDist = 0;
      npcStateRef.current.carrierDir = 1;
      npcStateRef.current.planterDist = 0;
      npcStateRef.current.planterDir = 1;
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
        // Ensure first waypoint matches actual current position so zero jump occurs!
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
  }, [currentRegion, lastAction]);

  // Unified 60 FPS RAF loop for Hero road walking & NPC road patrols
  useEffect(() => {
    const graph = ROAD_GRAPHS[currentRegion];
    if (!graph) return undefined;

    const carrierPts = (graph.patrolCarrier || []).map(n => graph.nodes[n]).filter(Boolean);
    const planterPts = (graph.patrolPlanter || []).map(n => graph.nodes[n]).filter(Boolean);
    const carrierMetrics = buildPolylineMetrics(carrierPts);
    const planterMetrics = buildPolylineMetrics(planterPts);

    let rafId = 0;
    let prevTs = performance.now();

    const HERO_SPEED = 255; // px/s
    const CARRIER_SPEED = 66;
    const PLANTER_SPEED = 58;

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTs) / 1000));
      prevTs = now;

      // 1. Hero smooth road walking
      const st = heroStateRef.current;
      if (st.isWalking && st.path.length > 1) {
        let step = HERO_SPEED * dt;
        while (step > 0 && st.segIdx < st.path.length - 1) {
          const [ax, ay] = st.path[st.segIdx];
          const [bx, by] = st.path[st.segIdx + 1];
          const segLen = Math.hypot(bx - ax, by - ay);
          if (segLen < 0.01) {
            st.segIdx += 1;
            st.segDist = 0;
            continue;
          }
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
        if (heroGroupRef.current) {
          heroGroupRef.current.setAttribute('transform', `translate(${st.x.toFixed(1)}, ${(st.y + hopY).toFixed(1)})`);
        }
        if (heroFlipRef.current) {
          heroFlipRef.current.setAttribute('transform', `scale(${st.facing}, 1)`);
        }
        if (st.segIdx >= st.path.length - 1) {
          st.isWalking = false;
          st.path = [];
          if (heroGroupRef.current) {
            heroGroupRef.current.setAttribute('transform', `translate(${st.x.toFixed(1)}, ${st.y.toFixed(1)})`);
          }
          setHeroWorkMode(st.arrivalWork || 'idle_work');
        }
      } else if (heroGroupRef.current) {
        heroGroupRef.current.setAttribute('transform', `translate(${st.x.toFixed(1)}, ${st.y.toFixed(1)})`);
      }

      // 2. NPC Carrier Patrol strictly along verified dirt road
      const nSt = npcStateRef.current;
      if (carrierMetrics.total > 1 && npcCarrierGroupRef.current) {
        nSt.carrierDist += CARRIER_SPEED * dt * nSt.carrierDir;
        if (nSt.carrierDist >= carrierMetrics.total) {
          nSt.carrierDist = carrierMetrics.total;
          nSt.carrierDir = -1;
        } else if (nSt.carrierDist <= 0) {
          nSt.carrierDist = 0;
          nSt.carrierDir = 1;
        }
        const p = samplePolyline(carrierMetrics, nSt.carrierDist);
        const hop = -Math.abs(Math.sin(nSt.carrierDist * 0.14)) * 4.2;
        const tilt = Math.sin(nSt.carrierDist * 0.14) * 3.5;
        const dir = (p.dx * nSt.carrierDir) >= 0 ? 1 : -1;
        npcCarrierGroupRef.current.setAttribute('transform', `translate(${p.x.toFixed(1)}, ${(p.y + hop).toFixed(1)})`);
        if (npcCarrierFlipRef.current) {
          npcCarrierFlipRef.current.setAttribute('transform', `rotate(${tilt.toFixed(1)}) scale(${dir}, 1)`);
        }
      }

      // 3. NPC Planter Patrol strictly along verified dirt road
      if (planterMetrics.total > 1 && npcPlanterGroupRef.current) {
        nSt.planterDist += PLANTER_SPEED * dt * nSt.planterDir;
        if (nSt.planterDist >= planterMetrics.total) {
          nSt.planterDist = planterMetrics.total;
          nSt.planterDir = -1;
        } else if (nSt.planterDist <= 0) {
          nSt.planterDist = 0;
          nSt.planterDir = 1;
        }
        const p = samplePolyline(planterMetrics, nSt.planterDist);
        const hop = -Math.abs(Math.sin(nSt.planterDist * 0.14)) * 4.0;
        const tilt = Math.sin(nSt.planterDist * 0.14) * 3.2;
        const dir = (p.dx * nSt.planterDir) >= 0 ? 1 : -1;
        npcPlanterGroupRef.current.setAttribute('transform', `translate(${p.x.toFixed(1)}, ${(p.y + hop).toFixed(1)})`);
        if (npcPlanterFlipRef.current) {
          npcPlanterFlipRef.current.setAttribute('transform', `rotate(${tilt.toFixed(1)}) scale(${dir}, 1)`);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [currentRegion]);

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

  const heroCropKind = currentRegion === 'wheat_environment' ? 'wheat' : 'tomato';
  const heroInitPos = ROAD_GRAPHS[currentRegion]?.nodes?.[ROAD_GRAPHS[currentRegion]?.defaultNode] || [478, 466];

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
          0%, 100% { transform: translateY(0px) rotate(-2deg) scale(1, 1); }
          50% { transform: translateY(-2.5px) rotate(2deg) scale(1.02, 0.98); }
        }
        @keyframes et-hero-walking {
          0%, 100% { transform: rotate(-4deg) scale(0.98, 1.03); }
          50% { transform: rotate(4deg) scale(1.03, 0.97); }
        }
        @keyframes et-hero-bend {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(5px) rotate(7deg) scale(1.02, 0.95); }
        }
        @keyframes et-hero-harvest {
          0%, 100% { transform: translateY(0px) scale(1, 1); }
          40% { transform: translateY(-7px) scale(0.96, 1.06); }
          70% { transform: translateY(1px) scale(1.04, 0.95); }
        }
        @keyframes et-step-l { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-3px); } }
        @keyframes et-step-r { 0%, 100% { transform: translateY(-3px); } 50% { transform: translateY(0px); } }
        @keyframes et-step-fast-l { 0%, 100% { transform: translateY(1px); } 50% { transform: translateY(-5px); } }
        @keyframes et-step-fast-r { 0%, 100% { transform: translateY(-5px); } 50% { transform: translateY(1px); } }
        @keyframes et-arm-l {
          0%, 100% { transform: translateY(0px) rotate(-8deg); transform-origin: 18px 44px; }
          50% { transform: translateY(-2px) rotate(10deg); transform-origin: 18px 44px; }
        }
        @keyframes et-arm-work {
          0%, 100% { transform: translateY(0px) rotate(-10deg); transform-origin: 46px 44px; }
          50% { transform: translateY(-3px) rotate(18deg); transform-origin: 46px 44px; }
        }
        @keyframes et-arm-fast-l {
          0%, 100% { transform: rotate(-18deg); transform-origin: 18px 44px; }
          50% { transform: rotate(18deg); transform-origin: 18px 44px; }
        }
        @keyframes et-arm-fast-r {
          0%, 100% { transform: rotate(18deg); transform-origin: 46px 44px; }
          50% { transform: rotate(-18deg); transform-origin: 46px 44px; }
        }
        @keyframes et-arm-wave {
          0%, 100% { transform: rotate(-28deg); transform-origin: 46px 44px; }
          50% { transform: rotate(-52deg); transform-origin: 46px 44px; }
        }
        @keyframes et-drop-fall {
          0% { transform: translate(0px, 0px); opacity: 0.95; }
          100% { transform: translate(2px, 14px); opacity: 0; }
        }
        @keyframes et-seed-drop {
          0% { transform: translate(0px, 0px); opacity: 1; }
          100% { transform: translate(1px, 13px); opacity: 0; }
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

      {/* 1:1 Aspect-Matched Illustrated Diorama Scene */}
      <svg viewBox="0 0 1120 680" preserveAspectRatio="xMidYMid meet" className="w-full h-full block">
        <image href={activeSceneHref} x="0" y="0" width="1120" height="680" preserveAspectRatio="xMidYMid meet" />

        {/* ============ REGION 1: TOMATO FARM ============ */}
        {currentRegion === 'tomato_education' && (
          <g>
            {TOMATO_PLOT_ZONES.map((z, idx) => {
              const plot = plots?.tomato_education?.[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
              return <PlotSoilStageOverlay key={`tp-soil-${idx}`} zone={z} plot={plot} nowMs={nowMs} kind="tomato" />;
            })}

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

            {(juiceBusy || juiceLvl >= 2) && (
              <g style={{ pointerEvents: 'none' }}>
                <circle cx="526" cy="272" r="9" fill="#fff8e7" className="et-steam" />
                <circle cx="536" cy="264" r="7" fill="#fff8e7" className="et-steam" style={{ animationDelay: '-1.1s' }} />
              </g>
            )}

            {/* Stationary Factory Chef + Delivery Engineer */}
            <IllustratedWorker
              spriteKey="worker_chef"
              x={668} y={376} size={60}
              autoLabel={harvesterHired ? `Auto Lv.${helpers.auto_harvester.level}` : ''}
              autoColor="#d97706"
              duration="1.05s" delay="-0.35s"
            />
            {sellerHired && (
              <IllustratedWorker
                spriteKey="worker_engineer"
                x={872} y={596} size={58}
                autoLabel={`Auto Lv.${helpers.auto_seller.level}`}
                autoColor="#0284c7"
                duration="1.1s"
              />
            )}

            {/* Fixed Road-Patrol NPC Carrier (Auto-Harvester) */}
            <g ref={npcCarrierGroupRef} transform="translate(176, 252)" style={{ pointerEvents: 'none' }}>
              <g ref={npcCarrierFlipRef}>
                <ellipse cx="0" cy="24" rx="18" ry="6" fill={P.outline} opacity="0.22" />
                <image href={ESSAY_TOWN_SPRITES.worker_basket} x="-31" y="-34" width="62" height="62" preserveAspectRatio="xMidYMid meet" />
              </g>
              {harvesterHired ? (
                <AutoBadge label={`Auto Lv.${helpers.auto_harvester.level}`} color="#d97706" y={-40} />
              ) : (
                <CozyStatusBubble x={0} y={-46} type="happy_blue" className="" />
              )}
            </g>

            {/* Fixed Road-Patrol NPC Planter (Auto-Planter) */}
            <g ref={npcPlanterGroupRef} transform="translate(814, 224)" style={{ pointerEvents: 'none' }}>
              <g ref={npcPlanterFlipRef}>
                <ellipse cx="0" cy="24" rx="18" ry="6" fill={P.outline} opacity="0.22" />
                <image href={ESSAY_TOWN_SPRITES.worker_farmer} x="-30" y="-34" width="60" height="60" preserveAspectRatio="xMidYMid meet" />
              </g>
              {planterHired && <AutoBadge label={`Auto Lv.${helpers.auto_planter.level}`} color="#16a34a" y={-40} />}
            </g>

            {/* LIVE Customized Player Hero (BFS road-walking + contextual work animations!) */}
            <g ref={heroGroupRef} transform={`translate(${heroInitPos[0]}, ${heroInitPos[1]})`} style={{ pointerEvents: 'none' }}>
              <ellipse cx="0" cy="14" rx="24" ry="8.5" fill="#fde047" opacity="0.45" className="et-hero-ring" />
              <ellipse cx="0" cy="14" rx="19" ry="6.5" fill="none" stroke="#f59e0b" strokeWidth="2.2" />
              <g ref={heroFlipRef}>
                <g transform="translate(-33.9, -55.1) scale(1.06)">
                  <ChibiAvatarArtwork avatar={avatar} animated workMode={heroWorkMode} cropKind={heroCropKind} />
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
                  <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#b45309">
                    {activeFxBadge.text}
                  </text>
                </g>
              )}
            </g>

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

            <rect
              x="472" y="268" width="108" height="148" rx="14"
              className="et-hotspot cursor-pointer"
              data-et-interactive="true"
              onClick={() => onSelectZone?.('juice_factory')}
              onMouseEnter={() => setHoveredZone('juice_factory')}
              onMouseLeave={() => setHoveredZone(null)}
            />
            <FactoryBadgePill x={526} y={260} level={juiceLvl} busy={juiceBusy} ready={juiceReady} remainMs={(juiceFac.readyAtMs || 0) - nowMs} product="juice" />

            <rect
              x="602" y="268" width="90" height="106" rx="14"
              className="et-hotspot cursor-pointer"
              data-et-interactive="true"
              onClick={() => onSelectZone?.('can_factory')}
              onMouseEnter={() => setHoveredZone('can_factory')}
              onMouseLeave={() => setHoveredZone(null)}
            />
            <FactoryBadgePill x={648} y={258} level={canLvl} busy={canBusy} ready={canReady} remainMs={(canFac.readyAtMs || 0) - nowMs} product="can" />

            <rect
              x="832" y="462" width="265" height="170" rx="20"
              className="et-hotspot cursor-pointer"
              data-et-interactive="true"
              onClick={() => onSelectZone?.('delivery_truck')}
              onMouseEnter={() => setHoveredZone('delivery_truck')}
              onMouseLeave={() => setHoveredZone(null)}
            />
            {hasSellableStock && !isVisitMode && <CozyStatusBubble x={962} y={456} type="harvest" product="coin" />}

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
            {wheatUnlocked && WHEAT_PLOT_ZONES.map((z, idx) => {
              const plot = plots?.wheat_environment?.[idx] || { index: idx, unlocked: idx === 0, state: 'empty' };
              return <PlotSoilStageOverlay key={`wp-soil-${idx}`} zone={z} plot={plot} nowMs={nowMs} kind="wheat" />;
            })}

            <AnimatedBeltItems x1={142} y1={272} x2={318} y2={368} count={Math.min(4, 1 + bakeryLvl)} duration={bakeryLvl >= 3 ? 1.8 : 2.8} kind="wheat" />
            <AnimatedBeltItems x1={466} y1={370} x2={584} y2={312} count={Math.min(3, 1 + bakeryLvl)} duration={bakeryLvl >= 3 ? 1.7 : 2.6} kind="dough" />
            <AnimatedBeltItems x1={622} y1={476} x2={766} y2={554} count={Math.min(4, 1 + bakeryLvl)} duration={bakeryLvl >= 3 ? 1.8 : 2.7} kind="bread" />

            <IllustratedWorker
              spriteKey="worker_chef"
              x={635} y={405} size={64}
              autoLabel={harvesterHired ? `Auto Lv.${helpers.auto_harvester.level}` : ''}
              autoColor="#d97706"
              duration="0.98s"
              bubbleType={wheatUnlocked ? 'happy' : null}
            />

            {/* Road-Patrol NPCs along verified bakery corridors */}
            <g ref={npcCarrierGroupRef} transform="translate(298, 496)" style={{ pointerEvents: 'none' }}>
              <g ref={npcCarrierFlipRef}>
                <image href={ESSAY_TOWN_SPRITES.worker_basket} x="-30" y="-34" width="60" height="60" preserveAspectRatio="xMidYMid meet" />
              </g>
              {harvesterHired && <AutoBadge label={`Auto Lv.${helpers.auto_harvester.level}`} color="#d97706" y={-38} />}
            </g>
            <g ref={npcPlanterGroupRef} transform="translate(802, 212)" style={{ pointerEvents: 'none' }}>
              <g ref={npcPlanterFlipRef}>
                <image href={ESSAY_TOWN_SPRITES.worker_farmer} x="-29" y="-33" width="58" height="58" preserveAspectRatio="xMidYMid meet" />
              </g>
              {planterHired && <AutoBadge label={`Auto Lv.${helpers.auto_planter.level}`} color="#16a34a" y={-38} />}
            </g>

            {wheatUnlocked && (
              <g ref={heroGroupRef} transform={`translate(${heroInitPos[0]}, ${heroInitPos[1]})`} style={{ pointerEvents: 'none' }}>
                <ellipse cx="0" cy="14" rx="24" ry="8.5" fill="#fde047" opacity="0.45" className="et-hero-ring" />
                <ellipse cx="0" cy="14" rx="19" ry="6.5" fill="none" stroke="#f59e0b" strokeWidth="2.2" />
                <g ref={heroFlipRef}>
                  <g transform="translate(-33.9, -55.1) scale(1.06)">
                    <ChibiAvatarArtwork avatar={avatar} animated workMode={heroWorkMode} cropKind="wheat" />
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
                    <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="900" fill="#b45309">
                      {activeFxBadge.text}
                    </text>
                  </g>
                )}
              </g>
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
                <FactoryBadgePill x={590} y={248} level={bakeryLvl} busy={bakeryBusy} ready={bakeryReady} remainMs={(bakeryFac.readyAtMs || 0) - nowMs} product="bread" />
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
