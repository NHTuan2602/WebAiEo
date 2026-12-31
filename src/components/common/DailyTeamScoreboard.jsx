import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  RefreshCw,
  Trophy,
  Users
} from 'lucide-react';
import VerticalPodiumLeaderboard from './VerticalPodiumLeaderboard';

const MAX_CACHE_ENTRIES = 40;
const scoreboardCache = new Map();

function readScoreboardCache(key) {
  if (!scoreboardCache.has(key)) return null;
  const val = scoreboardCache.get(key);
  scoreboardCache.delete(key);
  scoreboardCache.set(key, val);
  return val;
}

function writeScoreboardCache(key, entry) {
  if (scoreboardCache.has(key)) scoreboardCache.delete(key);
  scoreboardCache.set(key, entry);
  if (scoreboardCache.size > MAX_CACHE_ENTRIES) {
    const oldest = scoreboardCache.keys().next().value;
    if (oldest) scoreboardCache.delete(oldest);
  }
}

function formatDurationShort(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (!s) return '';
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem}s`;
  return rem > 0 ? `${m}p ${rem}s` : `${m}p`;
}

function formatSubmittedAtShort(raw, ms) {
  if (raw && String(raw).trim()) return String(raw).trim();
  const n = Number(ms);
  if (Number.isFinite(n) && n > 0) {
    try {
      return new Date(n).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit'
      });
    } catch {
      return '';
    }
  }
  return '';
}

function getScoreToneClass(row, focusSkill) {
  if (row.score === null || row.score === undefined || !Number.isFinite(Number(row.score))) {
    return 'text-amber-700 dark:text-amber-300';
  }
  if (focusSkill === 'reading') {
    const pct = Number(row.pct) || 0;
    if (pct >= 80) return 'text-emerald-700 dark:text-emerald-400';
    if (pct >= 50) return 'text-[#0369A1] dark:text-[#38BDF8]';
    return 'text-rose-700 dark:text-rose-400';
  }
  const band = Number(row.score) || 0;
  if (band >= 7.0) return 'text-emerald-700 dark:text-emerald-400';
  if (band >= 5.0) return 'text-[#0369A1] dark:text-[#38BDF8]';
  return 'text-rose-700 dark:text-rose-400';
}

function getGradingStatusPillClass(status) {
  if (status === 'GV đã duyệt') {
    return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60';
  }
  if (status === 'AI đã chấm') {
    return 'bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-sky-800/60';
  }
  if (status === 'Chờ GV chấm') {
    return 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60';
  }
  return 'bg-slate-100 dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#3F3F46]';
}

function getRankBadgeClass(rank) {
  if (rank === 1) return 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60';
  if (rank === 2) return 'bg-slate-200 dark:bg-slate-700/60 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-600';
  if (rank === 3) return 'bg-orange-100 dark:bg-orange-900/40 text-orange-800 dark:text-orange-300 border-orange-300 dark:border-orange-700/60';
  return 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]';
}

const SKILL_LABEL_MAP = {
  listening: 'Listening',
  reading: 'Reading',
  writing: 'Writing'
};

export default function DailyTeamScoreboard({
  testId,
  testTitle = '',
  focusSkill = '',
  currentUser = null,
  usersDb = {},
  refreshKey = '',
  compact = false
}) {
  const [activeTab, setActiveTab] = useState('team');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showNotSubmitted, setShowNotSubmitted] = useState(false);

  const viewerKey = String(currentUser?.username || 'anon').toLowerCase();
  const isStaffRole = currentUser?.role === 'teacher' || Boolean(currentUser?.isSuperAdmin);

  useEffect(() => {
    setSelectedClassId('');
    setShowNotSubmitted(false);
    setActiveTab('team');
  }, [testId]);

  const fetchScoreboard = useCallback(
    async (classIdToLoad, { silent = false } = {}) => {
      if (!testId) return;
      const cacheKey = `${viewerKey}:${testId}:${classIdToLoad || ''}`;
      const cached = readScoreboardCache(cacheKey);
      if (cached?.data && !silent) {
        setData(cached.data);
      }
      if (!silent && !cached?.data) {
        setLoading(true);
      }
      setError('');
      try {
        const qs = new URLSearchParams({ testId: String(testId) });
        if (classIdToLoad) qs.set('classId', String(classIdToLoad));
        const headers = {};
        if (cached?.etag) headers['If-None-Match'] = cached.etag;
        const res = await fetch(`/api/sync/daily/team-scoreboard?${qs.toString()}`, {
          method: 'GET',
          credentials: 'include',
          headers
        });
        if (res.status === 304 && cached?.data) {
          setData(cached.data);
          return;
        }
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok) {
          setError(json?.error || 'Không tải được bảng điểm theo lớp.');
          return;
        }
        const nextEtag = res.headers.get('ETag') || '';
        writeScoreboardCache(cacheKey, { etag: nextEtag, data: json });
        setData(json);
      } catch {
        if (!cached?.data) {
          setError('Không thể kết nối máy chủ để tải bảng điểm.');
        }
      } finally {
        setLoading(false);
      }
    },
    [testId, viewerKey]
  );

  useEffect(() => {
    fetchScoreboard(selectedClassId);
  }, [fetchScoreboard, selectedClassId, refreshKey]);

  const effectiveSkill = data?.focusSkill || String(focusSkill || '').toLowerCase();
  const skillLabel = SKILL_LABEL_MAP[effectiveSkill] || 'Daily';
  const teams = Array.isArray(data?.teams) ? data.teams : [];
  const activeTeamId = data?.selectedTeamId || selectedClassId || '';
  const activeTeam = teams.find(t => t.id === activeTeamId) || null;
  const submitted = Array.isArray(data?.submitted) ? data.submitted : [];
  const notSubmitted = Array.isArray(data?.notSubmitted) ? data.notSubmitted : [];
  const notSubmittedCount = Number(data?.notSubmittedCount ?? notSubmitted.length) || 0;
  const globalTop10 = Array.isArray(data?.globalTop10) ? data.globalTop10 : [];
  const isStaff = Boolean(data?.isStaff ?? isStaffRole);
  const myTeamRow = submitted.find(r => r.isCurrentUser) || null;

  const handleSelectTeam = (nextId) => {
    if (nextId === activeTeamId) return;
    setSelectedClassId(nextId);
    setShowNotSubmitted(false);
  };

  return (
    <div
      data-testid="daily-team-scoreboard"
      className={`bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg ${
        compact ? 'p-3.5 sm:p-4' : 'p-4 sm:p-5 mb-6'
      } space-y-3.5`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
            <span className="truncate">
              Bảng Điểm Daily {skillLabel}
              {testTitle ? ` · ${testTitle}` : ''}
            </span>
          </h2>
          {activeTeam && activeTab === 'team' && (
            <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5 tabular-nums">
              {activeTeam.name}: <strong className="text-[#0F172A] dark:text-[#FAFAFA]">{activeTeam.submittedCount}/{activeTeam.totalMembers}</strong> bạn đã nộp
              {notSubmittedCount > 0 ? ` · ${notSubmittedCount} chưa làm` : ' · Đủ 100%'}
              {myTeamRow?.rank ? ` · Hạng của bạn: #${myTeamRow.rank}/${submitted.length}` : ''}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="daily-scoreboard-refresh"
            onClick={() => fetchScoreboard(selectedClassId, { silent: false })}
            disabled={loading}
            title="Làm mới bảng điểm"
            className="p-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] hover:text-[#0369A1] dark:hover:text-[#38BDF8] disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {activeTab === 'global' && data?.myGlobalRank && (
            <span className="px-2.5 py-1 rounded-md bg-[#F0F9FF] dark:bg-sky-950/40 border border-[#BAE6FD] dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-bold tabular-nums">
              Hạng toàn trung tâm: #{data.myGlobalRank}
            </span>
          )}
        </div>
      </div>

      {/* 2 Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] dark:border-[#27272A] pb-2.5">
        <button
          type="button"
          data-testid="daily-scoreboard-tab-team"
          onClick={() => setActiveTab('team')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold border transition-colors ${
            activeTab === 'team'
              ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
              : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] hover:text-[#0369A1] dark:hover:text-[#38BDF8]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Bảng điểm theo Team / Lớp
        </button>
        <button
          type="button"
          data-testid="daily-scoreboard-tab-global"
          onClick={() => setActiveTab('global')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold border transition-colors ${
            activeTab === 'global'
              ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
              : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] hover:text-[#0369A1] dark:hover:text-[#38BDF8]'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" />
          Top 10 Toàn Trung Tâm
          {globalTop10.length > 0 && (
            <span className={`px-1.5 py-0.2 rounded text-[10px] font-extrabold tabular-nums ${
              activeTab === 'global' ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA]'
            }`}>
              {globalTop10.length}
            </span>
          )}
        </button>
      </div>

      {/* Loading / Error */}
      {error && !data && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data && (
        <div className="py-8 flex items-center justify-center gap-2 text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
          <Loader2 className="w-4 h-4 animate-spin text-[#0369A1] dark:text-[#38BDF8]" />
          <span>Đang tải bảng điểm theo lớp...</span>
        </div>
      )}

      {/* TAB 1: PER-TEAM / CLASS SCOREBOARD */}
      {data && activeTab === 'team' && (
        <div className="space-y-3">
          {/* Team selector for teacher/admin (or multi-class student) */}
          {teams.length > 1 || isStaff ? (
            <div className="space-y-2">
              {teams.length > 6 && (
                <select
                  aria-label="Chọn nhanh lớp/team"
                  value={activeTeamId}
                  onChange={e => handleSelectTeam(e.target.value)}
                  className="w-full sm:w-auto px-3 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#CBD5E1] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                >
                  {teams.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.submittedCount}/{t.totalMembers} đã nộp)
                    </option>
                  ))}
                </select>
              )}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {teams.map(t => {
                  const isActive = t.id === activeTeamId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-testid={`daily-team-pill-${t.id}`}
                      onClick={() => handleSelectTeam(t.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                        isActive
                          ? 'bg-teal-600 dark:bg-teal-600 text-white border-teal-600 shadow-sm'
                          : t.isUnassigned
                          ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60 hover:bg-amber-100 dark:hover:bg-amber-950/50'
                          : 'bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A] hover:border-teal-500'
                      }`}
                    >
                      <span>{t.name}</span>
                      <span
                        className={`text-[11px] font-bold px-1.5 py-0.2 rounded-full ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 dark:bg-[#27272A] text-[#475569] dark:text-[#A1A1AA]'
                        }`}
                      >
                        {t.submittedCount}/{t.totalMembers} đã nộp
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Empty state: student not assigned to any class */}
          {data.studentHasNoClass && (
            <div className="p-4 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-center space-y-2">
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                Tài khoản của bạn hiện chưa được gán vào Team/Lớp nào. Vui lòng liên hệ giáo viên hoặc xem Top 10 toàn trung tâm.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('global')}
                className="px-3 py-1.5 rounded-md bg-[#0369A1] text-white text-xs font-semibold hover:bg-[#075985] transition-colors"
              >
                Xem Top 10 Toàn Trung Tâm
              </button>
            </div>
          )}

          {/* Teacher has zero classes & zero unassigned */}
          {!data.studentHasNoClass && teams.length === 0 && (
            <div className="p-4 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
              Chưa có lớp/team hoặc học sinh kích hoạt nào trong hệ thống.
            </div>
          )}

          {/* Full 100% submitted ranking table */}
          {!data.studentHasNoClass && activeTeam && (
            <>
              {submitted.length === 0 ? (
                <div className="p-4 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
                  Chưa có học sinh nào trong lớp <strong>{activeTeam.name}</strong> nộp bài này.
                </div>
              ) : (
                <div className="overflow-x-auto bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg">
                  <table data-testid="daily-team-submitted-table" className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] text-left text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#A1A1AA]">
                        <th className="py-2.5 px-3 w-14 text-center">Hạng</th>
                        <th className="py-2.5 px-3">Học sinh</th>
                        <th className="py-2.5 px-3">Điểm / Kết quả</th>
                        {effectiveSkill === 'writing' && (
                          <th className="py-2.5 px-3">Trạng thái</th>
                        )}
                        <th className="py-2.5 px-3 text-right">Lần làm &amp; Nộp lúc</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                      {submitted.map(row => {
                        const durLabel = formatDurationShort(row.durationSeconds);
                        const timeLabel = formatSubmittedAtShort(row.submittedAt, row.submittedAtMs);
                        return (
                          <tr
                            key={row.username}
                            data-testid={row.isCurrentUser ? 'daily-team-self-row' : undefined}
                            className={`transition-colors ${
                              row.isCurrentUser
                                ? 'bg-[#F0F9FF] dark:bg-sky-950/35 border-l-4 border-l-[#0369A1] dark:border-l-[#38BDF8]'
                                : 'hover:bg-slate-50/70 dark:hover:bg-[#27272A]/40'
                            }`}
                          >
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`inline-flex items-center justify-center min-w-[26px] h-[24px] px-1.5 rounded-md border font-bold text-[11px] tabular-nums ${getRankBadgeClass(row.rank)}`}
                              >
                                {row.rank ? `#${row.rank}` : '-'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 min-w-[140px]">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                                  {row.displayName}
                                </span>
                                {row.isCurrentUser && (
                                  <span className="px-1.5 py-0.2 rounded bg-[#0369A1] dark:bg-[#0284C7] text-white text-[10px] font-bold">
                                    Bạn
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#64748B] dark:text-[#71717A] font-mono">
                                @{row.username}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className={`font-extrabold tabular-nums ${getScoreToneClass(row, effectiveSkill)}`}>
                                {row.scoreText}
                              </div>
                              {effectiveSkill === 'listening' && row.totalQuestions > 0 && (
                                <div className="text-[11px] text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                                  Đúng {row.correctCount}/{row.totalQuestions} câu
                                </div>
                              )}
                            </td>
                            {effectiveSkill === 'writing' && (
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getGradingStatusPillClass(row.gradingStatus)}`}
                                >
                                  {row.gradingStatus}
                                </span>
                              </td>
                            )}
                            <td className="py-2.5 px-3 text-right whitespace-nowrap text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                              <div className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                                {row.attemptCount || 1} lần{durLabel ? ` · ${durLabel}` : ''}
                              </div>
                              {timeLabel && (
                                <div className="text-[11px] inline-flex items-center gap-1 justify-end">
                                  <Clock className="w-3 h-3 opacity-70" />
                                  {timeLabel}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Teacher/Admin collapsible "Chưa làm bài (X bạn)" section */}
              {isStaff && notSubmitted.length > 0 && (
                <div
                  data-testid="daily-team-not-submitted"
                  className="bg-white dark:bg-[#18181B] border border-rose-200 dark:border-rose-900/50 rounded-lg overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setShowNotSubmitted(prev => !prev)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Chưa làm bài ({notSubmitted.length} bạn)
                    </span>
                    {showNotSubmitted ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  {showNotSubmitted && (
                    <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {notSubmitted.map(s => (
                        <div
                          key={s.username}
                          className="px-2.5 py-2 rounded-md bg-slate-50 dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                              {s.displayName}
                            </p>
                            <p className="text-[11px] font-mono text-[#64748B] dark:text-[#71717A] truncate">
                              @{s.username}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 shrink-0">
                            Chưa nộp
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: GLOBAL TOP 10 */}
      {data && activeTab === 'global' && (
        <div className="space-y-2.5">
          {globalTop10.length === 0 ? (
            <div className="p-4 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
              Chưa có bài nộp nào được công bố điểm trên bảng xếp hạng toàn trung tâm.
            </div>
          ) : (
            <VerticalPodiumLeaderboard
              accentTheme="teal"
              items={globalTop10.map(row => ({
                key: row.username,
                userObj:
                  usersDb?.[row.username] ||
                  (row.isCurrentUser ? currentUser : null),
                name: row.displayName,
                isMe: row.isCurrentUser,
                subtitle:
                  row.durationSeconds > 0
                    ? formatDurationShort(row.durationSeconds)
                    : row.submittedAt,
                scoreText: row.scoreText
              }))}
            />
          )}
        </div>
      )}
    </div>
  );
}
