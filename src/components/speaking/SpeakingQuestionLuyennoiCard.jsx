import { useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  Download,
  FileAudio,
  Pause,
  Play,
  Volume2
} from 'lucide-react';
import {
  analyzeTranscriptFluency,
  buildFluencyHighlightSegments,
  buildTranscriptCorrectionSegments
} from '../../utils/speakingAiEngine';

export default function SpeakingQuestionLuyennoiCard({
  rec,
  idx = 0,
  totalCount = 1,
  attemptCriteria = {},
  canShowApprovedScores = true
}) {
  const [activeTab, setActiveTab] = useState('fixes'); // 'fixes' | 'fluency'
  const [showUpgradeDrawer, setShowUpgradeDrawer] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef(null);

  if (!rec) return null;

  const qBandNum = Number(rec.band ?? 0);
  const qBandLabel = Number.isFinite(qBandNum) ? qBandNum.toFixed(1) : '0.0';
  const qCrit = rec.criteria || {};
  const fcVal = qCrit.fc ?? (qBandNum > 0 ? attemptCriteria?.fc ?? qBandNum : 0);
  const lrVal = qCrit.lr ?? (qBandNum > 0 ? attemptCriteria?.lr ?? qBandNum : 0);
  const graVal = qCrit.gra ?? (qBandNum > 0 ? attemptCriteria?.gra ?? qBandNum : 0);
  const prVal = qCrit.pr ?? (qBandNum > 0 ? attemptCriteria?.pr ?? qBandNum : 0);

  const txSegments = buildTranscriptCorrectionSegments(rec.transcript || '', rec.grammarVocabularyFixes || []);
  const fluencySegments = buildFluencyHighlightSegments(rec.transcript || '');
  const computedFluency = analyzeTranscriptFluency(rec.transcript || '', rec.durationSec || 0);
  const fm = rec.fluencyMetrics || computedFluency;
  const upgrades = Array.isArray(rec.vocabularyUpgrades) ? rec.vocabularyUpgrades : [];

  const togglePlayAudio = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 space-y-3.5 min-w-0">
      {/* Prompt & Action Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
            <span className="px-2 py-0.5 rounded-md bg-[#F0F9FF] dark:bg-sky-950/40 border border-[#BAE6FD] dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-bold uppercase">
              Part {rec.part || 1} · Câu {idx + 1}/{totalCount}
            </span>
            {rec.topic && <span className="truncate">{rec.topic}</span>}
            <span className="tabular-nums">· {rec.durationSec || 0}s</span>
          </div>
          <h3 className="font-bold text-[#0F172A] dark:text-[#FAFAFA] text-sm sm:text-base leading-snug break-words">
            {rec.prompt}
          </h3>
        </div>

        {canShowApprovedScores && (
          <button
            type="button"
            onClick={() => setShowUpgradeDrawer(v => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline underline-offset-4 shrink-0 py-1"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{showUpgradeDrawer ? 'Ẩn gợi ý cải thiện' : 'Cải thiện câu này'}</span>
          </button>
        )}
      </div>

      {/* Main Speaking Feedback Card */}
      <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] p-3.5 sm:p-4 space-y-3.5 min-w-0">
        <div className="flex items-center justify-between gap-3 flex-wrap min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap min-w-0 max-w-full">
            {rec.audioUrl ? (
              <>
                <audio
                  ref={audioRef}
                  src={rec.audioUrl}
                  onEnded={() => setIsPlaying(false)}
                  onPause={() => setIsPlaying(false)}
                  onPlay={() => setIsPlaying(true)}
                  className="hidden w-full max-w-full min-w-0"
                />
                <button
                  type="button"
                  onClick={togglePlayAudio}
                  aria-label={isPlaying ? 'Tạm dừng bản ghi âm' : 'Nghe lại bản ghi âm'}
                  className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-[#0369A1] dark:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8] flex items-center justify-center hover:bg-[#F0F9FF] dark:hover:bg-sky-950/40 transition-colors shrink-0"
                >
                  {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                </button>
                <a
                  href={rec.audioUrl}
                  download={`speaking-part${rec.part || 1}-q${idx + 1}.webm`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> Tải Ghi Âm
                </a>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                <FileAudio className="w-3.5 h-3.5" />
                {rec.durationSec > 0 ? 'Audio đang đồng bộ' : 'Chưa thu âm câu này'}
              </span>
            )}
          </div>

          {canShowApprovedScores ? (
            <div
              className="w-11 h-11 rounded-full bg-emerald-600 text-white font-bold text-sm flex items-center justify-center border border-emerald-700/40 tabular-nums shrink-0"
              title="Band câu này"
            >
              {qBandLabel}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 text-xs font-semibold shrink-0">
              <Clock className="w-3.5 h-3.5" /> Ms. Như đang check
            </span>
          )}
        </div>

        {!canShowApprovedScores ? (
          <div className="space-y-2">
            {rec.transcript ? (
              <div className="text-sm text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed font-medium bg-white dark:bg-[#18181B] rounded-md p-3.5 border border-[#E2E8F0] dark:border-[#27272A] break-words">
                <span className="text-xs font-semibold uppercase text-[#475569] dark:text-[#A1A1AA] block mb-1">
                  Nội dung ghi âm đã nộp:
                </span>
                {rec.transcript}
              </div>
            ) : null}
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              File ghi âm đã lưu. Điểm số và sửa lỗi chi tiết sẽ hiển thị sau khi Ms. Như duyệt bài.
            </p>
          </div>
        ) : (
        <>
        {/* Tabs: Sửa lỗi | Trôi chảy */}
        <div className="flex items-center gap-5 border-b border-[#E2E8F0] dark:border-[#27272A]">
          {[
            { id: 'fixes', label: `Sửa lỗi${(rec.grammarVocabularyFixes || []).length > 0 ? ` (${rec.grammarVocabularyFixes.length})` : ''}` },
            { id: 'fluency', label: 'Trôi chảy' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pb-2 text-xs sm:text-sm font-bold border-b-2 transition-colors -mb-px ${
                activeTab === tab.id
                  ? 'border-[#0369A1] dark:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8]'
                  : 'border-transparent text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Sửa lỗi (Inline red strikethrough + green correction chips) */}
        {activeTab === 'fixes' && (
          <div className="space-y-3">
            {rec.transcript ? (
              <div className="text-sm sm:text-[15px] text-[#0F172A] dark:text-[#FAFAFA] leading-8 font-medium bg-white dark:bg-[#18181B] rounded-md p-3.5 sm:p-4 border border-[#E2E8F0] dark:border-[#27272A] break-words">
                {txSegments.segments.map((seg, sIdx) => {
                  if (seg.type !== 'correction') {
                    return <span key={sIdx}>{seg.text}</span>;
                  }
                  return (
                    <span key={sIdx} className="inline-flex flex-wrap items-center gap-1 mx-0.5 align-baseline">
                      <del
                        className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 line-through decoration-rose-600 font-semibold"
                        title={seg.reason || 'Cần sửa lại'}
                      >
                        {seg.matchedText}
                      </del>
                      <span
                        className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 font-bold"
                        title={seg.reason || 'Gợi ý chuẩn xác hơn'}
                      >
                        {seg.corrected}
                      </span>
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] italic">
                Chưa có bản chép lời cho câu trả lời này.
              </p>
            )}

            {Array.isArray(rec.grammarVocabularyFixes) && rec.grammarVocabularyFixes.length > 0 && (
              <div className="space-y-1.5">
                {rec.grammarVocabularyFixes.map((fix, fIdx) => (
                  <div
                    key={fIdx}
                    className="text-xs bg-white dark:bg-[#18181B] p-2.5 rounded-md border border-[#E2E8F0] dark:border-[#27272A] flex flex-wrap items-baseline gap-1.5 break-words"
                  >
                    <del className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 font-semibold">
                      {fix.original}
                    </del>
                    <span className="text-[#475569] dark:text-[#A1A1AA] font-bold">→</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 font-bold">
                      {fix.corrected}
                    </span>
                    {fix.reason && (
                      <span className="text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                        - {fix.reason}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {rec.feedback && (
              <div className="text-xs text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed bg-white dark:bg-[#18181B] p-3 rounded-md border border-[#E2E8F0] dark:border-[#27272A]">
                <strong className="text-[#0369A1] dark:text-[#38BDF8]">Nhận xét AI: </strong>
                {rec.feedback}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Trôi chảy (Fluency, pace, filler/pause analysis) */}
        {activeTab === 'fluency' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-[#E2E8F0] dark:bg-[#27272A] rounded-md border border-[#E2E8F0] dark:border-[#27272A] overflow-hidden">
              <div className="bg-white dark:bg-[#18181B] p-2.5 min-w-0">
                <span className="text-xs font-semibold uppercase text-[#475569] dark:text-[#A1A1AA] block">Tốc độ nói</span>
                <strong className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                  {fm.wpm > 0 ? `~${fm.wpm} từ/phút` : `${rec.durationSec || 0}s`}
                </strong>
              </div>
              <div className="bg-white dark:bg-[#18181B] p-2.5 min-w-0">
                <span className="text-xs font-semibold uppercase text-[#475569] dark:text-[#A1A1AA] block">Từ đệm / Ngập ngừng</span>
                <strong className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                  {fm.fillerCount || 0} từ · {fm.pauseCount || 0} điểm ngừng
                </strong>
              </div>
              <div className="col-span-2 sm:col-span-1 bg-white dark:bg-[#18181B] p-2.5 min-w-0">
                <span className="text-xs font-semibold uppercase text-[#475569] dark:text-[#A1A1AA] block">Đánh giá nhịp độ</span>
                <strong className="text-xs font-bold text-[#0369A1] dark:text-[#38BDF8]">
                  {fm.paceNote || fm.paceLabel || 'Nhịp nói tự nhiên'}
                </strong>
              </div>
            </div>

            {rec.transcript && (
              <div className="text-sm text-[#0F172A] dark:text-[#FAFAFA] leading-8 bg-white dark:bg-[#18181B] rounded-md p-3.5 border border-[#E2E8F0] dark:border-[#27272A] break-words">
                {fluencySegments.map((seg, fIdx) =>
                  seg.type === 'text' ? (
                    <span key={fIdx}>{seg.text}</span>
                  ) : (
                    <span
                      key={fIdx}
                      className={`inline-block px-1.5 py-0.5 mx-0.5 rounded text-xs font-bold ${
                        seg.type === 'pause'
                          ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200'
                          : 'bg-rose-100 text-rose-900 dark:bg-rose-950/70 dark:text-rose-200'
                      }`}
                    >
                      {seg.text}
                    </span>
                  )
                )}
              </div>
            )}

            {(fm.comment || rec.feedback) && (
              <div className="text-xs text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed bg-white dark:bg-[#18181B] p-3 rounded-md border border-[#E2E8F0] dark:border-[#27272A] flex items-start gap-2">
                <Volume2 className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                <span>{fm.comment || rec.feedback}</span>
              </div>
            )}
          </div>
        )}

        {/* Per-question 4-criteria badges */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {[
            { label: 'Trôi chảy', val: fcVal },
            { label: 'Từ vựng', val: lrVal },
            { label: 'Ngữ pháp', val: graVal },
            { label: 'Phát âm', val: prVal }
          ].map(crit => (
            <span
              key={crit.label}
              className="px-2.5 py-1 rounded-md bg-[#F0F9FF] dark:bg-sky-950/40 border border-[#BAE6FD] dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-semibold tabular-nums"
            >
              {crit.label}: {crit.val ?? '-'}
            </span>
          ))}
        </div>
        </>
        )}
      </div>

      {/* Collapsible Band 8.0+ Recommendation & Lexical Upgrade Drawer ("Cải thiện câu này") */}
      {canShowApprovedScores && showUpgradeDrawer && (
        <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 p-4 space-y-3">
          {rec.upgradedSample ? (
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block mb-1.5">
                Phiên Bản Đề Xuất Nâng Lên Band 8.0+:
              </span>
              <p className="text-xs sm:text-sm text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed font-medium bg-white dark:bg-[#18181B] p-3 rounded-md border border-emerald-200 dark:border-emerald-800/50">
                {rec.upgradedSample}
              </p>
            </div>
          ) : upgrades.length === 0 ? (
            <p className="text-xs text-emerald-800 dark:text-emerald-300 italic">
              Chưa có bài mẫu nâng Band cho câu này. Cấu hình Gemini API Key trong tài khoản Giáo viên để AI chấm và gợi ý mẫu Band 8.0+.
            </p>
          ) : null}

          {upgrades.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0369A1] dark:text-[#38BDF8] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" /> Từ Vựng &amp; Collocations Đề Xuất Thay Thế:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {upgrades.map((up, uIdx) => (
                  <div
                    key={uIdx}
                    className="p-2.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs space-y-0.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {up.basic && <span className="text-[#475569] dark:text-[#A1A1AA] line-through">{up.basic}</span>}
                      {up.basic && <span className="text-[#475569] dark:text-[#A1A1AA]">→</span>}
                      <strong className="text-[#0369A1] dark:text-[#38BDF8]">{up.upgraded}</strong>
                      {up.ipa && <span className="text-xs font-mono text-[#475569] dark:text-[#A1A1AA]">{up.ipa}</span>}
                    </div>
                    {up.meaning && <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">{up.meaning}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
