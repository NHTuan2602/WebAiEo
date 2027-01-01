import { createElement, useState } from 'react';

// ==========================================
// ESSAYTOWN v2 SPRITE-FIRST REGISTRY & ANIMAL CROSSING PALETTE
// Hand-drawn watercolor isometric .webp assets in /public/assets/essaytown/
// Drop replacement .webp files to override any slot automatically.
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
  shadow: 'rgba(78, 52, 46, 0.24)'
};

export const ESSAY_TOWN_ASSET_VER = '20260420v5';

const RAW_ESSAY_TOWN_SPRITES = {
  // Full-bleed sunlit watercolor themed zone map backdrops
  world_map_v2_bg: '/assets/essaytown/world_map_v2_bg.webp',
  world_zone2_autumn_bg: '/assets/essaytown/world_zone2_autumn_bg.webp',
  world_zone3_harbor_bg: '/assets/essaytown/world_zone3_harbor_bg.webp',
  world_zone4_sakura_bg: '/assets/essaytown/world_zone4_sakura_bg.webp',

  // 7 Open-roof cutaway watercolor factories
  factory_juice: '/assets/essaytown/factory_juice.webp',
  factory_can: '/assets/essaytown/factory_can.webp',
  factory_bakery: '/assets/essaytown/factory_bakery.webp',
  factory_dairy: '/assets/essaytown/factory_dairy.webp',
  factory_fries: '/assets/essaytown/factory_fries.webp',
  factory_candy: '/assets/essaytown/factory_candy.webp',
  factory_tailor: '/assets/essaytown/factory_tailor.webp',

  // 5 Animal Crossing villager cottages + residents
  resident_milo: '/assets/essaytown/resident_milo.webp',
  resident_pip: '/assets/essaytown/resident_pip.webp',
  resident_bina: '/assets/essaytown/resident_bina.webp',
  resident_barnaby: '/assets/essaytown/resident_barnaby.webp',
  resident_flora: '/assets/essaytown/resident_flora.webp',

  // 5 Livestock animal farms
  pasture_chicken: '/assets/essaytown/pasture_chicken.webp',
  pasture_cow: '/assets/essaytown/pasture_cow.webp',
  pasture_sheep: '/assets/essaytown/pasture_sheep.webp',
  pasture_pig: '/assets/essaytown/pasture_pig.webp',
  pasture_bee: '/assets/essaytown/pasture_bee.webp',

  // Fence-free tileable crop plots (snap tightly side-by-side)
  plot_soil_empty: '/assets/essaytown/plot_soil_empty.webp',
  plot_soil_growing: '/assets/essaytown/plot_soil_growing.webp',
  plot_soil_tomato: '/assets/essaytown/plot_soil_tomato.webp',
  plot_soil_wheat: '/assets/essaytown/plot_soil_wheat.webp',
  plot_soil_corn: '/assets/essaytown/plot_soil_corn.webp',
  plot_soil_carrot: '/assets/essaytown/plot_soil_carrot.webp',
  plot_soil_sugarcane: '/assets/essaytown/plot_soil_sugarcane.webp',
  plot_soil_cotton: '/assets/essaytown/plot_soil_cotton.webp',
  plot_soil_cacao: '/assets/essaytown/plot_soil_cacao.webp',
  avatar_boy: '/assets/essaytown/avatar_boy.webp',
  avatar_girl: '/assets/essaytown/avatar_girl.webp',

  // Starter pre-built houses (1 per themed zone)
  starter_house_z1: '/assets/essaytown/starter_house_z1.webp',
  starter_house_z2: '/assets/essaytown/starter_house_z2.webp',
  starter_house_z3: '/assets/essaytown/starter_house_z3.webp',

  // Crop plots (legacy)
  plot_weeds: '/assets/essaytown/plot_weeds.webp',
  plot_tomato_growing: '/assets/essaytown/plot_tomato_growing.webp',
  plot_tomato_ready: '/assets/essaytown/plot_tomato_ready.webp',
  plot_wheat_ready: '/assets/essaytown/plot_wheat_ready.webp',
  plot_potato_ready: '/assets/essaytown/plot_potato_ready.webp',

  // Landmarks, truck & decorations
  town_archway: '/assets/essaytown/town_archway.webp',
  delivery_truck: '/assets/essaytown/delivery_truck.webp',
  deco_windmill: '/assets/essaytown/deco_windmill.webp',
  deco_fountain: '/assets/essaytown/deco_fountain.webp',
  deco_pond: '/assets/essaytown/deco_pond.webp',
  deco_fence: '/assets/essaytown/deco_fence.webp',
  deco_flower_bed: '/assets/essaytown/deco_flower_bed.webp',
  deco_wooden_bench: '/assets/essaytown/deco_wooden_bench.webp',
  deco_street_lamp: '/assets/essaytown/deco_street_lamp.webp',
  deco_picnic_gazebo: '/assets/essaytown/deco_picnic_gazebo.webp',

  // Zone 2 & Zone 3 playable landmarks
  zone2_tea_house: '/assets/essaytown/zone2_tea_house.webp',
  zone2_jam_house: '/assets/essaytown/zone2_jam_house.webp',
  zone3_cargo_ship: '/assets/essaytown/zone3_cargo_ship.webp',
  zone3_harbor_market: '/assets/essaytown/zone3_harbor_market.webp',

  // Zone 3 Pier Fishing Minigame watercolor assets
  fishing_scene_bg: '/assets/essaytown/fishing_scene_bg.webp',
  fish_mackerel: '/assets/essaytown/fish_mackerel.webp',
  fish_salmon: '/assets/essaytown/fish_salmon.webp',
  fish_tuna: '/assets/essaytown/fish_tuna.webp',
  fish_lobster: '/assets/essaytown/fish_lobster.webp',

  // Dedicated NPC dialogue portrait
  milo_portrait: '/assets/essaytown/milo_portrait.webp',

  // EssayTown v3 Township Motion additions
  building_library: '/assets/essaytown/building_library.webp',
  factory_windmill_mill: '/assets/essaytown/factory_windmill_mill.webp',
  factory_roastery: '/assets/essaytown/factory_roastery.webp',
  factory_station: '/assets/essaytown/factory_station.webp',
  node_wood: '/assets/essaytown/node_wood.webp',
  node_stone: '/assets/essaytown/node_stone.webp',
  node_grass: '/assets/essaytown/node_grass.webp',
  roadtrip_bus: '/assets/essaytown/roadtrip_bus.webp',

  // Chibi workers (reusing crisp existing watercolor sprites)
  worker_farmer: '/assets/essaytown/worker_farmer.webp',
  worker_chef: '/assets/essaytown/worker_chef.webp',
  worker_basket: '/assets/essaytown/worker_basket.webp',
  worker_engineer: '/assets/essaytown/worker_engineer.webp'
};

export const ESSAY_TOWN_SPRITES = Object.fromEntries(
  Object.entries(RAW_ESSAY_TOWN_SPRITES).map(([k, v]) => [k, `${v}?v=${ESSAY_TOWN_ASSET_VER}`])
);

export function IsoSpriteOrFallback({
  spriteKey,
  x = 0,
  y = 0,
  width = 140,
  height = 110,
  fallback = null,
  className = '',
  opacity = 1,
  preserveAspectRatio = 'xMidYMid meet',
  style = undefined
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
    style,
    className,
    preserveAspectRatio,
    onError: () => setFailedSrc(src)
  });
}
