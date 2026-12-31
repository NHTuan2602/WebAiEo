import { ArrowRight, Sparkles, X } from 'lucide-react';
import { ESSAY_TOWN_GUIDED_TUTORIAL } from '../../constants/essayTownData';
import { ESSAY_TOWN_SPRITES } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v2 EXPRESSIVE MILO NPC DIALOGUE (7 STEPS)
// - Always visible at z-[60] even when Shop / Build Bag modals are open
// - Anchors cleanly below modals (centered bottom) or bottom-right on map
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

  const posClass = modalOpen
    ? 'fixed bottom-3 left-1/2 -translate-x-1/2 z-[60] w-[calc(100vw-24px)] max-w-[540px]'
    : 'fixed bottom-3 right-3 z-[60] w-[calc(100vw-24px)] max-w-[420px]';

  return (
    <div
      data-testid="essaytown-tutorial-card"
      className={`${posClass} rounded-2xl border-[3px] border-[#4e342e] bg-[#fff9ec] p-3.5 shadow-[0_14px_36px_rgba(30,20,12,0.52)] text-[#4e342e] pointer-events-auto`}
      style={{ backgroundColor: 'rgba(255, 249, 236, 0.99)' }}
    >
      <div className="flex items-start gap-3">
        {/* Milo Character Portrait */}
        <div className="shrink-0 flex flex-col items-center gap-1">
          <div className="w-14 h-14 rounded-2xl bg-[#fde68a] border-2 border-[#4e342e] overflow-hidden flex items-center justify-center shadow-[0_2px_0_#4e342e]">
            <img
              src={ESSAY_TOWN_SPRITES.resident_milo}
              alt="Mèo hướng dẫn Milo"
              className="w-full h-full object-contain scale-110"
            />
          </div>
          <span className="px-1.5 py-0.5 rounded-full bg-[#4e342e] text-[#fef08a] text-[9px] font-extrabold tracking-wide">
            MÈO MILO
          </span>
        </div>

        {/* Expressive Speech Bubble */}
        <div className="relative min-w-0 flex-1 rounded-2xl bg-white border-2 border-[#4e342e]/25 px-3 py-2 space-y-1 shadow-inner">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fde047] border border-[#4e342e] text-[10px] font-extrabold">
              <Sparkles className="w-3 h-3" /> Bước {step.step}/{step.total} · {step.title}
            </span>
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#8d6e63] hover:text-[#4e342e]"
              title="Bỏ qua hướng dẫn"
            >
              <X className="w-3.5 h-3.5" /> Bỏ qua
            </button>
          </div>

          <p className="text-xs font-bold text-[#4e342e] leading-relaxed">
            &ldquo;{step.message}&rdquo;
          </p>
        </div>
      </div>

      <div className="mt-2.5 pt-2 border-t border-[#4e342e]/15 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {ESSAY_TOWN_GUIDED_TUTORIAL.map((s, idx) => (
            <span
              key={s.id}
              className={`h-2 rounded-full transition-all ${
                idx === stepIndex
                  ? 'w-5 bg-[#f59e0b] border border-[#4e342e]'
                  : idx < stepIndex
                  ? 'w-2 bg-[#4ade80] border border-[#166534]'
                  : 'w-2 bg-[#e5dcc5]'
              }`}
            />
          ))}
        </div>

        {modalOpen && (isSellStep || isBuyFactoryStep || isPlaceFactoryStep) ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fef08a] border-2 border-[#ca8a04] text-[11px] font-extrabold text-[#4e342e] animate-pulse">
            Bấm nút đang phát sáng vàng phía trên!
          </span>
        ) : step.ctaLabel ? (
          <button
            type="button"
            onClick={handlePrimary}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border-2 text-xs font-extrabold ${
              isFinishStep
                ? 'bg-[#16a34a] hover:bg-[#15803d] border-[#14532d] text-white shadow-[0_2px_0_#14532d]'
                : 'bg-[#fde047] hover:bg-yellow-300 border-[#4e342e] text-[#4e342e] shadow-[0_2px_0_#4e342e]'
            }`}
          >
            <span>{step.ctaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span className="text-[11px] font-extrabold text-[#92400e]">Thao tác trực tiếp trên bản đồ...</span>
        )}
      </div>
    </div>
  );
}
