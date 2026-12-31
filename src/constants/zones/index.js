// ==========================================
// ESSAYTOWN DATA-DRIVEN ZONE MANIFEST REGISTRY
// Zero em-dash policy in all strings and comments.
// ==========================================

import { ZONE_1_SUNVALE } from './zone1Sunvale.js';
import { ZONE_2_HARBOR_BAY } from './zone2HarborBay.js';
import { ZONE_3_PIER } from './zone3Pier.js';
import { ZONE_4_SAKURA } from './zone4Sakura.js';

export const ZONE_MANIFESTS = [
  ZONE_1_SUNVALE,
  ZONE_2_HARBOR_BAY,
  ZONE_3_PIER,
  ZONE_4_SAKURA
];

export const ZONE_MANIFEST_BY_ID = Object.fromEntries(
  ZONE_MANIFESTS.map(z => [z.id, z])
);

export function getZoneManifest(zoneId) {
  return ZONE_MANIFEST_BY_ID[zoneId] || ZONE_1_SUNVALE;
}

export function buildLegacyZonesList() {
  return ZONE_MANIFESTS.map(z => ({
    id: z.id,
    order: z.order,
    name: z.name,
    shortName: z.shortName,
    desc: z.desc,
    comingSoon: Boolean(z.comingSoon),
    allowsPlots: z.allowsPlots !== false,
    requiredEssays: z.unlockGate?.requiredEssays || 0,
    requiredZoneId: z.unlockGate?.requiredZoneId || null,
    unlockCost: z.unlockGate?.unlockCost || 0,
    totalEssays: z.unlockGate?.totalEssays || 0
  }));
}

export function buildLegacyStarterHouses() {
  const out = {};
  for (const z of ZONE_MANIFESTS) {
    if (z.starterEntities?.house) {
      out[z.id] = { ...z.starterEntities.house };
    }
  }
  return out;
}

export function buildLegacyZoneStarterPlots() {
  const out = {};
  for (const z of ZONE_MANIFESTS) {
    if (z.id === 'zone_1') continue;
    const plots = z.starterEntities?.plots || [];
    if (plots.length > 0) {
      out[z.id] = plots.map(p => ({ ...p }));
    }
  }
  return out;
}

export function buildLegacyReservedObstacles() {
  const out = {};
  for (const z of ZONE_MANIFESTS) {
    out[z.id] = (z.reservedObstacles || []).map(o => ({ ...o }));
  }
  return out;
}

export function buildLegacyLayoutRects() {
  const out = {};
  for (const z of ZONE_MANIFESTS) {
    for (const [fid, f] of Object.entries(z.factories || {})) {
      out[fid] = { zoneId: z.id, x: f.x, y: f.y, w: f.w, h: f.h };
    }
    for (const [rid, r] of Object.entries(z.residents || {})) {
      out[rid] = { zoneId: z.id, x: r.x, y: r.y, w: r.w, h: r.h };
    }
    for (const pt of (z.pastures || [])) {
      if (pt.decorativeOnly) continue;
      out[`pasture_${pt.id}`] = { zoneId: z.id, x: pt.x, y: pt.y, w: pt.w, h: pt.h };
    }
  }
  return out;
}

export function buildLegacyMapNodes() {
  const out = [];
  for (const z of ZONE_MANIFESTS) {
    for (const n of (z.resourceNodes || [])) {
      out.push({ ...n });
    }
  }
  return out;
}

export function getLibraryLandmarkFromManifests() {
  for (const z of ZONE_MANIFESTS) {
    const lib = (z.landmarks || []).find(l => l.kind === 'library');
    if (lib) return { ...lib };
  }
  return null;
}

export {
  ZONE_1_SUNVALE,
  ZONE_2_HARBOR_BAY,
  ZONE_3_PIER,
  ZONE_4_SAKURA
};
