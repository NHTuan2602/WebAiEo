import { useMemo, useState } from 'react';
import { Coins, Package, Sparkles, X, Zap } from 'lucide-react';
import {
  ESSAY_TOWN_ENERGY_ITEMS,
  ESSAY_TOWN_PRODUCTS,
  ESSAY_TOWN_SEEDS
} from '../../constants/essayTownData';
import EssayTownItemIcon from './EssayTownItemIcon';

// ==========================================
// ESSAYTOWN v3 IMAGE-ONLY BARN (STORAGE) MODAL
// - ZERO Vietnamese or text labels underneath slots!
// - Each tile displays ONLY a crisp colorful graphic icon + corner quantity badge (x12).
// - Hover (PC) or tap (Mobile) reveals compact English tooltip strip with Name, Effect,
//   Sell price, and quick Use / Sell actions.
// Zero em-dash policy.
// ==========================================

const CATEGORY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'crop', label: 'Crops' },
  { id: 'resource', label: 'Resources' },
  { id: 'factory', label: 'Goods' },
  { id: 'consumable', label: 'Energy & Tools' },
  { id: 'seed', label: 'Seeds' }
];

export default function EssayTownBarnModal({
  busy = false,
  onClose = null,
  onSellProduct = null,
  onUseEnergyItem = null,
  profile = null
}) {
  const [filter, setFilter] = useState('all');
  const [selectedKey, setSelectedKey] = useState(null);

  const items = useMemo(() => {
    const out = [];
    const inv = profile?.inventory || {};
    const cons = profile?.consumables || {};
    const seeds = profile?.seeds || {};

    for (const [id, rawQty] of Object.entries(inv)) {
      const qty = Math.floor(Number(rawQty) || 0);
      if (qty <= 0) continue;
      const meta = ESSAY_TOWN_PRODUCTS[id];
      if (!meta) continue;
      const cat = meta.category === 'livestock' || meta.category === 'fish' ? 'factory' : meta.category;
      out.push({
        key: `inv:${id}`,
        kind: 'inventory',
        id,
        category: cat,
        label: meta.label,
        qty,
        sellPrice: meta.sellPrice || 0,
        desc: meta.category === 'resource'
          ? 'Building material for factories & upgrades.'
          : meta.category === 'crop'
          ? 'Fresh farm harvest for crafting or selling.'
          : 'Crafted or gathered good. Sell at market for Coins.'
      });
    }

    for (const [id, rawQty] of Object.entries(cons)) {
      const qty = Math.floor(Number(rawQty) || 0);
      if (qty <= 0) continue;
      const meta = ESSAY_TOWN_ENERGY_ITEMS[id];
      if (!meta) continue;
      out.push({
        key: `cons:${id}`,
        kind: 'consumable',
        id,
        category: 'consumable',
        label: meta.label,
        qty,
        sellPrice: 0,
        itemType: meta.type,
        energyGain: meta.energyGain,
        fullRefill: Boolean(meta.fullRefill),
        desc: meta.desc
      });
    }

    for (const [id, rawQty] of Object.entries(seeds)) {
      const qty = Math.floor(Number(rawQty) || 0);
      if (qty <= 0) continue;
      const meta = ESSAY_TOWN_SEEDS[id];
      if (!meta) continue;
      out.push({
        key: `seed:${id}`,
        kind: 'seed',
        id,
        category: 'seed',
        label: meta.label,
        qty,
        sellPrice: 0,
        desc: `Grow time: ${meta.growSeconds >= 60 ? `${Math.round(meta.growSeconds / 60)}m` : `${meta.growSeconds}s`}. Click an empty farm plot to plant.`
      });
    }

    return out;
  }, [profile]);

  const filtered = useMemo(
    () => (filter === 'all' ? items : items.filter(it => it.category === filter)),
    [items, filter]
  );

  const totalCount = useMemo(() => items.reduce((s, it) => s + it.qty, 0), [items]);
  const selectedItem = filtered.find(it => it.key === selectedKey) || items.find(it => it.key === selectedKey) || null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      onClick={e => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div className="w-full max-w-2xl max-h-[86dvh] flex flex-col rounded-3xl border-[3px] border-[#4e342e] bg-[#fff9ec] shadow-[0_24px_60px_rgba(30,20,10,0.45)] overflow-hidden text-[#4e342e]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#fef0ca] border-b-2 border-[#4e342e]/20 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#d97706] border-2 border-[#4e342e] flex items-center justify-center text-white shadow-[0_2px_0_#4e342e]">
              <Package className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold leading-tight">Town Barn</h2>
              <p className="text-[11px] font-bold text-[#6d4c41]">{totalCount} items stored · Hover or tap an icon for details</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white hover:bg-rose-50 border-2 border-[#4e342e]/30 flex items-center justify-center"
            aria-label="Close Barn"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Filters */}
        <div className="px-4 py-2.5 bg-[#fffdf7] border-b border-[#4e342e]/15 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {CATEGORY_TABS.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`shrink-0 px-3 py-1 rounded-full text-xs font-extrabold border-2 transition-colors ${
                filter === t.id
                  ? 'bg-[#fde047] border-[#4e342e] text-[#4e342e]'
                  : 'bg-white border-[#4e342e]/20 text-[#6d4c41] hover:bg-[#fef6e4]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Image-Only Grid (ZERO text labels under tiles) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {filtered.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-center gap-2 text-[#6d4c41]">
              <Sparkles className="w-8 h-8 text-[#d97706]" />
              <p className="text-sm font-extrabold">No items in this section yet</p>
              <p className="text-xs font-semibold">Harvest crops, chop wood, mine stone, or visit the Energy Shop!</p>
            </div>
          ) : (
            <div
              data-testid="essaytown-barn-grid"
              className="grid grid-cols-4 sm:grid-cols-6 gap-2.5 sm:gap-3"
            >
              {filtered.map(item => {
                const isSelected = selectedKey === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    data-barn-item={item.id}
                    aria-label={`${item.label} x${item.qty}`}
                    title={`${item.label} (x${item.qty})`}
                    onMouseEnter={() => setSelectedKey(item.key)}
                    onFocus={() => setSelectedKey(item.key)}
                    onClick={() => setSelectedKey(item.key)}
                    className={`relative aspect-square rounded-2xl p-1.5 flex items-center justify-center border-2 transition-transform active:scale-95 ${
                      isSelected
                        ? 'bg-[#fef9c3] border-[#4e342e] ring-2 ring-[#f59e0b] scale-[1.03]'
                        : 'bg-white border-[#4e342e]/20 hover:border-[#4e342e]/60'
                    }`}
                  >
                    <EssayTownItemIcon itemId={item.id} size={56} className="w-full h-full" />
                    <span className="absolute -bottom-1.5 -right-1.5 min-w-[26px] px-1.5 py-0.5 rounded-full bg-[#4e342e] text-[#fef08a] text-[10px] font-extrabold border-2 border-[#fff9ec] tabular-nums leading-none shadow-sm">
                      x{item.qty}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Hover / Tap English Tooltip & Quick Action Strip */}
        <div className="px-5 py-3 bg-[#fef6e4] border-t-2 border-[#4e342e]/20 min-h-[74px] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {selectedItem ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <EssayTownItemIcon itemId={selectedItem.id} size={46} className="shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-[#4e342e] truncate">{selectedItem.label}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#fde68a] border border-[#4e342e]/30 text-[11px] font-extrabold tabular-nums">
                      x{selectedItem.qty}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#6d4c41] leading-snug">{selectedItem.desc}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {selectedItem.kind === 'consumable' && selectedItem.itemType === 'energy' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUseEnergyItem?.(selectedItem.id, false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0ea5e9] hover:bg-[#0284c7] disabled:opacity-45 text-white text-xs font-extrabold border-2 border-[#0c4a6e]"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Use ({selectedItem.fullRefill ? 'Full 50' : `+${selectedItem.energyGain}`})
                  </button>
                )}
                {selectedItem.kind === 'inventory' && selectedItem.sellPrice > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSellProduct?.(selectedItem.id, 1)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#f59e0b] hover:bg-amber-600 disabled:opacity-45 text-white text-xs font-extrabold border-2 border-[#92400e]"
                    >
                      <Coins className="w-3.5 h-3.5" /> Sell 1 (+{selectedItem.sellPrice})
                    </button>
                    {selectedItem.qty > 1 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onSellProduct?.(selectedItem.id, selectedItem.qty)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-45 text-white text-xs font-extrabold border-2 border-[#14532d]"
                      >
                        Sell All (+{selectedItem.sellPrice * selectedItem.qty})
                      </button>
                    )}
                  </>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs font-bold text-[#6d4c41]">
              Hover over or tap any item icon above to inspect its name, effect, or sell price.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
