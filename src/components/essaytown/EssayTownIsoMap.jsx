import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, ZoomIn, ZoomOut } from 'lucide-react';
import {
  ESSAY_TOWN_BUILDINGS,
  ESSAY_TOWN_DECORATIONS,
  ESSAY_TOWN_RESIDENTS,
  ESSAY_TOWN_WARDROBE,
  ESSAY_TOWN_ZONES
} from '../../constants/essayTownData';
import { ESSAY_TOWN_PALETTE as P, ESSAY_TOWN_SPRITES, IsoSpriteOrFallback } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v2 WATERCOLOR WORLD MAP
// - Full-bleed hand-drawn Animal Crossing + Township .webp terrain (1800x1050)
// - Dynamic viewport-clamped cover camera (ZERO green void borders on any zoom/pan/screen)
// - Curved ESSAYTOWN sign aligned inside town_archway.webp wooden plank
// - Rich GPU-accelerated living world animations (strolling NPCs, factory steam/gears/orbs,
//   gliding pond duck & ripples, fluttering butterflies, drifting clouds, truck idle)
// - Zero em-dash policy in all strings.
// ==========================================

const WORLD_W = 1800;
const WORLD_H = 1050;
const WORLD_ASPECT = WORLD_W / WORLD_H;
const MIN_ZOOM = 1.0;
const MAX_ZOOM = 2.0;
const DEFAULT_ZOOM = 1.12;

function clampCam(next, vw, vh) {
  const safeW = Math.max(1, vw || 1280);
  const safeH = Math.max(1, vh || 720);
  const renderW = (safeW / safeH) > WORLD_ASPECT ? safeW : safeH * WORLD_ASPECT;
  const renderH = (safeW / safeH) > WORLD_ASPECT ? safeW / WORLD_ASPECT : safeH;
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((next.zoom ?? DEFAULT_ZOOM).toFixed(2))));
  const maxPanX = Math.max(0, (renderW * zoom - safeW) / 2);
  const maxPanY = Math.max(0, (renderH * zoom - safeH) / 2);
  return {
    x: Math.max(-maxPanX, Math.min(maxPanX, next.x ?? 0)),
    y: Math.max(-maxPanY, Math.min(maxPanY, next.y ?? 0)),
    zoom
  };
}

// Exported cute Animal Crossing Chibi Avatar SVG (used in Wardrobe, Friends, Visit banner, Onboarding)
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

