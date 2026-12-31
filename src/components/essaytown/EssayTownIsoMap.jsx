import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, ZoomIn, ZoomOut } from 'lucide-react';
import {
  ESSAY_TOWN_BUILDINGS,
  ESSAY_TOWN_DECORATIONS,
  ESSAY_TOWN_RESIDENTS,
  ESSAY_TOWN_WARDROBE,
  ESSAY_TOWN_ZONES
} from '../../constants/essayTownData';
import { ESSAY_TOWN_PALETTE as P } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v2 SINGLE BIG WORLD MAP
// - Full-bleed pastel grass (1800x1120) with smooth Pan & Zoom (PC + Mobile touch)
// - Township layout: Zone 1 (center), Zone 2 (NW behind fence/clouds), Zone 3 (NE harbor behind fence/clouds)
// - 5 crop fields, 3 livestock pastures (chicken, cow, sheep), 7 open-roof cutaway factories,
//   5 Animal Crossing villager cottages + residents, Order Board & Truck depot, pond, swaying trees
// - Clean circular status bubbles ONLY (no white text boxes cluttering structures)
// - Zero em-dash policy in all strings.
// ==========================================

const WORLD_W = 1800;
const WORLD_H = 1120;
const MIN_ZOOM = 0.55;
const MAX_ZOOM = 1.85;

