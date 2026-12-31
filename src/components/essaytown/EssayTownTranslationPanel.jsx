import { useState } from 'react';
import {
  CheckCircle,
  Coins,
  HelpCircle,
  Lightbulb,
  Loader2,
  Lock,
  Send,
  Sparkles,
  XCircle
} from 'lucide-react';
import {
  ESSAY_TOWN_HINT_COSTS,
  ESSAY_TOWN_RESCUE_FAIL_THRESHOLD
} from '../../constants/essayTownData';

// ==========================================
// ESSAYTOWN v2 TRANSLATION PANEL
// Warm Animal Crossing parchment styling matching the sunny watercolor map.
// Township phases: plant (Mở bài) -> process (Thân bài) -> deliver (Kết bài)
// Tightened rubric display: 0 / 1-3 / 4-6 / 7-10 Xu (lifetime max 10 Xu/sentence)
// Zero em-dash policy in UI strings.
// ==========================================

const PHASE_META = {
  plant: { label: 'Plant & Tend', color: 'bg-[#dcfce7] text-[#166534] border-[#16a34a]/45' },
  process: { label: 'Harvest & Craft', color: 'bg-[#fef3c7] text-[#92400e] border-[#d97706]/45' },
  deliver: { label: 'Pack & Deliver', color: 'bg-[#e0f2fe] text-[#075985] border-[#0284c7]/45' }
};

