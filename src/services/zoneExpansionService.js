// ==========================================
// ESSAYTOWN ISLAND / CHUNK EXPANSION SERVICE
// Shared pure logic for backend & frontend.
// Zero em-dash policy in all strings and comments.
// ==========================================

import { ZONE_MANIFESTS, getZoneManifest } from '../constants/zones/index.js';

export function getDefaultUnlockedChunksByZone() {
  const out = {};
  for (const z of ZONE_MANIFESTS) {
    out[z.id] = (z.chunks || [])
      .filter(c => c.unlockedByDefault)
      .map(c => c.id);
  }
  return out;
}

export function getAllChunkIdsByZone() {
  const out = {};
  for (const z of ZONE_MANIFESTS) {
    out[z.id] = (z.chunks || []).map(c => c.id);
  }
  return out;
}

export function getZoneChunkById(zoneId, chunkId) {
  const z = getZoneManifest(zoneId);
  return (z.chunks || []).find(c => c.id === chunkId) || null;
}

export function findChunkContainingPoint(zoneId, cx, cy) {
  const z = getZoneManifest(zoneId);
  const px = Number(cx);
  const py = Number(cy);
  for (const c of (z.chunks || [])) {
    const r = c.rect;
    if (!r) continue;
    if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
      return c;
    }
  }
  return null;
}

export function isPositionUnlocked(zoneId, x, y, w, h, unlockedChunksByZone = null) {
  const cx = Number(x) + (Number(w) || 0) / 2;
  const cy = Number(y) + (Number(h) || 0) / 2;
  const chunk = findChunkContainingPoint(zoneId, cx, cy);
  if (!chunk) {
    return { ok: true, lockedChunk: null };
  }
  if (chunk.unlockedByDefault) {
    return { ok: true, lockedChunk: null };
  }
  const zoneUnlocked = Array.isArray(unlockedChunksByZone?.[zoneId])
    ? unlockedChunksByZone[zoneId]
    : [];
  if (zoneUnlocked.includes(chunk.id)) {
    return { ok: true, lockedChunk: null };
  }
  return { ok: false, lockedChunk: chunk };
}

export function normalizeUnlockedChunksByZone(raw, profile = null) {
  const defaults = getDefaultUnlockedChunksByZone();
  const out = {};
  for (const z of ZONE_MANIFESTS) {
    const validIds = new Set((z.chunks || []).map(c => c.id));
    const merged = new Set(defaults[z.id] || []);
    const incoming = raw && typeof raw === 'object' ? raw[z.id] : null;
    if (Array.isArray(incoming)) {
      for (const id of incoming) {
        if (typeof id === 'string' && validIds.has(id)) {
          merged.add(id);
        }
      }
    }

    // Auto-migrate legacy saves: never lock chunks that already hold player plots, placed items, or built factories
    if (profile && typeof profile === 'object') {
      const unlockForPoint = (px, py) => {
        const chunk = findChunkContainingPoint(z.id, px, py);
        if (chunk && validIds.has(chunk.id)) merged.add(chunk.id);
      };
      for (const pl of (profile.plots || [])) {
        if ((pl.zoneId || 'zone_1') !== z.id) continue;
        unlockForPoint(Number(pl.x) + 64, Number(pl.y) + 40);
      }
      for (const it of (profile.placedItems || [])) {
        if ((it.zoneId || 'zone_1') !== z.id) continue;
        unlockForPoint(Number(it.x) + 50, Number(it.y) + 50);
      }
      for (const fid of (profile.unlockedFactories || [])) {
        const base = z.factories?.[fid];
        if (!base) continue;
        const ov = profile.customPositions?.[fid];
        const fx = ov && Number.isFinite(Number(ov.x)) ? Number(ov.x) : base.x;
        const fy = ov && Number.isFinite(Number(ov.y)) ? Number(ov.y) : base.y;
        unlockForPoint(fx + base.w / 2, fy + base.h / 2);
      }
    }

    out[z.id] = Array.from(merged);
  }
  return out;
}

