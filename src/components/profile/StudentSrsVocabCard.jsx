import { useMemo, useState } from 'react';
import {
  BookOpen,
  Brain,
  CheckCircle2,
  Plus,
  RotateCw,
  Trash2
} from 'lucide-react';
import {
  SRS_SOURCE_META,
  getSrsDueSummary,
  previewSm2Intervals
} from '../../utils/srsEngine';

export default function StudentSrsVocabCard({
  cards = [],
  dispatchSyncAction,
  showToast,
  cardClassName = 'bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A]'
}) {
  const [nowMs] = useState(() => Date.now());
  const [mode, setMode] = useState('review'); // 'review' | 'list'
  const [flipped, setFlipped] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newWord, setNewWord] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [busy, setBusy] = useState(false);

  const summary = useMemo(() => getSrsDueSummary(cards, nowMs), [cards, nowMs]);
  const currentCard = summary.dueCards[0] || null;
  const intervals = useMemo(
    () => (currentCard ? previewSm2Intervals(currentCard, nowMs) : null),
    [currentCard, nowMs]
  );

  const handleReview = async (rating) => {
    if (!currentCard || busy) return;
    setBusy(true);
    try {
      const snap = await dispatchSyncAction?.('REVIEW_SRS_CARD', {
        cardId: currentCard.id,
        rating
      });
      if (snap) {
        setFlipped(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddManual = async (e) => {
    e.preventDefault();
    const w = newWord.trim();
    if (!w) {
      showToast?.('Vui lòng nhập từ hoặc cụm từ cần nhớ!', 'error');
      return;
    }
    setBusy(true);
    try {
      const snap = await dispatchSyncAction?.('UPSERT_SRS_CARD', {
        card: {
          word: w,
          meaning: newMeaning.trim(),
          source: 'manual'
        }
      });
      if (snap) {
        setNewWord('');
        setNewMeaning('');
        setShowAddForm(false);
        showToast?.(`Đã lưu "${w}" vào bộ thẻ ôn tập SM-2!`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (cardId) => {
    if (!cardId || busy) return;
    setBusy(true);
    try {
      await dispatchSyncAction?.('DELETE_SRS_CARD', { cardId });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${cardClassName} p-5 sm:p-6 mb-6 space-y-4`}>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3.5 border-b border-[#E2E8F0] dark:border-[#27272A]">
        <div>
          <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
            <Brain className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
            <span>Thẻ Ghi Nhớ Từ Vựng Thông Minh (SRS SM-2)</span>
            {summary.dueCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-bold tabular-nums">
                Cần ôn hôm nay: {summary.dueCount}
              </span>
            )}
          </h2>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
            Tự động gom từ bạn bôi đen trong bài Reading/Writing và từ trả lời sai ở Đấu Trường vào lịch ôn giãn cách SM-2.
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowAddForm(prev => !prev)}
            className="px-2.5 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] hover:bg-slate-100 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm từ
          </button>
          <button
            type="button"
            onClick={() => setMode(mode === 'review' ? 'list' : 'review')}
            className="px-2.5 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-semibold inline-flex items-center gap-1"
          >
            <BookOpen className="w-3.5 h-3.5" />
            {mode === 'review' ? `Danh sách (${summary.totalCount})` : `Ôn hôm nay (${summary.dueCount})`}
          </button>
        </div>
      </div>

      {/* Add Manual Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddManual}
          className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] grid grid-cols-1 sm:grid-cols-12 gap-2"
        >
          <input
            type="text"
            value={newWord}
            onChange={e => setNewWord(e.target.value)}
            placeholder="Từ / cụm từ tiếng Anh..."
            className="sm:col-span-5 px-3 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
          />
          <input
            type="text"
            value={newMeaning}
            onChange={e => setNewMeaning(e.target.value)}
            placeholder="Nghĩa tiếng Việt / ví dụ ngắn..."
            className="sm:col-span-5 px-3 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA]"
          />
          <button
            type="submit"
            disabled={busy}
            className="sm:col-span-2 py-2 px-3 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
          >
            Lưu thẻ
          </button>
        </form>
      )}

      {/* Compact Stats Strip */}
      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#A1A1AA]">Cần ôn hôm nay</p>
          <p className="text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">{summary.dueCount}</p>
        </div>
        <div className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#A1A1AA]">Tổng số thẻ</p>
          <p className="text-lg font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA]">{summary.totalCount}</p>
        </div>
        <div className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#A1A1AA]">Đã thuộc vững</p>
          <p className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{summary.masteredCount}</p>
        </div>
      </div>

      {mode === 'review' ? (
        !currentCard ? (
          <div className="py-7 px-4 text-center rounded-lg bg-emerald-50/50 dark:bg-emerald-950/15 border border-emerald-200 dark:border-emerald-800/60 space-y-1.5">
            <CheckCircle2 className="w-7 h-7 mx-auto text-emerald-600 dark:text-emerald-400" />
            <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
              {summary.totalCount > 0
                ? 'Xuất sắc! Bạn đã ôn hết toàn bộ thẻ từ vựng đến hạn hôm nay.'
                : 'Chưa có thẻ từ vựng nào. Hãy bôi đen từ trong bài Reading/Writing hoặc chơi Đấu Trường để tự động lưu thẻ!'}
            </p>
          </div>
        ) : (
          <div className="rounded-lg p-4 sm:p-5 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                  (SRS_SOURCE_META[currentCard.source] || SRS_SOURCE_META.manual).badgeCls
                }`}
              >
                Nguồn: {(SRS_SOURCE_META[currentCard.source] || SRS_SOURCE_META.manual).label}
                {currentCard.topic ? ` · ${currentCard.topic}` : ''}
              </span>
              <span className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] tabular-nums">
                Ôn lần #{currentCard.repetitions + 1} · EF {currentCard.easeFactor}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setFlipped(prev => !prev)}
              className="w-full py-6 px-4 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-center space-y-2 hover:border-[#0369A1] transition-colors"
            >
              <p className="text-xl sm:text-2xl font-extrabold text-[#0F172A] dark:text-[#FAFAFA]">
                {currentCard.word}
              </p>
              {currentCard.context && (
                <p className="text-xs italic text-[#64748B] dark:text-[#A1A1AA] max-w-xl mx-auto line-clamp-2">
                  &ldquo;{currentCard.context}&rdquo;
                </p>
              )}
              {flipped ? (
                <div className="pt-3 mt-3 border-t border-[#E2E8F0] dark:border-[#27272A]">
                  <p className="text-sm font-bold text-[#0369A1] dark:text-[#38BDF8]">
                    {currentCard.meaning || '(Chưa có ghi chú nghĩa — hãy tự nhẩm nghĩa & đặt câu ví dụ)'}
                  </p>
                </div>
              ) : (
                <p className="text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1 pt-2">
                  <RotateCw className="w-3 h-3" /> Bấm vào thẻ để lật xem nghĩa
                </p>
              )}
            </button>

            {flipped && intervals && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'again', label: 'Quên', days: intervals.again, cls: 'bg-rose-600 hover:bg-rose-700 text-white' },
                  { id: 'hard', label: 'Khó', days: intervals.hard, cls: 'bg-amber-500 hover:bg-amber-600 text-zinc-950' },
                  { id: 'good', label: 'Nhớ', days: intervals.good, cls: 'bg-[#0369A1] hover:bg-[#075985] text-white' },
                  { id: 'easy', label: 'Rất dễ', days: intervals.easy, cls: 'bg-emerald-600 hover:bg-emerald-700 text-white' }
                ].map(btn => (
                  <button
                    key={btn.id}
                    type="button"
                    disabled={busy}
                    onClick={() => handleReview(btn.id)}
                    className={`py-2 px-3 rounded-md text-xs font-bold transition disabled:opacity-50 ${btn.cls}`}
                  >
                    {btn.label} ({btn.days} ngày)
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      ) : (
        <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
          {summary.allCards.length === 0 ? (
            <p className="text-xs text-center text-[#64748B] py-6">Chưa có thẻ nào.</p>
          ) : (
            summary.allCards.map(c => {
              const isDue = c.dueAtMs <= nowMs;
              const srcMeta = SRS_SOURCE_META[c.source] || SRS_SOURCE_META.manual;
              return (
                <div
                  key={c.id}
                  className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{c.word}</span>
                      <span className={`px-1.5 py-0.2 rounded text-[10px] font-semibold border ${srcMeta.badgeCls}`}>
                        {srcMeta.label}
                      </span>
                      <span
                        className={`text-[10px] font-semibold ${
                          isDue ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {isDue ? '• Cần ôn hôm nay' : `• Ôn lại sau ${Math.max(1, c.intervalDays)}N`}
                      </span>
                    </div>
                    {c.meaning && (
                      <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] truncate">{c.meaning}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
                    className="p-1.5 rounded text-[#64748B] hover:text-rose-600 shrink-0"
                    title="Xóa thẻ"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
