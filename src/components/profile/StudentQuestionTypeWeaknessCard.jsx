import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart2,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Filter,
  Headphones,
  Lightbulb,
  Target
} from 'lucide-react';
import { buildStudentQuestionTypeWeaknessStats } from '../../utils/studentWeaknessAnalytics';

const TIME_RANGE_OPTIONS = [
  { value: 0, label: 'Tất cả' },
  { value: 7, label: '7 ngày' },
  { value: 30, label: '30 ngày' },
  { value: 90, label: '90 ngày' }
];

const SORT_OPTIONS = [
  { value: 'weakest', label: 'Điểm yếu nhất trước' },
  { value: 'strongest', label: 'Vững nhất trước' },
  { value: 'most_practiced', label: 'Làm nhiều câu nhất' }
];

function getLevelVisual(level) {
  if (level === 'critical') {
    return {
      label: 'Cần ôn gấp',
      barCls: 'bg-rose-500 dark:bg-rose-500',
      pctCls: 'text-rose-700 dark:text-rose-400',
      badgeCls:
        'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70'
    };
  }
  if (level === 'warning') {
    return {
      label: 'Hay mất điểm',
      barCls: 'bg-amber-500 dark:bg-amber-400',
      pctCls: 'text-amber-700 dark:text-amber-400',
      badgeCls:
        'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
    };
  }
  return {
    label: 'Vững',
    barCls: 'bg-emerald-500 dark:bg-emerald-400',
    pctCls: 'text-emerald-700 dark:text-emerald-400',
    badgeCls:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
  };
}

