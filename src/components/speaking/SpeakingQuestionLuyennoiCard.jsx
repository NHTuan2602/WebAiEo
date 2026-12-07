import { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileAudio,
  Pause,
  Play,
  Sparkles,
  Volume2
} from 'lucide-react';
import {
  analyzeTranscriptFluency,
  buildFluencyHighlightSegments,
  buildTranscriptCorrectionSegments
} from '../../utils/speakingAiEngine';
import { speakWord, stopSpeakingWord } from '../../utils/mediaHelpers';

function getBandPillClass(score) {
  const n = Number(score);
  if (!Number.isFinite(n) || n <= 0) {
    return 'bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-200';
  }
  if (n >= 7.0) return 'bg-emerald-500 text-white';
  if (n >= 6.0) return 'bg-sky-500 text-white';
  if (n >= 5.0) return 'bg-amber-500 text-slate-950';
  return 'bg-rose-500 text-white';
}

function stripMarkdownBold(text = '') {
  return String(text || '').replace(/\*\*(.+?)\*\*/g, '$1').trim();
}

/**
 * Renders an upgraded Speaking model answer with bolded high-scoring collocations
 * (supports both **markdown bold** from AI and matching phrases from vocabularyUpgrades).
 */
function renderBoldedModelAnswer(rawText = '', collocationPhrases = []) {
  const text = String(rawText || '').trim();
  if (!text) return null;

  // 1. If AI already wrapped key phrases in **...**, render them directly as bold
  if (/\*\*[^*]+\*\*/.test(text)) {
    const tokens = text.split(/(\*\*[^*]+\*\*)/g);
    return tokens.map((tok, i) => {
      if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
        return (
          <strong key={i} className="font-extrabold text-[#0F172A] dark:text-white">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      return <span key={i}>{tok}</span>;
    });
  }

  // 2. Otherwise auto-bold any matching collocation phrases from vocabularyUpgrades
  const phrases = (Array.isArray(collocationPhrases) ? collocationPhrases : [])
    .map(p => String(p || '').trim())
    .filter(p => p.length >= 3)
    .sort((a, b) => b.length - a.length);

  if (phrases.length === 0) return text;

  const escaped = phrases.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(re);
  const lowerSet = new Set(phrases.map(p => p.toLowerCase()));
  return parts.map((part, i) =>
    lowerSet.has(part.toLowerCase()) ? (
      <strong key={i} className="font-extrabold text-[#0F172A] dark:text-white">
        {part}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

function extractCollocationCards(rec) {
  const upgrades = Array.isArray(rec?.vocabularyUpgrades) ? rec.vocabularyUpgrades : [];
  const cards = [];
  const seen = new Set();

  for (const up of upgrades) {
    const phrase = String(up?.upgraded || up?.phrase || '').trim();
    if (!phrase) continue;
    const key = phrase.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cards.push({
      phrase,
      meaning: String(up?.meaning || '').trim(),
      ipa: String(up?.ipa || '').trim(),
      basic: String(up?.basic || '').trim()
    });
  }

  // Also pull any **bolded** phrases from upgradedSample if not already in cards
  const sampleText = String(rec?.upgradedSample || '');
  const boldMatches = sampleText.match(/\*\*([^*]{3,60})\*\*/g) || [];
  for (const raw of boldMatches) {
    const phrase = raw.slice(2, -2).trim();
    const key = phrase.toLowerCase();
    if (!phrase || seen.has(key)) continue;
    seen.add(key);
    cards.push({ phrase, meaning: 'Cụm từ ăn điểm Band cao', ipa: '', basic: '' });
  }

  return cards.slice(0, 8);
}

export default function SpeakingQuestionLuyennoiCard({
  rec,
  idx = 0,
  totalCount = 1,
  attemptCriteria = {},
  canShowApprovedScores = true
}) {
  const [criterionTab, setCriterionTab] = useState('gra'); // 'fc' | 'lr' | 'gra' | 'pr'
  const [activeFixKey, setActiveFixKey] = useState(null);
  const [showSentenceImprover, setShowSentenceImprover] = useState(false);
  const [sampleStyleTab, setSampleStyleTab] = useState('standard'); // 'standard' | 'natural'
  const [isPlayingRec, setIsPlayingRec] = useState(false);
  const [speakingTtsKey, setSpeakingTtsKey] = useState('');
  const audioRef = useRef(null);

  const qBandNum = Number(rec?.band ?? 0);
  const qBandLabel = Number.isFinite(qBandNum) ? qBandNum.toFixed(1) : '0.0';
  const qCrit = rec?.criteria || {};
  const fcVal = Number(qCrit.fc ?? (qBandNum > 0 ? attemptCriteria?.fc ?? qBandNum : 0));
  const lrVal = Number(qCrit.lr ?? (qBandNum > 0 ? attemptCriteria?.lr ?? qBandNum : 0));
  const graVal = Number(qCrit.gra ?? (qBandNum > 0 ? attemptCriteria?.gra ?? qBandNum : 0));
  const prVal = Number(qCrit.pr ?? (qBandNum > 0 ? attemptCriteria?.pr ?? qBandNum : 0));

  const allFixes = useMemo(
    () => (Array.isArray(rec?.grammarVocabularyFixes) ? rec.grammarVocabularyFixes : []),
    [rec?.grammarVocabularyFixes]
  );

  // Filter fixes by active criterion tab (if the selected tab has specific tagged fixes, show those; otherwise show all fixes so student never sees an empty highlight when errors exist)
  const activeTabFixes = useMemo(() => {
    const exact = allFixes.filter(f => String(f?.criterion || '').toLowerCase() === criterionTab);
    if (exact.length > 0) return exact;
    if (criterionTab === 'gra' || criterionTab === 'lr') return allFixes;
    return [];
  }, [allFixes, criterionTab]);

  const txSegments = useMemo(
    () => buildTranscriptCorrectionSegments(rec?.transcript || '', activeTabFixes),
    [rec?.transcript, activeTabFixes]
  );
  const fluencySegments = useMemo(
    () => buildFluencyHighlightSegments(rec?.transcript || ''),
    [rec?.transcript]
  );
  const computedFluency = useMemo(
    () => analyzeTranscriptFluency(rec?.transcript || '', rec?.durationSec || 0),
    [rec?.transcript, rec?.durationSec]
  );
  const fm = rec?.fluencyMetrics || computedFluency;

  const collocationCards = useMemo(() => extractCollocationCards(rec), [rec]);
  const sentenceImprovements = useMemo(() => {
    if (Array.isArray(rec?.sentenceImprovements) && rec.sentenceImprovements.length > 0) {
      return rec.sentenceImprovements;
    }
    return allFixes.map(f => ({
      original: f.original,
      improved: f.corrected,
      reason: f.reason
    }));
  }, [rec?.sentenceImprovements, allFixes]);

  if (!rec) return null;

  const hasNaturalSample = Boolean(String(rec.naturalSample || '').trim());
  const activeSampleText =
    sampleStyleTab === 'natural' && hasNaturalSample
      ? rec.naturalSample
      : rec.upgradedSample || '';

  const togglePlayRecAudio = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().then(() => setIsPlayingRec(true)).catch(() => {});
    } else {
      el.pause();
      setIsPlayingRec(false);
    }
  };

  const handlePlayTts = (ttsKey, text, rate = 0.96) => {
    const clean = stripMarkdownBold(text);
    if (!clean) return;
    if (speakingTtsKey === ttsKey) {
      stopSpeakingWord();
      setSpeakingTtsKey('');
      return;
    }
    setSpeakingTtsKey(ttsKey);
    speakWord(clean, { rate, lang: 'en-US' });
    // Clear active indicator cleanly after estimated duration
    const estMs = Math.min(25000, Math.max(1800, clean.split(/\s+/).length * (rate < 0.85 ? 580 : 420)));
    setTimeout(() => {
      setSpeakingTtsKey(prev => (prev === ttsKey ? '' : prev));
    }, estMs);
  };

  const selectedFixObj =
    activeFixKey !== null
      ? txSegments.segments.find((s, i) => s.type === 'correction' && `${criterionTab}_${i}` === activeFixKey) || null
      : null;

  const criterionTabs = [
    { id: 'fc', label: 'Trôi chảy', short: 'FC', score: fcVal },
    { id: 'lr', label: 'Từ vựng', short: 'LR', score: lrVal },
    { id: 'gra', label: 'Ngữ pháp', short: 'GRA', score: graVal },
    { id: 'pr', label: 'Phát âm', short: 'PR', score: prVal }
  ];

  return (
    <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 sm:p-5 space-y-4 min-w-0 shadow-sm">
      {/* Top Question & Recording Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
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

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {rec.audioUrl ? (
            <>
              <audio
                ref={audioRef}
                src={rec.audioUrl}
                onEnded={() => setIsPlayingRec(false)}
                onPause={() => setIsPlayingRec(false)}
                onPlay={() => setIsPlayingRec(true)}
                className="hidden"
              />
              <button
                type="button"
                onClick={togglePlayRecAudio}
                aria-label={isPlayingRec ? 'Tạm dừng bản ghi âm' : 'Nghe lại bản ghi âm'}
                className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                {isPlayingRec ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                <span>{isPlayingRec ? 'Đang phát' : 'Nghe bài nói'}</span>
              </button>
              <a
                href={rec.audioUrl}
                download={`speaking-part${rec.part || 1}-q${idx + 1}.webm`}
                className="p-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] transition-colors"
                title="Tải file ghi âm"
              >
                <Download className="w-4 h-4" />
              </a>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-semibold">
              <FileAudio className="w-3.5 h-3.5" />
              {rec.durationSec > 0 ? 'Audio đang đồng bộ' : 'Chưa thu âm'}
            </span>
          )}

          {canShowApprovedScores ? (
            <div
              className="px-3 py-1.5 rounded-full bg-emerald-600 text-white font-extrabold text-xs sm:text-sm tabular-nums shadow-sm"
              title="Band điểm câu này"
            >
              Band {qBandLabel}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 text-xs font-semibold">
              <Clock className="w-3.5 h-3.5" /> Ms. Như đang check
            </span>
          )}
        </div>
      </div>

      {/* Pending Teacher Approval View */}
      {!canShowApprovedScores ? (
        <div className="space-y-2">
          {rec.transcript ? (
            <div className="text-sm text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed font-medium bg-[#F8FAFC] dark:bg-[#09090B] rounded-lg p-3.5 border border-[#E2E8F0] dark:border-[#27272A] break-words">
              <span className="text-xs font-semibold uppercase text-[#475569] dark:text-[#A1A1AA] block mb-1">
                Nội dung ghi âm đã nộp:
              </span>
              {rec.transcript}
            </div>
          ) : null}
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
            File ghi âm đã lưu. Điểm số, sửa lỗi chi tiết &amp; bài mẫu nâng cấp sẽ hiển thị sau khi Ms. Như duyệt bài.
          </p>
        </div>
      ) : (
        /* MODERN 2-COLUMN SPEAKING ANALYSIS LAYOUT */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT COLUMN: 4 Criteria Tabs + Student Transcript with Inline Red Strikethrough + Sentence Improver */}
          <div className="lg:col-span-6 rounded-xl bg-indigo-50/55 dark:bg-[#11131C] border border-indigo-200/70 dark:border-[#27272A] p-3.5 sm:p-4 space-y-3.5 min-w-0">
            {/* 4 Criteria Pill Tabs with Color Score Badges */}
            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-white/90 dark:bg-[#18181B] border border-indigo-100 dark:border-[#27272A]"
              role="tablist"
              aria-label="4 tiêu chí chấm Speaking"
            >
              {criterionTabs.map(tab => {
                const active = criterionTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setCriterionTab(tab.id);
                      setActiveFixKey(null);
                    }}
                    className={`px-2 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      active
                        ? 'bg-indigo-600/10 dark:bg-sky-500/15 text-[#0F172A] dark:text-white ring-1 ring-indigo-300 dark:ring-sky-500/50 shadow-sm'
                        : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    <span className="truncate">{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums ${getBandPillClass(tab.score)}`}
                    >
                      {Number.isFinite(tab.score) ? tab.score.toFixed(1) : '-'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Fluency Metrics Bar (shown on Trôi chảy tab) */}
            {criterionTab === 'fc' && (
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] px-2.5 py-2">
                  <span className="block text-[10px] font-semibold uppercase text-[#64748B] dark:text-[#A1A1AA]">Tốc độ</span>
                  <strong className="text-xs font-extrabold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                    {fm.wpm > 0 ? `~${fm.wpm} wpm` : `${rec.durationSec || 0}s`}
                  </strong>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] px-2.5 py-2">
                  <span className="block text-[10px] font-semibold uppercase text-[#64748B] dark:text-[#A1A1AA]">Từ đệm</span>
                  <strong className="text-xs font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                    {fm.fillerCount || 0} từ · {fm.pauseCount || 0} ngừng
                  </strong>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] px-2.5 py-2">
                  <span className="block text-[10px] font-semibold uppercase text-[#64748B] dark:text-[#A1A1AA]">Nhịp độ</span>
                  <strong className="text-[11px] font-bold text-[#0369A1] dark:text-[#38BDF8] line-clamp-1">
                    {fm.paceNote || fm.paceLabel || 'Ổn định'}
                  </strong>
                </div>
              </div>
            )}

            {/* Student Transcript Box with Inline Red Strikethrough & Click/Hover Explanation */}
            <div className="rounded-xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] p-3.5 sm:p-4 space-y-3">
              {rec.transcript ? (
                <div className="text-sm sm:text-[15px] text-[#0F172A] dark:text-[#FAFAFA] leading-8 font-medium break-words">
                  {criterionTab === 'fc' && activeTabFixes.length === 0
                    ? fluencySegments.map((seg, fIdx) =>
                        seg.type === 'text' ? (
                          <span key={fIdx}>{seg.text}</span>
                        ) : (
                          <del
                            key={fIdx}
                            title={
                              seg.type === 'pause'
                                ? 'Điểm ngừng ngập ngừng — nên nối ý mượt hơn'
                                : 'Từ đệm (filler word) làm giảm độ trôi chảy (FC)'
                            }
                            className="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-200 line-through decoration-rose-500 font-semibold cursor-help"
                          >
                            {seg.text}
                          </del>
                        )
                      )
                    : txSegments.segments.map((seg, sIdx) => {
                        if (seg.type !== 'correction') {
                          return <span key={sIdx}>{seg.text}</span>;
                        }
                        const fixKey = `${criterionTab}_${sIdx}`;
                        const isSelected = activeFixKey === fixKey;
                        return (
                          <button
                            key={sIdx}
                            type="button"
                            onClick={() => setActiveFixKey(prev => (prev === fixKey ? null : fixKey))}
                            title={`Sửa thành: ${seg.corrected}${seg.reason ? ` — ${seg.reason}` : ''}`}
                            className={`inline mx-0.5 px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/75 text-rose-700 dark:text-rose-200 line-through decoration-rose-600 font-semibold transition-all cursor-pointer ${
                              isSelected ? 'ring-2 ring-rose-500' : 'hover:bg-rose-200/80 dark:hover:bg-rose-900/70'
                            }`}
                          >
                            {seg.matchedText}
                          </button>
                        );
                      })}
                </div>
              ) : (
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] italic">
                  Chưa có bản chép lời cho câu trả lời này.
                </p>
              )}

              {/* Clicked Inline Error Popover Card */}
              {selectedFixObj && (
                <div className="p-3 rounded-lg bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-xs space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <del className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 font-semibold">
                      {selectedFixObj.original}
                    </del>
                    <span className="font-bold text-[#475569] dark:text-[#A1A1AA]">→</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 font-bold">
                      {selectedFixObj.corrected}
                    </span>
                  </div>
                  {selectedFixObj.reason && (
                    <p className="text-[#334155] dark:text-[#D4D4D8] leading-relaxed">{selectedFixObj.reason}</p>
                  )}
                </div>
              )}

              {/* Short helper hint when red highlights exist */}
              {activeTabFixes.length > 0 && !selectedFixObj && (
                <p className="text-[11px] text-[#64748B] dark:text-[#A1A1AA]">
                  Bấm hoặc di chuột vào các cụm <span className="text-rose-600 dark:text-rose-400 font-semibold line-through">gạch đỏ</span> để xem giải thích &amp; cách sửa đúng.
                </p>
              )}
            </div>

            {/* AI Feedback Summary */}
            {rec.feedback && (
              <div className="text-xs text-[#0F172A] dark:text-[#FAFAFA] leading-relaxed bg-white dark:bg-[#18181B] p-3 rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
                <strong className="text-[#0369A1] dark:text-[#38BDF8]">Nhận xét AI: </strong>
                {rec.feedback}
              </div>
            )}

            {/* "Cải thiện câu" Button & Expandable Weak-Sentence List */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowSentenceImprover(v => !v)}
                className="px-3.5 py-2 rounded-full bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] border border-[#CBD5E1] dark:border-[#3F3F46] text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] inline-flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-sky-400" />
                <span>
                  Cải thiện câu{sentenceImprovements.length > 0 ? ` (${sentenceImprovements.length})` : ''}
                </span>
                {showSentenceImprover ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {showSentenceImprover && (
                <div className="space-y-2 pt-1">
                  {sentenceImprovements.length === 0 ? (
                    <p className="text-xs text-[#475569] dark:text-[#A1A1AA] italic px-1">
                      Chưa ghi nhận câu yếu cụ thể cho câu hỏi này.
                    </p>
                  ) : (
                    sentenceImprovements.map((item, sIdx) => (
                      <div
                        key={sIdx}
                        className="p-3 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs space-y-1.5"
                      >
                        {item.original && (
                          <div className="flex items-start gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 font-bold shrink-0 text-[10px]">
                              Gốc
                            </span>
                            <del className="text-rose-700 dark:text-rose-300 leading-relaxed">{item.original}</del>
                          </div>
                        )}
                        {item.improved && (
                          <div className="flex items-start gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 font-bold shrink-0 text-[10px]">
                              Nâng cấp
                            </span>
                            <span className="text-emerald-800 dark:text-emerald-200 font-semibold leading-relaxed">
                              {item.improved}
                            </span>
                          </div>
                        )}
                        {item.reason && (
                          <p className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] leading-relaxed pl-1">
                            {item.reason}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Upgraded Model Answer (with TTS + Bold Collocations) & Collocation Cards Grid */}
          <div className="lg:col-span-6 space-y-3.5 min-w-0">
            {/* Upgraded Answer Card */}
            <div className="rounded-xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!activeSampleText}
                    onClick={() => handlePlayTts(`sample_${idx}_${sampleStyleTab}`, activeSampleText, 0.95)}
                    aria-label="Nghe đọc bài trả lời mẫu"
                    title="Nghe đọc bài mẫu"
                    className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors shrink-0 disabled:opacity-40 ${
                      speakingTtsKey === `sample_${idx}_${sampleStyleTab}`
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                    }`}
                  >
                    {speakingTtsKey === `sample_${idx}_${sampleStyleTab}` ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>
                  <div>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] block">
                      Bài trả lời mẫu nâng cấp
                    </span>
                    <span className="text-[11px] text-[#64748B] dark:text-[#A1A1AA]">
                      Giữ nguyên ý học sinh · Nâng Band 8.0+
                    </span>
                  </div>
                </div>

                {/* Style Tabs: Mẫu chuẩn | Tự nhiên / Gần gũi */}
                <div className="flex items-center gap-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setSampleStyleTab('standard')}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      sampleStyleTab === 'standard'
                        ? 'text-indigo-700 dark:text-sky-300 bg-indigo-50 dark:bg-sky-950/50 border border-indigo-200 dark:border-sky-800'
                        : 'text-[#64748B] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    Mẫu chuẩn
                  </button>
                  {hasNaturalSample && (
                    <button
                      type="button"
                      onClick={() => setSampleStyleTab('natural')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        sampleStyleTab === 'natural'
                          ? 'text-indigo-700 dark:text-sky-300 bg-indigo-50 dark:bg-sky-950/50 border border-indigo-200 dark:border-sky-800'
                          : 'text-[#64748B] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      Tự nhiên / Gần gũi
                    </button>
                  )}
                </div>
              </div>

              {activeSampleText ? (
                <p className="text-sm text-[#334155] dark:text-[#D4D4D8] leading-relaxed break-words">
                  {renderBoldedModelAnswer(
                    activeSampleText,
                    collocationCards.map(c => c.phrase)
                  )}
                </p>
              ) : (
                <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] italic">
                  Chưa có bài mẫu nâng cấp cho câu hỏi này. Bấm &quot;AI Chấm Lại&quot; để AI viết lại bài mẫu theo đúng ý tưởng của học sinh.
                </p>
              )}
            </div>

            {/* Collocation & High-Scoring Vocabulary Cards Grid */}
            {collocationCards.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] px-0.5">
                  Thẻ Từ Vựng / Collocation ăn điểm ({collocationCards.length})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {collocationCards.map((card, cIdx) => {
                    const normKey = `col_${idx}_${cIdx}`;
                    const slowKey = `col_slow_${idx}_${cIdx}`;
                    return (
                      <div
                        key={`${card.phrase}_${cIdx}`}
                        className="rounded-xl bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] p-3 flex flex-col justify-between gap-2 hover:border-[#0369A1]/50 dark:hover:border-[#38BDF8]/50 transition-colors"
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => handlePlayTts(normKey, card.phrase, 0.96)}
                            aria-label={`Nghe phát âm ${card.phrase}`}
                            title="Nghe phát âm chuẩn"
                            className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                              speakingTtsKey === normKey
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-white dark:bg-[#18181B] border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                            }`}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#FAFAFA] leading-snug break-words">
                              {card.phrase}
                            </p>
                            {card.ipa && (
                              <span className="text-[11px] font-mono text-[#64748B] dark:text-[#A1A1AA] block">
                                {card.ipa}
                              </span>
                            )}
                            {card.meaning && (
                              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5 leading-snug">
                                {card.meaning}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0]/70 dark:border-[#27272A]/70">
                          {card.basic ? (
                            <span className="text-[10px] text-[#64748B] dark:text-[#71717A] line-through truncate">
                              {card.basic}
                            </span>
                          ) : (
                            <span />
                          )}
                          <button
                            type="button"
                            onClick={() => handlePlayTts(slowKey, card.phrase, 0.72)}
                            className={`text-[11px] font-bold underline underline-offset-2 transition-colors shrink-0 ${
                              speakingTtsKey === slowKey
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300'
                            }`}
                            title="Nghe đọc chậm (0.72x) để luyện phát âm"
                          >
                            {speakingTtsKey === slowKey ? 'Đang đọc chậm...' : 'Luyện phát âm'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
