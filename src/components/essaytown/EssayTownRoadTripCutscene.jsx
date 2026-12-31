import { ArrowRight, Sparkles, X } from 'lucide-react';
import { ChibiAvatarSvg } from './EssayTownIsoMap';
import { ESSAY_TOWN_SPRITES } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v3 ROAD TRIP CUTSCENE MODAL
// Animated Township bus leaving Sunvale Valley through the highway gate
// into Town 2: Harbor Bay - New Land!
// Zero em-dash policy.
// ==========================================

export default function EssayTownRoadTripCutscene({
  avatar = {},
  isPreview = false,
  onArrive = null,
  onClose = null
}) {
  return (
    <div
      data-testid="essaytown-roadtrip-cutscene"
      className="fixed inset-0 z-[70] bg-[#0f172a]/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
    >
      <div className="relative w-full max-w-3xl rounded-3xl border-[3px] border-[#4e342e] bg-[#fff9ec] shadow-[0_28px_80px_rgba(0,0,0,0.6)] overflow-hidden text-[#4e342e]">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 z-20 w-8 h-8 rounded-xl bg-white/90 hover:bg-rose-50 border-2 border-[#4e342e]/30 flex items-center justify-center"
          aria-label="Close cutscene"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Animated Highway Stage */}
        <div className="relative h-64 sm:h-72 overflow-hidden bg-gradient-to-b from-[#7dd3fc] via-[#bae6fd] to-[#fef9c3]">
          {/* Sun */}
          <div className="absolute top-5 right-14 w-14 h-14 rounded-full bg-[#fde047] shadow-[0_0_40px_#fde047]" />

          {/* Clouds */}
          <div className="et-cloud-drift-1 absolute top-7 left-10 w-24 h-7 rounded-full bg-white/90" />
          <div className="et-cloud-drift-2 absolute top-14 left-1/2 w-28 h-8 rounded-full bg-white/80" />

          {/* Distant rolling hills */}
          <svg viewBox="0 0 800 120" className="absolute bottom-14 left-0 w-full h-24" preserveAspectRatio="none">
            <path d="M0 90 Q140 20 300 75 T620 60 T800 85 L800 120 L0 120 Z" fill="#86efac" />
            <path d="M0 95 Q200 45 420 90 T800 75 L800 120 L0 120 Z" fill="#4ade80" />
          </svg>

          {/* Highway asphalt */}
          <div className="absolute bottom-0 left-0 right-0 h-16 bg-[#475569] border-t-4 border-[#94a3b8]">
            <div className="et-road-dash absolute top-1/2 -translate-y-1/2 left-0 right-0 h-1.5 border-t-[5px] border-dashed border-[#fde047]" />
          </div>

          {/* Highway Exit Arch Sign */}
          <div className="absolute bottom-14 right-8 px-3.5 py-1.5 rounded-xl bg-[#166534] border-[3px] border-[#fef08a] text-white text-xs font-extrabold shadow-lg">
            HARBOR BAY · 2 KM -&gt;
          </div>

          {/* Rolling Tour Bus + Waving Chibi */}
          <div className="et-roadtrip-bus absolute bottom-6 left-1/2 -translate-x-1/2 flex items-end gap-2">
            <div className="relative w-44 sm:w-52">
              <img
                src={ESSAY_TOWN_SPRITES.roadtrip_bus}
                alt="Sunvale Express Tour Bus"
                className="w-full h-auto drop-shadow-[0_10px_14px_rgba(30,20,10,0.35)]"
              />
              <div className="absolute -top-6 right-5 bg-white/95 border-2 border-[#4e342e] rounded-full p-0.5 shadow">
                <ChibiAvatarSvg avatar={avatar} size={42} />
              </div>
            </div>
          </div>
        </div>

        {/* Copy & CTA */}
        <div className="p-5 sm:p-6 text-center space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fde047] border-2 border-[#4e342e] text-xs font-extrabold">
            <Sparkles className="w-3.5 h-3.5" />
            {isPreview ? 'QA Cutscene Preview' : '15 / 15 Essays Complete!'}
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold">
            Next Stop: Town 2 - Harbor Bay!
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-[#6d4c41] max-w-lg mx-auto">
            Your tour bus is leaving Sunvale Valley through the highway gate. Explore new recipes, factories, and IELTS writing quests in Harbor Bay!
          </p>
          <div className="pt-1 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={isPreview ? onClose : onArrive}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#16a34a] hover:bg-[#15803d] border-2 border-[#14532d] text-white text-sm font-extrabold shadow-[0_3px_0_#14532d]"
            >
              <span>{isPreview ? 'Close Preview' : 'Arrive at Harbor Bay'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <style>{`
        .et-roadtrip-bus {
          animation: etBusDrive 3.2s ease-in-out infinite alternate;
        }
        .et-road-dash {
          animation: etRoadScroll 0.8s linear infinite;
        }
        .et-cloud-drift-1 {
          animation: etCloudMove 12s linear infinite;
        }
        .et-cloud-drift-2 {
          animation: etCloudMove 16s linear infinite reverse;
        }
        @keyframes etBusDrive {
          0% { transform: translateX(-68%) translateY(0); }
          50% { transform: translateX(-50%) translateY(-4px); }
          100% { transform: translateX(-32%) translateY(0); }
        }
        @keyframes etRoadScroll {
          from { transform: translateX(0); }
          to { transform: translateX(-36px); }
        }
        @keyframes etCloudMove {
          from { transform: translateX(-40px); }
          to { transform: translateX(60px); }
        }
      `}</style>
    </div>
  );
}
