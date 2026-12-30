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

/**
 * Translation workflow styled like theieltsdictionary.com:
 * Prior English sentences flow naturally above the highlighted Vietnamese sentence.
 */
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
        Chọn một chuỗi bài luận trên bản đồ để bắt đầu dịch câu.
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
    <div className="bg-white dark:bg-[#18181B] rounded-xl border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-bold">
              {activeSentence.section} · Câu {activeSentence.order}/{sentences.length}
            </span>
            {activeSentence.actionLabel && (
              <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                {activeSentence.actionLabel}
              </span>
            )}
          </div>
          <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] mt-1.5">
            {chain.title}
          </h3>
        </div>
        <div className="px-2.5 py-1 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
          Điểm hiện tại: {curScore}/10 Xu
        </div>
      </div>

      {/* Prior translated sentences flow */}
      {priorSentences.length > 0 && (
        <div className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2 max-h-40 overflow-y-auto">
          <p className="text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#A1A1AA]">
            Mạch bài luận đã dịch (bấm câu chưa 10/10 để viết lại):
          </p>
          <div className="space-y-1.5 text-xs leading-relaxed text-[#0F172A] dark:text-[#FAFAFA]">
            {priorSentences.map(ps => {
              const sc = Number(sentenceScores?.[ps.id] || 0);
              const text = sentenceTexts?.[ps.id];
              return (
                <button
                  key={ps.id}
                  type="button"
                  onClick={() => onSelectSentence?.(ps.id)}
                  className="w-full text-left flex items-start justify-between gap-2 px-2 py-1 rounded hover:bg-white dark:hover:bg-[#18181B] transition-colors"
                >
                  <span className={text ? 'text-[#0F172A] dark:text-[#FAFAFA]' : 'italic text-[#475569] dark:text-[#A1A1AA]'}>
                    {ps.order}. {text || '(Chưa dịch câu này)'}
                  </span>
                  <span className={`shrink-0 px-1.5 py-0.5 rounded text-xs font-bold tabular-nums border ${
                    sc >= 9
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                      : sc >= 6
                      ? 'bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                  }`}>
                    {sc}/10
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Vietnamese sentence prompt */}
      <div className="p-4 rounded-lg bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 space-y-1.5">
        <p className="text-xs font-bold uppercase text-amber-800 dark:text-amber-300">
          Dịch câu sau sang tiếng Anh IELTS:
        </p>
        <p className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed">
          {activeSentence.vi}
        </p>
      </div>

      {/* Hint buttons (disabled inside tournament mode) */}
      {!isTournamentMode && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={Boolean(buyingHint)}
            onClick={() => handleHintClick('vocab')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] hover:border-[#0369A1]"
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
            <span>{vocabUnlocked ? 'Đã mở Gợi ý từ vựng' : `Gợi ý từ vựng (${ESSAY_TOWN_HINT_COSTS.vocab} Xu)`}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(buyingHint)}
            onClick={() => handleHintClick('frame')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] hover:border-[#0369A1]"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
            <span>{frameUnlocked ? 'Đã mở Khung câu' : `Khung câu (${ESSAY_TOWN_HINT_COSTS.frame} Xu)`}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(buyingHint)}
            onClick={() => handleHintClick('model')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] hover:border-emerald-600"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              {modelUnlocked
                ? 'Đã mở Câu mẫu cứu trợ'
                : freeRescueReady
                ? 'Câu mẫu cứu trợ (Miễn phí!)'
                : `Câu mẫu (${ESSAY_TOWN_HINT_COSTS.model} Xu)`}
            </span>
          </button>
        </div>
      )}

      {/* Unlocked hint boxes */}
      {!isTournamentMode && (vocabUnlocked || frameUnlocked || modelUnlocked) && (
        <div className="space-y-2 text-xs">
          {vocabUnlocked && (
            <div className="p-2.5 rounded-md bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 text-[#0F172A] dark:text-[#FAFAFA]">
              <strong className="text-[#0369A1] dark:text-[#38BDF8]">Gợi ý từ vựng:</strong> {activeSentence.vocabHint}
            </div>
          )}
          {frameUnlocked && (
            <div className="p-2.5 rounded-md bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 text-[#0F172A] dark:text-[#FAFAFA]">
              <strong className="text-indigo-700 dark:text-indigo-300">Khung câu:</strong> {activeSentence.frameHint}
            </div>
          )}
          {modelUnlocked && (
            <div className="p-2.5 rounded-md bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-[#0F172A] dark:text-[#FAFAFA] select-none">
              <strong className="text-emerald-700 dark:text-emerald-300">Câu mẫu cứu trợ (khóa copy-paste):</strong> {activeSentence.modelEn}
            </div>
          )}
        </div>
      )}

      {/* Translation input form */}
      {isMastered ? (
        <div
          data-testid="sentence-mastered-banner"
          className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border-2 border-emerald-500/70 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="space-y-1 text-emerald-900 dark:text-emerald-200">
            <p className="font-extrabold inline-flex items-center gap-1.5 text-sm">
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              <span>Câu này đã đạt tối đa 10/10 Xu!</span>
            </p>
            <p className="opacity-90">
              Hệ thống đã khóa nộp lại để tránh lặp đáp án.
              {sentenceTexts?.[activeSentence.id] ? ` Bản đạt điểm cao nhất: "${sentenceTexts[activeSentence.id]}"` : ''}
            </p>
          </div>
          {nextUnfinished && (
            <button
              type="button"
              onClick={() => onSelectSentence?.(nextUnfinished.id)}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0"
            >
              Sang câu chưa xong (#{nextUnfinished.order}) &rarr;
            </button>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div className="relative">
            <textarea
              rows={3}
              disabled={isMastered}
              value={draftText}
              onChange={e => setDraftText(e.target.value)}
              onPaste={e => {
                if (blockPaste) {
                  e.preventDefault();
                  setPasteNotice(isTournamentMode ? 'Đấu giải khóa dán văn bản từ bên ngoài.' : 'Đã mở câu mẫu nên khóa dán văn bản để bạn tự gõ nhớ từ.');
                }
              }}
              placeholder={sentenceTexts?.[activeSentence.id]
                ? `Viết lại câu hay hơn để ăn thêm Xu chênh lệch (bản cũ: "${sentenceTexts[activeSentence.id].slice(0, 60)}...")`
                : 'Nhập bản dịch tiếng Anh chuẩn IELTS của bạn tại đây...'}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#CBD5E1] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] text-sm text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]"
            />
            {isSameAsPrev && (
              <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                Nội dung giống hệt bản cũ: hãy sửa lỗi hoặc nâng cấp câu để nhận thêm Xu chênh lệch.
              </p>
            )}
            {blockPaste && (
              <div className="flex items-center gap-1 mt-1 text-xs text-amber-700 dark:text-amber-300">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>{pasteNotice || (isTournamentMode ? 'Chế độ Đấu Giải: Khóa paste từ ngoài.' : 'Đang khóa paste để tự gõ lại câu mẫu.')}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#475569] dark:text-[#A1A1AA]">
              Tối đa 10 Xu/câu · Mỗi câu chỉ tính thưởng &amp; tăng tốc khi đạt mốc điểm mới cao hơn.
            </span>
            <button
              type="submit"
              disabled={isGrading || isMastered || isSameAsPrev || !draftText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              {isGrading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{isGrading ? 'Đang chấm...' : 'Chấm câu & Vận hành máy'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Grading result card */}
      {lastGrade && (
        <div
          data-testid="essaytown-grade-result"
          className={`p-3.5 rounded-lg border space-y-2 text-xs ${
            lastGrade.grade?.score >= 9
              ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
              : lastGrade.grade?.score >= 6
              ? 'bg-sky-50/80 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/60'
              : lastGrade.grade?.score >= 1
              ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60'
              : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-sm text-[#0F172A] dark:text-[#FAFAFA] inline-flex items-center gap-1.5">
              {lastGrade.grade?.passed ? (
                <CheckCircle className="w-4 h-4 text-emerald-600" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600" />
              )}
              Điểm chất lượng: {lastGrade.grade?.score ?? 0}/10 Xu ({lastGrade.grade?.level})
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] font-bold text-amber-700 dark:text-amber-300 tabular-nums">
              <Coins className="w-3.5 h-3.5" />
              +{lastGrade.coinDelta ?? 0} Xu
              <span className="text-[#475569] dark:text-[#A1A1AA] font-semibold">
                · {lastGrade.grade?.gradedBy === 'ai' ? 'AI IELTS' : 'Quy tắc'}
              </span>
              {lastGrade.grade?.cached ? ' · Cache' : ''}
            </span>
          </div>
          {lastGrade.productAwarded && (
            <p className="font-semibold text-emerald-700 dark:text-emerald-300">
              Thu hoạch thêm: +{lastGrade.productAwarded.qty} {lastGrade.productAwarded.label}!
            </p>
          )}
          {Array.isArray(lastGrade.grade?.errors) && lastGrade.grade.errors.length > 0 && (
            <ul className="list-disc pl-4 space-y-0.5 text-rose-800 dark:text-rose-200">
              {lastGrade.grade.errors.map((err, i) => <li key={i}>{err}</li>)}
            </ul>
          )}
          {lastGrade.grade?.suggestionVi && (
            <p className="text-[#0F172A] dark:text-[#FAFAFA]">{lastGrade.grade.suggestionVi}</p>
          )}
        </div>
      )}
    </div>
  );
}
