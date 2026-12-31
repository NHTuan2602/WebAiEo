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
// Township phases: plant (Mở bài) -> process (Thân bài) -> deliver (Kết bài)
// Tightened rubric display: 0 / 1-3 / 4-6 / 7-10 Xu (lifetime max 10 Xu/sentence)
// Zero em-dash policy in UI strings.
// ==========================================

const PHASE_META = {
  plant: { label: 'Gieo hạt & Chăm bón', color: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/60' },
  process: { label: 'Thu hoạch & Chế biến', color: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60' },
  deliver: { label: 'Đóng gói & Giao hàng', color: 'bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-sky-300 dark:border-sky-700/60' }
};

export default function EssayTownTranslationPanel({
  activeSentence = null,
  chain = null,
  coins = 0,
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
      <div className="p-5 rounded-xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-sm text-[#475569] dark:text-[#A1A1AA]">
        Chọn một bài luận trong Sổ Bài Luận hoặc bấm nhà máy trên bản đồ để bắt đầu dịch câu.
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

  return (
    <div className="bg-white dark:bg-[#18181B] rounded-2xl border-2 border-[#4e342e]/25 dark:border-[#27272A] p-4 sm:p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-bold">
              {activeSentence.section} · Câu {activeSentence.order}/{sentences.length}
            </span>
            {!isTournamentMode && (
              <span className={`px-2 py-0.5 rounded border text-xs font-bold ${phaseInfo.color}`}>
                {phaseInfo.label}
              </span>
            )}
            {activeSentence.actionLabel && (
              <span className="px-2 py-0.5 rounded bg-[#fff8e7] dark:bg-[#09090B] border border-[#4e342e]/25 text-[#4e342e] dark:text-[#FAFAFA] text-xs font-semibold">
                {activeSentence.actionLabel}
              </span>
            )}
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-[#4e342e] dark:text-[#FAFAFA] mt-1.5">
            {chain.title}
          </h3>
        </div>
        <div className="px-2.5 py-1 rounded-lg bg-[#fef0ca] dark:bg-[#09090B] border border-[#4e342e]/30 text-xs font-extrabold text-[#4e342e] dark:text-[#FAFAFA] tabular-nums">
          Cao nhất: {curScore}/10 Xu
        </div>
      </div>

      {/* Rubric pill strip */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
        <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">0 Xu: Chưa đạt</span>
        <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">1-3 Xu: Cơ bản</span>
        <span className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60">4-6 Xu: Khá</span>
        <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60">7-10 Xu: Band 8-9</span>
      </div>

      {/* Prior sentences flow */}
      {priorSentences.length > 0 && (
        <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-1.5 max-h-36 overflow-y-auto">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#A1A1AA]">
            Mạch bài luận (bấm câu chưa 10/10 để viết lại cộng bù Xu):
          </p>
          <div className="space-y-1 text-xs leading-relaxed">
            {priorSentences.map(ps => {
              const sc = Number(sentenceScores?.[ps.id] || 0);
              const text = sentenceTexts?.[ps.id];
              return (
                <button
                  key={ps.id}
                  type="button"
                  onClick={() => onSelectSentence?.(ps.id)}
                  className="w-full text-left flex items-start justify-between gap-2 px-2 py-1 rounded hover:bg-white dark:hover:bg-[#18181B]"
                >
                  <span className={text ? 'text-[#0F172A] dark:text-[#FAFAFA]' : 'italic text-[#475569] dark:text-[#A1A1AA]'}>
                    {ps.order}. {text || '(Chưa dịch câu này)'}
                  </span>
                  <span className={`shrink-0 px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums border ${
                    sc >= 7 ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : sc >= 4 ? 'bg-sky-50 text-[#0369A1] border-sky-300' : 'bg-amber-50 text-amber-800 border-amber-300'
                  }`}>
                    {sc}/10
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Vietnamese prompt */}
      <div className="p-4 rounded-xl bg-[#fff8e7] dark:bg-amber-950/25 border-2 border-amber-300/70 dark:border-amber-800/60 space-y-1">
        <p className="text-[11px] font-extrabold uppercase text-amber-800 dark:text-amber-300">
          Dịch câu sau sang tiếng Anh IELTS:
        </p>
        <p className="text-sm sm:text-base font-extrabold text-[#4e342e] dark:text-[#FAFAFA] leading-relaxed">
          {activeSentence.vi}
        </p>
      </div>

      {/* Hints (outside tournament) */}
      {!isTournamentMode && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={Boolean(buyingHint)}
            onClick={() => handleHintClick('vocab')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1]"
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
            <span>{vocabUnlocked ? 'Đã mở từ vựng' : `Từ vựng (${ESSAY_TOWN_HINT_COSTS.vocab} Xu)`}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(buyingHint)}
            onClick={() => handleHintClick('frame')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1]"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-500" />
            <span>{frameUnlocked ? 'Đã mở khung câu' : `Khung câu (${ESSAY_TOWN_HINT_COSTS.frame} Xu)`}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(buyingHint)}
            onClick={() => handleHintClick('model')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1]"
          >
            <Lock className="w-3.5 h-3.5 text-rose-500" />
            <span>
              {modelUnlocked ? 'Đã mở câu mẫu' : (freeRescueReady ? 'Cứu trợ miễn phí' : `Câu mẫu (${ESSAY_TOWN_HINT_COSTS.model} Xu)`)}
            </span>
          </button>
        </div>
      )}

      {!isTournamentMode && (vocabUnlocked || frameUnlocked || modelUnlocked) && (
        <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/60 space-y-1 text-xs">
          {vocabUnlocked && activeSentence.vocabHint && <p><strong>Từ vựng:</strong> {activeSentence.vocabHint}</p>}
          {frameUnlocked && activeSentence.frameHint && <p><strong>Khung câu:</strong> {activeSentence.frameHint}</p>}
          {modelUnlocked && activeSentence.modelEn && <p><strong>Câu mẫu (không được copy-paste):</strong> {activeSentence.modelEn}</p>}
        </div>
      )}

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="space-y-2.5">
        <textarea
          rows={3}
          value={draftText}
          onChange={e => { setDraftText(e.target.value); if (pasteNotice) setPasteNotice(''); }}
          onPaste={e => {
            if (blockPaste) {
              e.preventDefault();
              setPasteNotice('Đã khóa dán văn bản (paste) để đảm bảo tự gõ luyện viết!');
            }
          }}
          disabled={isMastered || isGrading}
          placeholder={isMastered ? 'Câu này đã đạt 10/10 Xu!' : 'Nhập câu tiếng Anh của bạn tại đây...'}
          className="w-full p-3 rounded-xl border-2 border-[#4e342e]/25 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-sm text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1]"
        />
        {pasteNotice && <p className="text-xs font-semibold text-rose-600">{pasteNotice}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-[#475569] dark:text-[#A1A1AA]">
            {isSameAsPrev ? 'Hãy chỉnh sửa để câu khác lần nộp trước!' : 'Mỗi câu cộng bù tối đa 10 Xu trọn đời.'}
          </div>
          <div className="flex items-center gap-2">
            {nextUnfinished && (
              <button
                type="button"
                onClick={() => onSelectSentence?.(nextUnfinished.id)}
                className="px-3 py-2 rounded-xl border border-[#4e342e]/25 text-xs font-bold hover:bg-[#F8FAFC] dark:hover:bg-[#09090B]"
              >
                Câu tiếp theo
              </button>
            )}
            <button
              type="submit"
              disabled={isGrading || isMastered || isSameAsPrev || !draftText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-45 text-white text-xs font-extrabold"
            >
              {isGrading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{isGrading ? 'Đang chấm...' : 'Chấm câu'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Grade Feedback */}
      {lastGrade?.grade && (
        <div className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
          lastGrade.grade.passed
            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800/60'
            : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800/60'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold">
            <span className="inline-flex items-center gap-1.5">
              {lastGrade.grade.passed ? <CheckCircle className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-rose-600" />}
              {lastGrade.grade.summaryVi}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-[#18181B] border font-extrabold">
              <Coins className="w-3.5 h-3.5 text-amber-500" />
              {lastGrade.coinDelta > 0 ? `+${lastGrade.coinDelta} Xu` : '0 Xu cộng thêm'}
            </span>
          </div>
          {Array.isArray(lastGrade.grade.errors) && lastGrade.grade.errors.length > 0 && (
            <ul className="list-disc pl-4 space-y-0.5 text-rose-800 dark:text-rose-200">
              {lastGrade.grade.errors.map((err, i) => <li key={i}>{err}</li>)}
            </ul>
          )}
          {lastGrade.grade.suggestion && (
            <p className="inline-flex items-center gap-1 text-[#0F172A] dark:text-[#FAFAFA]">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>{lastGrade.grade.suggestion}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
