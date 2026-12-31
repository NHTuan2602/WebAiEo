import { useState } from 'react';
import { Coins, Sparkles, Sprout, Truck } from 'lucide-react';
import {
  ESSAY_TOWN_DECORATIONS,
  ESSAY_TOWN_LIVESTOCK,
  ESSAY_TOWN_PRODUCTS,
  ESSAY_TOWN_SEEDS
} from '../../constants/essayTownData';

// ==========================================
// ESSAYTOWN v2 SHOP PANEL
// 3 tabs: Đơn Hàng & Bán / Hạt Giống & Vật Nuôi / Trang Trí
// ZERO AFK helpers, ZERO passive auto-income.
// Zero em-dash policy in UI strings.
// ==========================================

export default function EssayTownShopPanel({
  busy = false,
  initialTab = 'market',
  onBuyItem = null,
  onSellProduct = null,
  profile = null
}) {
  const [tab, setTab] = useState(initialTab);
  const coins = Number(profile?.coins || 0);
  const inventory = profile?.inventory || {};
  const seeds = profile?.seeds || {};
  const livestock = profile?.livestock || {};
  const decorations = profile?.decorations || [];

  const tabs = [
    { id: 'market', label: 'Bán Nông Sản', icon: Truck },
    { id: 'seeds', label: 'Hạt Giống & Vật Nuôi', icon: Sprout },
    { id: 'deco', label: 'Trang Trí Thị Trấn', icon: Sparkles }
  ];

  return (
    <div className="space-y-4 text-xs text-[#4e342e] dark:text-[#FAFAFA]">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#4e342e]/20 dark:border-[#27272A]">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map(t => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-extrabold border-2 transition-colors ${
                  tab === t.id
                    ? 'bg-[#fde047] border-[#4e342e] text-[#4e342e]'
                    : 'bg-white dark:bg-[#18181B] border-[#4e342e]/25 text-[#6d4c41] dark:text-[#A1A1AA]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/40 border border-amber-400 font-extrabold text-amber-900 dark:text-amber-300 tabular-nums">
          <Coins className="w-3.5 h-3.5" /> {coins} Xu
        </span>
      </div>

      {tab === 'market' && (
        <div className="space-y-2.5">
          <p className="text-[#6d4c41] dark:text-[#A1A1AA]">
            Bán nông sản và thành phẩm thu được từ quá trình dịch câu (Thân bài) để tích lũy thêm Xu mở khóa bài luận mới &amp; Vùng 2.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {Object.values(ESSAY_TOWN_PRODUCTS).map(prod => {
              const qty = Number(inventory[prod.id] || 0);
              return (
                <div key={prod.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#fffdf7] dark:bg-[#09090B] border border-[#4e342e]/20 dark:border-[#27272A]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-3.5 h-3.5 rounded-full border border-[#4e342e]/40 shrink-0" style={{ backgroundColor: prod.color }} />
                    <div className="min-w-0">
                      <p className="font-bold truncate">{prod.label}</p>
                      <p className="text-[#6d4c41] dark:text-[#A1A1AA]">Kho: <strong>{qty}</strong> · {prod.sellPrice} Xu/món</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || qty < 1}
                    onClick={() => onSellProduct?.(prod.id, 1)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white font-bold shrink-0"
                  >
                    Bán (+{prod.sellPrice})
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'seeds' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <h4 className="font-extrabold text-sm">Hạt giống cây trồng</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {Object.values(ESSAY_TOWN_SEEDS).map(s => (
                <div key={s.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#fffdf7] dark:bg-[#09090B] border border-[#4e342e]/20 dark:border-[#27272A]">
                  <div>
                    <p className="font-bold">{s.label}</p>
                    <p className="text-[#6d4c41] dark:text-[#A1A1AA]">Hiện có: <strong>{Number(seeds[s.id] || 0)}</strong> · Giá: {s.cost} Xu</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy || coins < s.cost}
                    onClick={() => onBuyItem?.('seed', s.id, 1)}
                    className="px-3 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-40 text-white font-bold shrink-0"
                  >
                    Mua ({s.cost} Xu)
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-extrabold text-sm">Vật nuôi nông trại (Gà, Bò sữa, Cừu)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {Object.values(ESSAY_TOWN_LIVESTOCK).map(a => {
                const count = Number(livestock[a.id] || 0);
                const maxed = count >= a.maxCount;
                return (
                  <div key={a.id} className="p-3 rounded-xl bg-[#fffdf7] dark:bg-[#09090B] border border-[#4e342e]/20 dark:border-[#27272A] flex flex-col justify-between gap-2">
                    <div>
                      <p className="font-bold">{a.label}</p>
                      <p className="text-[#6d4c41] dark:text-[#A1A1AA]">Đang nuôi: <strong>{count}/{a.maxCount}</strong></p>
                    </div>
                    <button
                      type="button"
                      disabled={busy || maxed || coins < a.cost}
                      onClick={() => onBuyItem?.('livestock', a.id, 1)}
                      className="w-full py-1.5 rounded-lg bg-[#0369A1] hover:bg-[#075985] disabled:opacity-40 text-white font-bold"
                    >
                      {maxed ? 'Đã đầy chuồng' : `Mua (${a.cost} Xu)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'deco' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {ESSAY_TOWN_DECORATIONS.map(d => {
            const owned = decorations.includes(d.id);
            return (
              <div key={d.id} className="p-3 rounded-xl bg-[#fffdf7] dark:bg-[#09090B] border border-[#4e342e]/20 dark:border-[#27272A] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold">{d.label}</p>
                  <p className="text-[#6d4c41] dark:text-[#A1A1AA]">{d.desc}</p>
                </div>
                {owned ? (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-400 text-emerald-800 dark:text-emerald-300 font-bold shrink-0">
                    Đã đặt
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy || coins < d.cost}
                    onClick={() => onBuyItem?.('decoration', d.id, 1)}
                    className="px-3 py-1.5 rounded-lg bg-[#9333ea] hover:bg-[#7e22ce] disabled:opacity-40 text-white font-bold shrink-0"
                  >
                    Đặt ({d.cost} Xu)
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
