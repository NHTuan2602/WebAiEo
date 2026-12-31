import { ArrowRight, Sparkles, X } from 'lucide-react';
import { ESSAY_TOWN_GUIDED_TUTORIAL } from '../../constants/essayTownData';
import { ESSAY_TOWN_SPRITES } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v2 INTERACTIVE NPC GUIDED TUTORIAL
// Led by Mèo Hướng Dẫn Milo with forced step-by-step spotlight focus.
// Step 0 (click_factory): locks user to clicking Nhà máy Nước ép
// Step 1 (translate_first): unlocks right Translation Dock ONLY
// Step 2 (explain_phases): explains 1-2 plant / 3-6 process / 7-8 deliver
// Step 3 (open_shop): locks user to clicking Cửa Hàng in top HUD
// Step 4 (finish_guide): summarizes rewrite delta & Zone 2/3 unlock
// Zero em-dash policy in all strings.
// ==========================================

export default function EssayTownTutorialOverlay({
  onAdvance = null,
  onClickShopCta = null,
  onOpenJuiceFactory = null,
  onSkip = null,
  stepIndex = 0
}) {
  const step = ESSAY_TOWN_GUIDED_TUTORIAL[stepIndex];
  if (!step) return null;

  const isTranslateStep = step.id === 'translate_first';
  const isShopStep = step.id === 'open_shop';
  const isFactoryStep = step.id === 'click_factory';
  const isFinishStep = step.id === 'finish_guide';

  // Position Milo's dialogue box cleanly so it never hides the active spotlight target
  const cardPosClass = isTranslateStep
    ? 'bottom-4 left-4 md:max-w-[390px]'
    : isShopStep
    ? 'top-[76px] left-1/2 -translate-x-1/2 md:max-w-[440px]'
    : isFactoryStep
    ? 'bottom-4 right-4 md:max-w-[410px]'
    : 'bottom-5 left-1/2 -translate-x-1/2 md:max-w-[480px]';

  const handlePrimary = () => {
    if (isFactoryStep) onOpenJuiceFactory?.();
    else if (isShopStep) onClickShopCta?.();
    else onAdvance?.();
  };

  return (
    <>
      {/* Translucent backdrop blocks clicking outside the allowed step */}
      <div
        data-testid="essaytown-tutorial-backdrop"
        className="fixed inset-0 z-30 pointer-events-auto"
        style={{ backgroundColor: isFactoryStep ? 'rgba(30, 22, 16, 0.34)' : 'rgba(30, 22, 16, 0.50)' }}
      />

      {/* Milo NPC Dialogue Card */}
      <div
        data-testid="essaytown-tutorial-card"
        className={`fixed z-50 w-[calc(100vw-24px)] max-w-[420px] rounded-2xl border-[3px] border-[#4e342e] bg-[#fff9ec] p-4 shadow-[0_10px_28px_rgba(30,20,12,0.42)] text-[#4e342e] pointer-events-auto ${cardPosClass}`}
        style={{ backgroundColor: 'rgba(255, 249, 236, 0.99)' }}
      >
        <div className="flex items-start gap-3">
          {/* Milo Avatar */}
          <div className="shrink-0 w-16 h-16 rounded-2xl bg-[#fef0ca] border-2 border-[#4e342e] overflow-hidden flex items-center justify-center shadow-[0_2px_0_#4e342e]">
            <img
              src={ESSAY_TOWN_SPRITES.resident_milo}
              alt="Mèo hướng dẫn Milo"
              className="w-full h-full object-contain scale-110"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fde047] border border-[#4e342e] text-[10px] font-extrabold">
                <Sparkles className="w-3 h-3" /> {step.speaker} · {step.step}/{step.total}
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

            <h3 className="text-sm font-extrabold text-[#4e342e] leading-tight">
              {step.title}
            </h3>
            <p className="text-xs font-semibold text-[#5d4037] leading-relaxed">
              {step.message}
            </p>

            {step.starterHint && (
              <div className="p-2 rounded-xl bg-[#fef3c7] border border-[#d97706]/50 text-[11px] font-bold text-[#92400e] select-text">
                {step.starterHint}
              </div>
            )}
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-[#4e342e]/15 flex items-center justify-between gap-2">
          {/* Progress dots */}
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

          {step.ctaLabel ? (
            <button
              type="button"
              onClick={handlePrimary}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border-2 text-xs font-extrabold shadow-[0_2px_0_#14532d] ${
                isFinishStep
                  ? 'bg-[#16a34a] hover:bg-[#15803d] border-[#14532d] text-white'
                  : 'bg-[#fde047] hover:bg-yellow-300 border-[#4e342e] text-[#4e342e] shadow-[0_2px_0_#4e342e]'
              }`}
            >
              <span>{step.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span className="text-[11px] font-extrabold text-[#92400e]">
              Đợi bạn nộp Câu 1 ở khung bên phải...
            </span>
          )}
        </div>
      </div>
    </>
  );
}