export default function StudentQuestionTypeWeaknessCard({
  attempts = [],
  tests = [],
  canInspectAttemptDetails = false,
  onInspectAttempt = null,
  serverClockOffsetMs = 0,
  cardClassName = 'bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-[#27272A]'
}) {
  const [skillFilter, setSkillFilter] = useState('all');
  const [daysFilter, setDaysFilter] = useState(0);
  const [sortBy, setSortBy] = useState('weakest');
  const [onlyWeakMode, setOnlyWeakMode] = useState(false);
  const [expandedKey, setExpandedKey] = useState('');

  // Capture mount timestamp cleanly (avoids impure Date.now() call during render)
  const [nowBucketMs] = useState(() => Date.now() + (Number(serverClockOffsetMs) || 0));

  // Baseline stats (all skills + all time) so skill tabs keep accurate totals and empty-filter UX knows if data exists
  const allTimeStats = useMemo(
    () =>
      buildStudentQuestionTypeWeaknessStats({
        attempts,
        tests,
        skillFilter: 'all',
        daysFilter: 0,
        sortBy: 'weakest',
        nowMs: nowBucketMs,
        includeMissedExamples: false
      }),
    [attempts, tests, nowBucketMs]
  );

  const stats = useMemo(
    () =>
      buildStudentQuestionTypeWeaknessStats({
        attempts,
        tests,
        skillFilter,
        daysFilter,
        sortBy,
        nowMs: nowBucketMs,
        includeMissedExamples: canInspectAttemptDetails
      }),
    [attempts, tests, skillFilter, daysFilter, sortBy, nowBucketMs, canInspectAttemptDetails]
  );

  const visibleItems = useMemo(() => {
    if (!onlyWeakMode) return stats.items;
    return stats.items.filter(item => item.accuracyPct < 75);
  }, [stats.items, onlyWeakMode]);

  const weakCount = useMemo(
    () => stats.items.filter(item => item.accuracyPct < 75).length,
    [stats.items]
  );

  const primaryWeakness = stats.topWeaknesses[0] || null;
  const hasAnyHistoricalData = allTimeStats.totalQuestionsAnalyzed > 0;
  const hasActiveFilter = skillFilter !== 'all' || daysFilter !== 0 || onlyWeakMode;

  const resetFilters = () => {
    setSkillFilter('all');
    setDaysFilter(0);
    setOnlyWeakMode(false);
  };

  return (
    <div className={`${cardClassName} p-5 sm:p-6 mb-6 space-y-4`}>
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 pb-3.5 border-b border-[#E2E8F0] dark:border-[#27272A]">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
            <span>Phân Tích Điểm Yếu Theo Dạng Câu Hỏi IELTS</span>
          </h2>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
            Biểu đồ tỷ lệ % làm đúng theo từng dạng bài Reading &amp; Listening (TFNG, Summary, Matching Headings, MCQ, Map...) để nhận diện nhanh dạng câu đang kéo tụt Band.
          </p>
        </div>

        {/* Skill Filter Segmented Control */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] shrink-0 flex-wrap">
          {[
            {
              id: 'all',
              label: 'Tất cả',
              badge: allTimeStats.overallAccuracyPct !== null ? `${allTimeStats.overallAccuracyPct}%` : null,
              Icon: null
            },
            {
              id: 'reading',
              label: 'Reading',
              badge:
                allTimeStats.readingStats.accuracyPct !== null
                  ? `${allTimeStats.readingStats.accuracyPct}%`
                  : null,
              Icon: BookOpen
            },
            {
              id: 'listening',
              label: 'Listening',
              badge:
                allTimeStats.listeningStats.accuracyPct !== null
                  ? `${allTimeStats.listeningStats.accuracyPct}%`
                  : null,
              Icon: Headphones
            }
          ].map(tab => {
            const active = skillFilter === tab.id;
            const TabIcon = tab.Icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSkillFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                    : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                }`}
              >
                {TabIcon && <TabIcon className="w-3.5 h-3.5" />}
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`text-[11px] tabular-nums px-1.5 py-0.2 rounded ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/80 dark:bg-zinc-800 text-[#334155] dark:text-zinc-300'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Bar: Time Range + Weakness-only Toggle + Sort */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#A1A1AA] inline-flex items-center gap-1 mr-1">
            <Filter className="w-3 h-3" /> Thời gian:
          </span>
          {TIME_RANGE_OPTIONS.map(opt => {
            const active = daysFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDaysFilter(opt.value)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-[#0F172A] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] border-[#0F172A] dark:border-[#FAFAFA]'
                    : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setOnlyWeakMode(prev => !prev)}
            className={`ml-1 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
              onlyWeakMode
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-rose-300 dark:hover:border-rose-700'
            }`}
          >
            <AlertTriangle className="w-3 h-3" />
            <span>Chỉ lọc điểm yếu (&lt;75%)</span>
            {weakCount > 0 && (
              <span
                className={`px-1.5 rounded text-[11px] tabular-nums ${
                  onlyWeakMode
                    ? 'bg-white/20 text-white'
                    : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                }`}
              >
                {weakCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="student-weakness-sort"
            className="text-[11px] font-semibold text-[#64748B] dark:text-[#A1A1AA] whitespace-nowrap"
          >
            Sắp xếp:
          </label>
          <select
            id="student-weakness-sort"
            value={sortBy}
            onChange={e => setSortBy(e.target.value)}
            className="px-2.5 py-1 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
          >
            {SORT_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Content */}
      {stats.totalQuestionsAnalyzed === 0 ? (
        <div className="py-9 px-4 text-center rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-dashed border-[#CBD5E1] dark:border-[#27272A] space-y-2.5">
          <Target className="w-7 h-7 mx-auto text-[#64748B] dark:text-[#A1A1AA] opacity-75" />
          <p className="text-xs font-semibold text-[#334155] dark:text-[#D4D4D8]">
            {hasAnyHistoricalData
              ? 'Không có dữ liệu dạng câu hỏi trong bộ lọc kỹ năng / thời gian đang chọn.'
              : 'Chưa có dữ liệu câu hỏi Reading hoặc Listening được chấm để phân tích theo dạng.'}
          </p>
          <p className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] max-w-md mx-auto">
            {hasAnyHistoricalData
              ? 'Hãy thử mở rộng khoảng thời gian hoặc chuyển về chế độ Tất cả kỹ năng.'
              : 'Hoàn thành ít nhất 1 bài Reading hoặc Listening (Daily Zone hoặc Đề Thi 4 Kỹ Năng) để biểu đồ tự động thống kê % làm đúng theo từng dạng IELTS.'}
          </p>
          {hasAnyHistoricalData && hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-1 px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-semibold transition-colors"
            >
              Đặt lại bộ lọc
            </button>
          )}
        </div>
      ) : (
        <>
          {/* 3 Compact Summary KPI Strip */}
          <div className="overflow-hidden rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#E2E8F0] dark:bg-[#27272A] grid grid-cols-1 sm:grid-cols-3 gap-px">
            <div className="bg-[#F8FAFC] dark:bg-[#09090B] p-3.5 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase text-[#475569] dark:text-[#A1A1AA]">
                Độ Chính Xác Chung
              </p>
              <p className="text-xl font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA]">
                {stats.overallAccuracyPct}%
              </p>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                Đúng {stats.totalCorrectSlots}/{stats.totalQuestionsAnalyzed} câu · {stats.analyzedAttemptCount} bài làm
              </p>
            </div>

            <div className="bg-[#F8FAFC] dark:bg-[#09090B] p-3.5 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase text-rose-700 dark:text-rose-400 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Dạng Cần Ưu Tiên Ôn
              </p>
              {primaryWeakness ? (
                <>
                  <p className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate" title={primaryWeakness.label}>
                    {primaryWeakness.shortLabel}
                  </p>
                  <p className="text-xs font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                    {primaryWeakness.accuracyPct}% đúng ({primaryWeakness.correctSlots}/{primaryWeakness.totalSlots} câu ·{' '}
                    {primaryWeakness.skill === 'listening' ? 'Listening' : 'Reading'})
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    Không có dạng yếu!
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                    Tất cả dạng câu đều đạt tỷ lệ chính xác cao
                  </p>
                </>
              )}
            </div>

            <div className="bg-[#F8FAFC] dark:bg-[#09090B] p-3.5 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Dạng Vững Nhất
              </p>
              {stats.strongestType ? (
                <>
                  <p className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate" title={stats.strongestType.label}>
                    {stats.strongestType.shortLabel}
                  </p>
                  <p className="text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {stats.strongestType.accuracyPct}% đúng ({stats.strongestType.correctSlots}/{stats.strongestType.totalSlots} câu ·{' '}
                    {stats.strongestType.skill === 'listening' ? 'Listening' : 'Reading'})
                  </p>
                </>
              ) : (
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">—</p>
              )}
            </div>
          </div>

          {/* Top Weaknesses Callout + Strategy Tip */}
          {stats.topWeaknesses.length > 0 && primaryWeakness && primaryWeakness.accuracyPct < 75 && (
            <div className="rounded-lg p-3.5 sm:p-4 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  Top điểm yếu nổi bật:
                </span>
                {stats.topWeaknesses.map(w => (
                  <button
                    key={w.key}
                    type="button"
                    onClick={() => setExpandedKey(prev => (prev === w.key ? '' : w.key))}
                    className={`px-2 py-0.5 rounded-md text-xs font-semibold border transition-colors tabular-nums ${
                      w.accuracyPct < 50
                        ? 'bg-rose-100/90 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-700/70 hover:bg-rose-200/80'
                        : 'bg-white dark:bg-[#18181B] text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700/70 hover:bg-amber-100/70'
                    }`}
                  >
                    {w.skill === 'listening' ? 'L' : 'R'} · {w.shortLabel} ({w.accuracyPct}%)
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#334155] dark:text-[#D4D4D8] flex items-start gap-2 leading-relaxed">
                <Lightbulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  <b className="text-[#0F172A] dark:text-[#FAFAFA]">Gợi ý cải thiện {primaryWeakness.shortLabel}:</b>{' '}
                  {primaryWeakness.tipVi}
                </span>
              </p>
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#A1A1AA] pt-0.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> &lt; 50% Cần ôn gấp
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> 50–74% Hay mất điểm
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> &ge; 75% Vững
              </span>
            </div>
            <span>Bấm vào từng dạng câu để xem chi tiết bài làm &amp; mẹo ôn</span>
          </div>

          {/* Horizontal Accuracy Bar Chart */}
          {visibleItems.length === 0 ? (
            <div className="py-6 px-4 text-center rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
              <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-600 dark:text-emerald-400" />
              <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                Tuyệt vời! Không có dạng câu hỏi nào dưới 75% trong bộ lọc này.
              </p>
              <button
                type="button"
                onClick={() => setOnlyWeakMode(false)}
                className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
              >
                Hiện lại tất cả {stats.items.length} dạng câu hỏi
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {visibleItems.map(item => {
                const visual = getLevelVisual(item.level);
                const isExpanded = expandedKey === item.key;
                const SkillIcon = item.skill === 'listening' ? Headphones : BookOpen;
                return (
                  <div
                    key={item.key}
                    className={`rounded-lg border transition-colors ${
                      isExpanded
                        ? 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#0369A1]/60 dark:border-[#38BDF8]/50'
                        : 'bg-[#F8FAFC]/80 dark:bg-[#09090B]/70 border-[#E2E8F0] dark:border-[#27272A] hover:border-slate-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedKey(prev => (prev === item.key ? '' : item.key))}
                      className="w-full text-left p-3 sm:px-4 sm:py-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold shrink-0 border ${
                              item.skill === 'listening'
                                ? 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/60'
                                : 'bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60'
                            }`}
                          >
                            <SkillIcon className="w-3 h-3" />
                            {item.skill === 'listening' ? 'Listening' : 'Reading'}
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                            {item.label}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${visual.badgeCls}`}>
                            {visual.label}
                          </span>
                          {item.trendDeltaPct !== null && item.trendDeltaPct !== 0 && (
                            <span
                              title="So sánh nửa số bài gần nhất với nửa trước đó"
                              className={`inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums ${
                                item.trendDeltaPct > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {item.trendDeltaPct > 0 ? (
                                <ArrowUpRight className="w-3 h-3" />
                              ) : (
                                <ArrowDownRight className="w-3 h-3" />
                              )}
                              {item.trendDeltaPct > 0 ? `+${item.trendDeltaPct}%` : `${item.trendDeltaPct}%`}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-xs text-[#475569] dark:text-[#A1A1AA] font-medium tabular-nums">
                            {item.correctSlots}/{item.totalSlots} câu
                            {item.wrongSlots > 0 ? ` · sai ${item.wrongSlots}` : ''}
                          </span>
                          <span className={`text-sm sm:text-base font-extrabold tabular-nums w-11 text-right ${visual.pctCls}`}>
                            {item.accuracyPct}%
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-[#64748B] dark:text-[#A1A1AA]" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#64748B] dark:text-[#A1A1AA]" />
                          )}
                        </div>
                      </div>

                      {/* Horizontal Accuracy Bar with 50% & 75% Reference Ticks */}
                      <div className="relative w-full h-2.5 rounded-full bg-slate-200/90 dark:bg-[#27272A] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${visual.barCls}`}
                          style={{ width: `${Math.max(item.accuracyPct > 0 ? 3 : 0, Math.min(100, item.accuracyPct))}%` }}
                        />
                        <span
                          aria-hidden="true"
                          className="absolute top-0 bottom-0 left-1/2 w-px bg-slate-400/50 dark:bg-zinc-500/40 pointer-events-none"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute top-0 bottom-0 left-3/4 w-px bg-slate-400/50 dark:bg-zinc-500/40 pointer-events-none"
                        />
                      </div>
                    </button>

                    {/* Expandable Drilldown */}
                    {isExpanded && (
                      <div className="px-3 pb-3.5 sm:px-4 sm:pb-4 pt-2 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-3 text-xs">
                        {/* Strategy Tip */}
                        <div className="flex items-start gap-2 p-2.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A]">
                          <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                          <p className="text-[#334155] dark:text-[#D4D4D8] leading-relaxed">
                            <b className="text-[#0F172A] dark:text-[#FAFAFA]">Chiến thuật ôn tập:</b> {item.tipVi}
                          </p>
                        </div>

                        {/* Recent Tests Breakdown */}
                        {item.recentTests.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#A1A1AA]">
                              Kết quả gần đây ({item.attemptCount} bài có dạng này)
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {item.recentTests.map((rt, rtIdx) => (
                                <div
                                  key={`${rt.attemptId || rt.testId}-${rtIdx}`}
                                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A]"
                                >
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                                      {rt.testTitle}
                                    </p>
                                    {rt.submittedAt && (
                                      <p className="text-[11px] text-[#64748B] dark:text-[#A1A1AA]">{rt.submittedAt}</p>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span
                                      className={`font-bold tabular-nums ${
                                        rt.accuracyPct < 50
                                          ? 'text-rose-700 dark:text-rose-400'
                                          : rt.accuracyPct < 75
                                          ? 'text-amber-700 dark:text-amber-400'
                                          : 'text-emerald-700 dark:text-emerald-400'
                                      }`}
                                    >
                                      {rt.correctSlots}/{rt.totalSlots} ({rt.accuracyPct}%)
                                    </span>
                                    {canInspectAttemptDetails && onInspectAttempt && rt.attemptId && (
                                      <button
                                        type="button"
                                        onClick={() => onInspectAttempt(rt.attemptId)}
                                        title="Mở chi tiết bài làm"
                                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-zinc-800 text-[#0369A1] dark:text-[#38BDF8]"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Recent Missed Questions (only when answer keys are available to viewer) */}
                        {item.missedExamples.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-rose-700 dark:text-rose-400">
                              Các câu làm sai gần đây ({item.missedExamples.length} mẫu)
                            </p>
                            <div className="space-y-1.5">
                              {item.missedExamples.map((ex, exIdx) => (
                                <div
                                  key={`${ex.attemptId}-${ex.displayNum}-${exIdx}`}
                                  className="p-2.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] space-y-1"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                                      Q{ex.displayNum} · <span className="font-semibold text-[#475569] dark:text-[#A1A1AA]">{ex.testTitle}</span>
                                    </span>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 font-semibold">
                                        Đã điền: {ex.userAnswer}
                                      </span>
                                      <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 font-semibold">
                                        Đáp án: {ex.correctAnswer}
                                      </span>
                                    </div>
                                  </div>
                                  {ex.questionText && (
                                    <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] line-clamp-2">
                                      {ex.questionText}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