// Exported cute Animal Crossing Chibi Avatar SVG
export function ChibiAvatarSvg({ avatar = {}, size = 64, className = '' }) {
  const skinHex = ESSAY_TOWN_WARDROBE.skins.find(s => s.id === avatar.skin)?.hex || '#fde0c8';
  const hairHex = ESSAY_TOWN_WARDROBE.hairColors.find(h => h.id === avatar.hairColor)?.hex || '#5d4037';
  const outfitColor = ESSAY_TOWN_WARDROBE.outfits.find(o => o.id === avatar.outfit)?.color || '#4f7cac';
  const isFemale = avatar.gender !== 'male';

  return (
    <svg viewBox="0 0 80 96" width={size} height={size * 1.2} className={className} aria-label="Nhân vật EssayTown">
      <ellipse cx="40" cy="88" rx="18" ry="5.5" fill={P.shadow} />
      {/* Body */}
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
      {/* Feet */}
      <ellipse cx="33" cy="82" rx="6" ry="4.5" fill="#7a5030" stroke={P.outline} strokeWidth="2" />
      <ellipse cx="47" cy="82" rx="6" ry="4.5" fill="#7a5030" stroke={P.outline} strokeWidth="2" />
      {/* Arms */}
      <circle cx="22" cy="63" r="6" fill={skinHex} stroke={P.outline} strokeWidth="2.2" />
      <circle cx="58" cy="63" r="6" fill={skinHex} stroke={P.outline} strokeWidth="2.2" />
      {/* Hair back */}
      {isFemale && (
        <ellipse cx="40" cy="36" rx="23" ry="20" fill={hairHex} stroke={P.outline} strokeWidth="2.4" />
      )}
      {/* Head */}
      <circle cx="40" cy="36" r="20" fill={skinHex} stroke={P.outline} strokeWidth="2.5" />
      {/* Cheeks */}
      <ellipse cx="29" cy="41" rx="4" ry="2.4" fill="#f7a8a8" opacity="0.72" />
      <ellipse cx="51" cy="41" rx="4" ry="2.4" fill="#f7a8a8" opacity="0.72" />
      {/* Eyes (Animal Crossing sparkle style) */}
      <ellipse cx="32.5" cy="36" rx="2.9" ry="3.7" fill={P.outline} />
      <ellipse cx="47.5" cy="36" rx="2.9" ry="3.7" fill={P.outline} />
      <circle cx="31.5" cy="34.6" r="1.1" fill="#ffffff" />
      <circle cx="46.5" cy="34.6" r="1.1" fill="#ffffff" />
      {/* Nose & smile */}
      <ellipse cx="40" cy="39" rx="2.2" ry="1.6" fill="#e58c78" />
      <path d="M36.5 44 Q40 47.5 43.5 44" fill="none" stroke={P.outline} strokeWidth="2" strokeLinecap="round" />
      {/* Hair front */}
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
      {/* Accessories */}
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

// Cozy Animal Crossing Villager Sprite (cat / bear / bunny / dog / fox)
function VillagerSvg({ resident, x, y, unlocked, onHover, onLeave, onClick }) {
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="cursor-pointer transition-transform"
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
      onClick={onClick}
      opacity={unlocked ? 1 : 0.48}
    >
      {/* Shadow */}
      <ellipse cx="0" cy="24" rx="18" ry="6" fill={P.shadow} />
      {/* Cottage behind resident */}
      <g transform="translate(0, -48)">
        <ellipse cx="0" cy="40" rx="46" ry="15" fill={P.shadow} />
        <rect x="-34" y="0" width="68" height="38" rx="10" fill={P.wallCream} stroke={P.outline} strokeWidth="2.4" />
        {/* Roof */}
        <path
          d="M-42 6 Q0 -34 42 6 Z"
          fill={unlocked ? resident.roofColor : '#b8b2a6'}
          stroke={P.outline}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <rect x="-10" y="16" width="20" height="22" rx="8" fill={resident.accentColor} stroke={P.outline} strokeWidth="2" />
        <circle cx="5" cy="28" r="1.8" fill="#fef08a" />
        {/* Windows */}
        <circle cx="-21" cy="20" r="6" fill="#cfefff" stroke={P.outline} strokeWidth="2" />
        <circle cx="21" cy="20" r="6" fill="#cfefff" stroke={P.outline} strokeWidth="2" />
        {/* Chimney */}
        <rect x="18" y="-18" width="10" height="16" rx="2" fill="#e39d7b" stroke={P.outline} strokeWidth="2" />
      </g>
      {/* Character standing in front when unlocked */}
      {unlocked && (
        <g transform="translate(0, -2)" className="et-bob-slow">
          <rect x="-10" y="2" width="20" height="16" rx="8" fill={resident.accentColor} stroke={P.outline} strokeWidth="2" />
          {/* Ears by species */}
          {resident.species === 'bunny' && (
            <>
              <ellipse cx="-6" cy="-18" rx="4" ry="9" fill={resident.furColor} stroke={P.outline} strokeWidth="2" />
              <ellipse cx="6" cy="-18" rx="4" ry="9" fill={resident.furColor} stroke={P.outline} strokeWidth="2" />
            </>
          )}
          {(resident.species === 'cat' || resident.species === 'fox') && (
            <>
              <polygon points="-12,-8 -9,-20 -2,-11" fill={resident.furColor} stroke={P.outline} strokeWidth="2" />
              <polygon points="12,-8 9,-20 2,-11" fill={resident.furColor} stroke={P.outline} strokeWidth="2" />
            </>
          )}
          {(resident.species === 'bear' || resident.species === 'dog') && (
            <>
              <circle cx="-11" cy="-12" r="5" fill={resident.furColor} stroke={P.outline} strokeWidth="2" />
              <circle cx="11" cy="-12" r="5" fill={resident.furColor} stroke={P.outline} strokeWidth="2" />
            </>
          )}
          <circle cx="0" cy="-4" r="12" fill={resident.furColor} stroke={P.outline} strokeWidth="2.2" />
          <ellipse cx="-6" cy="-1" rx="2.5" ry="1.5" fill="#f7a8a8" opacity="0.7" />
          <ellipse cx="6" cy="-1" rx="2.5" ry="1.5" fill="#f7a8a8" opacity="0.7" />
          <circle cx="-4.5" cy="-4.5" r="1.9" fill={P.outline} />
          <circle cx="4.5" cy="-4.5" r="1.9" fill={P.outline} />
          <path d="M-2.5 0 Q0 2.5 2.5 0" fill="none" stroke={P.outline} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
    </g>
  );
}

// Cute Open-Roof Cutaway Factory
function CutawayFactorySvg({ b, x, y, unlocked, activeBadge, onHover, onLeave, onClick }) {
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="cursor-pointer"
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
      onClick={onClick}
    >
      {/* Ground shadow */}
      <ellipse cx="0" cy="40" rx="68" ry="20" fill={P.shadow} />
      {/* Base floor slab */}
      <path d="M-60 12 L0 -18 L60 12 L0 42 Z" fill={unlocked ? '#e7d5b2' : '#c9c4b9'} stroke={P.outline} strokeWidth="2.5" strokeLinejoin="round" />
      {/* Back left wall */}
      <path d="M-60 12 L-60 -34 L0 -64 L0 -18 Z" fill={unlocked ? P.wallCream : '#d6d1c6'} stroke={P.outline} strokeWidth="2.4" strokeLinejoin="round" />
      {/* Back right wall */}
      <path d="M0 -18 L0 -64 L60 -34 L60 12 Z" fill={unlocked ? P.wallShade : '#c4bfb5'} stroke={P.outline} strokeWidth="2.4" strokeLinejoin="round" />
      {/* Open-roof colored trim */}
      <path d="M-64 -34 L0 -67 L64 -34 L54 -28 L0 -55 L-54 -28 Z" fill={unlocked ? b.color : '#a49f96'} stroke={P.outline} strokeWidth="2.3" strokeLinejoin="round" />

      {/* Conveyor belt inside cutaway */}
      <g opacity={unlocked ? 1 : 0.45}>
        <polygon points="-38,8 8,-15 24,-7 -22,16" fill="#64748b" stroke={P.outline} strokeWidth="2" strokeLinejoin="round" />
        <line
          x1="-30"
          y1="8"
          x2="16"
          y2="-15"
          stroke={unlocked ? '#f8fafc' : '#94a3b8'}
          strokeWidth="2.5"
          strokeDasharray="6 6"
          className={unlocked ? 'et-belt-dash' : ''}
        />
        {/* Machine tank / hopper */}
        <rect x="8" y="-34" width="24" height="28" rx="6" fill={unlocked ? b.color : '#9ca3af'} stroke={P.outline} strokeWidth="2" />
        <ellipse cx="20" cy="-34" rx="12" ry="5" fill="#fff8e7" stroke={P.outline} strokeWidth="1.8" />
        {/* Animated moving product boxes on belt */}
        {unlocked && (
          <>
            <circle cx="-18" cy="4" r="5" fill="#fef08a" stroke={P.outline} strokeWidth="1.6" className="et-item-pulse" />
            <circle cx="-2" cy="-4" r="5" fill="#ffffff" stroke={P.outline} strokeWidth="1.6" className="et-item-pulse-delay" />
          </>
        )}
        {/* Cute mini worker inside */}
        {unlocked && (
          <g transform="translate(-24, -18)" className="et-bob-slow">
            <rect x="-6" y="4" width="12" height="10" rx="5" fill={b.color} stroke={P.outline} strokeWidth="1.5" />
            <circle cx="0" cy="-2" r="7" fill="#fde0c8" stroke={P.outline} strokeWidth="1.6" />
            <circle cx="-2.4" cy="-2.2" r="1.1" fill={P.outline} />
            <circle cx="2.4" cy="-2.2" r="1.1" fill={P.outline} />
            <path d="M-7 -4 Q0 -13 7 -4 Z" fill="#ffffff" stroke={P.outline} strokeWidth="1.4" />
          </g>
        )}
      </g>

      {/* Chimney */}
      <g transform="translate(36, -64)">
        <rect x="0" y="0" width="14" height="24" rx="3" fill={unlocked ? '#c97b63' : '#9ca3af'} stroke={P.outline} strokeWidth="2" />
        {unlocked && (
          <circle cx="7" cy="-8" r="6" fill="#ffffff" opacity="0.72" className="et-smoke-float" />
        )}
      </g>

      {/* Circular status bubble ONLY (no cluttering text bars) */}
      <g transform="translate(0, -82)">
        {activeBadge === 'ready' ? (
          <g className="et-bubble-bounce">
            <circle cx="0" cy="0" r="15" fill="#fde047" stroke={P.outline} strokeWidth="2.4" />
            <text x="0" y="5" textAnchor="middle" fontSize="14" fontWeight="900" fill={P.outline}>!</text>
          </g>
        ) : activeBadge === 'done' ? (
          <g>
            <circle cx="0" cy="0" r="13" fill="#4ade80" stroke={P.outline} strokeWidth="2.2" />
            <path d="M-5 0 L-1 4 L6 -4" fill="none" stroke={P.outline} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ) : (
          <g>
            <circle cx="0" cy="0" r="13" fill="#e5e0d5" stroke={P.outline} strokeWidth="2" />
            <rect x="-5" y="-1" width="10" height="7" rx="1.8" fill="#8b6f4e" stroke={P.outline} strokeWidth="1.4" />
            <path d="M-3 -1 V-4 A3 3 0 0 1 3 -4 V-1" fill="none" stroke={P.outline} strokeWidth="1.6" />
          </g>
        )}
      </g>
    </g>
  );
}

// Crop Field Plot
function CropFieldSvg({ x, y, color, label, hasCrop, onHover, onLeave, onClick }) {
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="cursor-pointer"
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
      onClick={onClick}
    >
      <path d="M-56 0 L0 -28 L56 0 L0 28 Z" fill="#b48354" stroke={P.outline} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M-46 0 L0 -23 L46 0 L0 23 Z" fill="#8e623a" stroke="#6d4929" strokeWidth="1.5" />
      {/* Soil furrows */}
      <line x1="-30" y1="6" x2="10" y2="-14" stroke="#714b29" strokeWidth="3" strokeLinecap="round" />
      <line x1="-18" y1="12" x2="22" y2="-8" stroke="#714b29" strokeWidth="3" strokeLinecap="round" />
      <line x1="-6" y1="18" x2="34" y2="-2" stroke="#714b29" strokeWidth="3" strokeLinecap="round" />
      {/* Growing / ready crops */}
      {hasCrop && [[-20, 0], [0, -10], [20, 0], [0, 10], [-12, 8], [12, -6]].map(([cx, cy], i) => (
        <g key={i} transform={`translate(${cx}, ${cy})`}>
          <ellipse cx="0" cy="2" rx="6" ry="3.5" fill="#5da642" stroke={P.outline} strokeWidth="1.3" />
          <circle cx="0" cy="-3" r="4.5" fill={color} stroke={P.outline} strokeWidth="1.5" />
        </g>
      ))}
      {/* Wooden corner fence posts */}
      {[[-56, 0], [0, -28], [56, 0], [0, 28]].map(([px, py], i) => (
        <rect key={i} x={px - 3} y={py - 9} width="6" height="12" rx="1.5" fill={P.fenceWood} stroke={P.outline} strokeWidth="1.6" />
      ))}
      <title>{label}</title>
    </g>
  );
}

// Livestock Pasture (chicken / cow / sheep)
function PastureSvg({ x, y, type, count, label, onHover, onLeave, onClick }) {
  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="cursor-pointer"
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
      onClick={onClick}
    >
      <path d="M-64 0 L0 -32 L64 0 L0 32 Z" fill="#9ed068" stroke={P.outline} strokeWidth="2.5" strokeLinejoin="round" />
      {/* Wooden fence outline */}
      <path d="M-58 0 L0 -29 L58 0 L0 29 Z" fill="none" stroke={P.fenceWood} strokeWidth="4" strokeDasharray="10 6" />
      {/* Animals */}
      {count === 0 ? (
        <g transform="translate(0, -12)" opacity="0.65">
          <circle cx="0" cy="0" r="12" fill="#e5e0d5" stroke={P.outline} strokeWidth="1.8" />
          <text x="0" y="5" textAnchor="middle" fontSize="13" fontWeight="900" fill={P.outline}>+</text>
        </g>
      ) : (
        Array.from({ length: Math.min(count, 4) }).map((_, idx) => {
          const ax = -22 + idx * 16;
          const ay = (idx % 2 === 0 ? -4 : 6);
          if (type === 'chicken') {
            return (
              <g key={idx} transform={`translate(${ax}, ${ay})`} className="et-bob-slow">
                <circle cx="0" cy="0" r="7" fill="#fffdf5" stroke={P.outline} strokeWidth="1.6" />
                <polygon points="6,-1 11,1 6,3" fill="#f59e0b" stroke={P.outline} strokeWidth="1" />
                <circle cx="0" cy="-8" r="2.5" fill="#ef4444" stroke={P.outline} strokeWidth="1" />
                <circle cx="2" cy="-2" r="1" fill={P.outline} />
              </g>
            );
          }
          if (type === 'cow') {
            return (
              <g key={idx} transform={`translate(${ax}, ${ay})`} className="et-bob-slow">
                <rect x="-11" y="-8" width="22" height="14" rx="6" fill="#ffffff" stroke={P.outline} strokeWidth="1.8" />
                <circle cx="-4" cy="-2" r="3" fill="#4e342e" />
                <circle cx="5" cy="1" r="2.5" fill="#4e342e" />
                <ellipse cx="9" cy="-4" rx="6" ry="5" fill="#ffffff" stroke={P.outline} strokeWidth="1.6" />
                <ellipse cx="11" cy="-2" rx="3.5" ry="2.5" fill="#f8b4b4" />
              </g>
            );
          }
          return (
            <g key={idx} transform={`translate(${ax}, ${ay})`} className="et-bob-slow">
              <circle cx="0" cy="0" r="9" fill="#f8fafc" stroke={P.outline} strokeWidth="1.8" />
              <circle cx="-5" cy="-3" r="5" fill="#f8fafc" />
              <circle cx="5" cy="-3" r="5" fill="#f8fafc" />
              <ellipse cx="6" cy="0" rx="4.5" ry="4" fill="#6b5e57" stroke={P.outline} strokeWidth="1.4" />
            </g>
          );
        })
      )}
      <title>{label}</title>
    </g>
  );
}

