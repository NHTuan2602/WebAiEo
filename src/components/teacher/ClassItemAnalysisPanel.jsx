import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart2,
  BookOpen,
  Check,
  Copy,
  Headphones,
  Target
} from 'lucide-react';
import { computeClassItemAnalysis, countClassOfficialStudents } from '../../utils/teacherAnalytics';

const TYPE_LABELS = {
  fill_blank: 'Điền từ',
  tfng: 'T/F/NG',
  ynng: 'Y/N/NG',
  mcq: 'Trắc nghiệm',
  mcq_multi: 'Chọn nhiều đáp án',
  matching: 'Matching',
  matching_grid: 'Bảng Matching',
  matching_heading: 'Matching Headings'
};

export default function ClassItemAnalysisPanel({
  tests = [],
  attempts = [],
  classesDb = {},
  studentAccounts = [],
  showToast
}) {
  const classList = useMemo(
    () => Object.values(classesDb || {}).sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    [classesDb]
  );

  const [selectedClassId, setSelectedClassId] = useState(() =>
    classList.length === 1 ? classList[0].id : 'all'
  );
  const [selectedTestId, setSelectedTestId] = useState('all');
  const [skillFilter, setSkillFilter] = useState('all');
  const [topLimit, setTopLimit] = useState(10);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const objectiveTests = useMemo(
    () =>
      (Array.isArray(tests) ? tests : [])
        .filter(
          t =>
            t &&
            ((t.listening?.questions?.length || 0) > 0 || (t.reading?.questions?.length || 0) > 0)
        )
        .sort((a, b) => (a.title || '').localeCompare(b.title || '')),
    [tests]
  );

  const analysis = useMemo(
    () =>
      computeClassItemAnalysis({
        tests,
        attempts,
        classesDb,
        studentAccounts,
        selectedClassId,
        selectedTestId,
        skillFilter,
        limit: topLimit
      }),
    [tests, attempts, classesDb, studentAccounts, selectedClassId, selectedTestId, skillFilter, topLimit]
  );

  const handleCopyBriefing = async () => {
    if (analysis.items.length === 0) return;
    const clsName =
      selectedClassId === 'all'
        ? 'Tất cả lớp'
        : classesDb?.[selectedClassId]?.name || selectedClassId;
    const lines = [
      `📊 TOP CÂU HAY SAI NHẤT (${clsName}) — ${analysis.analyzedAttemptCount} bài làm`,
      ...analysis.items.map((item, idx) => {
        const wrongTop = item.commonWrongAnswers[0]
          ? ` | Sai phổ biến: "${item.commonWrongAnswers[0].answer}" (${item.commonWrongAnswers[0].count})`
          : '';
        return `${idx + 1}. [${item.skill.toUpperCase()} · Q${item.displayNum}] ${item.testTitle} — Sai ${item.wrongRate}% (${item.wrongCount}/${item.totalAttempts}) · Đáp án đúng: ${item.correctAnswer || '-'}${wrongTop}`;
      })
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      showToast?.('Đã copy danh sách câu hay sai để chuẩn bị giáo án chữa bài!');
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      showToast?.('Không thể copy tự động trên trình duyệt này.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
              Phân Tích Câu Hay Sai Nhất Theo Lớp (Item Analysis)
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
              Tự động thống kê Top câu Listening &amp; Reading học viên sai nhiều nhất (tính theo bài mới nhất mỗi học viên) để giáo viên chữa tập trung trên lớp.
            </p>
          </div>
          <button
            type="button"
            disabled={analysis.items.length === 0}
            onClick={handleCopyBriefing}
            className="px-3 py-2 rounded-md text-xs font-semibold bg-[#0369A1] hover:bg-[#075985] disabled:opacity-50 text-white inline-flex items-center gap-1.5 shrink-0"
          >
            {copiedSummary ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedSummary ? 'Đã Copy Tóm Tắt' : 'Copy Tóm Tắt Chữa Bài'}
          </button>
        </div>

        {/* Bộ lọc */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
              Chọn Lớp
            </label>
            <select
              value={selectedClassId}
              onChange={e => setSelectedClassId(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
            >
              <option value="all">Tất cả học viên ({studentAccounts.length})</option>
              {classList.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name} ({countClassOfficialStudents(c, studentAccounts)} HV)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
              Chọn Đề Thi / Bài Daily
            </label>
            <select
              value={selectedTestId}
              onChange={e => setSelectedTestId(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
            >
              <option value="all">Tất cả đề Listening &amp; Reading ({objectiveTests.length})</option>
              {objectiveTests.map(t => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
              Kỹ Năng
            </label>
            <select
              value={skillFilter}
              onChange={e => setSkillFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
            >
              <option value="all">Cả Listening &amp; Reading</option>
              <option value="reading">Chỉ Reading</option>
              <option value="listening">Chỉ Listening</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
              Số Câu Hiển Thị
            </label>
            <select
              value={topLimit}
              onChange={e => setTopLimit(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
            >
              <option value={5}>Top 5 câu sai nhiều nhất</option>
              <option value={10}>Top 10 câu sai nhiều nhất</option>
              <option value={25}>Top 25 câu sai nhiều nhất</option>
              <option value={0}>Tất cả câu có lỗi ({analysis.totalWrongQuestionCount})</option>
            </select>
          </div>
        </div>

        {/* KPI tóm tắt */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
            <div className="text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA]">Bài làm phân tích</div>
            <div className="text-lg font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA] mt-0.5">
              {analysis.analyzedAttemptCount}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
            <div className="text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA]">Tổng số câu quét</div>
            <div className="text-lg font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8] mt-0.5">
              {analysis.analyzedQuestionCount}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-800/60">
            <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">Câu có tỷ lệ sai &ge; 50%</div>
            <div className="text-lg font-bold tabular-nums text-rose-700 dark:text-rose-300 mt-0.5">
              {analysis.items.filter(i => i.wrongRate >= 50).length}
            </div>
          </div>
        </div>

        {/* Bảng kết quả */}
        {analysis.items.length === 0 ? (
          <div className="p-8 text-center rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-dashed border-[#CBD5E1] dark:border-[#27272A]">
            <Target className="w-7 h-7 mx-auto mb-2 text-[#64748B] opacity-70" />
            <p className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
              Chưa có dữ liệu câu sai phù hợp với bộ lọc hiện tại.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {analysis.items.map((item, idx) => {
              const highRisk = item.wrongRate >= 60;
              return (
                <div
                  key={item.key}
                  className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold tabular-nums ${
                          highRisk
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        #{idx + 1} · Sai {item.wrongRate}%
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60">
                        {item.skill === 'listening' ? <Headphones className="w-3 h-3" /> : <BookOpen className="w-3 h-3" />}
                        {item.skill === 'listening' ? 'Listening' : 'Reading'} · Q{item.displayNum}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
                        {TYPE_LABELS[item.questionType] || item.questionType}
                      </span>
                      <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                        {item.testTitle}
                      </span>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-rose-700 dark:text-rose-300 shrink-0">
                      {item.wrongCount}/{item.totalAttempts} HV sai
                      {item.unansweredCount > 0 ? ` (${item.unansweredCount} bỏ trống)` : ''}
                    </span>
                  </div>

                  {/* Thanh tiến độ tỷ lệ sai */}
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#27272A] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${highRisk ? 'bg-rose-600' : 'bg-amber-500'}`}
                      style={{ width: `${Math.max(4, Math.min(100, item.wrongRate))}%` }}
                    />
                  </div>

                  {item.questionText && (
                    <p className="text-xs text-[#334155] dark:text-[#D4D4D8] line-clamp-2">
                      {item.questionText}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 font-semibold">
                        Đáp án đúng: {item.correctAnswer || '—'}
                      </span>
                      {item.commonWrongAnswers.map((wa, wIdx) => (
                        <span
                          key={wIdx}
                          className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 font-medium inline-flex items-center gap-1"
                        >
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          Nhầm: &ldquo;{wa.answer}&rdquo; ({wa.count})
                        </span>
                      ))}
                    </div>
                    <span className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] truncate max-w-md">
                      Sai: {item.wrongStudents.slice(0, 6).map(s => s.name).join(', ')}
                      {item.wrongStudents.length > 6 ? ` +${item.wrongStudents.length - 6} HV` : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
