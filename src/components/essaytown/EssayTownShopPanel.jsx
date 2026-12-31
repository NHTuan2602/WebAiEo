import { useState } from 'react';
import { BookOpen, Coins, Hammer, Sparkles, Sprout, Truck } from 'lucide-react';
import {
  ESSAY_TOWN_BUILDINGS,
  ESSAY_TOWN_DECORATIONS,
  ESSAY_TOWN_DEFAULT_PLOTS,
  ESSAY_TOWN_LIVESTOCK,
  ESSAY_TOWN_PLOT_ITEM,
  ESSAY_TOWN_PRODUCTS,
  ESSAY_TOWN_RESIDENTS,
  ESSAY_TOWN_SEEDS,
  formatBuildDuration
} from '../../constants/essayTownData';
import { ESSAY_TOWN_SPRITES } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v2 ILLUSTRATED SHOP PANEL
// 4 clean non-overlapping tabs on warm cream surfaces (NO dark card overrides):
// - market: Bán Nông Sản
// - seeds: Hạt Giống (ONLY seeds)
// - build: Xây Dựng & Công Trình (Plots, Pastures, Factories & Residents status)
// - deco: Trang Trí (7 watercolor decorations with thumbnails & instant Đặt ngay)
// Zero em-dash policy in UI strings.
// ==========================================

const SEED_THUMB = {
  tomato: ESSAY_TOWN_SPRITES.plot_soil_tomato,
  wheat: ESSAY_TOWN_SPRITES.plot_soil_wheat,
  potato: ESSAY_TOWN_SPRITES.plot_potato_ready,
  sugarcane: ESSAY_TOWN_SPRITES.plot_soil_growing,
  cotton: ESSAY_TOWN_SPRITES.plot_soil_empty
};

const PASTURE_THUMB = {
  chicken: ESSAY_TOWN_SPRITES.pasture_chicken,
  cow: ESSAY_TOWN_SPRITES.pasture_cow,
  sheep: ESSAY_TOWN_SPRITES.pasture_sheep
};

const BUILDING_THUMB = {
  juice_factory: ESSAY_TOWN_SPRITES.factory_juice,
  can_factory: ESSAY_TOWN_SPRITES.factory_can,
  bakery_factory: ESSAY_TOWN_SPRITES.factory_bakery,
  dairy_factory: ESSAY_TOWN_SPRITES.factory_dairy,
  fries_factory: ESSAY_TOWN_SPRITES.factory_fries,
  candy_factory: ESSAY_TOWN_SPRITES.factory_candy,
  tailor_factory: ESSAY_TOWN_SPRITES.factory_tailor,
  zone2_tea_house: ESSAY_TOWN_SPRITES.zone2_tea_house,
  zone2_jam_house: ESSAY_TOWN_SPRITES.zone2_jam_house,
  zone3_cargo_ship: ESSAY_TOWN_SPRITES.zone3_cargo_ship,
  zone3_harbor_market: ESSAY_TOWN_SPRITES.zone3_harbor_market
};

const RESIDENT_THUMB = {
  res_milo: ESSAY_TOWN_SPRITES.resident_milo,
  res_pip: ESSAY_TOWN_SPRITES.resident_pip,
  res_bina: ESSAY_TOWN_SPRITES.resident_bina,
  res_barnaby: ESSAY_TOWN_SPRITES.resident_barnaby,
  res_flora: ESSAY_TOWN_SPRITES.resident_flora
};

const PROD_ICON_BADGE = {
  sushi_platter: { emoji: '🍣', bg: '#ffe4e6' },
  export_crate: { emoji: '📦', bg: '#e0f2fe' }
};

const FISH_THUMB = {
  fish_mackerel: ESSAY_TOWN_SPRITES.fish_mackerel,
  fish_salmon: ESSAY_TOWN_SPRITES.fish_salmon,
  fish_tuna: ESSAY_TOWN_SPRITES.fish_tuna,
  fish_lobster: ESSAY_TOWN_SPRITES.fish_lobster
};