// Cozy Pastel Tree
function CozyTree({ x, y, scale = 1, tint = '#74b959' }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="8" rx="16" ry="6" fill={P.shadow} />
      <rect x="-4" y="-12" width="8" height="20" rx="3" fill="#9c6b43" stroke={P.outline} strokeWidth="2" />
      <circle cx="-11" cy="-20" r="14" fill={tint} stroke={P.outline} strokeWidth="2.2" />
      <circle cx="11" cy="-18" r="13" fill={tint} stroke={P.outline} strokeWidth="2.2" />
      <circle cx="0" cy="-29" r="16" fill="#8bd068" stroke={P.outline} strokeWidth="2.2" />
      <circle cx="-5" cy="-33" r="4" fill="#c4e692" opacity="0.65" />
    </g>
  );
}

// Decoration SVG Renderer
function DecorationSvg({ decoId, x, y }) {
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
  if (decoId === 'deco_fountain') {
    return (
      <g transform={`translate(${x}, ${y})`}>
        <ellipse cx="0" cy="6" rx="34" ry="15" fill="#d6d3d1" stroke={P.outline} strokeWidth="2.4" />
        <ellipse cx="0" cy="4" rx="26" ry="11" fill={P.waterBase} stroke={P.outline} strokeWidth="1.8" />
        <rect x="-5" y="-16" width="10" height="18" rx="3" fill="#e7e5e4" stroke={P.outline} strokeWidth="2" />
        <ellipse cx="0" cy="-16" rx="11" ry="4" fill="#e8f7fc" stroke={P.outline} strokeWidth="1.6" />
      </g>
    );
  }
  if (decoId === 'deco_windmill') {
    return (
      <g transform={`translate(${x}, ${y})`}>
        <ellipse cx="0" cy="18" rx="22" ry="8" fill={P.shadow} />
        <polygon points="-14,18 -8,-30 8,-30 14,18" fill={P.wallCream} stroke={P.outline} strokeWidth="2.4" />
        <path d="M-11 -28 Q0 -44 11 -28 Z" fill={P.roofRed} stroke={P.outline} strokeWidth="2.2" />
        <g transform="translate(0, -24)" className="et-spin-slow">
          <rect x="-3" y="-32" width="6" height="64" rx="2" fill="#f4e2b8" stroke={P.outline} strokeWidth="1.8" />
          <rect x="-32" y="-3" width="64" height="6" rx="2" fill="#f4e2b8" stroke={P.outline} strokeWidth="1.8" />
          <circle cx="0" cy="0" r="4.5" fill={P.roofRed} stroke={P.outline} strokeWidth="1.6" />
        </g>
      </g>
    );
  }
  return (
    <g transform={`translate(${x}, ${y})`}>
      <ellipse cx="0" cy="14" rx="34" ry="12" fill={P.shadow} />
      <rect x="-26" y="-12" width="52" height="24" rx="6" fill={P.wallCream} stroke={P.outline} strokeWidth="2.2" />
      <path d="M-32 -10 Q0 -38 32 -10 Z" fill="#e07a5f" stroke={P.outline} strokeWidth="2.4" />
    </g>
  );
}

