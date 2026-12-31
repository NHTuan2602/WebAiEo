import { useState } from 'react';
import { BookOpen, Coffee, Coins, Hammer, Sparkles, Sprout, Truck, Zap } from 'lucide-react';
import {
  ESSAY_TOWN_BUILDINGS,
  ESSAY_TOWN_DECORATIONS,
  ESSAY_TOWN_DEFAULT_PLOTS,
  ESSAY_TOWN_ENERGY_ITEMS,
  ESSAY_TOWN_LIVESTOCK,
  ESSAY_TOWN_PLOT_ITEM,
  ESSAY_TOWN_PRODUCTS,
  ESSAY_TOWN_RESIDENTS,
  ESSAY_TOWN_RESOURCES,
  ESSAY_TOWN_SEEDS,
  formatBuildDuration,
  formatGrowDuration
} from '../../constants/essayTownData';
import EssayTownItemIcon from './EssayTownItemIcon';
import { ESSAY_TOWN_SPRITES } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v3 ILLUSTRATED SHOP PANEL (100% ENGLISH UI)
// Tabs: Seeds | Cafe & Energy | Build & Factories | Sell | Decor
// Zero em-dash policy in UI strings.
// ==========================================

const PASTURE_THUMB = {
  chicken: ESSAY_TOWN_SPRITES.pasture_chicken,
  cow: ESSAY_TOWN_SPRITES.pasture_cow,
  sheep: ESSAY_TOWN_SPRITES.pasture_sheep,
  pig: ESSAY_TOWN_SPRITES.pasture_pig,
  bee: ESSAY_TOWN_SPRITES.pasture_bee
};

const BUILDING_THUMB = {
  juice_factory: ESSAY_TOWN_SPRITES.factory_juice,
  can_factory: ESSAY_TOWN_SPRITES.factory_can,
  bakery_factory: ESSAY_TOWN_SPRITES.factory_bakery,
  dairy_factory: ESSAY_TOWN_SPRITES.factory_dairy,
  fries_factory: ESSAY_TOWN_SPRITES.factory_fries,
  candy_factory: ESSAY_TOWN_SPRITES.factory_candy,
  tailor_factory: ESSAY_TOWN_SPRITES.factory_tailor,
  wind_mill_factory: ESSAY_TOWN_SPRITES.factory_windmill_mill,
  roastery_factory: ESSAY_TOWN_SPRITES.factory_roastery,
  grand_station_factory: ESSAY_TOWN_SPRITES.factory_station,
  zone2_tea_house: ESSAY_TOWN_SPRITES.zone2_tea_house,
  zone2_jam_house: ESSAY_TOWN_SPRITES.zone2_jam_house,
  zone3_cargo_ship: ESSAY_TOWN_SPRITES.zone3_cargo_ship,
  zone3_harbor_market: ESSAY_TOWN_SPRITES.zone3_harbor_market,
  zone4_mochi_house: ESSAY_TOWN_SPRITES.zone2_tea_house,
  zone4_onsen_spa: ESSAY_TOWN_SPRITES.zone2_jam_house
};

const RESIDENT_THUMB = {
  res_milo: ESSAY_TOWN_SPRITES.resident_milo,
  res_pip: ESSAY_TOWN_SPRITES.resident_pip,
  res_bina: ESSAY_TOWN_SPRITES.resident_bina,
  res_barnaby: ESSAY_TOWN_SPRITES.resident_barnaby,
  res_flora: ESSAY_TOWN_SPRITES.resident_flora
};

function SpriteThumb({ src, alt, size = 52 }) {
  return (
    <div
      className="shrink-0 rounded-xl border border-[#4e342e]/20 flex items-center justify-center overflow-hidden p-1 bg-[#fef6e4]"
      style={{ width: size, height: size }}
    >
      {src ? (
        <img src={src} alt={alt} className="w-full h-full object-contain" loading="lazy" />
      ) : (
        <Sparkles className="w-5 h-5 text-[#a47148]" />
      )}
    </div>
  );
}

