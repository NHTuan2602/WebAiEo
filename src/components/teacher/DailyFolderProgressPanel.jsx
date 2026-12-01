import { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Clock3, Headphones, Megaphone, Plus, Search, Trophy, Users } from 'lucide-react';
import { formatDurationVi, getDailySubCategoryLabel } from '../../constants/seedData';
import { getDailyFolderGroups, getDailyFolderStudentProgress } from '../../utils/dailyFolderProgress';

const getProgressPercent = progress =>
  progress.expectedCount > 0 ? Math.round((progress.completedCount / progress.expectedCount) * 100) : 0;

const compareProgressRows = (a, b) => {
  const aComplete = a.expectedCount > 0 && a.completedCount === a.expectedCount;
  const bComplete = b.expectedCount > 0 && b.completedCount === b.expectedCount;
  if (aComplete !== bComplete) return aComplete ? -1 : 1;
  if (a.completedCount !== b.completedCount) return b.completedCount - a.completedCount;
  if (a.totalCorrect !== b.totalCorrect) return b.totalCorrect - a.totalCorrect;
  if (a.totalDurationSeconds !== b.totalDurationSeconds) {
    const aDuration = a.totalDurationSeconds > 0 ? a.totalDurationSeconds : Number.POSITIVE_INFINITY;
    const bDuration = b.totalDurationSeconds > 0 ? b.totalDurationSeconds : Number.POSITIVE_INFINITY;
    if (aDuration !== bDuration) return aDuration - bDuration;
  }
  return String(a.student?.name || a.student?.username || '').localeCompare(
    String(b.student?.name || b.student?.username || '')
  );
};

