import { useState } from 'react';
import { ESSAY_TOWN_ASSET_VER } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v3 ITEM ICON LIBRARY (ZERO TEXT INSIDE ICONS)
// WebP-first glossy Township icons (/assets/essaytown/items/item_<id>.webp)
// with crisp inline SVG fallback on error.
// Zero em-dash policy.
// ==========================================

const ITEM_WEBP_IDS = new Set([
  'wheat', 'corn', 'tomato', 'carrot', 'sugarcane', 'potato', 'cacao', 'cotton',
  'grass', 'wood', 'stone',
  'egg', 'milk', 'wool', 'bacon', 'honey',
  'tomato_juice', 'canned_tomato', 'bread', 'cheese', 'fries', 'candy', 'outfit_cloth',
  'flour_bag', 'roast_coffee', 'express_crate', 'matcha_tea', 'berry_jam',
  'export_crate', 'sushi_platter', 'seafood_platter',
  'fish_mackerel', 'fish_salmon', 'fish_tuna', 'fish_lobster',
  'berry_snack', 'fruit_smoothie', 'energy_drink', 'power_bento', 'speed_fertilizer'
]);

const ITEM_BG = {
  wheat: '#fef9c3', corn: '#fef3c7', tomato: '#fee2e2', carrot: '#ffedd5',
  sugarcane: '#ecfccb', potato: '#fef3c7', cacao: '#f5ebe0', cotton: '#f1f5f9',
  grass: '#dcfce7', wood: '#fef3c7', stone: '#e2e8f0',
  egg: '#fef9c3', milk: '#e0f2fe', wool: '#f3e8ff', bacon: '#ffe4e6', honey: '#fef3c7',
  tomato_juice: '#fee2e2', canned_tomato: '#ffe4e6', bread: '#fef3c7', cheese: '#fef9c3',
  fries: '#ffedd5', candy: '#fce7f3', outfit_cloth: '#ede9fe', flour_bag: '#fef3c7',
  roast_coffee: '#f5ebe0', express_crate: '#e0f2fe', matcha_tea: '#dcfce7', berry_jam: '#f3e8ff',
  export_crate: '#e0f2fe', sushi_platter: '#ffe4e6', seafood_platter: '#ffe4e6',
  fish_mackerel: '#e0f2fe', fish_salmon: '#ffedd5', fish_tuna: '#e0f2fe', fish_lobster: '#ffedd5',
  berry_snack: '#fce7f3', fruit_smoothie: '#ffedd5', energy_drink: '#e0f2fe',
  power_bento: '#dcfce7', speed_fertilizer: '#ecfccb', expansion_coupon: '#fef3c7',
  sakura_mochi: '#fce7f3', sakura_tea: '#fdf2f8'
};