export default function EssayTownShopPanel({
  busy = false,
  essays = [],
  initialTab = 'market',
  onBuildFactoryWithMaterials = null,
  onBuyItem = null,
  onOpenBag = null,
  onOpenEssay = null,
  onPlaceFromShop = null,
  onSellProduct = null,
  onUseEnergyItem = null,
  profile = null,
  tutorialStepId = null
}) {
  const safeInit = initialTab === 'decor' ? 'deco' : (initialTab || 'market');
  const [userTab, setUserTab] = useState(safeInit);
  const tutLockMarket = tutorialStepId === 'tut_sell';
  const tutLockBuild = tutorialStepId === 'tut_buy_factory';
  const tab = tutLockMarket ? 'market' : tutLockBuild ? 'build' : userTab;

  const coins = Number(profile?.coins || 0);
  const inventory = profile?.inventory || {};
  const consumables = profile?.consumables || {};
  const seeds = profile?.seeds || {};
  const livestock = profile?.livestock || {};
  const buildBag = profile?.buildBag || {};
  const placedItems = profile?.placedItems || [];
  const plots = profile?.plots || ESSAY_TOWN_DEFAULT_PLOTS;
  const unlockedFactories = new Set(profile?.unlockedFactories || []);
  const unlockedResidents = new Set(profile?.unlockedResidents || []);
  const isTutorialFast = !profile?.tutorialDone;
  const totalBagCount = Object.values(buildBag).reduce((sum, n) => sum + (Number(n) || 0), 0);
  const maxPlotsAllowed = ESSAY_TOWN_DEFAULT_PLOTS.length + ESSAY_TOWN_PLOT_ITEM.maxExtraPlots;
  const totalPlotsCount = plots.length + Number(buildBag.plot_extra || 0);

  const essayById = new Map((essays || []).map(e => [e.id, e]));

  const tabs = [
    { id: 'seeds', label: 'Seeds', icon: Sprout },
    { id: 'energy', label: 'Cafe & Energy', icon: Coffee },
    { id: 'build', label: 'Build & Factories', icon: Hammer },
    { id: 'market', label: 'Sell', icon: Truck },
    { id: 'deco', label: 'Decor', icon: Sparkles }
  ];

  return (
    <div className="space-y-4 text-xs text-[#4e342e]">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-[#4e342e]/15">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map(t => {
            const Icon = t.icon;
            const tabLocked = (tutLockMarket && t.id !== 'market') || (tutLockBuild && t.id !== 'build');
            return (
              <button
                key={t.id}
                type="button"
                disabled={tabLocked}
                onClick={() => !tabLocked && setUserTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-extrabold border-2 transition-colors ${
                  tab === t.id
                    ? 'bg-[#fde047] border-[#4e342e] text-[#4e342e]'
                    : tabLocked
                      ? 'bg-stone-100 border-stone-300 text-stone-400 opacity-45 cursor-not-allowed'
                      : 'bg-white border-[#4e342e]/25 text-[#6d4c41] hover:bg-[#fef6e4]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5">
          {onOpenBag && (
            <button
              type="button"
              onClick={onOpenBag}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#e0f2fe] hover:bg-sky-200 border border-[#0369a1] font-extrabold text-[#0c4a6e] tabular-nums"
            >
              <Hammer className="w-3 h-3" /> Build Bag ({totalBagCount})
            </button>
          )}
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 border border-amber-400 font-extrabold text-amber-900 tabular-nums">
            <Coins className="w-3.5 h-3.5" /> {coins} Coins
          </span>
        </div>
      </div>

      {/* TAB 1: SEEDS (Realistic Township Timers 30s -> 60m) */}
      {tab === 'seeds' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {Object.values(ESSAY_TOWN_SEEDS).map(s => (
            <div key={s.id} className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#4e342e]/20">
              <div className="flex items-center gap-2.5 min-w-0">
                <EssayTownItemIcon itemId={s.id} size={48} className="shrink-0" />
                <div className="min-w-0">
                  <p className="font-extrabold">{s.label}</p>
                  <p className="text-[#6d4c41]">
                    Owned: <strong>{Number(seeds[s.id] || 0)}</strong> · Grow: <strong>{formatGrowDuration(s.growSeconds)}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy || coins < s.cost}
                onClick={() => onBuyItem?.('seed', s.id, 1)}
                className="px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-40 text-white font-extrabold border border-[#14532d] shrink-0"
              >
                Buy ({s.cost})
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: CAFE & ENERGY SHOP */}
      {tab === 'energy' && (
        <div className="space-y-3">
          <div className="p-2.5 rounded-xl bg-[#e0f2fe] border border-[#0284c7]/40 text-[#0c4a6e] font-bold">
            Gathering costs Energy (Grass -3 · Wood -5 · Stone -7). Natural regen: <strong>+1 Energy / minute</strong> (max 50). Writing essays costs <strong>0 Energy</strong>!
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {Object.values(ESSAY_TOWN_ENERGY_ITEMS).map(item => {
              const owned = Number(consumables[item.id] || 0);
              return (
                <div key={item.id} className="p-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#4e342e]/20 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <EssayTownItemIcon itemId={item.id} size={50} className="shrink-0" />
                    <div className="min-w-0">
                      <p className="font-extrabold">{item.label}</p>
                      <p className="text-[11px] text-[#6d4c41]">{item.desc}</p>
                      <p className="text-[11px] font-bold text-[#0369a1]">In Barn: {owned}</p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={busy || coins < item.cost}
                      onClick={() => onBuyItem?.('consumable', item.id, 1)}
                      className="px-3 py-1.5 rounded-xl bg-[#f59e0b] hover:bg-amber-600 disabled:opacity-40 text-white font-extrabold border border-[#92400e]"
                    >
                      Buy ({item.cost})
                    </button>
                    {item.type === 'energy' && (
                      <button
                        type="button"
                        disabled={busy || (owned < 1 && coins < item.cost)}
                        onClick={() => onUseEnergyItem?.(item.id, true)}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-xl bg-[#0ea5e9] hover:bg-[#0284c7] disabled:opacity-40 text-white font-extrabold text-[11px]"
                      >
                        <Zap className="w-3 h-3" /> {owned > 0 ? 'Use Now' : 'Buy & Use'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: SELL */}
      {tab === 'market' && (
        <div className="space-y-2.5">
          {tutLockMarket && (
            <div className="p-2.5 rounded-xl bg-[#fef08a] border-2 border-[#ca8a04] text-[#4e342e] font-extrabold">
              Tutorial: Sell 1 Fresh Tomato (+14 Coins) highlighted below. Keep 2 tomatoes for the Juice Mill!
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {Object.values(ESSAY_TOWN_PRODUCTS).map(prod => {
              const qty = Number(inventory[prod.id] || 0);
              const isTutSellTarget = tutLockMarket && prod.id === 'tomato';
              const isTutBlocked = tutLockMarket && prod.id !== 'tomato';
              const keepReserve = tutLockMarket && prod.id === 'tomato' && qty <= 2;
              return (
                <div
                  key={prod.id}
                  className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border-2 transition-all ${
                    isTutSellTarget
                      ? 'bg-[#fef9c3] border-[#ca8a04] ring-4 ring-[#fde047] shadow-md'
                      : isTutBlocked
                        ? 'bg-[#fffdf7] border-[#4e342e]/15 opacity-40'
                        : 'bg-[#fffdf7] border-[#4e342e]/20'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <EssayTownItemIcon itemId={prod.id} size={46} className="shrink-0" />
                    <div className="min-w-0">
                      <p className="font-extrabold truncate">{prod.label}</p>
                      <p className="text-[#6d4c41]">Barn: <strong>{qty}</strong> · {prod.sellPrice} Coins ea</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || qty < 1 || isTutBlocked || keepReserve}
                    onClick={() => onSellProduct?.(prod.id, 1)}
                    className={`px-3 py-1.5 rounded-xl text-white font-extrabold border shrink-0 ${
                      isTutSellTarget
                        ? 'bg-[#f59e0b] hover:bg-amber-600 border-[#92400e] animate-pulse'
                        : 'bg-amber-500 hover:bg-amber-600 disabled:opacity-40 border-amber-700'
                    }`}
                  >
                    {keepReserve ? 'Keep 2' : `Sell (+${prod.sellPrice})`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: BUILD & FACTORIES */}
      {tab === 'build' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <h4 className="font-extrabold text-sm">Farm Plots &amp; Pastures</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className={`p-2.5 rounded-xl border-2 flex items-center justify-between gap-2.5 ${tutLockBuild ? 'bg-stone-100 border-stone-300 opacity-40' : 'bg-[#fef9c3] border-[#ca8a04]'}`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <SpriteThumb src={ESSAY_TOWN_SPRITES.plot_soil_empty} alt={ESSAY_TOWN_PLOT_ITEM.label} size={52} />
                  <div className="min-w-0">
                    <p className="font-extrabold">{ESSAY_TOWN_PLOT_ITEM.label} ({totalPlotsCount}/{maxPlotsAllowed})</p>
                    <p className="text-[#6d4c41]">Build time: <strong>{formatBuildDuration(isTutorialFast ? 2 : ESSAY_TOWN_PLOT_ITEM.buildSeconds)}</strong></p>
                  </div>
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={busy || tutLockBuild || totalPlotsCount >= maxPlotsAllowed || coins < ESSAY_TOWN_PLOT_ITEM.cost}
                    onClick={() => onBuyItem?.('plot', ESSAY_TOWN_PLOT_ITEM.id, 1)}
                    className="px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-40 text-white font-extrabold border border-[#14532d]"
                  >
                    {totalPlotsCount >= maxPlotsAllowed ? 'Max' : `Buy (${ESSAY_TOWN_PLOT_ITEM.cost})`}
                  </button>
                  {Number(buildBag.plot_extra || 0) > 0 && onPlaceFromShop && (
                    <button
                      type="button"
                      disabled={tutLockBuild}
                      onClick={() => onPlaceFromShop(ESSAY_TOWN_PLOT_ITEM.id)}
                      className="px-3 py-1 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-40 text-white font-extrabold text-[11px]"
                    >
                      Place Now
                    </button>
                  )}
                </div>
              </div>

              {Object.values(ESSAY_TOWN_LIVESTOCK).map(a => {
                const count = Number(livestock[a.id] || 0);
                const maxed = count >= a.maxCount;
                return (
                  <div key={a.id} className={`p-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#4e342e]/20 flex items-center justify-between gap-2.5 ${tutLockBuild ? 'opacity-40' : ''}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SpriteThumb src={PASTURE_THUMB[a.id]} alt={a.label} size={52} />
                      <div className="min-w-0">
                        <p className="font-extrabold">{a.label} ({count}/{a.maxCount})</p>
                        <p className="text-[#6d4c41]">
                          Feed: {ESSAY_TOWN_PRODUCTS[a.feedCrop]?.label || 'Wheat'} · {formatBuildDuration(a.produceSeconds || 45)} -&gt; {ESSAY_TOWN_PRODUCTS[a.productId]?.label || a.productId}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy || tutLockBuild || maxed || coins < a.cost}
                      onClick={() => onBuyItem?.('livestock', a.id, 1)}
                      className="px-3 py-1.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] disabled:opacity-40 text-white font-extrabold shrink-0"
                    >
                      {maxed ? 'Full' : `Buy (${a.cost})`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-extrabold text-sm">Factories (1 Factory = 1 Essay + Materials, OR Buy with Coins)</h4>
            {tutLockBuild && (
              <div className="p-2.5 rounded-xl bg-[#fef08a] border-2 border-[#ca8a04] text-[#4e342e] font-extrabold">
                Tutorial: Buy the glowing Tomato Juice Mill (25 Coins) below!
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ESSAY_TOWN_BUILDINGS.map(b => {
                const isBuilt = unlockedFactories.has(b.id);
                const inBag = Number(buildBag[b.id] || 0) > 0;
                const zoneUnlocked = (profile?.unlockedZones || ['zone_1']).includes(b.zoneId);
                const cost = Number(b.shopCost || 50);
                const isTutTarget = tutLockBuild && b.id === 'juice_factory';
                const isTutBlocked = tutLockBuild && b.id !== 'juice_factory';
                const linkedEssay = essayById.get(b.essayId);
                const essayDone = Boolean(linkedEssay?.progress?.allDone || linkedEssay?.delivered);
                const mats = b.buildMaterials || { wood: 0, stone: 0, grass: 0 };
                const hasMats = Object.entries(mats).every(([k, need]) => Number(inventory[k] || 0) >= Number(need || 0));
                const canBuildFree = !isBuilt && !inBag && essayDone && hasMats && zoneUnlocked;

                return (
                  <div
                    key={b.id}
                    className={`p-2.5 rounded-xl border-2 flex items-start justify-between gap-2.5 transition-all ${
                      isTutTarget
                        ? 'bg-[#fef9c3] border-[#ca8a04] ring-4 ring-[#fde047] shadow-md'
                        : isTutBlocked
                          ? 'bg-stone-50 border-stone-200 opacity-35'
                          : isBuilt
                            ? 'bg-[#f0fdf4] border-[#16a34a]/40'
                            : 'bg-[#fffdf7] border-[#4e342e]/20'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <SpriteThumb src={BUILDING_THUMB[b.id]} alt={b.label} size={54} />
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-extrabold leading-tight">{b.label}</p>
                        <p className="text-[11px] text-[#6d4c41]">
                          {b.inputQty}x {ESSAY_TOWN_PRODUCTS[b.inputProductId]?.label} -&gt; {ESSAY_TOWN_PRODUCTS[b.productId]?.label}
                        </p>
                        <div className="flex flex-wrap gap-1 pt-0.5 text-[10px] font-bold">
                          {Object.entries(mats).filter(([, n]) => n > 0).map(([matId, need]) => {
                            const have = Number(inventory[matId] || 0);
                            return (
                              <span
                                key={matId}
                                className={`px-1.5 py-0.5 rounded-md border ${have >= need ? 'bg-[#dcfce7] border-[#16a34a]/40 text-[#166534]' : 'bg-white border-[#4e342e]/20 text-[#6d4c41]'}`}
                              >
                                {have}/{need} {ESSAY_TOWN_RESOURCES[matId]?.label.split(' ')[1] || matId}
                              </span>
                            );
                          })}
                        </div>
                        {linkedEssay && !isBuilt && (
                          <p className={`text-[10px] font-extrabold ${essayDone ? 'text-[#166534]' : 'text-[#92400e]'}`}>
                            Essay: {essayDone ? 'Done!' : `${linkedEssay.progress?.scoredCount || 0}/${linkedEssay.progress?.total || 8}`}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 shrink-0 items-end">
                      {isBuilt ? (
                        <button
                          type="button"
                          onClick={() => onOpenEssay?.(b.essayId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#16a34a] text-white font-extrabold text-[11px]"
                        >
                          <BookOpen className="w-3 h-3" /> Upgrade
                        </button>
                      ) : inBag ? (
                        <button
                          type="button"
                          onClick={() => onPlaceFromShop?.(b.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white font-extrabold text-[11px]"
                        >
                          Place
                        </button>
                      ) : !zoneUnlocked ? (
                        <span className="px-2.5 py-1.5 rounded-xl bg-stone-200 text-stone-500 font-extrabold text-[11px]">Locked Land</span>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busy || isTutBlocked || coins < cost}
                            onClick={() => onBuyItem?.('factory', b.id, 1)}
                            className={`px-3 py-1.5 rounded-xl text-white font-extrabold text-[11px] ${
                              isTutTarget ? 'bg-[#16a34a] border-2 border-[#14532d] animate-pulse' : 'bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-40'
                            }`}
                          >
                            Buy ({cost})
                          </button>
                          {onBuildFactoryWithMaterials && !isTutTarget && (
                            <button
                              type="button"
                              disabled={busy || !canBuildFree}
                              onClick={() => onBuildFactoryWithMaterials(b.id)}
                              className="px-2.5 py-1 rounded-xl bg-[#0369A1] hover:bg-[#075985] disabled:opacity-35 text-white font-extrabold text-[10px]"
                            >
                              Build (Mats)
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-extrabold text-sm">Villager Cottages (Town 1 Residents)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ESSAY_TOWN_RESIDENTS.map(r => {
                const joined = unlockedResidents.has(r.id);
                return (
                  <div key={r.id} className="p-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#4e342e]/20 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SpriteThumb src={RESIDENT_THUMB[r.id]} alt={r.name} size={48} />
                      <div className="min-w-0">
                        <p className="font-extrabold">{r.name} · {r.role}</p>
                        <p className="text-[11px] text-[#6d4c41] truncate">{r.desc}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenEssay?.(r.essayId)}
                      className={`px-2.5 py-1 rounded-xl font-extrabold text-[11px] shrink-0 ${
                        joined ? 'bg-[#dcfce7] text-[#166534] border border-[#16a34a]/40' : 'bg-[#fef3c7] text-[#92400e] border border-[#d97706]/40'
                      }`}
                    >
                      {joined ? 'Joined' : `Essay #${r.level}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: DECORATIONS */}
      {tab === 'deco' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {ESSAY_TOWN_DECORATIONS.map(d => {
            const placedCount = placedItems.filter(it => it.itemId === d.id).length;
            const bagCount = Number(buildBag[d.id] || 0);
            const totalOwned = placedCount + bagCount;
            const maxAllowed = d.maxCount || 5;
            return (
              <div key={d.id} className="p-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#4e342e]/20 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SpriteThumb src={ESSAY_TOWN_SPRITES[d.id]} alt={d.label} size={52} />
                  <div className="min-w-0">
                    <p className="font-extrabold">{d.label} ({totalOwned}/{maxAllowed})</p>
                    <p className="text-[11px] text-[#6d4c41] truncate">{d.desc}</p>
                  </div>
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={busy || totalOwned >= maxAllowed || coins < d.cost}
                    onClick={() => onBuyItem?.('decor', d.id, 1)}
                    className="px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-40 text-white font-extrabold"
                  >
                    {totalOwned >= maxAllowed ? 'Max' : `Buy (${d.cost})`}
                  </button>
                  {bagCount > 0 && onPlaceFromShop && (
                    <button
                      type="button"
                      onClick={() => onPlaceFromShop(d.id)}
                      className="px-3 py-1 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white font-extrabold text-[11px]"
                    >
                      Place ({bagCount})
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