const FACTORY_POS = {
  juice_factory: { x: 645, y: 420 },
  can_factory: { x: 805, y: 390 },
  bakery_factory: { x: 965, y: 405 },
  dairy_factory: { x: 1125, y: 425 },
  fries_factory: { x: 705, y: 585 },
  candy_factory: { x: 910, y: 635 },
  tailor_factory: { x: 1120, y: 605 }
};

const RESIDENT_POS = {
  res_milo: { x: 620, y: 770 },
  res_pip: { x: 785, y: 785 },
  res_bina: { x: 960, y: 790 },
  res_barnaby: { x: 1130, y: 775 },
  res_flora: { x: 1290, y: 720 }
};

const CROP_FIELDS = [
  { id: 'tomato', label: 'Ruộng Cà chua', color: '#ef4444', x: 455, y: 440, seedKey: 'tomato' },
  { id: 'wheat', label: 'Đồng Lúa mì', color: '#eab308', x: 430, y: 545, seedKey: 'wheat' },
  { id: 'potato', label: 'Ruộng Khoai tây', color: '#c2884a', x: 455, y: 650, seedKey: 'potato' },
  { id: 'sugarcane', label: 'Vườn Mía ngọt', color: '#65a30d', x: 1320, y: 475, seedKey: 'sugarcane' },
  { id: 'cotton', label: 'Đồi Bông vải', color: '#f8fafc', x: 1350, y: 590, seedKey: 'cotton' }
];