export default function EssayTownItemIcon({ itemId, size = 44, className = '' }) {
  const [failedId, setFailedId] = useState(null);
  const s = size;

  if (ITEM_WEBP_IDS.has(itemId) && failedId !== itemId) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-xl overflow-hidden border border-[#4e342e]/15 shrink-0 ${className}`}
        style={{ width: s, height: s, backgroundColor: ITEM_BG[itemId] || '#fef6e4', padding: 3 }}
        aria-hidden="true"
      >
        <img
          src={`/assets/essaytown/items/item_${itemId}.webp?v=${ESSAY_TOWN_ASSET_VER}`}
          alt=""
          draggable={false}
          loading="lazy"
          className="w-full h-full object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.2)]"
          onError={() => setFailedId(itemId)}
        />
      </span>
    );
  }

  const wrap = (bg, children) => (
    <svg
      width={s}
      height={s}
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="60" height="60" rx="14" fill={bg} stroke="#4e342e" strokeWidth="2" strokeOpacity="0.16" />
      {children}
    </svg>
  );

  switch (itemId) {
    case 'wheat':
      return wrap('#fef9c3', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M26 50 L36 16" stroke="#a16207" strokeWidth="2.5" />
          <ellipse cx="29" cy="24" rx="5" ry="3.5" transform="rotate(-35 29 24)" fill="#facc15" />
          <ellipse cx="37" cy="28" rx="5" ry="3.5" transform="rotate(35 37 28)" fill="#eab308" />
          <ellipse cx="26" cy="33" rx="5" ry="3.5" transform="rotate(-35 26 33)" fill="#facc15" />
          <ellipse cx="34" cy="37" rx="5" ry="3.5" transform="rotate(35 34 37)" fill="#eab308" />
          <ellipse cx="33" cy="18" rx="4" ry="6" fill="#fde047" />
        </g>
      ));
    case 'corn':
      return wrap('#fef3c7', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <ellipse cx="32" cy="29" rx="11" ry="18" fill="#facc15" />
          <path d="M22 25 Q32 28 42 25 M21 32 Q32 35 43 32 M23 39 Q32 42 41 39" fill="none" stroke="#b45309" strokeWidth="1.5" />
          <path d="M22 46 Q15 38 22 28 Q26 42 32 48 Z" fill="#4ade80" />
          <path d="M42 46 Q49 38 42 28 Q38 42 32 48 Z" fill="#22c55e" />
        </g>
      ));
    case 'tomato':
      return wrap('#fee2e2', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <circle cx="32" cy="35" r="16" fill="#ef4444" />
          <ellipse cx="26" cy="29" rx="4" ry="2.5" transform="rotate(-25 26 29)" fill="#fca5a5" stroke="none" />
          <path d="M32 21 L27 16 L32 18 L37 14 L34 21 L40 22 L33 23 L32 27 L29 22 L24 22 Z" fill="#16a34a" />
        </g>
      ));
    case 'carrot':
      return wrap('#ffedd5', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 24 C28 18 36 18 40 24 L33 50 C32.5 52 31.5 52 31 50 Z" fill="#f97316" />
          <path d="M27 30 L34 30 M29 37 L35 37" stroke="#c2410c" strokeWidth="1.8" />
          <path d="M32 21 L25 11 M32 21 L32 9 M32 21 L39 11" stroke="#16a34a" strokeWidth="3.2" />
        </g>
      ));
    case 'sugarcane':
      return wrap('#ecfccb', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinecap="round">
          <rect x="24" y="14" width="7" height="38" rx="3" transform="rotate(-12 27 33)" fill="#84cc16" />
          <rect x="33" y="12" width="7" height="40" rx="3" transform="rotate(10 36 32)" fill="#65a30d" />
          <path d="M22 26 L30 24 M24 38 L32 36 M32 24 L40 26 M30 37 L38 39" stroke="#365314" strokeWidth="2" />
        </g>
      ));
    case 'potato':
      return wrap('#fef3c7', (
        <g stroke="#4e342e" strokeWidth="2">
          <ellipse cx="30" cy="34" rx="16" ry="12" transform="rotate(-16 30 34)" fill="#c2884a" />
          <circle cx="24" cy="32" r="1.8" fill="#78350f" stroke="none" />
          <circle cx="34" cy="38" r="2" fill="#78350f" stroke="none" />
          <circle cx="38" cy="29" r="1.5" fill="#78350f" stroke="none" />
          <ellipse cx="26" cy="28" rx="5" ry="2.2" transform="rotate(-16 26 28)" fill="#deb37d" stroke="none" opacity="0.65" />
        </g>
      ));
    case 'cacao':
      return wrap('#f5ebe0', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <path d="M18 39 C18 22 30 14 46 17 C49 34 38 48 18 39 Z" fill="#92400e" />
          <path d="M23 36 C28 28 36 22 43 20" stroke="#f59e0b" strokeWidth="2.2" fill="none" />
          <path d="M27 40 C34 35 40 28 44 23" stroke="#d97706" strokeWidth="1.8" fill="none" />
        </g>
      ));
    case 'cotton':
      return wrap('#f1f5f9', (
        <g stroke="#4e342e" strokeWidth="2">
          <path d="M21 38 L32 48 L43 38" fill="#65a30d" strokeLinejoin="round" />
          <circle cx="24" cy="30" r="9" fill="#ffffff" />
          <circle cx="40" cy="30" r="9" fill="#f8fafc" />
          <circle cx="32" cy="22" r="10" fill="#ffffff" />
          <circle cx="32" cy="33" r="8" fill="#f8fafc" stroke="none" />
        </g>
      ));
    case 'grass':
      return wrap('#dcfce7', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M32 50 C30 34 22 24 16 18 C24 22 28 30 30 42" fill="#4ade80" />
          <path d="M32 50 C34 30 42 22 48 17 C42 24 38 32 34 44" fill="#22c55e" />
          <path d="M32 50 C31 32 31 18 32 12 C34 20 35 34 34 50 Z" fill="#84cc16" />
          <circle cx="24" cy="40" r="4" fill="#fde047" />
          <circle cx="41" cy="37" r="3.5" fill="#f9a8d4" />
        </g>
      ));
    case 'wood':
      return wrap('#fef3c7', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <rect x="14" y="29" width="32" height="16" rx="7" fill="#92400e" />
          <ellipse cx="44" cy="37" rx="6" ry="8" fill="#fde68a" />
          <circle cx="44" cy="37" r="2.5" fill="none" stroke="#92400e" strokeWidth="1.5" />
          <rect x="20" y="17" width="28" height="15" rx="6" fill="#b45309" />
          <ellipse cx="46" cy="24.5" rx="5.5" ry="7.5" fill="#fef3c7" />
        </g>
      ));
    case 'stone':
      return wrap('#e2e8f0', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <polygon points="14,44 19,24 36,18 49,28 48,46 22,48" fill="#94a3b8" />
          <polygon points="19,24 36,18 33,31 20,33" fill="#cbd5e1" stroke="none" />
          <polygon points="36,18 49,28 38,38 33,31" fill="#64748b" stroke="none" />
          <polygon points="27,36 33,28 39,34 34,42" fill="#7dd3fc" stroke="#0284c7" strokeWidth="1.5" />
        </g>
      ));
    case 'egg':
      return wrap('#fef9c3', (
        <g stroke="#4e342e" strokeWidth="2">
          <ellipse cx="26" cy="37" rx="10" ry="13" fill="#fefce8" />
          <ellipse cx="38" cy="33" rx="11" ry="14" fill="#fef3c7" />
          <ellipse cx="34" cy="26" rx="3" ry="5" transform="rotate(20 34 26)" fill="#ffffff" stroke="none" opacity="0.8" />
        </g>
      ));
    case 'milk':
      return wrap('#e0f2fe', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <path d="M24 16 L40 16 L42 26 L42 47 C42 49 40 50 38 50 L26 50 C24 50 22 49 22 47 L22 26 Z" fill="#ffffff" />
          <rect x="23" y="12" width="18" height="5" rx="2" fill="#38bdf8" />
          <rect x="22" y="30" width="20" height="10" fill="#bae6fd" stroke="none" />
          <circle cx="32" cy="35" r="3" fill="#0284c7" stroke="none" />
        </g>
      ));
    case 'wool':
      return wrap('#f3e8ff', (
        <g stroke="#4e342e" strokeWidth="2">
          <circle cx="24" cy="34" r="10" fill="#f8fafc" />
          <circle cx="38" cy="34" r="10" fill="#f1f5f9" />
          <circle cx="31" cy="24" r="10" fill="#ffffff" />
          <circle cx="31" cy="36" r="10" fill="#f8fafc" />
          <path d="M23 30 Q31 24 39 30 M24 38 Q32 33 38 39" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      ));
    case 'tomato_juice':
      return wrap('#fee2e2', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <rect x="27" y="12" width="10" height="6" rx="2" fill="#fbbf24" />
          <path d="M26 18 L38 18 L43 29 L43 49 C43 51 41 52 39 52 L25 52 C23 52 21 51 21 49 L21 29 Z" fill="#ef4444" />
          <rect x="22" y="31" width="20" height="12" fill="#fef2f2" stroke="#b91c1c" strokeWidth="1.5" />
          <circle cx="32" cy="37" r="4" fill="#dc2626" stroke="none" />
        </g>
      ));
    case 'canned_tomato':
      return wrap('#ffe4e6', (
        <g stroke="#4e342e" strokeWidth="2">
          <rect x="18" y="18" width="28" height="32" rx="4" fill="#dc2626" />
          <ellipse cx="32" cy="18" rx="14" ry="4.5" fill="#cbd5e1" />
          <ellipse cx="32" cy="50" rx="14" ry="4" fill="#94a3b8" />
          <rect x="18" y="27" width="28" height="13" fill="#fef9c3" stroke="none" />
          <circle cx="32" cy="33.5" r="4.5" fill="#ef4444" stroke="#4e342e" strokeWidth="1.5" />
        </g>
      ));
    case 'bread':
      return wrap('#fef3c7', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <path d="M14 40 C14 25 22 18 32 18 C42 18 50 25 50 40 C50 45 46 47 42 47 L22 47 C18 47 14 45 14 40 Z" fill="#d97706" />
          <path d="M23 23 L27 33 M32 21 L35 32 M41 24 L42 33" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" />
        </g>
      ));
    case 'cheese':
      return wrap('#fef9c3', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <polygon points="14,44 36,18 50,28 50,44" fill="#facc15" />
          <polygon points="14,44 50,44 50,28 14,32" fill="#eab308" stroke="none" opacity="0.3" />
          <circle cx="28" cy="38" r="3.5" fill="#ca8a04" stroke="none" />
          <circle cx="41" cy="36" r="4" fill="#ca8a04" stroke="none" />
          <circle cx="36" cy="27" r="2.2" fill="#ca8a04" stroke="none" />
        </g>
      ));
    case 'fries':
      return wrap('#ffedd5', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <rect x="20" y="13" width="5" height="22" rx="1.5" fill="#facc15" transform="rotate(-10 22 24)" />
          <rect x="27" y="10" width="5" height="24" rx="1.5" fill="#fde047" />
          <rect x="34" y="12" width="5" height="23" rx="1.5" fill="#facc15" transform="rotate(6 36 24)" />
          <rect x="40" y="15" width="5" height="20" rx="1.5" fill="#eab308" transform="rotate(14 42 25)" />
          <polygon points="17,29 47,29 42,51 22,51" fill="#ef4444" />
          <circle cx="32" cy="40" r="4.5" fill="#fde047" stroke="none" />
        </g>
      ));
    case 'candy':
      return wrap('#fce7f3', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <polygon points="13,22 23,28 18,38" fill="#f472b6" />
          <polygon points="51,22 41,28 46,38" fill="#f472b6" />
          <circle cx="32" cy="33" r="13" fill="#ec4899" />
          <path d="M24 27 Q32 22 40 27 M23 36 Q32 42 41 36" fill="none" stroke="#fce7f3" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      ));
    case 'outfit_cloth':
      return wrap('#ede9fe', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <path d="M21 18 L11 26 L16 33 L21 29 L21 49 L43 49 L43 29 L48 33 L53 26 L43 18 L37 16 C35 21 29 21 27 16 Z" fill="#8b5cf6" />
          <rect x="24" y="31" width="16" height="5" rx="2" fill="#ddd6fe" stroke="none" />
        </g>
      ));
    case 'flour_bag':
      return wrap('#fef3c7', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <path d="M21 16 L43 16 L46 47 C46 50 43 51 40 51 L24 51 C21 51 18 50 18 47 Z" fill="#fef9c3" />
          <path d="M22 22 L42 22" stroke="#d97706" strokeWidth="2.5" />
          <circle cx="32" cy="36" r="7" fill="#fde68a" stroke="#b45309" strokeWidth="1.5" />
        </g>
      ));
    case 'roast_coffee':
      return wrap('#f5ebe0', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <path d="M18 39 L46 39 C46 47 40 51 32 51 C24 51 18 47 18 39 Z" fill="#78350f" />
          <rect x="19" y="25" width="26" height="16" rx="3" fill="#92400e" />
          <path d="M45 29 C52 29 52 38 45 38" fill="none" stroke="#4e342e" strokeWidth="2.5" />
          <path d="M27 20 Q29 14 27 10 M36 20 Q38 14 36 10" fill="none" stroke="#a8a29e" strokeWidth="2" strokeLinecap="round" />
        </g>
      ));
    case 'express_crate':
      return wrap('#e0f2fe', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <rect x="14" y="20" width="36" height="30" rx="5" fill="#d97706" />
          <rect x="14" y="30" width="36" height="6" fill="#0284c7" stroke="none" />
          <rect x="29" y="20" width="6" height="30" fill="#fde047" stroke="none" />
          <rect x="20" y="20" width="24" height="6" fill="#92400e" stroke="none" opacity="0.25" />
        </g>
      ));
    case 'matcha_tea':
      return wrap('#dcfce7', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <path d="M18 28 L44 28 L41 47 C40 50 37 51 31 51 C25 51 22 50 21 47 Z" fill="#f8fafc" />
          <ellipse cx="31" cy="28" rx="13" ry="4" fill="#22c55e" />
          <path d="M43 32 C50 32 50 42 42 42" fill="none" strokeWidth="2.5" />
        </g>
      ));
    case 'berry_jam':
      return wrap('#f3e8ff', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <rect x="20" y="22" width="24" height="28" rx="7" fill="#9333ea" />
          <rect x="22" y="15" width="20" height="8" rx="3" fill="#fde047" />
          <rect x="21" y="31" width="22" height="10" fill="#faf5ff" stroke="none" />
          <circle cx="32" cy="36" r="3.5" fill="#a855f7" stroke="none" />
        </g>
      ));
    case 'export_crate':
      return wrap('#e0f2fe', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <rect x="14" y="20" width="36" height="30" rx="4" fill="#0284c7" />
          <path d="M14 28 L50 28 M14 42 L50 42 M26 20 L26 50 M38 20 L38 50" stroke="#bae6fd" strokeWidth="2" />
        </g>
      ));
    case 'sushi_platter':
    case 'seafood_platter':
      return wrap('#ffe4e6', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <rect x="12" y="34" width="40" height="13" rx="4" fill="#78350f" />
          <ellipse cx="24" cy="31" rx="8" ry="6" fill="#f8fafc" />
          <ellipse cx="24" cy="28" rx="9" ry="4.5" fill="#fb7185" />
          <ellipse cx="40" cy="31" rx="8" ry="6" fill="#f8fafc" />
          <ellipse cx="40" cy="28" rx="9" ry="4.5" fill="#fb923c" />
        </g>
      ));
    case 'fish_mackerel':
    case 'fish_salmon':
    case 'fish_tuna':
    case 'fish_lobster': {
      const fishColor = itemId === 'fish_salmon' ? '#fb7185' : itemId === 'fish_tuna' ? '#2563eb' : itemId === 'fish_lobster' ? '#ea580c' : '#38bdf8';
      return wrap('#e0f2fe', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <polygon points="44,32 54,22 54,42" fill={fishColor} />
          <ellipse cx="30" cy="32" rx="17" ry="10" fill={fishColor} />
          <circle cx="20" cy="30" r="2.2" fill="#1e293b" stroke="none" />
          <path d="M26 26 Q29 32 26 38" fill="none" stroke="#ffffff" strokeWidth="1.8" opacity="0.75" />
        </g>
      ));
    }
    case 'berry_snack':
      return wrap('#fce7f3', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <path d="M16 32 L48 32 L44 50 L20 50 Z" fill="#fef3c7" />
          <circle cx="26" cy="27" r="7" fill="#ec4899" />
          <circle cx="38" cy="27" r="7" fill="#a855f7" />
          <circle cx="32" cy="20" r="6" fill="#f43f5e" />
        </g>
      ));
    case 'fruit_smoothie':
      return wrap('#ffedd5', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <path d="M20 24 L44 24 L40 52 L24 52 Z" fill="#fb923c" />
          <path d="M18 24 C20 15 44 15 46 24 Z" fill="#fef9c3" />
          <line x1="34" y1="22" x2="41" y2="10" stroke="#ef4444" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="29" cy="37" r="4" fill="#fde047" stroke="none" />
        </g>
      ));
    case 'energy_drink':
      return wrap('#fef9c3', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <rect x="20" y="13" width="24" height="39" rx="5" fill="#0ea5e9" />
          <ellipse cx="32" cy="14" rx="12" ry="3.5" fill="#cbd5e1" />
          <polygon points="34,20 25,34 31,34 29,46 39,31 33,31" fill="#fde047" stroke="#4e342e" strokeWidth="1.6" />
        </g>
      ));
    case 'power_bento':
      return wrap('#dcfce7', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <rect x="12" y="20" width="40" height="28" rx="6" fill="#dc2626" />
          <rect x="16" y="24" width="15" height="20" rx="3" fill="#fefce8" />
          <circle cx="23.5" cy="34" r="3.5" fill="#ef4444" stroke="none" />
          <rect x="33" y="24" width="15" height="9" rx="2" fill="#facc15" />
          <rect x="33" y="35" width="15" height="9" rx="2" fill="#4ade80" />
        </g>
      ));
    case 'speed_fertilizer':
      return wrap('#ecfccb', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <path d="M19 18 L45 18 L47 48 C47 50 45 52 42 52 L22 52 C19 52 17 50 17 48 Z" fill="#22c55e" />
          <polygon points="34,24 26,36 31,36 29,46 38,33 33,33" fill="#fde047" stroke="#4e342e" strokeWidth="1.5" />
          <path d="M22 18 L27 12 L37 12 L42 18" fill="#84cc16" />
        </g>
      ));
    case 'expansion_coupon':
      return wrap('#fef3c7', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <rect x="12" y="18" width="40" height="28" rx="5" fill="#fde047" />
          <rect x="17" y="23" width="30" height="18" rx="3" fill="#fffbeb" strokeDasharray="3 2" />
          <polygon points="32,26 34.4,30.6 39.4,31.3 35.7,34.9 36.6,39.8 32,37.4 27.4,39.8 28.3,34.9 24.6,31.3 29.6,30.6" fill="#f59e0b" />
        </g>
      ));
    case 'sakura_mochi':
      return wrap('#fce7f3', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <ellipse cx="32" cy="36" rx="18" ry="12" fill="#f9a8d4" />
          <path d="M16 38 Q32 48 48 38 L46 45 Q32 52 18 45 Z" fill="#4ade80" />
          <ellipse cx="26" cy="32" rx="4" ry="2.2" fill="#fbcfe8" stroke="none" />
        </g>
      ));
    case 'sakura_tea':
      return wrap('#fdf2f8', (
        <g stroke="#4e342e" strokeWidth="2" strokeLinejoin="round">
          <path d="M16 26 H44 V38 Q44 48 30 48 Q16 48 16 38 Z" fill="#f472b6" />
          <path d="M44 30 Q52 30 52 36 Q52 42 44 42" fill="none" strokeWidth="2.5" />
          <circle cx="30" cy="37" r="4" fill="#fbcfe8" stroke="none" />
        </g>
      ));
    default:
      return wrap('#fef6e4', (
        <circle cx="32" cy="32" r="14" fill="#fde68a" stroke="#4e342e" strokeWidth="2" />
      ));
  }
}
