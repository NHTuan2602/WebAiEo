import { createElement, useState } from 'react';

// ==========================================
// ESSAYTOWN SPRITE-FIRST CONFIGURATION & PALETTE
// Cozy 2D Isometric Mobile Tycoon theme.
// Drop replacement .webp files into /public/assets/essaytown/ to override any slot automatically.
// Zero em-dash policy in UI strings.
// ==========================================

export const ESSAY_TOWN_PALETTE = {
  grassBase: '#a9d674',
  grassShade: '#99c864',
  grassLight: '#bce38a',
  roadFill: '#f4e2b8',
  roadEdge: '#dfcb9b',
  roadGrassEdge: '#89b757',
  outline: '#4e342e',
  fenceWood: '#9c6b43',
  fenceDark: '#7a5030',
  roofRed: '#d96b52',
  roofDark: '#b8513b',
  wallCream: '#f6ebd2',
  hudBg: '#fff8e7',
  hudPill: '#fef3d6',
  shadow: 'rgba(78, 52, 46, 0.24)'
};

export const ESSAY_TOWN_SPRITES = {
  scene_tomato_farm: '/assets/essaytown/scene_tomato_farm.webp',
  scene_bakery_valley: '/assets/essaytown/scene_bakery_valley.webp',
  scene_dairy_farm: '/assets/essaytown/scene_dairy_farm.webp',
  scene_pumpkin_cafe: '/assets/essaytown/scene_pumpkin_cafe.webp',
  scene_carrot_farm: '/assets/essaytown/scene_carrot_farm.webp',
  scene_mushroom_forest: '/assets/essaytown/scene_mushroom_forest.webp',
  scene_vineyard_cellar: '/assets/essaytown/scene_vineyard_cellar.webp',
  empty_plots_tomato: '/assets/essaytown/empty_plots_tomato.webp',
  empty_plots_wheat: '/assets/essaytown/empty_plots_wheat.webp',
  empty_plots_coffee: '/assets/essaytown/empty_plots_coffee.webp',
  empty_plots_carrot: '/assets/essaytown/empty_plots_carrot.webp',
  empty_plots_mushroom: '/assets/essaytown/empty_plots_mushroom.webp',
  empty_plots_vineyard: '/assets/essaytown/empty_plots_vineyard.webp',
  worker_farmer: '/assets/essaytown/worker_farmer.webp',
  worker_basket: '/assets/essaytown/worker_basket.webp',
  worker_chef: '/assets/essaytown/worker_chef.webp',
  worker_engineer: '/assets/essaytown/worker_engineer.webp',
  main_hall: '/assets/essaytown/main_hall.webp',
  water_tower: '/assets/essaytown/water_tower.webp',
  plot_weeds: '/assets/essaytown/plot_weeds.webp',
  plot_tomato_growing: '/assets/essaytown/plot_tomato_growing.webp',
  plot_tomato_ready: '/assets/essaytown/plot_tomato_ready.webp',
  factory_juice_locked: '/assets/essaytown/factory_juice_locked.webp',
  factory_juice_active: '/assets/essaytown/factory_juice_active.webp',
  factory_can_locked: '/assets/essaytown/factory_can_locked.webp',
  factory_can_active: '/assets/essaytown/factory_can_active.webp',
  zone_bakery_locked: '/assets/essaytown/zone_bakery_locked.webp',
  zone_bakery_active: '/assets/essaytown/zone_bakery_active.webp',
  zone_dairy_locked: '/assets/essaytown/zone_dairy_locked.webp',
  zone_cafe_locked: '/assets/essaytown/zone_cafe_locked.webp',
  delivery_truck: '/assets/essaytown/delivery_truck.webp',
  worker_male: '/assets/essaytown/worker_male.webp',
  worker_female: '/assets/essaytown/worker_female.webp'
};

/**
 * Renders an isometric .webp sprite inside SVG and seamlessly falls back
 * to the detailed Cozy SVG artwork if the image fails to load or is missing.
 */
export function IsoSpriteOrFallback({
  spriteKey,
  x = 0,
  y = 0,
  width = 160,
  height = 120,
  fallback = null,
  className = '',
  opacity = 1
}) {
  const src = ESSAY_TOWN_SPRITES[spriteKey];
  const [failedSrc, setFailedSrc] = useState(null);

  if (!src || failedSrc === src) {
    return fallback;
  }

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