const PASTURES = [
  { id: 'chicken', label: 'Chuồng Gà', x: 660, y: 270 },
  { id: 'cow', label: 'Chuồng Bò sữa', x: 860, y: 255 },
  { id: 'sheep', label: 'Trại Cừu bông', x: 1080, y: 270 }
];

export default function EssayTownIsoMap({
  town = null,
  essays = [],
  activeEssayId = '',
  isVisitMode = false,
  onSelectBuilding = null,
  onSelectResident = null,
  onSelectTruck = null,
  onSelectShop = null,
  onSelectZoneLock = null
}) {
  const containerRef = useRef(null);
  const [cam, setCam] = useState({ x: 0, y: 0, zoom: 0.92 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ px: 0, py: 0, cx: 0, cy: 0 });
  const [tooltip, setTooltip] = useState(null);

  const resetCamera = useCallback(() => {
    setCam({ x: 0, y: 0, zoom: 0.92 });
  }, []);

  const zoomBy = useCallback((delta) => {
    setCam(prev => ({
      ...prev,
      zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((prev.zoom + delta).toFixed(2))))
    }));
  }, []);

  const handleWheel = useCallback((e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 0.12 : -0.12);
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
    dragStartRef.current = { px: e.clientX, py: e.clientY, cx: cam.x, cy: cam.y };
  };

  const handlePointerMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - dragStartRef.current.px;
    const dy = e.clientY - dragStartRef.current.py;
    setCam(prev => ({
      ...prev,
      x: Math.max(-680, Math.min(680, dragStartRef.current.cx + dx)),
      y: Math.max(-440, Math.min(440, dragStartRef.current.cy + dy))
    }));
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

  const showTip = (text, sub, tx, ty) => setTooltip({ text, sub, x: tx, y: ty });
  const hideTip = () => setTooltip(null);

  return (
    <div
      ref={containerRef}
      data-testid="essaytown-big-map"
      className={`relative w-full h-[520px] sm:h-[600px] lg:h-[660px] rounded-2xl border-2 border-[#4e342e]/35 overflow-hidden select-none touch-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      style={{ backgroundColor: P.grassBase }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* Inline scoped CSS GPU animations */}
      <style>{`
        @keyframes etBob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes etBubble { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @keyframes etBelt { from { stroke-dashoffset: 24; } to { stroke-dashoffset: 0; } }
        @keyframes etSmoke { 0% { opacity: 0.75; transform: translateY(0) scale(0.8); } 100% { opacity: 0; transform: translateY(-20px) scale(1.6); } }
        @keyframes etSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .et-bob-slow { animation: etBob 2.8s ease-in-out infinite; }
        .et-bubble-bounce { animation: etBubble 1.8s ease-in-out infinite; }
        .et-belt-dash { animation: etBelt 1.2s linear infinite; }
        .et-smoke-float { animation: etSmoke 2.8s ease-out infinite; }
        .et-spin-slow { animation: etSpin 10s linear infinite; transform-origin: 0 0; }
        .et-item-pulse { animation: etBob 1.5s ease-in-out infinite; }
        .et-item-pulse-delay { animation: etBob 1.5s ease-in-out 0.75s infinite; }
      `}</style>

      {/* Single Big Seamless World SVG */}
      <svg
        viewBox={`0 0 ${WORLD_W} ${WORLD_H}`}
        className="w-full h-full"
        style={{
          transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.zoom})`,
          transformOrigin: 'center center',
          transition: dragging ? 'none' : 'transform 180ms ease-out'
        }}
      >
        <defs>
          <radialGradient id="etPondGrad" cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#9ce0f5" />
            <stop offset="100%" stopColor="#5eaed0" />
          </radialGradient>
        </defs>

        {/* Full-bleed pastel grass base */}
        <rect x="0" y="0" width={WORLD_W} height={WORLD_H} fill={P.grassBase} />
        <ellipse cx="900" cy="560" rx="640" ry="380" fill={P.grassLight} opacity="0.45" />

        {/* Subtle grass tufts */}
        {[[340, 320], [520, 740], [1240, 320], [1460, 680], [720, 880], [1060, 890]].map(([gx, gy], i) => (
          <path key={i} d={`M${gx - 8} ${gy} L${gx - 4} ${gy - 7} L${gx} ${gy} L${gx + 4} ${gy - 8} L${gx + 8} ${gy}`} fill="none" stroke="#80ad4d" strokeWidth="2.2" strokeLinecap="round" />
        ))}

        {/* ========== ZONE 2 (NW Expansion - Seamless on same map) ========== */}
        <g
          className="cursor-pointer"
          onClick={() => !isVisitMode && onSelectZoneLock?.('zone_2')}
          onMouseEnter={() => showTip(zone2Meta.name, unlockedZones.has('zone_2') ? 'Đã mở khóa' : '12/12 bài + 1.800 Xu', 240, 220)}
          onMouseLeave={hideTip}
        >
          <rect x="45" y="45" width="380" height="310" rx="44" fill={unlockedZones.has('zone_2') ? '#9fd378' : '#8fb86e'} stroke={P.outline} strokeWidth="2.5" strokeDasharray={unlockedZones.has('zone_2') ? 'none' : '10 6'} opacity={unlockedZones.has('zone_2') ? 1 : 0.72} />
          <CozyTree x={115} y={135} scale={1.15} tint="#67ab58" />
          <CozyTree x={355} y={130} scale={1.05} tint="#62a454" />
          <CozyTree x={135} y={290} scale={1.0} tint="#6cb35c" />
          {!unlockedZones.has('zone_2') && (
            <g transform="translate(235, 205)">
              {/* Cozy cloud mist */}
              <ellipse cx="-26" cy="-10" rx="42" ry="22" fill="#f8fafc" opacity="0.72" />
              <ellipse cx="26" cy="-4" rx="40" ry="20" fill="#f8fafc" opacity="0.72" />
              <ellipse cx="0" cy="-22" rx="45" ry="22" fill="#ffffff" opacity="0.8" />
              <rect x="-112" y="-12" width="224" height="50" rx="14" fill="#fff8e7" stroke={P.outline} strokeWidth="2.6" />
              <text x="0" y="9" textAnchor="middle" fontSize="14" fontWeight="900" fill={P.outline}>Vùng 2: Đồi Xanh (Khóa)</text>
              <text x="0" y="28" textAnchor="middle" fontSize="12" fontWeight="700" fill="#9a3412">12/12 bài + 1.800 Xu</text>
            </g>
          )}
        </g>

        {/* ========== ZONE 3 (NE Harbor Expansion - Seamless on same map) ========== */}
        <g
          className="cursor-pointer"
          onClick={() => !isVisitMode && onSelectZoneLock?.('zone_3')}
          onMouseEnter={() => showTip(zone3Meta.name, unlockedZones.has('zone_3') ? 'Đã mở khóa' : 'Xong Vùng 2 + 5.000 Xu', 1555, 220)}
          onMouseLeave={hideTip}
        >
          <rect x="1375" y="45" width="380" height="310" rx="44" fill={unlockedZones.has('zone_3') ? '#87c9c2' : '#85b3ad'} stroke={P.outline} strokeWidth="2.5" strokeDasharray={unlockedZones.has('zone_3') ? 'none' : '10 6'} opacity={unlockedZones.has('zone_3') ? 1 : 0.72} />
          {/* Harbor water strip */}
          <path d="M1410 155 Q1565 110 1720 165 L1720 315 Q1565 340 1410 300 Z" fill="#6cc0dc" opacity="0.65" />
          {/* Lighthouse silhouette */}
          <polygon points="1645,190 1655,115 1672,115 1682,190" fill="#fff8e7" stroke={P.outline} strokeWidth="2" />
          <rect x="1653" y="135" width="21" height="14" fill="#ef4444" />
          {!unlockedZones.has('zone_3') && (
            <g transform="translate(1565, 210)">
              <ellipse cx="-24" cy="-12" rx="42" ry="20" fill="#f8fafc" opacity="0.7" />
              <ellipse cx="26" cy="-6" rx="40" ry="20" fill="#f8fafc" opacity="0.7" />
              <rect x="-116" y="-12" width="232" height="50" rx="14" fill="#fff8e7" stroke={P.outline} strokeWidth="2.6" />
              <text x="0" y="9" textAnchor="middle" fontSize="14" fontWeight="900" fill={P.outline}>Vùng 3: Bến Cảng (Khóa)</text>
              <text x="0" y="28" textAnchor="middle" fontSize="12" fontWeight="700" fill="#9a3412">Xong Vùng 2 + 5.000 Xu</text>
            </g>
          )}
        </g>

        {/* Cream Dirt Road Network connecting all Zone 1 districts */}
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Outer road border */}
          <path d="M440 530 H1360 M900 320 V900 M620 440 V780 M1120 440 V780 M520 790 H1280" stroke={P.roadEdge} strokeWidth="52" />
          {/* Inner cream dirt path */}
          <path d="M440 530 H1360 M900 320 V900 M620 440 V780 M1120 440 V780 M520 790 H1280" stroke={P.roadFill} strokeWidth="42" />
        </g>

        {/* Scenic Pond */}
        <g transform="translate(1030, 520)">
          <ellipse cx="0" cy="0" rx="68" ry="34" fill="#82b862" />
          <ellipse cx="0" cy="0" rx="58" ry="27" fill="url(#etPondGrad)" stroke={P.outline} strokeWidth="2" />
          <path d="M-24 -6 Q-12 -12 0 -6" fill="none" stroke={P.waterSparkle} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M10 8 Q22 3 34 8" fill="none" stroke={P.waterSparkle} strokeWidth="2" strokeLinecap="round" />
        </g>

        {/* Decorative Perimeter Trees */}
        <CozyTree x={380} y={840} scale={1.15} />
        <CozyTree x={1440} y={840} scale={1.1} />
        <CozyTree x={1460} y={450} scale={0.95} />
        <CozyTree x={350} y={435} scale={0.95} />
        <CozyTree x={540} y={190} scale={1.0} />
        <CozyTree x={1255} y={195} scale={1.05} />
        <CozyTree x={750} y={960} scale={0.95} />
        <CozyTree x={1080} y={960} scale={0.95} />

        {/* Purchasable Decorations */}
        {ESSAY_TOWN_DECORATIONS.map(d => (
          decorationsOwned.has(d.id)
            ? <DecorationSvg key={d.id} decoId={d.id} x={d.x} y={d.y} />
            : null
        ))}

        {/* 5 Crop Fields */}
        {CROP_FIELDS.map(f => {
          const seedQty = Number(town?.seeds?.[f.seedKey] || 0);
          return (
            <CropFieldSvg
              key={f.id}
              x={f.x}
              y={f.y}
              color={f.color}
              label={f.label}
              hasCrop={seedQty > 0 || completedCount >= 1}
              onHover={() => showTip(f.label, isVisitMode ? 'Khu trồng trọt' : `Kho hạt: ${seedQty} (bấm mở cửa hàng)`, f.x, f.y - 36)}
              onLeave={hideTip}
              onClick={() => !isVisitMode && onSelectShop?.('seeds')}
            />
          );
        })}

        {/* 3 Livestock Pastures */}
        {PASTURES.map(pt => {
          const count = Number(livestock[pt.id] || 0);
          return (
            <PastureSvg
              key={pt.id}
              x={pt.x}
              y={pt.y}
              type={pt.id}
              count={count}
              label={pt.label}
              onHover={() => showTip(pt.label, isVisitMode ? `Số lượng: ${count}` : `Hiện nuôi: ${count} con (bấm mua thêm)`, pt.x, pt.y - 38)}
              onLeave={hideTip}
              onClick={() => !isVisitMode && onSelectShop?.('seeds')}
            />
          );
        })}

        {/* 7 Open-Roof Cutaway Factories */}
        {ESSAY_TOWN_BUILDINGS.map(b => {
          const pos = FACTORY_POS[b.id];
          if (!pos) return null;
          const isBuilt = unlockedFactories.has(b.id);
          const matchingEssay = essays.find(e => e.id === b.essayId);
          const isActiveTarget = b.essayId === activeEssayId;
          const badge = isBuilt ? 'done' : (isActiveTarget || matchingEssay?.unlocked ? 'ready' : 'locked');
          return (
            <CutawayFactorySvg
              key={b.id}
              b={b}
              x={pos.x}
              y={pos.y}
              unlocked={isBuilt}
              activeBadge={badge}
              onHover={() => showTip(
                b.label,
                isBuilt ? `Lv.${b.level} · Đã khánh thành` : `Lv.${b.level} · ${matchingEssay?.shortTitle || 'Khóa'}`,
                pos.x,
                pos.y - 95
              )}
              onLeave={hideTip}
              onClick={() => !isVisitMode && onSelectBuilding?.(b)}
            />
          );
        })}

        {/* 5 Animal Crossing Villager Cottages + Residents */}
        {ESSAY_TOWN_RESIDENTS.map(r => {
          const pos = RESIDENT_POS[r.id];
          if (!pos) return null;
          const isJoined = unlockedResidents.has(r.id);
          return (
            <VillagerSvg
              key={r.id}
              resident={r}
              x={pos.x}
              y={pos.y}
              unlocked={isJoined}
              onHover={() => showTip(`${r.name} · ${r.role}`, isJoined ? `Lv.${r.level} · Đã gia nhập` : `Lv.${r.level} · Hoàn thành Bài ${r.level}`, pos.x, pos.y - 95)}
              onLeave={hideTip}
              onClick={() => !isVisitMode && onSelectResident?.(r)}
            />
          );
        })}

        {/* Order Board & Delivery Truck Depot (South Entrance) */}
        <g
          transform="translate(900, 915)"
          className="cursor-pointer"
          onClick={() => !isVisitMode && onSelectTruck?.()}
          onMouseEnter={() => showTip('Xe Giao Hàng & Bảng Đơn', isVisitMode ? 'Cổng chính thị trấn' : 'Bấm giao bài luận hoặc bán nông sản', 900, 835)}
          onMouseLeave={hideTip}
        >
          {/* Wooden archway sign ESSAYTOWN */}
          <rect x="-86" y="-42" width="12" height="58" rx="3" fill={P.fenceWood} stroke={P.outline} strokeWidth="2.4" />
          <rect x="74" y="-42" width="12" height="58" rx="3" fill={P.fenceWood} stroke={P.outline} strokeWidth="2.4" />
          <rect x="-78" y="-58" width="156" height="30" rx="10" fill="#fde68a" stroke={P.outline} strokeWidth="2.6" />
          <text x="0" y="-38" textAnchor="middle" fontSize="15" fontWeight="900" fill={P.outline} letterSpacing="1.5">ESSAYTOWN</text>

          {/* Cute Cream Delivery Truck */}
          <g transform="translate(-14, 18)">
            <ellipse cx="0" cy="22" rx="46" ry="12" fill={P.shadow} />
            <rect x="-42" y="-12" width="52" height="30" rx="6" fill="#fff8e7" stroke={P.outline} strokeWidth="2.4" />
            <path d="M10 -4 H32 L40 8 V18 H10 Z" fill="#e15f41" stroke={P.outline} strokeWidth="2.4" strokeLinejoin="round" />
            <rect x="16" y="0" width="14" height="8" rx="2" fill="#cfefff" stroke={P.outline} strokeWidth="1.6" />
            <circle cx="-22" cy="18" r="8" fill="#5c4c46" stroke={P.outline} strokeWidth="2" />
            <circle cx="-22" cy="18" r="3" fill="#fff8e7" />
            <circle cx="24" cy="18" r="8" fill="#5c4c46" stroke={P.outline} strokeWidth="2" />
            <circle cx="24" cy="18" r="3" fill="#fff8e7" />
          </g>
        </g>

        {/* Player Avatar standing near plaza center */}
        <g transform="translate(868, 520)" className="et-bob-slow" style={{ pointerEvents: 'none' }}>
          <foreignObject x="-22" y="-44" width="44" height="54">
            <ChibiAvatarSvg avatar={town?.avatar || {}} size={42} />
          </foreignObject>
        </g>

        {/* Hover Tooltip inside SVG */}
        {tooltip && (
          <g transform={`translate(${tooltip.x}, ${tooltip.y})`} style={{ pointerEvents: 'none' }}>
            <rect x="-112" y="-28" width="224" height="44" rx="12" fill="#4e342e" opacity="0.92" />
            <text x="0" y="-10" textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff8e7">{tooltip.text}</text>
            <text x="0" y="8" textAnchor="middle" fontSize="11" fontWeight="600" fill="#fde68a">{tooltip.sub}</text>
          </g>
        )}
      </svg>

      {/* Camera Zoom & Reset Floating Controls */}
      <div className="absolute bottom-3 right-3 flex items-center gap-1.5 z-10">
        <button
          type="button"
          onClick={() => zoomBy(0.15)}
          className="p-2 rounded-xl bg-[#fff8e7]/95 border-2 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca] shadow-sm"
          title="Phóng to"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomBy(-0.15)}
          className="p-2 rounded-xl bg-[#fff8e7]/95 border-2 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca] shadow-sm"
          title="Thu nhỏ"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#fff8e7]/95 border-2 border-[#4e342e] text-[#4e342e] hover:bg-[#fef0ca] text-xs font-extrabold shadow-sm"
          title="Đưa về trung tâm"
        >
          <LocateFixed className="w-3.5 h-3.5" /> Căn giữa
        </button>
      </div>

      {/* Subtle pan hint badge */}
      <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-[#fff8e7]/90 border border-[#4e342e]/40 text-[11px] font-bold text-[#4e342e] pointer-events-none">
        Kéo bản đồ để xem toàn cảnh · Ctrl + cuộn để phóng to
      </div>
    </div>
  );
}
