import {
  CloudRain,
  Coins,
  Pause,
  Play,
  Shirt,
  Sparkles,
  Sprout,
  Truck,
  Users
} from 'lucide-react';
import {
  ESSAY_TOWN_HELPERS,
  ESSAY_TOWN_PRODUCTS,
  ESSAY_TOWN_REGION_ORDER,
  ESSAY_TOWN_REGIONS_META,
  ESSAY_TOWN_SHOP_BOOSTERS
} from '../../constants/essayTownData';
import { NpcRoleIcon } from './EssayTownIsoMap';

// ==========================================
// ESSAYTOWN UNIFIED SHOP & 4 AFK NPC HELPERS PANEL
// 1. Hire & Upgrade 4 NPC Helpers (ALL start at Lv.0 - solo player until hired!)
// 2. Seed Packs (unlocked regions + next preview) & Instant Boosters
// 3. Quick Sell Produce + Wardrobe Shortcut
// Zero em-dash policy in UI strings.
// ==========================================

export default function EssayTownShopPanel({
  busy = false,
  onBuyShopItem = null,
  onHireHelper = null,
  onOpenWardrobe = null,
  onSellProduct = null,
  onToggleHelper = null,
  profile = null
}) {
  if (!profile) return null;

  const coins = Number(profile.coins || 0);
  const helpers = profile.helpers || {};
  const unlockedChains = Array.isArray(profile.unlockedChains) ? profile.unlockedChains : ['tomato_education'];

  // Show unlocked regions + at most ONE upcoming region for seeds
  const highestUnlockedIdx = ESSAY_TOWN_REGION_ORDER.reduce(
    (acc, rid, idx) => (unlockedChains.includes(rid) ? Math.max(acc, idx) : acc),
    0
  );
  const visibleSeedRegions = new Set(ESSAY_TOWN_REGION_ORDER.slice(0, Math.min(ESSAY_TOWN_REGION_ORDER.length, highestUnlockedIdx + 2)));

  const visibleShopItems = ESSAY_TOWN_SHOP_BOOSTERS.filter(item => {
    if (item.kind !== 'seed') return true;
    const req = item.requiresChain || 'tomato_education';
    return visibleSeedRegions.has(req);
  });

  const visibleProducts = Object.values(ESSAY_TOWN_PRODUCTS).filter(prod => {
    const qty = Number(profile.inventory?.[prod.id] || 0);
    return qty > 0 || unlockedChains.includes(prod.regionId);
  });

  return (
    <div className="space-y-4">
      {/* Section 1: 4 AFK NPC Helpers */}
      <div className="rounded-2xl bg-[#fff8e7] dark:bg-[#18181B] border-2 border-[#4e342e]/35 dark:border-[#27272A] p-4 sm:p-5 space-y-3.5 shadow-[0_4px_0_rgba(78,52,46,0.12)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#4e342e] dark:text-[#FAFAFA] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#15803d]" />
              Đội 4 NPC Trợ Lý Tự Động (Chăm Nông Trại Khi AFK)
            </h3>
            <p className="text-xs text-[#6d4c41] dark:text-[#A1A1AA]">
              Ban đầu chỉ có 1 mình bạn làm việc trên nông trại. Hãy thuê từng NPC bên dưới để họ xuất hiện và tự động hỗ trợ bạn kể cả khi AFK!
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fef3d6] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e]">
            <Coins className="w-3.5 h-3.5 text-[#b45309]" />
            <span>{coins.toLocaleString('vi-VN')} Xu</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {Object.values(ESSAY_TOWN_HELPERS).map(helper => {
            const state = helpers[helper.id] || { level: 0, enabled: true };
            const curLevel = Number(state.level || 0);
            const maxLevel = helper.levels.length;
            const curCfg = curLevel >= 1 ? helper.levels.find(l => l.level === curLevel) : null;
            const nextCfg = curLevel < maxLevel ? helper.levels.find(l => l.level === curLevel + 1) : null;
            const isEnabled = Boolean(state.enabled);

            return (
              <div
                key={helper.id}
                data-testid={`helper-card-${helper.id}`}
                className="rounded-xl bg-white dark:bg-[#09090B] border-2 border-[#4e342e]/25 dark:border-[#27272A] p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start gap-2.5">
                    <div className="w-14 h-14 rounded-xl bg-[#fef3d6] border-2 border-[#4e342e]/30 flex items-center justify-center shrink-0 overflow-hidden">
                      <NpcRoleIcon roleId={helper.id} size={50} />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-extrabold text-[#4e342e] dark:text-[#FAFAFA] leading-snug">
                        {helper.name}
                      </p>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                        curLevel >= maxLevel
                          ? 'bg-[#fde047] border-[#4e342e] text-[#4e342e]'
                          : curLevel >= 1
                            ? 'bg-[#dcfce7] border-[#166534]/50 text-[#166534]'
                            : 'bg-[#f1f5f9] border-[#cbd5e1] text-[#475569]'
                      }`}>
                        {curLevel === 0 ? 'Chưa thuê' : `Lv.${curLevel}/${maxLevel}`}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] font-bold text-[#15803d] dark:text-emerald-400">
                    {helper.roleLabel}
                  </p>
                  <p className="text-[11px] text-[#6d4c41] dark:text-[#A1A1AA] leading-relaxed">
                    {curCfg ? curCfg.desc : helper.levels[0].desc}
                  </p>
                  <div className="space-y-1 pt-1" data-testid={`helper-roadmap-${helper.id}`}>
                    <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#78350f] dark:text-amber-200/80">
                      Lộ trình nâng cấp (Lv.1 / Lv.2 / Lv.3)
                    </p>
                    {helper.levels.map(lvl => {
                      const unlocked = curLevel >= lvl.level;
                      const isNext = curLevel + 1 === lvl.level;
                      return (
                        <div
                          key={lvl.level}
                          className={`rounded-lg px-2 py-1 border text-[11px] leading-snug flex items-start gap-1.5 ${
                            unlocked
                              ? 'bg-[#dcfce7] border-[#166534]/50 text-[#14532d] font-bold'
                              : isNext
                                ? 'bg-[#fef3c7] border-[#d97706]/60 text-[#92400e] font-semibold'
                                : 'bg-[#f8fafc] dark:bg-[#18181B] border-[#cbd5e1]/70 dark:border-[#27272A] text-[#64748b] dark:text-[#94a3b8]'
                          }`}
                        >
                          <span className="shrink-0 font-extrabold">Lv.{lvl.level}:</span>
                          <span>{lvl.perkSummary || lvl.desc}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  {nextCfg ? (
                    <button
                      type="button"
                      data-testid={`hire-helper-${helper.id}`}
                      disabled={busy || coins < nextCfg.cost}
                      onClick={() => onHireHelper?.(helper.id)}
                      className="w-full py-2 px-3 rounded-xl bg-[#fde047] hover:bg-[#facc15] disabled:opacity-45 border-2 border-[#4e342e] text-[#4e342e] text-xs font-extrabold shadow-[0_2px_0_#4e342e]"
                    >
                      {curLevel === 0
                        ? `Thuê ngay (${nextCfg.cost} Xu)`
                        : `Nâng Lv.${nextCfg.level} (${nextCfg.cost} Xu)`}
                    </button>
                  ) : (
                    <div className="w-full py-1.5 px-3 rounded-xl bg-[#dcfce7] border border-[#166534] text-[#166534] text-xs font-extrabold text-center">
                      Đã đạt cấp tối đa
                    </div>
                  )}

                  {curLevel >= 1 && (
                    <button
                      type="button"
                      data-testid={`toggle-helper-${helper.id}`}
                      disabled={busy}
                      onClick={() => onToggleHelper?.(helper.id, !isEnabled)}
                      className={`w-full py-1.5 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
                        isEnabled
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-800 hover:bg-emerald-100'
                          : 'bg-slate-100 border-slate-400 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {isEnabled ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                      <span>{isEnabled ? 'Đang bật tự động' : 'Đang tạm nghỉ'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-[11px] font-semibold text-[#6d4c41] dark:text-[#A1A1AA] bg-[#fef3d6] dark:bg-[#09090B] border border-[#4e342e]/20 rounded-xl px-3 py-2">
          Mẹo: Mua sẵn gói 5 hạt giống ở mục bên dưới để Bác Nông Dân tự gieo &amp; tưới liên tục khi bạn AFK hoặc đang dịch câu! (NPC chỉ dùng hạt giống thật trong kho.)
        </p>
      </div>

      {/* Section 2: Seeds & Boosters */}
      <div className="rounded-2xl bg-[#fff8e7] dark:bg-[#18181B] border-2 border-[#4e342e]/35 dark:border-[#27272A] p-4 sm:p-5 space-y-3 shadow-[0_4px_0_rgba(78,52,46,0.12)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-extrabold text-[#4e342e] dark:text-[#FAFAFA] flex items-center gap-2">
            <Sprout className="w-4 h-4 text-[#16a34a]" />
            Hạt Giống &amp; Vật Phẩm Tăng Tốc
          </h3>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-extrabold">
            {ESSAY_TOWN_REGION_ORDER.filter(rid => unlockedChains.includes(rid)).map(rid => {
              const meta = ESSAY_TOWN_REGIONS_META[rid];
              return (
                <span key={rid} className="px-2.5 py-1 rounded-full bg-[#dcfce7] border border-[#166534]/50 text-[#166534]">
                  {meta.shortLabel}: {Number(profile.seeds?.[meta.seedKey] || 0)} hạt
                </span>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {visibleShopItems.map(item => {
            const lockedByChain = Boolean(item.requiresChain && !unlockedChains.includes(item.requiresChain));
            const reqMeta = item.requiresChain ? ESSAY_TOWN_REGIONS_META[item.requiresChain] : null;
            const Icon = item.id === 'rain_cloud' ? CloudRain : (item.id === 'golden_fertilizer' ? Sparkles : Sprout);
            const iconColor = item.id === 'rain_cloud' ? 'text-sky-600' : (item.id === 'golden_fertilizer' ? 'text-amber-500' : 'text-emerald-600');
            return (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-white dark:bg-[#09090B] border-2 border-[#4e342e]/20 dark:border-[#27272A] flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#fef3d6] border border-[#4e342e]/25 flex items-center justify-center shrink-0">
                    <Icon className={`w-4 h-4 ${iconColor}`} />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">{item.title}</p>
                    <p className="text-[11px] text-[#6d4c41] dark:text-[#A1A1AA] leading-snug">{item.desc}</p>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`buy-shop-${item.id}`}
                  disabled={busy || lockedByChain || coins < item.cost}
                  onClick={() => onBuyShopItem?.(item.id)}
                  className="px-3 py-1.5 rounded-xl bg-[#22c55e] hover:bg-[#16a34a] disabled:opacity-45 border-2 border-[#4e342e]/70 text-white text-xs font-extrabold shrink-0"
                >
                  {lockedByChain ? `Mở V${reqMeta?.order || ''}` : `${item.cost} Xu`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 3: Delivery Truck Quick Sell + Wardrobe Shortcut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-2xl bg-[#fff8e7] dark:bg-[#18181B] border-2 border-[#4e342e]/35 dark:border-[#27272A] p-4 space-y-3 shadow-[0_4px_0_rgba(78,52,46,0.12)]">
          <h3 className="text-sm font-extrabold text-[#4e342e] dark:text-[#FAFAFA] flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
            Xe Tải Giao Hàng - Bán Nông Sản Nhanh
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {visibleProducts.map(prod => {
              const qty = Number(profile.inventory?.[prod.id] || 0);
              return (
                <div
                  key={prod.id}
                  className="p-2.5 rounded-xl bg-white dark:bg-[#09090B] border border-[#4e342e]/20 dark:border-[#27272A] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-[#4e342e] dark:text-[#FAFAFA] truncate">{prod.label}</p>
                    <p className="text-[11px] text-[#6d4c41] dark:text-[#A1A1AA]">
                      Kho: <strong>{qty}</strong> · {prod.sellPrice} Xu/món
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={busy || qty < 1}
                      onClick={() => onSellProduct?.(prod.id, 1)}
                      className="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white font-bold text-[11px]"
                    >
                      Bán 1
                    </button>
                    {qty > 1 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onSellProduct?.(prod.id, qty)}
                        className="px-2 py-1 rounded-lg bg-[#d96b52] hover:bg-[#b8513b] text-white font-bold text-[11px]"
                      >
                        Hết (+{qty * prod.sellPrice})
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl bg-[#fef3d6] dark:bg-[#18181B] border-2 border-[#4e342e]/35 dark:border-[#27272A] p-4 flex flex-col justify-between gap-3 shadow-[0_4px_0_rgba(78,52,46,0.12)]">
          <div className="space-y-1.5">
            <h3 className="text-sm font-extrabold text-[#4e342e] dark:text-[#FAFAFA] flex items-center gap-2">
              <Shirt className="w-4 h-4 text-[#d96b52]" />
              Tủ Đồ &amp; Phụ Kiện
            </h3>
            <p className="text-xs text-[#6d4c41] dark:text-[#A1A1AA] leading-relaxed">
              Dùng Xu đổi kiểu tóc, trang phục đầu bếp, chủ xưởng hoặc vương miện Hội trưởng hiển thị trực tiếp trên bản đồ và Bảng Xếp Hạng!
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenWardrobe?.()}
            className="w-full py-2.5 px-3 rounded-xl bg-[#d96b52] hover:bg-[#b8513b] border-2 border-[#4e342e] text-white text-xs font-extrabold shadow-[0_2px_0_#4e342e]"
          >
            Mở Tủ Đồ &amp; Phụ Kiện Nhân Vật →
          </button>
        </div>
      </div>
    </div>
  );
}