export function canUnlockChunk({ profile, zoneId, chunkId, stats = null, useCoupon = false }) {
  const zone = ZONE_MANIFESTS.find(z => z.id === zoneId);
  if (!zone) {
    return { ok: false, code: 'ZONE_NOT_FOUND', error: 'Zone not found.' };
  }
  const chunk = (zone.chunks || []).find(c => c.id === chunkId);
  if (!chunk) {
    return { ok: false, code: 'CHUNK_NOT_FOUND', error: 'Expansion chunk not found.' };
  }
  const unlockedList = Array.isArray(profile?.unlockedChunksByZone?.[zoneId])
    ? profile.unlockedChunksByZone[zoneId]
    : (getDefaultUnlockedChunksByZone()[zoneId] || []);
  if (chunk.unlockedByDefault || unlockedList.includes(chunkId)) {
    return { ok: false, code: 'ALREADY_UNLOCKED', error: `${chunk.label} is already unlocked.` };
  }

  const townLevel = Number(stats?.townLevel ?? profile?.townLevel ?? 1);
  const completedCount = Number(stats?.completedEssaysCount ?? (profile?.completedEssays || []).length);
  if (townLevel < Number(chunk.requiredLevel || 1)) {
    return {
      ok: false,
      code: 'LEVEL_REQUIRED',
      error: `Requires Town Lv.${chunk.requiredLevel} (current Lv.${townLevel}).`,
      chunk
    };
  }
  if (completedCount < Number(chunk.requiredEssays || 0)) {
    return {
      ok: false,
      code: 'ESSAYS_REQUIRED',
      error: `Requires ${chunk.requiredEssays} completed essays (current ${completedCount}).`,
      chunk
    };
  }

  if (useCoupon) {
    const ownedCoupons = Number(profile?.consumables?.expansion_coupon || 0);
    if (ownedCoupons < 1) {
      return {
        ok: false,
        code: 'NO_COUPON',
        error: 'No Land Expansion Deed in Barn.',
        chunk
      };
    }
    return { ok: true, usedCoupon: true, chunk };
  }

  const cost = chunk.cost || {};
  const needCoins = Math.max(0, Math.floor(Number(cost.coins) || 0));
  if (Number(profile?.coins || 0) < needCoins) {
    return {
      ok: false,
      code: 'COINS_REQUIRED',
      error: `Need ${needCoins} Coins (current ${Number(profile?.coins || 0)}).`,
      chunk
    };
  }
  for (const mat of ['wood', 'stone', 'grass']) {
    const need = Math.max(0, Math.floor(Number(cost[mat]) || 0));
    if (need <= 0) continue;
    const have = Math.max(0, Math.floor(Number(profile?.inventory?.[mat] || 0)));
    if (have < need) {
      return {
        ok: false,
        code: 'MATERIALS_REQUIRED',
        error: `Need ${need} ${mat} (current ${have}).`,
        chunk
      };
    }
  }
  return { ok: true, usedCoupon: false, chunk };
}

export function unlockChunk({ profile, zoneId, chunkId, stats = null, useCoupon = false }) {
  const check = canUnlockChunk({ profile, zoneId, chunkId, stats, useCoupon });
  if (!check.ok) return check;
  const { chunk, usedCoupon } = check;
  if (usedCoupon) {
    profile.consumables = profile.consumables || {};
    profile.consumables.expansion_coupon = Math.max(0, Number(profile.consumables.expansion_coupon || 0) - 1);
    if (profile.consumables.expansion_coupon <= 0) delete profile.consumables.expansion_coupon;
  } else {
    const cost = chunk.cost || {};
    const needCoins = Math.max(0, Math.floor(Number(cost.coins) || 0));
    profile.coins = Math.max(0, Number(profile.coins || 0) - needCoins);
    profile.inventory = profile.inventory || {};
    for (const mat of ['wood', 'stone', 'grass']) {
      const need = Math.max(0, Math.floor(Number(cost[mat]) || 0));
      if (need <= 0) continue;
      profile.inventory[mat] = Math.max(0, Number(profile.inventory[mat] || 0) - need);
      if (profile.inventory[mat] <= 0) delete profile.inventory[mat];
    }
  }
  profile.unlockedChunksByZone = profile.unlockedChunksByZone || getDefaultUnlockedChunksByZone();
  const list = Array.isArray(profile.unlockedChunksByZone[zoneId]) ? profile.unlockedChunksByZone[zoneId] : [];
  if (!list.includes(chunkId)) list.push(chunkId);
  profile.unlockedChunksByZone[zoneId] = list;
  const xpGain = 45;
  profile.xp = Math.max(0, Math.floor(Number(profile.xp || 0)) + xpGain);
  return { ok: true, zoneId, chunkId, usedCoupon, xpGain, chunk };
}