export default function EssayTownTranslationPanel({
  activeSentence = null,
  chain = null,
  coins = 0,
  compactInGame = false,
  failCount = 0,
  isGrading = false,
  isTournamentMode = false,
  lastGrade = null,
  onBuyHint = null,
  onSelectSentence = null,
  onSubmitSentence = null,
  sentenceScores = {},
  sentenceTexts = {},
  unlockedHints = []
}) {
  const [draftText, setDraftText] = useState('');
  const [pasteNotice, setPasteNotice] = useState('');
  const [buyingHint, setBuyingHint] = useState('');

  if (!chain || !activeSentence) {
    return (
      <div className="p-4 rounded-xl bg-[#fff8e7] border-2 border-[#4e342e]/25 text-xs font-semibold text-[#6d4c41]">
        Bấm vào một nhà máy hoặc nhà cư dân trên bản đồ để bắt đầu dịch câu.
      </div>
    );
  }

  const sentences = Array.isArray(chain.sentences) ? chain.sentences : [];
  const activeIdx = sentences.findIndex(s => s.id === activeSentence.id);
  const priorSentences = activeIdx > 0 ? sentences.slice(0, activeIdx) : [];
  const curScore = Number(sentenceScores?.[activeSentence.id] || 0);
  const isMastered = curScore >= 10;
  const normCmp = (v) => String(v || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const isSameAsPrev = curScore > 0 && Boolean(sentenceTexts?.[activeSentence.id]) &&
    normCmp(draftText) === normCmp(sentenceTexts[activeSentence.id]);
  const nextUnfinished = sentences.find(s => s.id !== activeSentence.id && Number(sentenceScores?.[s.id] || 0) < 10) || null;
  const modelUnlocked = unlockedHints.includes('model');
  const vocabUnlocked = unlockedHints.includes('vocab');
  const frameUnlocked = unlockedHints.includes('frame');
  const freeRescueReady = failCount >= ESSAY_TOWN_RESCUE_FAIL_THRESHOLD && coins < ESSAY_TOWN_HINT_COSTS.model && !modelUnlocked;
  const blockPaste = isTournamentMode || modelUnlocked;
  const phaseInfo = PHASE_META[activeSentence.phase] || PHASE_META.process;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isGrading || isMastered || isSameAsPrev || !draftText.trim()) return;
    const res = await onSubmitSentence?.(activeSentence.id, draftText);
    if (res?.ok && res?.grade?.passed) {
      setDraftText('');
    }
  };

  const handleHintClick = async (hintType) => {
    if (!onBuyHint || buyingHint) return;
    setBuyingHint(hintType);
    try {
      await onBuyHint(activeSentence.id, hintType);
    } finally {
      setBuyingHint('');
    }
  };

  const wrapperClass = compactInGame
    ? 'space-y-2.5 text-[#4e342e]'
    : 'bg-[#fff9ec] rounded-2xl border-2 border-[#4e342e]/30 p-4 sm:p-5 space-y-3.5 text-[#4e342e] shadow-sm';

  return (
    <div className={wrapperClass}>
      {/* Compact Header Badges */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 pb-2 border-b border-[#4e342e]/15">
        <div className="min-w-0 flex flex-wrap items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-lg bg-[#e0f2fe] border border-[#0284c7]/40 text-[#075985] text-[11px] font-extrabold">
            {activeSentence.section} · Sentence {activeSentence.order}/{sentences.length}
          </span>
          {!isTournamentMode && (
            <span className={`px-2 py-0.5 rounded-lg border text-[11px] font-extrabold ${phaseInfo.color}`}>
              {phaseInfo.label}
            </span>
          )}
          {activeSentence.actionLabel && !compactInGame && (
            <span className="px-2 py-0.5 rounded-lg bg-[#fef3c7] border border-[#4e342e]/20 text-[#4e342e] text-[11px] font-semibold">
              {activeSentence.actionLabel}
            </span>
          )}
        </div>
        <span className="px-2 py-0.5 rounded-lg bg-[#fde68a] border border-[#4e342e]/35 text-[11px] font-extrabold text-[#4e342e] tabular-nums shrink-0">
          {curScore}/10 Coins
        </span>
      </div>

      {!compactInGame && (
        <h3 className="text-sm sm:text-base font-extrabold text-[#4e342e]">
          {chain.title}
        </h3>
      )}

      {/* Compact Rubric Strip */}
      <div className="flex flex-wrap items-center gap-1 text-[10px] font-extrabold">
        <span className="px-1.5 py-0.5 rounded-md bg-[#ffe4e6] text-[#9f1239] border border-[#f43f5e]/35">0: Retry</span>
        <span className="px-1.5 py-0.5 rounded-md bg-[#fef3c7] text-[#92400e] border border-[#d97706]/35">1-3: Basic</span>
        <span className="px-1.5 py-0.5 rounded-md bg-[#e0f2fe] text-[#075985] border border-[#0284c7]/35">4-6: Good</span>
        <span className="px-1.5 py-0.5 rounded-md bg-[#dcfce7] text-[#166534] border border-[#16a34a]/35">7-10: Band 8-9</span>
        <span className="px-1.5 py-0.5 rounded-md bg-[#f3e8ff] text-[#6b21a8] border border-[#9333ea]/30">0 Energy</span>
      </div>

      {/* Quick Sentence Selector Pills inside in-game dock */}
      {compactInGame && sentences.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {sentences.map(s => {
            const sc = Number(sentenceScores?.[s.id] || 0);
            const isSel = s.id === activeSentence.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSentence?.(s.id)}
                className={`shrink-0 w-7 h-7 rounded-lg text-[11px] font-extrabold border-2 transition-colors tabular-nums ${
                  isSel
                    ? 'bg-[#fde047] border-[#4e342e] text-[#4e342e] shadow-[0_2px_0_#4e342e]'
                    : sc >= 7
                    ? 'bg-[#dcfce7] border-[#16a34a]/50 text-[#166534]'
                    : sc > 0
                    ? 'bg-[#fef3c7] border-[#d97706]/50 text-[#92400e]'
                    : 'bg-white border-[#4e342e]/20 text-[#6d4c41] hover:border-[#4e342e]/50'
                }`}
                title={`Sentence ${s.order}: ${sc}/10 Coins`}
              >
                {s.order}
              </button>
            );
          })}
        </div>
      )}

      {/* Prior sentences flow */}
      {priorSentences.length > 0 && (
        <div className={`p-2.5 rounded-xl bg-[#f7edd6] border border-[#4e342e]/15 space-y-1 overflow-y-auto ${compactInGame ? 'max-h-24' : 'max-h-36'}`}>
          <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#7a5030]">
            Essay Flow (click any sentence to polish):
          </p>
          <div className="space-y-1 text-[11px] leading-snug">
            {priorSentences.map(ps => {
              const sc = Number(sentenceScores?.[ps.id] || 0);
              const text = sentenceTexts?.[ps.id];
              return (
                <button
                  key={ps.id}
                  type="button"
                  onClick={() => onSelectSentence?.(ps.id)}
                  className="w-full text-left flex items-start justify-between gap-2 px-1.5 py-0.5 rounded hover:bg-[#fff9ec]"
                >
                  <span className={text ? 'text-[#4e342e] font-medium' : 'italic text-[#8d6e63]'}>
                    {ps.order}. {text || '(Not translated)'}
                  </span>
                  <span className={`shrink-0 px-1 py-0.2 rounded text-[10px] font-extrabold tabular-nums border ${
                    sc >= 7 ? 'bg-[#dcfce7] text-[#166534] border-[#16a34a]/40' : sc >= 4 ? 'bg-[#e0f2fe] text-[#075985] border-[#0284c7]/40' : 'bg-[#fef3c7] text-[#92400e] border-[#d97706]/40'
                  }`}>
                    {sc}/10
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Vietnamese prompt (kept in Vietnamese for IELTS learning) */}
      <div className="p-3 rounded-xl bg-[#fef3c7] border-2 border-[#d97706]/45 space-y-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
        <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#92400e]">
          {activeSentence.actionLabel ? `${activeSentence.actionLabel} · ` : ''}Translate to IELTS English:
        </p>
        <p className="text-[13px] font-extrabold text-[#4e342e] leading-snug">
          {activeSentence.vi}
        </p>
      </div>

      {/* Hint buttons */}
      {!isTournamentMode && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={Boolean(buyingHint)}
            onClick={() => handleHintClick('vocab')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border-2 border-[#4e342e]/25 text-[11px] font-bold bg-white hover:bg-[#fef3c7] text-[#4e342e]"
          >
            <Lightbulb className="w-3 h-3 text-[#d97706]" />
            <span>{vocabUnlocked ? 'Vocab Hint' : `Vocab (${ESSAY_TOWN_HINT_COSTS.vocab})`}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(buyingHint)}
            onClick={() => handleHintClick('frame')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border-2 border-[#4e342e]/25 text-[11px] font-bold bg-white hover:bg-[#e0f2fe] text-[#4e342e]"
          >
            <HelpCircle className="w-3 h-3 text-[#0284c7]" />
            <span>{frameUnlocked ? 'Frame Hint' : `Frame (${ESSAY_TOWN_HINT_COSTS.frame})`}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(buyingHint)}
            onClick={() => handleHintClick('model')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border-2 border-[#4e342e]/25 text-[11px] font-bold bg-white hover:bg-[#ffe4e6] text-[#4e342e]"
          >
            <Lock className="w-3 h-3 text-[#e11d48]" />
            <span>
              {modelUnlocked ? 'Model Hint' : (freeRescueReady ? 'Free Rescue' : `Model (${ESSAY_TOWN_HINT_COSTS.model})`)}
            </span>
          </button>
        </div>
      )}

      {!isTournamentMode && (vocabUnlocked || frameUnlocked || modelUnlocked) && (
        <div className="p-2.5 rounded-xl bg-[#e0f2fe]/80 border border-[#0284c7]/35 space-y-1 text-[11px] text-[#0c4a6e]">
          {vocabUnlocked && activeSentence.vocabHint && <p><strong>Vocabulary:</strong> {activeSentence.vocabHint}</p>}
          {frameUnlocked && activeSentence.frameHint && <p><strong>Sentence Frame:</strong> {activeSentence.frameHint}</p>}
          {modelUnlocked && activeSentence.modelEn && <p><strong>Model (no paste):</strong> {activeSentence.modelEn}</p>}
        </div>
      )}

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="space-y-2">
        <textarea
          rows={compactInGame ? 3 : 3}
          value={draftText}
          onChange={e => { setDraftText(e.target.value); if (pasteNotice) setPasteNotice(''); }}
          onPaste={e => {
            if (blockPaste) {
              e.preventDefault();
              setPasteNotice('Paste is disabled so you can practice typing independently!');
            }
          }}
          disabled={isMastered || isGrading}
          placeholder={isMastered ? 'This sentence already earned the max 10/10 Coins!' : 'Type your English sentence here...'}
          className="w-full p-2.5 rounded-xl border-2 border-[#4e342e]/35 bg-white text-[13px] font-medium text-[#4e342e] placeholder:text-[#a1887f] focus:outline-none focus:border-[#0284c7] focus:ring-2 focus:ring-[#0284c7]/20"
        />
        {pasteNotice && <p className="text-[11px] font-bold text-[#be123c]">{pasteNotice}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-bold text-[#7a5030]">
            {isSameAsPrev ? 'Edit your sentence to improve score!' : 'Max 10 Coins/sentence lifetime.'}
          </span>
          <div className="flex items-center gap-1.5">
            {nextUnfinished && (
              <button
                type="button"
                onClick={() => onSelectSentence?.(nextUnfinished.id)}
                className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#fef3c7] border-2 border-[#4e342e]/30 text-[11px] font-extrabold text-[#4e342e]"
              >
                Next
              </button>
            )}
            <button
              type="submit"
              disabled={isGrading || isMastered || isSameAsPrev || !draftText.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-45 border-2 border-[#14532d] text-white text-[11px] font-extrabold shadow-[0_2px_0_#14532d] active:translate-y-[1px]"
            >
              {isGrading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{isGrading ? 'Grading...' : 'Grade'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Grade Feedback (AI/deterministic feedback kept in Vietnamese for IELTS learner clarity) */}
      {lastGrade?.grade && (
        <div className={`p-3 rounded-xl border-2 text-[11px] space-y-1 ${
          lastGrade.grade.passed
            ? 'bg-[#dcfce7] border-[#16a34a]/50 text-[#14532d]'
            : 'bg-[#ffe4e6] border-[#e11d48]/45 text-[#881337]'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-1.5 font-extrabold">
            <span className="inline-flex items-center gap-1">
              {lastGrade.grade.passed ? <CheckCircle className="w-3.5 h-3.5 text-[#16a34a] shrink-0" /> : <XCircle className="w-3.5 h-3.5 text-[#e11d48] shrink-0" />}
              {lastGrade.grade.summaryVi}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#4e342e]/25 text-[#4e342e] font-extrabold tabular-nums">
              <Coins className="w-3 h-3 text-[#d97706]" />
              {lastGrade.coinDelta > 0 ? `+${lastGrade.coinDelta} Coins` : '0 Coins'}
            </span>
          </div>
          {Array.isArray(lastGrade.grade.errors) && lastGrade.grade.errors.length > 0 && (
            <ul className="list-disc pl-4 space-y-0.5">
              {lastGrade.grade.errors.map((err, i) => <li key={i}>{err}</li>)}
            </ul>
          )}
          {lastGrade.grade.suggestion && (
            <p className="inline-flex items-start gap-1 text-[#4e342e]">
              <Sparkles className="w-3.5 h-3.5 text-[#d97706] shrink-0 mt-0.5" />
              <span>{lastGrade.grade.suggestion}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
