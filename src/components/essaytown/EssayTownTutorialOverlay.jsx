import { ArrowRight, Sparkles, X } from 'lucide-react';
import { ESSAY_TOWN_GUIDED_TUTORIAL } from '../../constants/essayTownData';
import { ESSAY_TOWN_SPRITES } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v2 LARGE RPG-STYLE MILO DIALOGUE BANNER (7 STEPS)
// - Wide Animal Crossing / Township-style bottom dialogue bar (max-w-[780px])
// - Pop-out dedicated watercolor Milo portrait + wooden nameplate
// - Always visible at z-[60] even when Shop / Build Bag modals are open
// - Strictly guides one spotlighted button at a time (zero soft-locks)
// Zero em-dash policy in all strings.
// ==========================================

export default function EssayTownTutorialOverlay({
  modalOpen = false,
  onAdvance = null,
  onOpenBag = null,
  onOpenShop = null,
  onSkip = null,
  stepIndex = 0
}) {
  const step = ESSAY_TOWN_GUIDED_TUTORIAL[stepIndex];
  if (!step) return null;

  const isSellStep = step.id === 'tut_sell';
  const isBuyFactoryStep = step.id === 'tut_buy_factory';
  const isPlaceFactoryStep = step.id === 'tut_place_factory';
  const isFinishStep = step.id === 'tut_upgrade_essay';

  const handlePrimary = () => {
    if (isSellStep) onOpenShop?.('market');
    else if (isBuyFactoryStep) onOpenShop?.('build');
    else if (isPlaceFactoryStep) onOpenBag?.();
    else onAdvance?.();
  };

  return (
    <div
      data-testid="essaytown-tutorial-card"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] w-[calc(100vw-24px)] max-w-[780px] rounded-3xl border-[3px] border-[#4e342e] bg-[#fff9ec] p-4 sm:p-5 shadow-[0_18px_46px_rgba(30,20,12,0.52)] text-[#4e342e] pointer-events-auto"
      style={{ backgroundColor: 'rgba(255, 249, 236, 0.99)' }}
    >
      <div className="flex items-end sm:items-center gap-3.5 sm:gap-5">
        {/* Pop-out Watercolor Milo Portrait + Wooden Nameplate */}
        <div className="shrink-0 flex flex-col items-center -mt-8 sm:-mt-10">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-[#fde68a] border-[3px] border-[#4e342e] overflow-hidden flex items-center justify-center shadow-[0_5px_0_#4e342e] p-1">
            <img
              src={ESSAY_TOWN_SPRITES.milo_portrait}
              alt="Mèo hướng dẫn Milo"
              className="w-full h-full object-contain drop-shadow-sm"
            />
          </div>
          <span className="-mt-2.5 px-3 py-0.5 rounded-full bg-[#4e342e] border-2 border-[#fde68a] text-[#fef08a] text-[10px] sm:text-[11px] font-extrabold tracking-wide whitespace-nowrap shadow">
            Mèo Milo · Hướng dẫn
          </span>
        </div>

        {/* Spacious Cream Dialogue Body */}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fde047] border-2 border-[#4e342e] text-xs sm:text-sm font-extrabold shadow-[0_2px_0_rgba(78,52,46,0.25)]">
              <Sparkles className="w-3.5 h-3.5" /> Bước {step.step}/{step.total} · {step.title}
            </span>
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/80 hover:bg-rose-50 border border-[#4e342e]/25 text-xs font-bold text-[#8d6e63] hover:text-[#4e342e]"
              title="Bỏ qua hướng dẫn"
            >
              <X className="w-3.5 h-3.5" /> Bỏ qua
            </button>
          </div>

          <div className="rounded-2xl bg-white border-2 border-[#4e342e]/20 px-4 py-3 shadow-inner">
            <p className="text-sm sm:text-base font-bold text-[#4e342e] leading-relaxed">
              &ldquo;{step.message}&rdquo;
            </p>
          </div>

          {/* Progress Dots & Primary Action */}
          <div className="pt-0.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5">
              {ESSAY_TOWN_GUIDED_TUTORIAL.map((s, idx) => (
                <span
                  key={s.id}
                  className={`h-2.5 rounded-full transition-all ${
                    idx === stepIndex
                      ? 'w-7 bg-[#f59e0b] border-2 border-[#4e342e]'
                      : idx < stepIndex
                      ? 'w-2.5 bg-[#4ade80] border border-[#166534]'
                      : 'w-2.5 bg-[#e5dcc5]'
                  }`}
                />
              ))}
            </div>

            {modalOpen && (isSellStep || isBuyFactoryStep || isPlaceFactoryStep) ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#fef08a] border-2 border-[#ca8a04] text-xs sm:text-sm font-extrabold text-[#4e342e] animate-pulse">
                Bấm nút đang phát sáng vàng phía trên!
              </span>
            ) : step.ctaLabel ? (
              <button
                type="button"
                onClick={handlePrimary}
                className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl border-2 text-sm font-extrabold transition-transform active:translate-y-0.5 ${
                  isFinishStep
                    ? 'bg-[#16a34a] hover:bg-[#15803d] border-[#14532d] text-white shadow-[0_3px_0_#14532d]'
                    : 'bg-[#fde047] hover:bg-yellow-300 border-[#4e342e] text-[#4e342e] shadow-[0_3px_0_#4e342e]'
                }`}
              >
                <span>{step.ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fef3c7] border border-[#d97706]/50 text-xs sm:text-sm font-extrabold text-[#92400e]">
                Thao tác trực tiếp trên bản đồ...
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