// Calibrated placements matching world_map_v2_bg.webp (1800x1050)
const FACTORY_LAYOUT = {
  juice_factory: { x: 452, y: 248, w: 192, h: 191, sprite: 'factory_juice', worker: 'worker_farmer', wx: 150, wy: 120 },
  can_factory: { x: 660, y: 288, w: 190, h: 186, sprite: 'factory_can', worker: 'worker_engineer', wx: 146, wy: 118 },
  bakery_factory: { x: 422, y: 432, w: 185, h: 186, sprite: 'factory_bakery', worker: 'worker_chef', wx: 142, wy: 118 },
  dairy_factory: { x: 1190, y: 268, w: 185, h: 184, sprite: 'factory_dairy', worker: 'worker_basket', wx: 144, wy: 116 },
  fries_factory: { x: 652, y: 638, w: 184, h: 174, sprite: 'factory_fries', worker: 'worker_chef', wx: 142, wy: 112 },
  candy_factory: { x: 1228, y: 695, w: 178, h: 168, sprite: 'factory_candy', worker: 'worker_basket', wx: 138, wy: 108 },
  tailor_factory: { x: 1408, y: 472, w: 176, h: 171, sprite: 'factory_tailor', worker: 'worker_engineer', wx: 136, wy: 110 }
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

const DECO_LAYOUT = {
  deco_windmill: { x: 722, y: 78, w: 128, h: 165, sprite: 'deco_windmill' },
  deco_fountain: { x: 1088, y: 392, w: 98, h: 72, sprite: 'deco_fountain' }
};

// Exact dirt-road patrol paths for living strolling NPCs
const ROAD_PATHS = {
  westToPlaza: 'M 255 545 Q 430 625 655 595 T 895 495 Q 985 385 925 255 Q 985 385 895 495 T 655 595 Q 430 625 255 545',
  southToEast: 'M 920 905 Q 1035 805 975 705 T 885 525 Q 1045 435 1235 455 T 1565 485 Q 1390 465 1235 455 Q 1045 435 885 525 T 975 705 Q 1035 805 920 905',
  northLoop: 'M 950 220 Q 1045 355 1175 415 T 1415 475 Q 1245 455 1125 405 T 950 220',
  southWest: 'M 640 765 Q 765 685 895 575 T 970 735 Q 845 785 640 765',
  pondDuck: 'M 1075 605 Q 1165 575 1240 620 Q 1155 655 1075 605',
  butterflyA: 'M 330 480 Q 390 440 430 500 Q 380 545 330 480',
  butterflyB: 'M 1110 535 Q 1175 490 1235 535 Q 1175 585 1110 535',
  butterflyC: 'M 710 830 Q 775 795 815 845 Q 755 885 710 830'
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

function SmallDecorationSvg({ decoId, x, y }) {
  if (decoId === 'deco_flower_bed') {
    return (
      <g transform={`translate(${x}, ${y})`}>
        <ellipse cx="0" cy="2" rx="28" ry="12" fill="#8bbf5a" stroke={P.outline} strokeWidth="2" />
        {[[-12, 0, '#f472b6'], [-3, -4, '#fde047'], [7, 2, '#ffffff'], [15, -3, '#c084fc']].map(([fx, fy, c], i) => (
          <circle key={i} cx={fx} cy={fy} r="4.5" fill={c} stroke={P.outline} strokeWidth="1.3" />
        ))}
      </g>
    );
  }
  if (decoId === 'deco_wooden_bench') {
    return (
      <g transform={`translate(${x}, ${y})`}>
        <ellipse cx="0" cy="8" rx="20" ry="6" fill={P.shadow} />
        <rect x="-18" y="-8" width="36" height="8" rx="3" fill="#b47b4a" stroke={P.outline} strokeWidth="2" />
        <rect x="-18" y="0" width="36" height="6" rx="2" fill="#9c6b43" stroke={P.outline} strokeWidth="1.8" />
        <rect x="-14" y="5" width="4" height="6" fill={P.outline} />
        <rect x="10" y="5" width="4" height="6" fill={P.outline} />
      </g>
    );
  }
  if (decoId === 'deco_street_lamp') {
    return (
      <g transform={`translate(${x}, ${y})`}>
        <ellipse cx="0" cy="6" rx="8" ry="3.5" fill={P.shadow} />
        <rect x="-2.5" y="-28" width="5" height="34" fill="#5c4c46" stroke={P.outline} strokeWidth="1.6" />
        <circle cx="0" cy="-32" r="8" fill="#fef08a" stroke={P.outline} strokeWidth="2" />
      </g>
    );
  }
  return (
    <g transform={`translate(${x}, ${y})`}>
      <ellipse cx="0" cy="14" rx="32" ry="11" fill={P.shadow} />
      <rect x="-24" y="-12" width="48" height="24" rx="6" fill={P.wallCream} stroke={P.outline} strokeWidth="2.2" />
      <path d="M-30 -10 Q0 -36 30 -10 Z" fill="#e07a5f" stroke={P.outline} strokeWidth="2.4" />
    </g>
  );
}

// Cute mini spinning golden cogwheel for active factories
function FactoryCogwheel({ cx, cy }) {
  return (
    <g transform={`translate(${cx}, ${cy})`} style={{ pointerEvents: 'none' }}>
      <circle cx="0" cy="0" r="12" fill="#fef0ca" stroke={P.outline} strokeWidth="2" />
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

// Fluttering pastel butterfly sprite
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

// Strolling watercolor NPC walking smoothly along a dirt road path
function StrollingNpc({ path, dur, spriteKey, badge = null, width = 44, height = 50 }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      <animateMotion dur={dur} repeatCount="indefinite" path={path} />
      <g className="et-walk-hop">
        <ellipse cx="0" cy="4" rx="14" ry="5" fill={P.shadow} />
        <IsoSpriteOrFallback spriteKey={spriteKey} x={-width / 2} y={-height + 8} width={width} height={height} />
        {badge && (
          <text x={width * 0.34} y={-height + 14} fontSize="13" fontWeight="900" fill="#e11d48" stroke="#ffffff" strokeWidth="2.4" paintOrder="stroke">
            {badge}
          </text>
        )}
      </g>
    </g>
  );
}

export default function EssayTownIsoMap({
  activeEssayId = '',
  canDeliverActive = false,
  dockOpen = false,
  essays = [],
  isVisitMode = false,
  onSelectBuilding = null,
  onSelectResident = null,
  onSelectShop = null,
  onSelectTruck = null,
  onSelectZoneLock = null,
  town = null
}) {
  const containerRef = useRef(null);
  const vpRef = useRef({ vw: typeof window !== 'undefined' ? window.innerWidth : 1280, vh: typeof window !== 'undefined' ? window.innerHeight : 720 });

  const getInitialCam = (isDockOpen) => {
    const { vw, vh } = vpRef.current;
    const targetX = isDockOpen && vw >= 1024 ? -110 : 0;
    return clampCam({ x: targetX, y: 0, zoom: DEFAULT_ZOOM }, vw, vh);
  };

  const [cam, setCam] = useState(() => getInitialCam(dockOpen));
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ px: 0, py: 0, cx: 0, cy: 0, moved: false });
  const [tooltip, setTooltip] = useState(null);

  const resetCamera = useCallback(() => {
    const { vw, vh } = vpRef.current;
    const targetX = dockOpen && vw >= 1024 ? -110 : 0;
    setCam(clampCam({ x: targetX, y: 0, zoom: DEFAULT_ZOOM }, vw, vh));
  }, [dockOpen]);

  // Keep camera strictly clamped when container resizes (ZERO green borders ever)
  useEffect(() => {
    const el = containerRef.current;
    const measure = () => {
      const rect = el?.getBoundingClientRect();
      const vw = rect?.width || window.innerWidth || 1280;
      const vh = rect?.height || window.innerHeight || 720;
      vpRef.current = { vw, vh };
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

  // Re-center gently when dock toggles
  const prevDockRef = useRef(dockOpen);
  useEffect(() => {
    if (prevDockRef.current === dockOpen) return;
    prevDockRef.current = dockOpen;
    const { vw, vh } = vpRef.current;
    const targetX = dockOpen && vw >= 1024 ? -110 : 0;
    const timer = setTimeout(() => {
      setCam(prev => clampCam({ ...prev, x: targetX }, vw, vh));
    }, 0);
    return () => clearTimeout(timer);
  }, [dockOpen]);

  const zoomBy = useCallback((delta) => {
    const { vw, vh } = vpRef.current;
    setCam(prev => clampCam({ ...prev, zoom: prev.zoom + delta }, vw, vh));
  }, []);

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
    const { vw, vh } = vpRef.current;
    setCam(prev => clampCam({
      ...prev,
      x: dragStartRef.current.cx + dx,
      y: dragStartRef.current.cy + dy
    }, vw, vh));
  };

  const handlePointerUp = () => setDragging(false);

  const unlockedFactories = useMemo(() => new Set(town?.unlockedFactories || []), [town]);
  const unlockedResidents = useMemo(() => new Set(town?.unlockedResidents || []), [town]);
  const unlockedZones = useMemo(() => new Set(town?.unlockedZones || ['zone_1']), [town]);
  const decorationsOwned = useMemo(() => new Set(town?.decorations || town?.decorationsOwned || []), [town]);
  const livestock = town?.livestock || town?.livestockOwned || { chicken: 0, cow: 0, sheep: 0 };
  const completedCount = Number(town?.completedEssaysCount ?? (Array.isArray(town?.completedEssays) ? town.completedEssays.length : 0));

  const zone2Meta = ESSAY_TOWN_ZONES.find(z => z.id === 'zone_2');
  const zone3Meta = ESSAY_TOWN_ZONES.find(z => z.id === 'zone_3');

  const showTip = (title, sub, e) => {
    setTooltip({ title, sub, clientX: e.clientX, clientY: e.clientY });
  };
  const hideTip = () => setTooltip(null);

  const handleSpriteClick = (fn) => () => {
    if (dragStartRef.current.moved) return;
    fn?.();
  };

  return (
    <div
      ref={containerRef}
      data-testid="essaytown-big-map"
      className={`relative w-full h-full overflow-hidden select-none touch-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      style={{ backgroundColor: P.grassShade }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => { handlePointerUp(); hideTip(); }}
    >
      <style>{`
        @keyframes etBob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes etWalkHop { 0%, 100% { transform: translateY(0) rotate(-1.5deg); } 50% { transform: translateY(-5px) rotate(1.5deg); } }
        @keyframes etBubble { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @keyframes etSmoke1 { 0% { opacity: 0.78; transform: translate(0, 0) scale(0.7); } 100% { opacity: 0; transform: translate(6px, -28px) scale(1.7); } }
        @keyframes etSmoke2 { 0% { opacity: 0.68; transform: translate(0, 0) scale(0.6); } 100% { opacity: 0; transform: translate(-5px, -32px) scale(1.9); } }
        @keyframes etProdPop { 0% { opacity: 0; transform: translateY(0) scale(0.5); } 30% { opacity: 1; transform: translateY(-10px) scale(1); } 100% { opacity: 0; transform: translateY(-30px) scale(0.8); } }
        @keyframes etSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes etRipple { 0% { opacity: 0.65; transform: scale(0.6); } 100% { opacity: 0; transform: scale(2.1); } }
        @keyframes etWing { 0%, 100% { transform: scaleY(1); } 50% { transform: scaleY(0.45); } }
        @keyframes etCloudDrift { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(36px); } }
        @keyframes etTruckIdle { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2.2px); } }
        @keyframes etFactoryWork { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.018); } }
        .et-bob-slow { animation: etBob 2.6s ease-in-out infinite; }
        .et-walk-hop { animation: etWalkHop 0.75s ease-in-out infinite; transform-origin: center bottom; }
        .et-bubble-bounce { animation: etBubble 1.7s ease-in-out infinite; }
        .et-smoke-1 { animation: etSmoke1 2.6s ease-out infinite; }
        .et-smoke-2 { animation: etSmoke2 2.6s ease-out 0.9s infinite; }
        .et-smoke-3 { animation: etSmoke1 2.6s ease-out 1.7s infinite; }
        .et-prod-pop { animation: etProdPop 3.2s ease-out infinite; }
        .et-spin-slow { animation: etSpin 5.5s linear infinite; transform-origin: 0 0; }
        .et-ripple { animation: etRipple 3.2s ease-out infinite; transform-origin: center; }
        .et-ripple-delay { animation: etRipple 3.2s ease-out 1.6s infinite; transform-origin: center; }
        .et-wing-flap { animation: etWing 0.28s ease-in-out infinite; transform-origin: center; }
        .et-cloud-drift { animation: etCloudDrift 16s ease-in-out infinite; }
        .et-truck-idle { animation: etTruckIdle 0.85s ease-in-out infinite; }
        .et-factory-work { animation: etFactoryWork 2.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center bottom; }
      `}</style>

      {/* Full-bleed Watercolor World Map SVG */}
      <svg
        viewBox={`0 0 ${WORLD_W} ${WORLD_H}`}
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full block"
        style={{
          transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.zoom})`,
          transformOrigin: 'center center',
          transition: dragging ? 'none' : 'transform 160ms ease-out'
        }}
      >
        <defs>
          {/* Curved path calibrated directly to the blank wooden plank of town_archway.webp */}
          <path id="etArchSignPath" d="M 887 870 Q 922 851 957 852" />
        </defs>

        {/* Solid grass fallback while background .webp loads */}
        <rect x="0" y="0" width={WORLD_W} height={WORLD_H} fill={P.grassBase} />

        {/* Real Hand-Drawn Watercolor Map Backdrop */}
        <image
          href={ESSAY_TOWN_SPRITES.world_map_v2_bg}
          x="0"
          y="0"
          width={WORLD_W}
          height={WORLD_H}
          preserveAspectRatio="xMidYMid slice"
        />

        {/* Animated Pond Ripples & Gliding White Duck */}
        <g style={{ pointerEvents: 'none' }}>
          <ellipse cx="1158" cy="612" rx="18" ry="8" fill="none" stroke="#ffffff" strokeWidth="2" className="et-ripple" />
          <ellipse cx="1205" cy="628" rx="14" ry="6" fill="none" stroke="#e8f7fc" strokeWidth="1.8" className="et-ripple-delay" />
          <g>
            <animateMotion dur="14s" repeatCount="indefinite" path={ROAD_PATHS.pondDuck} />
            <ellipse cx="0" cy="4" rx="11" ry="4.5" fill="rgba(255,255,255,0.45)" />
            <ellipse cx="0" cy="0" rx="8.5" ry="5.5" fill="#fffdf7" stroke={P.outline} strokeWidth="1.5" />
            <circle cx="6.5" cy="-5" r="4.5" fill="#fffdf7" stroke={P.outline} strokeWidth="1.5" />
            <polygon points="10,-5.5 15,-4 10,-2.5" fill="#f59e0b" stroke={P.outline} strokeWidth="0.9" />
            <circle cx="7.8" cy="-5.8" r="1" fill={P.outline} />
          </g>
        </g>

        {/* ========== ZONE 2 (Top-left misty hillside clearing) ========== */}
        <g
          className="cursor-pointer"
          onClick={handleSpriteClick(() => !isVisitMode && onSelectZoneLock?.('zone_2'))}
          onMouseEnter={e => showTip(zone2Meta.name, unlockedZones.has('zone_2') ? 'Đã mở khóa' : 'Cần 12/12 bài + 1.800 Xu', e)}
          onMouseLeave={hideTip}
        >
          <rect x="45" y="65" width="470" height="270" rx="40" fill="transparent" />
          {!unlockedZones.has('zone_2') && (
            <g transform="translate(260, 175)">
              <rect x="-112" y="-22" width="224" height="50" rx="14" fill="#fff9ec" stroke={P.outline} strokeWidth="2.8" opacity="0.96" />
              <text x="0" y="-1" textAnchor="middle" fontSize="14" fontWeight="900" fill={P.outline}>Vùng 2: Đồi Xanh (Khóa)</text>
              <text x="0" y="17" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#9a3412">12/12 bài + 1.800 Xu</text>
            </g>
          )}
        </g>

        {/* ========== ZONE 3 (Top-right harbor & lighthouse) ========== */}
        <g
          className="cursor-pointer"
          onClick={handleSpriteClick(() => !isVisitMode && onSelectZoneLock?.('zone_3'))}
          onMouseEnter={e => showTip(zone3Meta.name, unlockedZones.has('zone_3') ? 'Đã mở khóa' : 'Cần xong Vùng 2 + 5.000 Xu', e)}
          onMouseLeave={hideTip}
        >
          <rect x="1280" y="25" width="480" height="320" rx="40" fill="transparent" />
          {!unlockedZones.has('zone_3') && (
            <g transform="translate(1530, 178)">
              <rect x="-116" y="-22" width="232" height="50" rx="14" fill="#fff9ec" stroke={P.outline} strokeWidth="2.8" opacity="0.96" />
              <text x="0" y="-1" textAnchor="middle" fontSize="14" fontWeight="900" fill={P.outline}>Vùng 3: Bến Cảng (Khóa)</text>
              <text x="0" y="17" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#9a3412">Xong Vùng 2 + 5.000 Xu</text>
            </g>
          )}
        </g>

        {/* Drifting Soft Watercolor Clouds near top edges */}
        <g className="et-cloud-drift" opacity="0.48" style={{ pointerEvents: 'none' }}>
          <ellipse cx="385" cy="95" rx="68" ry="22" fill="#ffffff" />
          <ellipse cx="420" cy="82" rx="44" ry="18" fill="#ffffff" />
        </g>
        <g className="et-cloud-drift" opacity="0.42" style={{ pointerEvents: 'none', animationDelay: '7s' }}>
          <ellipse cx="1430" cy="72" rx="62" ry="20" fill="#ffffff" />
          <ellipse cx="1470" cy="60" rx="38" ry="16" fill="#ffffff" />
        </g>

        {/* Windmill & Fountain landmarks */}
        <g
          className="cursor-pointer"
          opacity={decorationsOwned.has('deco_windmill') || completedCount >= 3 ? 1 : 0.78}
          onClick={handleSpriteClick(() => !isVisitMode && onSelectShop?.('deco'))}
          onMouseEnter={e => showTip('Cối Xoay Gió Gỗ', decorationsOwned.has('deco_windmill') ? 'Đã đặt trong thị trấn' : 'Mở Cửa Hàng Trang Trí để đặt', e)}
          onMouseLeave={hideTip}
        >
          <IsoSpriteOrFallback
            spriteKey="deco_windmill"
            x={DECO_LAYOUT.deco_windmill.x}
            y={DECO_LAYOUT.deco_windmill.y}
            width={DECO_LAYOUT.deco_windmill.w}
            height={DECO_LAYOUT.deco_windmill.h}
          />
        </g>

        <g
          className="cursor-pointer"
          opacity={decorationsOwned.has('deco_fountain') || completedCount >= 1 ? 1 : 0.8}
          onClick={handleSpriteClick(() => !isVisitMode && onSelectShop?.('deco'))}
          onMouseEnter={e => showTip('Đài Phun Nước Đá', decorationsOwned.has('deco_fountain') ? 'Đã đặt bên hồ nước' : 'Mở Cửa Hàng Trang Trí để đặt', e)}
          onMouseLeave={hideTip}
        >
          <IsoSpriteOrFallback
            spriteKey="deco_fountain"
            x={DECO_LAYOUT.deco_fountain.x}
            y={DECO_LAYOUT.deco_fountain.y}
            width={DECO_LAYOUT.deco_fountain.w}
            height={DECO_LAYOUT.deco_fountain.h}
          />
        </g>

        {/* Small owned decorations */}
        {ESSAY_TOWN_DECORATIONS.filter(d => !['deco_windmill', 'deco_fountain'].includes(d.id) && decorationsOwned.has(d.id)).map(d => (
          <SmallDecorationSvg key={d.id} decoId={d.id} x={d.x} y={d.y} />
        ))}

        {/* 5 Watercolor Crop Plots */}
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

        {/* 3 Watercolor Livestock Pastures */}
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

        {/* 7 Open-Roof Cutaway Watercolor Factories with Active Production FX */}
        {ESSAY_TOWN_BUILDINGS.map(b => {
          const lay = FACTORY_LAYOUT[b.id];
          if (!lay) return null;
          const isBuilt = unlockedFactories.has(b.id);
          const matchingEssay = essays.find(e => e.id === b.essayId);
          const isActiveTarget = b.essayId === activeEssayId;
          const badge = isBuilt ? 'done' : (isActiveTarget || matchingEssay?.unlocked ? 'ready' : 'locked');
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
              {isActiveTarget && !isVisitMode && (
                <ellipse
                  cx={lay.x + lay.w / 2}
                  cy={lay.y + lay.h * 0.72}
                  rx={lay.w * 0.5}
                  ry={lay.h * 0.25}
                  fill="#fde047"
                  opacity="0.32"
                  stroke="#d97706"
                  strokeWidth="3.5"
                />
              )}
              <g className={isBuilt ? 'et-factory-work' : ''}>
                <IsoSpriteOrFallback
                  spriteKey={lay.sprite}
                  x={lay.x}
                  y={lay.y}
                  width={lay.w}
                  height={lay.h}
                  opacity={isBuilt ? 1 : (isActiveTarget ? 0.9 : 0.65)}
                  style={{ filter: isBuilt ? 'none' : (isActiveTarget ? 'saturate(0.88)' : 'grayscale(0.45)') }}
                />
              </g>
              {isBuilt && (
                <g style={{ pointerEvents: 'none' }}>
                  {/* 3 staggered watercolor steam puffs */}
                  <circle cx={lay.x + lay.w * 0.52} cy={lay.y + 18} r="7.5" fill="#ffffff" className="et-smoke-1" />
                  <circle cx={lay.x + lay.w * 0.48} cy={lay.y + 14} r="6.5" fill="#fffdf7" className="et-smoke-2" />
                  <circle cx={lay.x + lay.w * 0.55} cy={lay.y + 16} r="7" fill="#ffffff" className="et-smoke-3" />
                  {/* Spinning cogwheel badge */}
                  <FactoryCogwheel cx={lay.x + 26} cy={lay.y + lay.h - 24} />
                  {/* Floating product sparkle orb */}
                  <g transform={`translate(${lay.x + lay.w * 0.28}, ${lay.y + 34})`} className="et-prod-pop">
                    <circle cx="0" cy="0" r="6" fill="#fde047" stroke={P.outline} strokeWidth="1.4" />
                    <circle cx="-1.5" cy="-1.5" r="2" fill="#ffffff" />
                  </g>
                </g>
              )}
              {isBuilt && (
                <g transform={`translate(${lay.x + lay.wx}, ${lay.y + lay.wy})`} className="et-bob-slow" style={{ pointerEvents: 'none' }}>
                  <IsoSpriteOrFallback spriteKey={lay.worker} x={0} y={0} width={52} height={58} />
                </g>
              )}
              <StatusBubble cx={lay.x + lay.w / 2} cy={lay.y - 6} variant={badge} />
            </g>
          );
        })}

        {/* 5 Animal Crossing Cottages + Residents */}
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
                <ellipse
                  cx={lay.x + lay.w / 2}
                  cy={lay.y + lay.h * 0.78}
                  rx={lay.w * 0.5}
                  ry={lay.h * 0.22}
                  fill="#fde047"
                  opacity="0.32"
                  stroke="#d97706"
                  strokeWidth="3.5"
                />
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

        {/* Welcome Archway & Delivery Truck Depot (with exact curved plank text) */}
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
          <text
            fontSize="9.8"
            fontWeight="900"
            fill="#4e342e"
            stroke="#f6e2b8"
            strokeWidth="1.8"
            paintOrder="stroke"
            letterSpacing="0.55"
            style={{ pointerEvents: 'none' }}
          >
            <textPath href="#etArchSignPath" startOffset="50%" textAnchor="middle">
              ESSAYTOWN
            </textPath>
          </text>
          <g className={canDeliverActive || unlockedFactories.size > 0 ? 'et-truck-idle' : ''}>
            <IsoSpriteOrFallback spriteKey="delivery_truck" x={958} y={862} width={132} height={128} />
            {(canDeliverActive || unlockedFactories.size > 0) && (
              <circle cx="972" cy="965" r="5" fill="#f8fafc" className="et-smoke-1" style={{ pointerEvents: 'none' }} />
            )}
          </g>
          {canDeliverActive && !isVisitMode && (
            <StatusBubble cx={1024} cy={852} variant="deliver" />
          )}
        </g>

        {/* Living Strolling NPCs Walking Along Dirt Roads */}
        <StrollingNpc path={ROAD_PATHS.westToPlaza} dur="26s" spriteKey="worker_farmer" />
        <StrollingNpc path={ROAD_PATHS.southToEast} dur="30s" spriteKey="worker_basket" />
        {unlockedFactories.size >= 1 && (
          <StrollingNpc path={ROAD_PATHS.northLoop} dur="24s" spriteKey="worker_chef" />
        )}
        {unlockedFactories.size >= 3 && (
          <StrollingNpc path={ROAD_PATHS.southWest} dur="22s" spriteKey="worker_engineer" />
        )}
        {unlockedResidents.size >= 1 && (
          <StrollingNpc path={ROAD_PATHS.westToPlaza} dur="34s" spriteKey="worker_basket" badge="♪" width={40} height={46} />
        )}

        {/* Fluttering Meadow Butterflies */}
        <Butterfly path={ROAD_PATHS.butterflyA} dur="9s" color="#fde047" />
        <Butterfly path={ROAD_PATHS.butterflyB} dur="11s" color="#bae6fd" />
        <Butterfly path={ROAD_PATHS.butterflyC} dur="10s" color="#fbcfe8" />
      </svg>

      {/* Crisp Floating HTML Hover Tooltip */}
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

      {/* Camera Zoom & Reset Floating Controls (bottom-left) */}
      <div className="absolute bottom-3 left-3 flex items-center gap-1.5 z-20">
        <button
          type="button"
          onClick={() => zoomBy(0.14)}
          className="p-2 rounded-xl bg-[#fff9ec]/95 border-2 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca] shadow-[0_2px_0_#4e342e]"
          title="Phóng to"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomBy(-0.14)}
          className="p-2 rounded-xl bg-[#fff9ec]/95 border-2 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca] shadow-[0_2px_0_#4e342e]"
          title="Thu nhỏ"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#fff9ec]/95 border-2 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca] text-xs font-extrabold shadow-[0_2px_0_#4e342e]"
          title="Đưa về trung tâm"
        >
          <LocateFixed className="w-3.5 h-3.5" /> Căn giữa
        </button>
        <span className="hidden sm:inline-flex px-2.5 py-1.5 rounded-full bg-[#fff9ec]/90 border border-[#4e342e]/40 text-[11px] font-bold text-[#4e342e] pointer-events-none">
          Kéo xem toàn cảnh · Cuộn phóng to
        </span>
      </div>
    </div>
  );
}
