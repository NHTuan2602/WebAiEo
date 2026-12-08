import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Search
} from 'lucide-react';
import { formatViDateTime } from '../../constants/seedData';
import { getDailyReadingRawStats, isDailyReadingRawOnlyAttempt } from '../../utils/examHelpers';
import { computeClassDeadlineMatrix, countClassOfficialStudents } from '../../utils/teacherAnalytics';

export default function ClassDeadlineMatrixPanel({
  tests = [],
  attempts = [],
  classesDb = {},
  studentAccounts = [],
  handleCreateNotification,
  openTeacherGradingModal,
  showToast
}) {
  const classList = useMemo(
    () => Object.values(classesDb || {}).sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    [classesDb]
  );

  const [selectedClassId, setSelectedClassId] = useState(() =>
    classList.length === 1 ? classList[0].id : 'all'
  );
  const [scopeFilter, setScopeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyMissingStudents, setOnlyMissingStudents] = useState(false);
  const [copiedMissing, setCopiedMissing] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);

  const matrix = useMemo(
    () =>
      computeClassDeadlineMatrix({
        tests,
        attempts,
        classesDb,
        studentAccounts,
        selectedClassId,
        scopeFilter,
        searchQuery,
        onlyMissingStudents
      }),
    [tests, attempts, classesDb, studentAccounts, selectedClassId, scopeFilter, searchQuery, onlyMissingStudents]
  );

  const sendReminderToUsernames = async (targetUsernames, label) => {
    const cleanTargets = Array.from(new Set((targetUsernames || []).filter(Boolean)));
    if (cleanTargets.length === 0) {
      showToast?.('Không có học viên nào còn thiếu bài trong phạm vi lọc!', 'info');
      return;
    }
    if (!handleCreateNotification || sendingReminder) return;
    setSendingReminder(true);
    try {
      const clsName =
        selectedClassId === 'all'
          ? 'Tất cả lớp'
          : classesDb?.[selectedClassId]?.name || 'Lớp học';
      await Promise.resolve(
        handleCreateNotification({
          title: `Nhắc hạn nộp bài (${clsName}): ${label}`,
          message: `Bạn còn bài tập/đề thi chưa hoàn thành hoặc sắp đến hạn (${label}). Hãy vào Đề Thi / Daily Zone nộp bài đúng giờ nhé!`,
          type: 'announcement',
          targetUsernames: cleanTargets
        })
      );
      showToast?.(`Đã gửi thông báo nhắc nộp bài tới ${cleanTargets.length} học viên!`);
    } finally {
      setSendingReminder(false);
    }
  };

  const handleCopyMissingList = async () => {
    const missingRows = matrix.rows.filter(r => r.missingCount > 0);
    if (missingRows.length === 0) return;
    const clsName =
      selectedClassId === 'all'
        ? 'Tất cả lớp'
        : classesDb?.[selectedClassId]?.name || selectedClassId;
    const lines = [
      `⏰ DANH SÁCH HỌC VIÊN CHƯA HOÀN THÀNH BÀI (${clsName}):`,
      ...missingRows.map(
        r =>
          `- ${r.student.name || r.student.username}: thiếu ${r.missingCount} bài` +
          (r.overdueCount > 0 ? ` (${r.overdueCount} bài QUÁ HẠN)` : '')
      )
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedMissing(true);
      showToast?.('Đã copy danh sách học viên thiếu bài!');
      setTimeout(() => setCopiedMissing(false), 2000);
    } catch {
      showToast?.('Không thể copy tự động.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
              Ma Trận Hạn Nộp &amp; Theo Dõi Bài Thiếu Theo Lớp
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
              1 màn hình theo dõi ai đã nộp đúng hạn, nộp trễ, chờ chấm, hay quá hạn. Bấm trực tiếp vào ô đã nộp để chấm/xem bài.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={matrix.summary.missingStudentUsernames.length === 0}
              onClick={handleCopyMissingList}
              className="px-3 py-2 rounded-md text-xs font-semibold bg-[#F8FAFC] dark:bg-[#09090B] hover:border-[#0369A1] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {copiedMissing ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedMissing ? 'Đã Copy DS Thiếu' : 'Copy DS Thiếu Bài'}
            </button>
            <button
              type="button"
              disabled={matrix.summary.missingStudentUsernames.length === 0 || sendingReminder}
              onClick={() =>
                sendReminderToUsernames(
                  matrix.summary.missingStudentUsernames,
                  `${matrix.columns.length} bài được giao`
                )
              }
              className="px-3.5 py-2 rounded-md text-xs font-semibold bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white inline-flex items-center gap-1.5"
            >
              <Bell className="w-3.5 h-3.5" />
              Nhắc Hàng Loạt ({matrix.summary.missingStudentUsernames.length} HV thiếu)
            </button>
          </div>
        </div>

        {/* Bộ lọc */}
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="min-w-[180px] flex-1">
            <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
              Lọc Theo Lớp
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

          <div className="min-w-[170px] flex-1">
            <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
              Loại Bài Giao
            </label>
            <select
              value={scopeFilter}
              onChange={e => setScopeFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
            >
              <option value="all">Tất cả bài giao</option>
              <option value="has_deadline">Chỉ bài có hạn nộp (Deadline)</option>
              <option value="full_exam">Mock Test &amp; Thực Chiến</option>
              <option value="daily_zone">Daily Zone / SuperHomework</option>
            </select>
          </div>

          <div className="min-w-[200px] flex-1 relative">
            <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
              Tìm Học Viên
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Tên hoặc username học viên..."
                className="w-full pl-8 pr-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOnlyMissingStudents(prev => !prev)}
            className={`px-3 py-2 rounded-md text-xs font-semibold border transition-colors ${
              onlyMissingStudents
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
            }`}
          >
            {onlyMissingStudents ? '✓ Chỉ HV còn thiếu bài' : 'Lọc HV còn thiếu bài'}
          </button>
        </div>

        {/* KPI Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-2.5 rounded-md bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60">
            <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Lượt đã nộp</div>
            <div className="text-base font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
              {matrix.summary.totalDoneCells}
            </div>
          </div>
          <div className="p-2.5 rounded-md bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60">
            <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">Đang chờ GV chấm</div>
            <div className="text-base font-bold tabular-nums text-amber-800 dark:text-amber-200">
              {matrix.summary.totalPendingCells}
            </div>
          </div>
          <div className="p-2.5 rounded-md bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/60">
            <div className="text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8]">Chưa làm (còn hạn)</div>
            <div className="text-base font-bold tabular-nums text-[#0369A1] dark:text-[#38BDF8]">
              {matrix.summary.totalTodoCells}
            </div>
          </div>
          <div className="p-2.5 rounded-md bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-800/60">
            <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">Quá hạn chưa nộp</div>
            <div className="text-base font-bold tabular-nums text-rose-700 dark:text-rose-300">
              {matrix.summary.totalOverdueCells}
            </div>
          </div>
        </div>

        {/* Chú thích */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA]">
          <span className="inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Đã nộp</span>
          <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-amber-600" /> Chờ chấm / Nộp trễ</span>
          <span className="inline-flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5 text-rose-600" /> Quá hạn chưa làm</span>
          <span className="inline-flex items-center gap-1 text-slate-400">— Chưa làm</span>
        </div>

        {/* Bảng ma trận Học viên × Bài */}
        {matrix.columns.length === 0 || matrix.rows.length === 0 ? (
          <div className="p-8 text-center rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-dashed border-[#CBD5E1] dark:border-[#27272A]">
            <CalendarClock className="w-7 h-7 mx-auto mb-2 text-[#64748B] opacity-70" />
            <p className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
              {matrix.columns.length === 0
                ? 'Chưa có đề nào khớp bộ lọc (hãy giao bài cho lớp hoặc chọn "Tất cả lớp").'
                : 'Không có học viên nào khớp bộ lọc hiện tại.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A]">
                <tr>
                  <th className="sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#09090B] px-3 py-2.5 font-bold text-[#0F172A] dark:text-[#FAFAFA] min-w-[175px] border-r border-[#E2E8F0] dark:border-[#27272A]">
                    Học Viên ({matrix.rows.length})
                  </th>
                  {matrix.columns.map(col => {
                    const cStat = matrix.columnStats[col.test.id] || { missingUsernames: [] };
                    return (
                      <th
                        key={col.test.id}
                        className="px-2.5 py-2 font-semibold text-[#0F172A] dark:text-[#FAFAFA] min-w-[135px] max-w-[170px] border-r border-[#E2E8F0] dark:border-[#27272A] align-top"
                      >
                        <div className="line-clamp-2 text-[11px] font-bold leading-snug" title={col.test.title}>
                          {col.test.title}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1 mt-1">
                          <span className={`text-[10px] font-medium ${col.sched.pastDue ? 'text-rose-600 dark:text-rose-400' : 'text-[#64748B] dark:text-[#A1A1AA]'}`}>
                            {col.dueAt ? `Hạn ${formatViDateTime(col.dueAt)}` : 'Không khóa hạn'}
                          </span>
                          {cStat.missingUsernames?.length > 0 && (
                            <button
                              type="button"
                              onClick={() => sendReminderToUsernames(cStat.missingUsernames, col.test.title)}
                              className="px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold inline-flex items-center gap-0.5"
                              title={`Nhắc ${cStat.missingUsernames.length} học viên chưa làm bài "${col.test.title}"`}
                            >
                              <Bell className="w-2.5 h-2.5" /> {cStat.missingUsernames.length}
                            </button>
                          )}
                        </div>
                      </th>
                    );
                  })}
                  <th className="px-3 py-2.5 text-center font-bold text-[#0F172A] dark:text-[#FAFAFA] whitespace-nowrap">
                    Thiếu
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                {matrix.rows.map(row => (
                  <tr key={row.student.username} className="hover:bg-[#F8FAFC] dark:hover:bg-[#09090B]/60">
                    <td className="sticky left-0 z-10 bg-white dark:bg-[#18181B] px-3 py-2 border-r border-[#E2E8F0] dark:border-[#27272A]">
                      <div className="font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate max-w-[165px]">
                        {row.student.name || row.student.username}
                      </div>
                      <div className="text-[10px] text-[#64748B] dark:text-[#A1A1AA] truncate">
                        @{row.student.username}
                      </div>
                    </td>
                    {matrix.columns.map(col => {
                      const cell = row.cells[col.test.id] || { status: 'todo' };
                      if (cell.status === 'not_assigned') {
                        return (
                          <td
                            key={col.test.id}
                            className="px-2 py-2 text-center text-[11px] text-slate-300 dark:text-zinc-700 border-r border-[#E2E8F0] dark:border-[#27272A]"
                          >
                            N/A
                          </td>
                        );
                      }
                      if (cell.status === 'submitted' || cell.status === 'submitted_late' || cell.status === 'submitted_pending') {
                        const cls =
                          cell.status === 'submitted_late'
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                            : cell.status === 'submitted_pending'
                            ? 'bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60';
                        return (
                          <td key={col.test.id} className="px-2 py-1.5 text-center border-r border-[#E2E8F0] dark:border-[#27272A]">
                            <button
                              type="button"
                              onClick={() => openTeacherGradingModal?.(cell.attempt)}
                              className={`w-full px-1.5 py-1 rounded border text-[11px] font-bold tabular-nums hover:opacity-85 transition-opacity ${cls}`}
                              title="Bấm để xem hoặc chấm điểm bài nộp này"
                            >
                              {cell.status === 'submitted_late' ? 'Trễ' : cell.status === 'submitted_pending' ? 'Chờ chấm' : 'Xong'}
                              {cell.attempt && isDailyReadingRawOnlyAttempt(cell.attempt)
                                ? ` · ${getDailyReadingRawStats(cell.attempt).shortLabel}`
                                : cell.band != null
                                ? ` · ${cell.band}`
                                : ''}
                            </button>
                          </td>
                        );
                      }
                      if (cell.status === 'overdue') {
                        return (
                          <td key={col.test.id} className="px-2 py-1.5 text-center border-r border-[#E2E8F0] dark:border-[#27272A]">
                            <span className="inline-block w-full px-1.5 py-1 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 text-[11px] font-bold">
                              Quá hạn
                            </span>
                          </td>
                        );
                      }
                      return (
                        <td key={col.test.id} className="px-2 py-1.5 text-center border-r border-[#E2E8F0] dark:border-[#27272A]">
                          <span className="inline-block px-1.5 py-1 text-[11px] font-medium text-[#94A3B8] dark:text-[#71717A]">
                            Chưa làm
                          </span>
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 text-center whitespace-nowrap">
                      {row.missingCount === 0 ? (
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">Đủ</span>
                      ) : (
                        <span className={`text-[11px] font-bold tabular-nums ${row.overdueCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`}>
                          {row.missingCount} {row.overdueCount > 0 ? `(${row.overdueCount} trễ)` : ''}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
