import { createElement, useState } from 'react';

// ==========================================
// ESSAYTOWN v2 SPRITE-FIRST REGISTRY & ANIMAL CROSSING PALETTE
// Drop optimized .webp sprites (< 40-60 KB) into /public/assets/essaytown/
// to override any slot automatically without code changes.
// Zero em-dash policy in all strings.
// ==========================================

export const ESSAY_TOWN_PALETTE = {
  grassBase: '#a9d674',
  grassShade: '#99c864',
  grassLight: '#c4e692',
  grassZone2: '#92be70',
  grassZone3: '#88b8b0',
  roadFill: '#f4e2b8',
  roadEdge: '#dec690',
  roadGrassBorder: '#84b154',
  outline: '#4e342e',
  fenceWood: '#a47148',
  fenceDark: '#7a5030',
  waterBase: '#7ec8e3',
  waterDeep: '#5eaed0',
  waterSparkle: '#e8f7fc',
  roofRed: '#df6b53',
  roofBlue: '#5b9bd5',
  roofYellow: '#eab348',
  roofGreen: '#68b05c',
  roofPink: '#e381a3',
  roofPurple: '#9b72cf',
  wallCream: '#fff3d8',
  wallShade: '#ebd8b2',
  hudBg: '#fff8e7',
  hudPill: '#fef0ca',
  shadow: 'rgba(78, 52, 46, 0.22)'
};

export const ESSAY_TOWN_SPRITES = {
  main_hall: '/assets/essaytown/main_hall.webp',
  delivery_truck: '/assets/essaytown/delivery_truck.webp',
  factory_juice: '/assets/essaytown/factory_juice_active.webp',
  factory_can: '/assets/essaytown/factory_can_active.webp',
  factory_bakery: '/assets/essaytown/zone_bakery_active.webp',
  factory_dairy: '/assets/essaytown/factory_dairy_active.webp',
  factory_fries: '/assets/essaytown/factory_fries_active.webp',
  factory_candy: '/assets/essaytown/factory_candy_active.webp',
  factory_tailor: '/assets/essaytown/factory_tailor_active.webp',
  resident_milo: '/assets/essaytown/res_milo.webp',
  resident_pip: '/assets/essaytown/res_pip.webp',
  resident_bina: '/assets/essaytown/res_bina.webp',
  resident_barnaby: '/assets/essaytown/res_barnaby.webp',
  resident_flora: '/assets/essaytown/res_flora.webp',
  plot_tomato_growing: '/assets/essaytown/plot_tomato_growing.webp',
  plot_tomato_ready: '/assets/essaytown/plot_tomato_ready.webp',
  plot_weeds: '/assets/essaytown/plot_weeds.webp'
};

export function IsoSpriteOrFallback({
  spriteKey,
  x = 0,
  y = 0,
  width = 140,
  height = 110,
  fallback = null,
  className = '',
  opacity = 1
}) {
  const src = ESSAY_TOWN_SPRITES[spriteKey];
  const [failedSrc, setFailedSrc] = useState(null);
  if (!src || failedSrc === src) return fallback;
  return createElement('image', {
    href: src,
    x,
    y,
    width,
    height,
    opacity,
    className,
    preserveAspectRatio: 'xMidYMid meet',
    onError: () => setFailedSrc(src)
  });
}