function SpriteThumb({ src, alt, badge = null, size = 54 }) {
  return (
    <div
      className="shrink-0 rounded-xl border border-[#4e342e]/20 flex items-center justify-center overflow-hidden p-1"
      style={{ width: size, height: size, backgroundColor: badge?.bg || '#fef6e4' }}
    >
      {badge ? (
        <span style={{ fontSize: Math.round(size * 0.54), lineHeight: 1 }} aria-label={alt}>{badge.emoji}</span>
      ) : src ? (
        <img src={src} alt={alt} className="w-full h-full object-contain" loading="lazy" />
      ) : (
        <Sparkles className="w-5 h-5 text-[#a47148]" />
      )}
    </div>
  );
}

export default function EssayTownShopPanel({
  busy = false,
  initialTab = 'market',
  onBuyItem = null,
  onOpenBag = null,
  onOpenEssay = null,
  onPlaceFromShop = null,
  onSellProduct = null,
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

  const tabs = [
    { id: 'market', label: 'Bán Nông Sản', icon: Truck },
    { id: 'seeds', label: 'Hạt Giống', icon: Sprout },
    { id: 'build', label: 'Xây Dựng & Công Trình', icon: Hammer },
    { id: 'deco', label: 'Trang Trí', icon: Sparkles }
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
              <Hammer className="w-3 h-3" /> Túi Xây ({totalBagCount})
            </button>
          )}
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 border border-amber-400 font-extrabold text-amber-900 tabular-nums">
            <Coins className="w-3.5 h-3.5" /> {coins} Xu
          </span>
        </div>
      </div>

      {/* TAB 1: SELL */}
      {tab === 'market' && (
        <div className="space-y-2.5">
          {tutLockMarket && (
            <div className="p-2.5 rounded-xl bg-[#fef08a] border-2 border-[#ca8a04] text-[#4e342e] font-extrabold">
              Hướng dẫn: Bấm bán đúng 1 Cà chua tươi (+6 Xu) đang phát sáng bên dưới (giữ lại 2 quả để làm Nước ép)!
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {Object.values(ESSAY_TOWN_PRODUCTS).map(prod => {
              const qty = Number(inventory[prod.id] || 0);
              const badge = PROD_ICON_BADGE[prod.id] || null;
              const thumb = FISH_THUMB[prod.id] || (prod.factoryId ? BUILDING_THUMB[prod.factoryId] : (SEED_THUMB[prod.id] || (prod.id === 'egg' ? PASTURE_THUMB.chicken : prod.id === 'milk' ? PASTURE_THUMB.cow : prod.id === 'wool' ? PASTURE_THUMB.sheep : null)));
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
                    <SpriteThumb src={thumb} badge={badge} alt={prod.label} size={46} />
                    <div className="min-w-0">
                      <p className="font-extrabold truncate">
                        {prod.label} {isTutSellTarget && <span className="text-[10px] text-[#92400e]">· Chọn!</span>}
                      </p>
                      <p className="text-[#6d4c41]">Kho: <strong>{qty}</strong> · {prod.sellPrice} Xu/món</p>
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
                    {keepReserve ? 'Giữ 2 quả' : `Bán (+${prod.sellPrice})`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: SEEDS ONLY */}
      {tab === 'seeds' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {Object.values(ESSAY_TOWN_SEEDS).map(s => (
              <div key={s.id} className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#4e342e]/20">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SpriteThumb src={SEED_THUMB[s.id]} alt={s.label} size={52} />
                  <div className="min-w-0">
                    <p className="font-extrabold">{s.label}</p>
                    <p className="text-[#6d4c41]">
                      Đang có: <strong>{Number(seeds[s.id] || 0)}</strong> · Lớn: {s.growSeconds || 30}s
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy || coins < s.cost}
                  onClick={() => onBuyItem?.('seed', s.id, 1)}
                  className="px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-40 text-white font-extrabold border border-[#14532d] shrink-0"
                >
                  Mua ({s.cost} Xu)
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: BUILD & FACILITIES (PLOTS, PASTURES, FACTORIES & RESIDENTS) */}
      {tab === 'build' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <h4 className="font-extrabold text-sm">Đất Trồng &amp; Chuồng Vật Nuôi</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Extra Plot */}
              <div className={`p-2.5 rounded-xl border-2 flex items-center justify-between gap-2.5 ${tutLockBuild ? 'bg-stone-100 border-stone-300 opacity-40' : 'bg-[#fef9c3] border-[#ca8a04]'}`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <SpriteThumb src={ESSAY_TOWN_SPRITES.plot_soil_empty} alt={ESSAY_TOWN_PLOT_ITEM.label} size={54} />
                  <div className="min-w-0">
                    <p className="font-extrabold">{ESSAY_TOWN_PLOT_ITEM.label} ({totalPlotsCount}/{maxPlotsAllowed})</p>
                    <p className="text-[#6d4c41]">Thời gian xây: <strong>{formatBuildDuration(isTutorialFast ? 2 : ESSAY_TOWN_PLOT_ITEM.buildSeconds)}</strong></p>
                    {Number(buildBag.plot_extra || 0) > 0 && (
                      <p className="text-[11px] font-extrabold text-[#166534] mt-0.5">Trong Túi Xây: {buildBag.plot_extra}</p>
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={busy || tutLockBuild || totalPlotsCount >= maxPlotsAllowed || coins < ESSAY_TOWN_PLOT_ITEM.cost}
                    onClick={() => onBuyItem?.('plot', ESSAY_TOWN_PLOT_ITEM.id, 1)}
                    className="px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-40 text-white font-extrabold border border-[#14532d]"
                  >
                    {totalPlotsCount >= maxPlotsAllowed ? 'Đã tối đa' : `Mua (${ESSAY_TOWN_PLOT_ITEM.cost} Xu)`}
                  </button>
                  {Number(buildBag.plot_extra || 0) > 0 && onPlaceFromShop && (
                    <button
                      type="button"
                      disabled={tutLockBuild}
                      onClick={() => onPlaceFromShop(ESSAY_TOWN_PLOT_ITEM.id)}
                      className="px-3 py-1 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-40 text-white font-extrabold text-[11px]"
                    >
                      Đặt ngay
                    </button>
                  )}
                </div>
              </div>

              {/* Pastures */}
              {Object.values(ESSAY_TOWN_LIVESTOCK).map(a => {
                const count = Number(livestock[a.id] || 0);
                const maxed = count >= a.maxCount;
                return (
                  <div key={a.id} className={`p-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#4e342e]/20 flex items-center justify-between gap-2.5 ${tutLockBuild ? 'opacity-40' : ''}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SpriteThumb src={PASTURE_THUMB[a.id]} alt={a.label} size={54} />
                      <div className="min-w-0">
                        <p className="font-extrabold">{a.label} ({count}/{a.maxCount})</p>
                        <p className="text-[#6d4c41]">Thu hoạch: {ESSAY_TOWN_PRODUCTS[a.productId]?.label || a.productId}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy || tutLockBuild || maxed || coins < a.cost}
                      onClick={() => onBuyItem?.('livestock', a.id, 1)}
                      className="px-3 py-1.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] disabled:opacity-40 text-white font-extrabold shrink-0"
                    >
                      {maxed ? 'Đã đầy' : `Mua (${a.cost} Xu)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-extrabold text-sm">Nhà Máy (nâng cấp Lv.1-&gt;3 bằng Bài Luận)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ESSAY_TOWN_BUILDINGS.map(b => {
                const built = unlockedFactories.has(b.id);
                const inBag = Number(buildBag[b.id] || 0) > 0;
                const zoneOpen = (profile?.unlockedZones || ['zone_1']).includes(b.zoneId);
                const curLv = Number(profile?.factoryLevels?.[b.id] || 1);
                const cost = Number(b.shopCost || 50);
                const inLabel = ESSAY_TOWN_PRODUCTS[b.inputProductId]?.label || b.inputProductId;
                const buildSec = isTutorialFast ? 2 : (b.buildSeconds || 45);
                const isTutFacTarget = tutLockBuild && b.id === 'juice_factory';
                const isTutFacBlocked = tutLockBuild && b.id !== 'juice_factory';
                return (
                  <div
                    key={b.id}
                    className={`p-2.5 rounded-xl border-2 flex items-center justify-between gap-2.5 transition-all ${
                      isTutFacTarget
                        ? 'bg-[#fef9c3] border-[#ca8a04] ring-4 ring-[#fde047] shadow-md'
                        : isTutFacBlocked
                          ? 'bg-[#fffdf7] border-[#4e342e]/15 opacity-40'
                          : 'bg-[#fffdf7] border-[#4e342e]/20'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SpriteThumb src={BUILDING_THUMB[b.id]} alt={b.label} size={52} />
                      <div className="min-w-0">
                        <p className="font-extrabold truncate">
                          {b.label} {isTutFacTarget && <span className="text-[10px] text-[#92400e]">· Mua ngay!</span>}
                        </p>
                        <p className="text-[#6d4c41]">
                          {built
                            ? `Đã xây · Lv.${curLv}/3`
                            : `Cần ${b.inputQty || 1}x ${inLabel} · Thời gian xây: ${formatBuildDuration(buildSec)}`}
                        </p>
                      </div>
                    </div>
                    {built ? (
                      <button
                        type="button"
                        disabled={isTutFacBlocked}
                        onClick={() => onOpenEssay?.(b.essayId)}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 disabled:opacity-40 border border-emerald-500 text-emerald-900 font-extrabold shrink-0"
                      >
                        Lv.{curLv}/3
                      </button>
                    ) : inBag ? (
                      <button
                        type="button"
                        disabled={isTutFacBlocked}
                        onClick={() => onPlaceFromShop?.(b.id)}
                        className="px-3 py-1.5 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-40 text-white font-extrabold shrink-0"
                      >
                        Đặt ngay
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || isTutFacBlocked || !zoneOpen || coins < cost}
                        onClick={() => onBuyItem?.('factory', b.id, 1)}
                        className={`px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-40 text-white font-extrabold border border-[#14532d] shrink-0 ${
                          isTutFacTarget ? 'ring-2 ring-[#fde047] animate-pulse' : ''
                        }`}
                      >
                        {!zoneOpen ? 'Khóa vùng' : `Mua (${cost} Xu)`}
                      </button>
                    )}
                  </div>
                );
              })}
              {ESSAY_TOWN_RESIDENTS.map(r => {
                const joined = unlockedResidents.has(r.id);
                return (
                  <div key={r.id} className={`p-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#4e342e]/20 flex items-center justify-between gap-2.5 ${tutLockBuild ? 'opacity-40' : ''}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SpriteThumb src={RESIDENT_THUMB[r.id]} alt={r.name} size={52} />
                      <div className="min-w-0">
                        <p className="font-extrabold truncate">{r.name} · {r.role}</p>
                        <p className="text-[#6d4c41]">{joined ? 'Đã gia nhập thị trấn' : `Hoàn thành Bài ${r.level} để mời`}</p>
                      </div>
                    </div>
                    {joined ? (
                      <span className="px-2.5 py-1 rounded-xl bg-emerald-100 border border-emerald-400 text-emerald-800 font-extrabold shrink-0">Đã có</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenEssay?.(r.essayId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fde047] hover:bg-yellow-300 border border-[#4e342e] text-[#4e342e] font-extrabold shrink-0"
                      >
                        <BookOpen className="w-3 h-3" /> Mở bài
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DECORATIONS */}
      {tab === 'deco' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {ESSAY_TOWN_DECORATIONS.map(d => {
              const cap = Number(d.maxCount || 5);
              const placedCount = placedItems.filter(it => it.itemId === d.id).length;
              const inBag = Number(buildBag[d.id] || 0);
              const totalCount = placedCount + inBag;
              const maxed = totalCount >= cap;
              const buildSec = isTutorialFast ? 2 : (d.buildSeconds || 5);
              return (
                <div key={d.id} className="p-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#4e342e]/20 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <SpriteThumb src={ESSAY_TOWN_SPRITES[d.id]} alt={d.label} size={56} />
                    <div className="min-w-0">
                      <p className="font-extrabold">{d.label} ({totalCount}/{cap})</p>
                      <p className="text-[#6d4c41]">{d.desc}</p>
                      <p className="text-[11px] font-bold text-[#92400e]">Thời gian xây: {formatBuildDuration(buildSec)}</p>
                      {inBag > 0 && (
                        <p className="text-[11px] font-extrabold text-[#0369a1] mt-0.5">Trong Túi Xây: {inBag}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={busy || maxed || coins < d.cost}
                      onClick={() => onBuyItem?.('decoration', d.id, 1)}
                      className="px-3 py-1.5 rounded-xl bg-[#9333ea] hover:bg-[#7e22ce] disabled:opacity-40 text-white font-extrabold"
                    >
                      {maxed ? 'Tối đa' : `Mua (${d.cost} Xu)`}
                    </button>
                    {inBag > 0 && onPlaceFromShop && (
                      <button
                        type="button"
                        onClick={() => onPlaceFromShop(d.id)}
                        className="px-3 py-1 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white font-extrabold text-[11px]"
                      >
                        Đặt ngay
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