export default function DailyFolderProgressPanel({
  attempts = [],
  classesDb = {},
  handleCreateNotification,
  openSingleSkillBuilder,
  showToast,
  studentAccounts = [],
  tests = []
}) {
  const [selectedFolderKey, setSelectedFolderKey] = useState('');
  const [searchValue, setSearchValue] = useState('');
  const [incompleteOnly, setIncompleteOnly] = useState(false);

  const folderGroups = useMemo(() => getDailyFolderGroups(tests), [tests]);
  const selectedFolder = folderGroups.find(group => group.key === selectedFolderKey) || folderGroups[0] || null;
  const progressRows = useMemo(() => {
    if (!selectedFolder) return [];
    return studentAccounts
      .map(student => getDailyFolderStudentProgress({ group: selectedFolder, student, attempts, classesDb }))
      .filter(progress => progress.expectedCount > 0)
      .sort(compareProgressRows);
  }, [selectedFolder, studentAccounts, attempts, classesDb]);

  const incompleteRows = progressRows.filter(
    progress => progress.completedCount < progress.expectedCount
  );
  const completeRows = progressRows.filter(
    progress => progress.expectedCount > 0 && progress.completedCount === progress.expectedCount
  );
  const searchQuery = searchValue.trim().toLocaleLowerCase();
  const visibleRows = progressRows.filter(progress => {
    if (incompleteOnly && progress.completedCount >= progress.expectedCount) return false;
    if (!searchQuery) return true;
    return `${progress.student?.name || ''} ${progress.student?.username || ''}`
      .toLocaleLowerCase()
      .includes(searchQuery);
  });

  const handleCopyIncompleteList = async () => {
    if (!selectedFolder || incompleteRows.length === 0) return;
    const lines = incompleteRows.map((progress, index) => {
      const missingNames = progress.testRows
        .filter(row => !row.attempt)
        .map(row => row.test.title || row.test.id)
        .join(', ');
      return `${index + 1}. ${progress.student?.name || progress.student?.username} (@${progress.student?.username}) - ${progress.completedCount}/${progress.expectedCount}: ${missingNames}`;
    });
    try {
      await navigator.clipboard.writeText(
        `Học viên chưa hoàn thành bộ "${selectedFolder.folderName}":\n${lines.join('\n')}`
      );
      showToast?.(`Đã sao chép danh sách ${incompleteRows.length} học viên còn thiếu bài.`, 'success');
    } catch {
      showToast?.('Không thể sao chép danh sách trong trình duyệt này.', 'error');
    }
  };

  const handleRemindIncomplete = async () => {
    if (!selectedFolder || incompleteRows.length === 0 || !handleCreateNotification) return;
    await handleCreateNotification({
      title: `Nhắc hoàn thành bộ ${selectedFolder.folderName}`,
      message: `Bạn còn bài chưa hoàn thành trong bộ ${selectedFolder.folderName} (${getDailySubCategoryLabel(selectedFolder.dailySubCategory)}). Hãy mở Daily Zone để xem các bài còn thiếu.`,
      type: 'exercise',
      targetUsernames: incompleteRows.map(progress => progress.student.username)
    });
  };

  const handleCreateMoreInFolder = () => {
    if (!selectedFolder) return;
    const sampleTest = selectedFolder.tests[0];
    const assignedClassIds = Array.isArray(sampleTest?.assignedClassIds) ? sampleTest.assignedClassIds : [];
    openSingleSkillBuilder?.(selectedFolder.focusSkill, null, assignedClassIds, {
      dailySubCategory: selectedFolder.dailySubCategory,
      dailyFolderName: selectedFolder.folderName
    });
  };

  if (folderGroups.length === 0) {
    return (
      <section className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#FAFAFA]">Tiến độ SuperHomework</h2>
          <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] mt-1 max-w-xl">
            Gán cùng tên bộ bài cho các bài Reading/Listening Daily để theo dõi tiến độ theo thư mục.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openSingleSkillBuilder?.('reading', null, [], { dailySubCategory: 'shw_1' })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Tạo bộ Reading
          </button>
          <button
            type="button"
            onClick={() => openSingleSkillBuilder?.('listening', null, [], { dailySubCategory: 'listening_shw' })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-bold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Tạo bộ Listening
          </button>
        </div>
      </section>
    );
  }

  const SkillIcon = selectedFolder?.focusSkill === 'reading' ? BookOpen : Headphones;
  const completedFolderCount = selectedFolder?.tests.length || 0;

  return (
    <section className="space-y-4 min-w-0">
      <header className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#FAFAFA]">Tiến độ SuperHomework Reading &amp; Listening</h2>
            <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
              Xếp hạng theo số bài hoàn thành, tổng câu đúng và thời gian làm.
            </p>
          </div>
          <span className="text-xs font-bold tabular-nums text-[#475569] dark:text-[#A1A1AA] px-2.5 py-1 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] shrink-0">
            {folderGroups.length} thư mục
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label="Chọn bộ bài SuperHomework">
          {folderGroups.map(group => {
            const isSelected = group.key === (selectedFolder?.key || '');
            const GroupIcon = group.focusSkill === 'reading' ? BookOpen : Headphones;
            return (
              <button
                key={group.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedFolderKey(group.key)}
                className={`inline-flex items-center gap-1.5 max-w-full px-3 py-1.5 rounded-md border text-xs font-bold transition-colors ${
                  isSelected
                    ? 'bg-[#F0F9FF] dark:bg-[#0284C7]/20 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-[#0284C7]/50'
                    : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                }`}
              >
                <GroupIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {group.focusSkill === 'reading' ? 'Reading' : 'Listening'} · {getDailySubCategoryLabel(group.dailySubCategory)} · {group.folderName} ({group.tests.length})
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {selectedFolder && (
        <>
          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5 min-w-0">
                <SkillIcon className="w-4 h-4 shrink-0 text-[#0369A1] dark:text-[#38BDF8]" />
                <span className="truncate">{selectedFolder.folderName}</span>
              </h3>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5 truncate tabular-nums">
                {getDailySubCategoryLabel(selectedFolder.dailySubCategory)} · {completedFolderCount} bài lẻ
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCreateMoreInFolder}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-bold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Tạo bài trong bộ này
              </button>
              <button
                type="button"
                onClick={handleCopyIncompleteList}
                disabled={incompleteRows.length === 0}
                className="px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-bold disabled:opacity-50 transition-colors"
              >
                Sao chép danh sách còn thiếu
              </button>
              <button
                type="button"
                onClick={handleRemindIncomplete}
                disabled={incompleteRows.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 text-xs font-bold disabled:opacity-50 transition-colors"
              >
                <Megaphone className="w-3.5 h-3.5" /> Nhắc {incompleteRows.length} bạn còn thiếu
              </button>
            </div>
          </div>

          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E2E8F0] dark:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg overflow-hidden">
            <div className="bg-white dark:bg-[#18181B] p-3.5">
              <dt className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">Bài trong bộ</dt>
              <dd className="text-xl font-extrabold text-[#0F172A] dark:text-[#FAFAFA] mt-1 tabular-nums">{completedFolderCount}</dd>
            </div>
            <div className="bg-white dark:bg-[#18181B] p-3.5">
              <dt className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">Học viên được giao</dt>
              <dd className="text-xl font-extrabold text-[#0F172A] dark:text-[#FAFAFA] mt-1 tabular-nums">{progressRows.length}</dd>
            </div>
            <div className="bg-white dark:bg-[#18181B] p-3.5">
              <dt className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Hoàn thành đủ bộ</dt>
              <dd className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">{completeRows.length}</dd>
            </div>
            <div className="bg-white dark:bg-[#18181B] p-3.5">
              <dt className="text-xs font-semibold text-amber-700 dark:text-amber-300">Còn thiếu bài</dt>
              <dd className="text-xl font-extrabold text-amber-700 dark:text-amber-300 mt-1 tabular-nums">{incompleteRows.length}</dd>
            </div>
          </dl>

          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg overflow-hidden min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 border-b border-[#E2E8F0] dark:border-[#27272A]">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A] dark:text-[#FAFAFA]">
                <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Xếp hạng và tiến độ từng bài
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <label className="relative flex-1 sm:flex-initial min-w-0">
                  <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchValue}
                    onChange={event => setSearchValue(event.target.value)}
                    aria-label="Tìm học viên trong bảng tiến độ"
                    placeholder="Tìm học viên"
                    className="w-full sm:w-48 pl-8 pr-2.5 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
                  />
                </label>
                <button
                  type="button"
                  aria-pressed={incompleteOnly}
                  onClick={() => setIncompleteOnly(value => !value)}
                  className={`px-3 py-1.5 rounded-md border text-xs font-bold shrink-0 transition-colors ${
                    incompleteOnly
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  {incompleteOnly ? 'Đang xem bạn còn thiếu' : 'Chỉ xem bạn còn thiếu'}
                </button>
              </div>
            </div>

            {visibleRows.length === 0 ? (
              <div className="p-8 text-center">
                <Users className="w-7 h-7 text-[#64748B] dark:text-[#A1A1AA] mx-auto" />
                <p className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] mt-2">
                  {progressRows.length === 0 ? 'Chưa có học viên được giao các bài trong bộ này.' : 'Không tìm thấy học viên phù hợp.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto min-w-0">
                <table className="w-full min-w-max text-left text-xs">
                  <thead className="bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-b border-[#E2E8F0] dark:border-[#27272A]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-bold">Hạng</th>
                      <th className="px-3.5 py-2.5 font-bold">Học viên</th>
                      <th className="px-3.5 py-2.5 font-bold">Tiến độ</th>
                      {selectedFolder.tests.map((test, index) => (
                        <th key={test.id} className="px-3.5 py-2.5 font-bold min-w-36 max-w-48">
                          <span title={test.title || test.id} className="block truncate">Bài {index + 1}: {test.title || test.id}</span>
                        </th>
                      ))}
                      <th className="px-3.5 py-2.5 font-bold">Tổng câu đúng</th>
                      <th className="px-3.5 py-2.5 font-bold">Tổng thời gian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                    {visibleRows.map(progress => {
                      const rank = progressRows.indexOf(progress) + 1;
                      const percent = getProgressPercent(progress);
                      return (
                        <tr key={progress.student.username} className="align-top hover:bg-[#F8FAFC] dark:hover:bg-[#09090B]/60">
                          <td className="px-3.5 py-3 font-extrabold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              {rank === 1 && <Trophy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
                              #{rank}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 min-w-40">
                            <span className="block font-bold text-[#0F172A] dark:text-[#FAFAFA]">{progress.student.name || progress.student.username}</span>
                            <span className="block text-[#475569] dark:text-[#A1A1AA]">@{progress.student.username}</span>
                          </td>
                          <td className="px-3.5 py-3 min-w-32">
                            <span className={`font-extrabold tabular-nums ${percent === 100 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-300'}`}>
                              {progress.completedCount}/{progress.expectedCount} bài
                            </span>
                            <span className="block mt-1.5 h-1.5 w-24 rounded-full bg-[#E2E8F0] dark:bg-[#27272A] overflow-hidden">
                              <span className="block h-full bg-[#0369A1] dark:bg-[#38BDF8]" style={{ width: `${percent}%` }} />
                            </span>
                          </td>
                          {selectedFolder.tests.map(test => {
                            const row = progress.testRows.find(item => item.test.id === test.id);
                            if (!row) {
                              return <td key={test.id} className="px-3.5 py-3 text-[#64748B] dark:text-[#A1A1AA]">Không giao</td>;
                            }
                            if (!row.attempt) {
                              return <td key={test.id} className="px-3.5 py-3 font-bold text-rose-700 dark:text-rose-400">Chưa làm</td>;
                            }
                            return (
                              <td key={test.id} className="px-3.5 py-3 min-w-36">
                                <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  {row.score.raw === null ? 'Đã nộp' : `${row.score.raw}/${row.score.total ?? '?'} câu`}
                                </span>
                                <span className="block mt-1 text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                                  <Clock3 className="w-3 h-3 inline mr-1" />
                                  {Number(row.attempt.durationSeconds) > 0 ? formatDurationVi(row.attempt.durationSeconds) : 'Chưa có thời gian'}
                                </span>
                                {row.attempt.submittedAt && (
                                  <span className="block mt-0.5 text-[#64748B] dark:text-[#A1A1AA] tabular-nums">{row.attempt.submittedAt}</span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-3.5 py-3 font-extrabold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                            {progress.totalQuestions > 0 ? `${progress.totalCorrect}/${progress.totalQuestions}` : 'Đang chấm'}
                          </td>
                          <td className="px-3.5 py-3 font-bold text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                            {progress.totalDurationSeconds > 0 ? formatDurationVi(progress.totalDurationSeconds) : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
