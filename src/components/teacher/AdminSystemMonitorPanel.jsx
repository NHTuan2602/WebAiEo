import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  HardDrive,
  Lock,
  Monitor,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  SquareCheck,
  TrendingUp,
  Users,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

function formatUptime(secInput) {
  const sec = Math.max(0, Math.floor(Number(secInput) || 0));
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${sec % 60}s`;
}

function formatVnDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
}

function roleBadgeStyle(u) {
  if (u?.isSuperAdmin) {
    return {
      label: 'ADMIN',
      cls: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60'
    };
  }
  if (u?.role === 'teacher') {
    return {
      label: 'Giáo viên',
      cls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
    };
  }
  if (u?.role === 'guest') {
    return {
      label: 'Khách',
      cls: 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700'
    };
  }
  return {
    label: 'Học viên',
    cls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
  };
}

function formatCountdownSec(secInput) {
  const sec = Math.max(0, Math.floor(Number(secInput) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = n => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

const SKILL_LABELS = {
  listening: 'Listening',
  reading: 'Reading',
  writing: 'Writing',
  speaking: 'Speaking'
};

export default function AdminSystemMonitorPanel({ showToast, isSuperAdmin = true }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(Boolean(isSuperAdmin));
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionFeedback, setActionFeedback] = useState(null); // { type: 'success' | 'error', text: string }
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  // Live Exam Monitor (Mock Test 300k ONLY) state
  const [liveSessions, setLiveSessions] = useState([]);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveRefreshing, setLiveRefreshing] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [liveNowMs, setLiveNowMs] = useState(() => Date.now());
  const [busyActionKey, setBusyActionKey] = useState('');
  const [warnTarget, setWarnTarget] = useState(null); // { examSessionId, studentName, username }
  const [warnMessage, setWarnMessage] = useState('');
  const [addTimeTarget, setAddTimeTarget] = useState(null); // { examSessionId, studentName, username, minutes }
  const [forceSubmitTarget, setForceSubmitTarget] = useState(null); // session obj

  const fetchLiveSessions = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLiveRefreshing(true);
    setLiveError('');
    try {
      const resp = await fetch('/api/sync/proctor/live-sessions', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store'
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.error || `HTTP ${resp.status}`);
      }
      setLiveSessions(Array.isArray(data.sessions) ? data.sessions : []);
      setLiveNowMs(Number(data.serverNowMs) || Date.now());
    } catch (err) {
      setLiveError(err?.message || 'Không thể tải danh sách Phòng Thi Trực Tiếp.');
    } finally {
      setLiveLoading(false);
      setLiveRefreshing(false);
    }
  }, []);

  const fetchStats = useCallback(async ({ silent = false } = {}) => {
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }
    if (!silent) setRefreshing(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/sync/admin/system-stats', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store'
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.error || `HTTP ${resp.status}`);
      }
      setStats(data);
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể tải dữ liệu giám sát hệ thống.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    fetchLiveSessions();
    if (isSuperAdmin) fetchStats();
  }, [fetchLiveSessions, fetchStats, isSuperAdmin]);

  useEffect(() => {
    const onMonitorUpdate = () => {
      fetchLiveSessions({ silent: true });
    };
    window.addEventListener('proctor-monitor-update', onMonitorUpdate);
    const poll = setInterval(() => {
      fetchLiveSessions({ silent: true });
    }, 15000);
    const clock = setInterval(() => {
      setLiveNowMs(Date.now());
    }, 1000);
    return () => {
      window.removeEventListener('proctor-monitor-update', onMonitorUpdate);
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [fetchLiveSessions]);

  const runProctorHotAction = async (lockKey, endpoint, bodyPayload, successFormatter) => {
    if (busyActionKey) return false;
    setBusyActionKey(lockKey);
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload)
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        const msg = data?.error || `Thao tác thất bại (HTTP ${resp.status}).`;
        showToast?.(msg, 'error');
        return false;
      }
      const okMsg = typeof successFormatter === 'function' ? successFormatter(data) : 'Đã thực hiện thành công!';
      showToast?.(okMsg, 'success');
      await fetchLiveSessions({ silent: true });
      return true;
    } catch (err) {
      showToast?.(err?.message || 'Lỗi kết nối máy chủ.', 'error');
      return false;
    } finally {
      setBusyActionKey('');
    }
  };

  const handleConfirmSendWarning = async (e) => {
    e?.preventDefault();
    if (!warnTarget?.examSessionId) return;
    const cleanMsg = warnMessage.trim();
    if (!cleanMsg) {
      showToast?.('Vui lòng nhập nội dung cảnh cáo gửi học sinh.', 'error');
      return;
    }
    const ok = await runProctorHotAction(
      `warn:${warnTarget.examSessionId}`,
      '/api/sync/proctor/warn',
      { examSessionId: warnTarget.examSessionId, message: cleanMsg },
      (data) =>
        data.delivered > 0
          ? `Đã bắn cảnh cáo trực tiếp tới màn thi của ${warnTarget.studentName}!`
          : `Đã lưu cảnh cáo cho ${warnTarget.studentName} (học sinh hiện đang offline SSE).`
    );
    if (ok) {
      setWarnTarget(null);
      setWarnMessage('');
    }
  };

  const handleConfirmAddTime = async () => {
    if (!addTimeTarget?.examSessionId) return;
    const mins = Number(addTimeTarget.minutes) || 5;
    const ok = await runProctorHotAction(
      `addtime:${addTimeTarget.examSessionId}`,
      '/api/sync/proctor/add-time',
      { examSessionId: addTimeTarget.examSessionId, minutes: mins },
      () => `Đã cộng thêm +${mins} phút vào đồng hồ thi của ${addTimeTarget.studentName}!`
    );
    if (ok) {
      setAddTimeTarget(null);
    }
  };

  const handleResetDevice = async (sess) => {
    if (!sess?.examSessionId || busyActionKey) return;
    const confirmed = window.confirm(
      `Xác nhận Đổi máy / Reset phiên cho ${sess.studentName} (@${sess.username})?\n\n` +
      `- Máy 1 cũ sẽ nhận lệnh rời phòng thi để tránh trùng bài nộp.\n` +
      `- Toàn bộ giờ còn lại, log vi phạm và bản nháp RAM được giữ nguyên.\n` +
      `- Học sinh có thể đăng nhập trên máy 2 để tiếp tục thi ngay.`
    );
    if (!confirmed) return;
    await runProctorHotAction(
      `reset:${sess.examSessionId}`,
      '/api/sync/proctor/reset-device',
      { examSessionId: sess.examSessionId },
      () => `Đã mở khóa đổi máy cho ${sess.studentName}! Học sinh có thể đăng nhập máy 2 ngay.`
    );
  };

  const handleConfirmForceSubmit = async (useRamDraftIfOffline) => {
    if (!forceSubmitTarget?.examSessionId) return;
    const target = forceSubmitTarget;
    const ok = await runProctorHotAction(
      `force:${target.examSessionId}`,
      '/api/sync/proctor/force-submit',
      { examSessionId: target.examSessionId, useRamDraftIfOffline: Boolean(useRamDraftIfOffline) },
      (data) =>
        data.mode === 'server_draft_submitted'
          ? `Đã chốt nộp bài bằng bản nháp RAM cho ${target.studentName} (đã lưu vào danh sách chấm)!`
          : `Đã gửi lệnh buộc nộp bài tới trình duyệt của ${target.studentName}!`
    );
    if (ok) {
      setForceSubmitTarget(null);
    }
  };

  const handleTelegramTest = async () => {
    setTestingTelegram(true);
    setActionFeedback(null);
    try {
      const resp = await fetch('/api/sync/admin/telegram-test', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        const msg = data?.error || 'Gửi tin nhắn test Telegram thất bại.';
        setActionFeedback({ type: 'error', text: msg });
        showToast?.(msg, 'error');
      } else {
        const msg = data.message || 'Đã gửi tin nhắn kiểm tra tới Telegram thành công!';
        setActionFeedback({ type: 'success', text: msg });
        showToast?.(msg, 'success');
        fetchStats({ silent: true });
      }
    } catch (err) {
      const msg = err?.message || 'Lỗi kết nối khi test Telegram.';
      setActionFeedback({ type: 'error', text: msg });
      showToast?.(msg, 'error');
    } finally {
      setTestingTelegram(false);
    }
  };

  const handleBackupNow = async () => {
    setBackingUp(true);
    setActionFeedback(null);
    try {
      const resp = await fetch('/api/sync/admin/backup-now', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        const msg = data?.error || 'Sao lưu dữ liệu lên R2 thất bại.';
        setActionFeedback({ type: 'error', text: msg });
        showToast?.(msg, 'error');
      } else {
        const msg = `Backup thành công: ${data.fileName} (${formatBytes(data.sizeBytes)} đã mã hóa)${
          data.deletedOldCount > 0 ? ` · Đã dọn ${data.deletedOldCount} bản cũ` : ''
        }`;
        setActionFeedback({ type: 'success', text: msg });
        showToast?.(msg, 'success');
        await fetchStats({ silent: true });
      }
    } catch (err) {
      const msg = err?.message || 'Lỗi kết nối khi chạy backup R2.';
      setActionFeedback({ type: 'error', text: msg });
      showToast?.(msg, 'error');
    } finally {
      setBackingUp(false);
    }
  };

  const online = stats?.online || { count: 0, sseConnections: 0, activeUsers5m: 0, users: [] };
  const peaks = stats?.peaks || { last2h: 0, today: 0, dayKey: '' };
  const t2h = stats?.traffic?.last2h || { requests: 0, submissions: 0, aiCalls: 0, errors5xx: 0 };
  const tDay = stats?.traffic?.today || { requests: 0, submissions: 0, aiCalls: 0, errors5xx: 0 };
  const sys = stats?.system || { uptimeSec: 0, ramRssMb: 0, ramHeapUsedMb: 0, ramThresholdMb: 2048 };
  const telegram = stats?.telegram || { configured: false };
  const backup = stats?.backup || { configured: false, recentBackups: [] };

  const ramThresholdMb = Number(sys.ramThresholdMb) || 2048;
  const ramPct = Math.min(100, Math.round(((Number(sys.ramRssMb) || 0) / Math.max(1, ramThresholdMb)) * 100));
  const ramBarColor =
    (Number(sys.ramRssMb) || 0) >= ramThresholdMb
      ? 'bg-rose-600'
      : ramPct >= 75
      ? 'bg-amber-500'
      : 'bg-emerald-600';

  return (
    <div className="space-y-5" data-testid="admin-system-monitor-panel">
      {/* LIVE EXAM MONITOR — MOCK TEST 300K ONLY (Visible to Teacher & Admin) */}
      <div
        data-testid="live-exam-monitor-section"
        className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-4 border-b border-[#E2E8F0] dark:border-[#27272A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <Monitor className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                Phòng Thi Trực Tiếp (Mock Test 300k)
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 tabular-nums">
                {liveSessions.length} đang thi
              </span>
            </div>
            <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
              Chỉ giám sát các đề bật <strong>Live Exam Monitor</strong> (mặc định Mock Test 300k). Dữ liệu chạy trên RAM server, không gây ghi đĩa thừa.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fetchLiveSessions()}
            disabled={liveRefreshing}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#09090B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${liveRefreshing ? 'animate-spin' : ''}`} />
            Làm mới phòng thi
          </button>
        </div>

        {liveError && (
          <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs border-b border-rose-200 dark:border-rose-800/60 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{liveError}</span>
          </div>
        )}

        {liveLoading && liveSessions.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
            Đang tải danh sách thí sinh Mock Test 300k...
          </div>
        ) : liveSessions.length === 0 ? (
          <div className="p-8 text-center space-y-1">
            <p className="text-sm font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
              Hiện chưa có học viên nào đang trong phòng thi Mock Test 300k.
            </p>
            <p className="text-xs text-[#64748B] dark:text-[#A1A1AA]">
              Khi học viên bắt đầu làm bài Mock Test 300k, phiên thi sẽ tự động xuất hiện realtime tại đây.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
                  <th className="px-4 py-2.5 font-semibold">Thí sinh</th>
                  <th className="px-3 py-2.5 font-semibold">Đề thi &amp; Kỹ năng</th>
                  <th className="px-3 py-2.5 font-semibold">Thời gian còn lại</th>
                  <th className="px-3 py-2.5 font-semibold">Vi phạm (Server)</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Thao tác nóng Giám thị</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                {liveSessions.map(sess => {
                  const serverRemSec = Math.max(0, Math.round((Number(sess.serverDeadlineMs || 0) - liveNowMs) / 1000));
                  const isBusy = busyActionKey.endsWith(`:${sess.examSessionId}`);
                  const lastHeartbeatAgeSec = Math.max(0, Math.round((liveNowMs - Number(sess.lastHeartbeatAtMs || liveNowMs)) / 1000));
                  return (
                    <tr
                      key={sess.examSessionId}
                      className={
                        sess.exceededThreshold
                          ? 'bg-rose-50/60 dark:bg-rose-950/25'
                          : 'hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]/40'
                      }
                    >
                      <td className="px-4 py-3 align-top">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                              {sess.studentName}
                            </span>
                            {sess.onlineViaSse ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                                <Wifi className="w-2.5 h-2.5" /> Online
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                <WifiOff className="w-2.5 h-2.5" /> Offline
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] font-mono">
                            @{sess.username} · Nhịp: {lastHeartbeatAgeSec}s trước
                          </p>
                          {sess.awaitingDeviceRebind && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60">
                              <RotateCcw className="w-2.5 h-2.5" /> Đang chờ máy 2 đăng nhập
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top max-w-[220px]">
                        <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA] line-clamp-2">
                          {sess.testTitle}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-sky-800/60">
                            {SKILL_LABELS[sess.currentSkill] || sess.currentSkill}
                          </span>
                          {sess.hasDraftSnapshot && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-zinc-800 text-[#475569] dark:text-[#A1A1AA]">
                              Nháp RAM: {sess.draftAnsweredCount} ô
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top whitespace-nowrap tabular-nums">
                        <div className={`text-sm font-extrabold ${serverRemSec <= 300 ? 'text-rose-600 dark:text-rose-400' : 'text-[#0F172A] dark:text-[#FAFAFA]'}`}>
                          {formatCountdownSec(serverRemSec)}
                        </div>
                        {sess.extraSeconds > 0 && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                            +{Math.round(sess.extraSeconds / 60)} phút đã cộng
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="space-y-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold border tabular-nums ${
                              sess.exceededThreshold
                                ? 'bg-rose-600 text-white border-rose-700'
                                : sess.violationCount > 0
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                            }`}
                          >
                            <ShieldAlert className="w-3 h-3" />
                            Out-tab: {sess.tabSwitchCount} · Tổng: {sess.violationCount}/{sess.maxViolations}
                          </span>
                          {Array.isArray(sess.recentViolations) && sess.recentViolations.length > 0 && (
                            <p
                              className="text-[11px] text-rose-700 dark:text-rose-300 max-w-[220px] truncate"
                              title={sess.recentViolations.map(v => `[${v.timestamp}] ${v.event}`).join('\n')}
                            >
                              Gần nhất: {sess.recentViolations[0].event}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5 max-w-[340px] ml-auto">
                          <button
                            type="button"
                            disabled={Boolean(busyActionKey)}
                            onClick={() => {
                              setWarnTarget(sess);
                              setWarnMessage('Giám thị ghi nhận thao tác bất thường. Vui lòng giữ toàn màn hình và tập trung làm bài nghiêm túc!');
                            }}
                            className="px-2.5 py-1.5 rounded-md text-[11px] font-bold bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <ShieldAlert className="w-3 h-3" /> Gửi cảnh cáo
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyActionKey)}
                            onClick={() =>
                              setAddTimeTarget({
                                examSessionId: sess.examSessionId,
                                studentName: sess.studentName,
                                username: sess.username,
                                minutes: 5
                              })
                            }
                            className="px-2.5 py-1.5 rounded-md text-[11px] font-bold bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <PlusCircle className="w-3 h-3" /> + Thêm giờ
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyActionKey)}
                            onClick={() => handleResetDevice(sess)}
                            className="px-2.5 py-1.5 rounded-md text-[11px] font-bold bg-white hover:bg-[#F8FAFC] dark:bg-[#09090B] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#CBD5E1] dark:border-[#3F3F46] inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <RotateCcw className={`w-3 h-3 ${isBusy ? 'animate-spin' : ''}`} /> Đổi máy
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyActionKey)}
                            onClick={() => setForceSubmitTarget(sess)}
                            className="px-2.5 py-1.5 rounded-md text-[11px] font-bold bg-rose-600 hover:bg-rose-700 text-white inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <SquareCheck className="w-3 h-3" /> Buộc nộp
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Send Warning */}
      {warnTarget && (
        <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmSendWarning}
            className="max-w-md w-full rounded-xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                Gửi cảnh cáo tới {warnTarget.studentName}
              </h3>
              <button type="button" onClick={() => setWarnTarget(null)} className="text-[#64748B] hover:text-[#0F172A] dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={3}
              value={warnMessage}
              onChange={e => setWarnMessage(e.target.value)}
              placeholder="Nhập nội dung cảnh cáo hiện trực tiếp trên màn hình thi của học sinh..."
              className="w-full rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#CBD5E1] dark:border-[#27272A] p-3 text-xs text-[#0F172A] dark:text-[#FAFAFA]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWarnTarget(null)}
                className="px-3 py-1.5 rounded-md text-xs font-semibold border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={Boolean(busyActionKey)}
                className="px-3.5 py-1.5 rounded-md text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
              >
                {busyActionKey ? 'Đang gửi...' : 'Bắn cảnh cáo ngay'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add Extra Time (+5 / +10 / +15m) */}
      {addTimeTarget && (
        <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                Cộng thêm giờ cho {addTimeTarget.studentName}
              </h3>
              <button type="button" onClick={() => setAddTimeTarget(null)} className="text-[#64748B] hover:text-[#0F172A] dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
              Chọn số phút cộng thêm vào deadline trên server &amp; đẩy thẳng xuống đồng hồ học sinh:
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[5, 10, 15].map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAddTimeTarget(prev => (prev ? { ...prev, minutes: m } : null))}
                  className={`py-2 rounded-lg text-xs font-bold border transition-colors ${
                    addTimeTarget.minutes === m
                      ? 'bg-[#0369A1] text-white border-[#0369A1]'
                      : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
                  }`}
                >
                  +{m} phút
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddTimeTarget(null)}
                className="px-3 py-1.5 rounded-md text-xs font-semibold border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={Boolean(busyActionKey)}
                onClick={handleConfirmAddTime}
                className="px-3.5 py-1.5 rounded-md text-xs font-bold bg-[#0369A1] hover:bg-[#075985] text-white disabled:opacity-50"
              >
                {busyActionKey ? 'Đang cộng...' : `Xác nhận +${addTimeTarget.minutes} phút`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Force Submit */}
      {forceSubmitTarget && (
        <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <SquareCheck className="w-4 h-4 text-rose-600" />
                Buộc nộp bài: {forceSubmitTarget.studentName}
              </h3>
              <button type="button" onClick={() => setForceSubmitTarget(null)} className="text-[#64748B] hover:text-[#0F172A] dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
              Trạng thái kết nối: <strong>{forceSubmitTarget.onlineViaSse ? 'Đang Online (SSE)' : 'Đang Offline'}</strong> · Bản nháp RAM hiện có <strong>{forceSubmitTarget.draftAnsweredCount || 0}</strong> ô trả lời.
            </p>
            <div className="space-y-2">
              {forceSubmitTarget.onlineViaSse && (
                <button
                  type="button"
                  disabled={Boolean(busyActionKey)}
                  onClick={() => handleConfirmForceSubmit(false)}
                  className="w-full py-2 px-3 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
                >
                  {busyActionKey ? 'Đang gửi...' : 'Gửi lệnh yêu cầu máy học sinh nộp ngay (SSE)'}
                </button>
              )}
              <button
                type="button"
                disabled={Boolean(busyActionKey)}
                onClick={() => handleConfirmForceSubmit(true)}
                className="w-full py-2 px-3 rounded-lg text-xs font-bold bg-[#0F172A] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] hover:opacity-90 disabled:opacity-50"
              >
                {busyActionKey ? 'Đang chốt...' : 'Chốt nộp ngay trên server bằng bản nháp RAM gần nhất'}
              </button>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setForceSubmitTarget(null)}
                className="px-3 py-1 rounded-md text-xs font-semibold text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {isSuperAdmin && (
        <>
      {/* Header + Action Buttons */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
              Giám sát Hệ thống &amp; Sao lưu
            </h2>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border ${
                backup.configured
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
              }`}
            >
              <Lock className="w-3 h-3" />
              {backup.configured ? 'R2 Backup AES-256-GCM: Sẵn sàng' : 'R2 Backup: Thiếu BACKUP_SECRET / R2'}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border ${
                telegram.configured
                  ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60'
                  : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-700'
              }`}
            >
              <Send className="w-3 h-3" />
              {telegram.configured ? 'Telegram Bot: Đang bật' : 'Telegram Bot: Chưa cài'}
            </span>
          </div>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
            Theo dõi trực tiếp người dùng online, lưu lượng 2h / 24h, tài nguyên tiến trình và sao lưu mã hóa Cloudflare R2.
            {sys.vnTime ? ` · Cập nhật: ${sys.vnTime}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fetchStats()}
            disabled={refreshing}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-[#09090B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={handleTelegramTest}
            disabled={testingTelegram}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            {testingTelegram ? 'Đang gửi...' : 'Gửi test Telegram'}
          </button>
          <button
            type="button"
            onClick={handleBackupNow}
            disabled={backingUp}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Database className="w-3.5 h-3.5" />
            {backingUp ? 'Đang sao lưu...' : 'Backup ngay lên R2'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-lg px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {actionFeedback && (
        <div
          className={`rounded-lg px-4 py-3 text-xs font-medium border flex items-center gap-2 ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300'
          }`}
        >
          {actionFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{actionFeedback.text}</span>
        </div>
      )}

      {loading && !stats ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-8 text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
          Đang tải thông số hệ thống...
        </div>
      ) : (
        <>
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Online */}
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang online</span>
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                  <Wifi className="w-3.5 h-3.5" /> Trực tiếp
                </span>
              </div>
              <div className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                {online.count}
              </div>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                SSE mở: <strong className="text-[#0F172A] dark:text-[#FAFAFA]">{online.sseConnections}</strong> · Hoạt động 5p:{' '}
                <strong className="text-[#0F172A] dark:text-[#FAFAFA]">{online.activeUsers5m}</strong>
              </p>
            </div>

            {/* Peak Today */}
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">Đỉnh hôm nay</span>
                <TrendingUp className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
              </div>
              <div className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                {peaks.today}
              </div>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                Đỉnh 2h qua: <strong className="text-[#0F172A] dark:text-[#FAFAFA]">{peaks.last2h}</strong>
                {peaks.dayKey ? ` · Ngày ${peaks.dayKey}` : ''}
              </p>
            </div>

            {/* Traffic 2h / 24h */}
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">Lưu lượng (2h / 24h)</span>
                <Activity className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              </div>
              <div className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                {t2h.requests.toLocaleString('vi-VN')}{' '}
                <span className="text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">
                  / {tDay.requests.toLocaleString('vi-VN')}
                </span>
              </div>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                Nộp bài: <strong className="text-[#0F172A] dark:text-[#FAFAFA]">{t2h.submissions}/{tDay.submissions}</strong> · AI:{' '}
                <strong className="text-[#0F172A] dark:text-[#FAFAFA]">{t2h.aiCalls}/{tDay.aiCalls}</strong> · 5xx:{' '}
                <strong className={tDay.errors5xx > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-[#0F172A] dark:text-[#FAFAFA]'}>
                  {t2h.errors5xx}/{tDay.errors5xx}
                </strong>
              </p>
            </div>

            {/* RAM & Uptime */}
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">RAM &amp; Uptime</span>
                <Cpu className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                {sys.ramRssMb} MB{' '}
                <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
                  / {ramThresholdMb} MB ({(ramThresholdMb / 1024).toFixed(ramThresholdMb % 1024 === 0 ? 0 : 1)} GB)
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#27272A] overflow-hidden">
                <div className={`h-full transition-all duration-300 ${ramBarColor}`} style={{ width: `${ramPct}%` }} />
              </div>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums flex items-center justify-between">
                <span>Uptime: <strong className="text-[#0F172A] dark:text-[#FAFAFA]">{formatUptime(sys.uptimeSec)}</strong></span>
                <span>Heap: {sys.ramHeapUsedMb} MB</span>
              </p>
            </div>
          </div>

          {/* 2-Column Detail: Online Users + Schedule/Telegram Info */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Online Accounts List */}
            <div className="lg:col-span-5 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                  Tài khoản đang online ({online.users?.length || 0})
                </h3>
                <span className="text-xs text-[#475569] dark:text-[#A1A1AA]">Cửa sổ 5 phút &amp; SSE</span>
              </div>
              {online.users && online.users.length > 0 ? (
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#27272A] max-h-64 overflow-y-auto pr-1">
                  {online.users.map(u => {
                    const badge = roleBadgeStyle(u);
                    return (
                      <div key={u.username} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${u.viaSse ? 'bg-emerald-500' : 'bg-sky-500'}`}
                            title={u.viaSse ? 'Đang kết nối SSE trực tiếp' : 'Hoạt động trong 5 phút gần nhất'}
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                              {u.name || u.username}
                            </p>
                            <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] truncate">@{u.username}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] py-4 text-center">
                  Chưa ghi nhận tài khoản đăng nhập nào khác trong 5 phút gần đây.
                </p>
              )}
            </div>

            {/* Operations & Schedule Summary */}
            <div className="lg:col-span-7 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                Lịch vận hành tự động &amp; Telegram
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] p-3 space-y-1">
                  <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">Sao lưu mã hóa R2 (AES-256-GCM)</p>
                  <p className="text-[#475569] dark:text-[#A1A1AA]">
                    Lịch chạy: <strong>03:00 sáng (giờ VN)</strong> · Giữ <strong>{backup.retentionCount || 14} bản</strong> gần nhất
                  </p>
                  <p className="text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                    Lần chạy tiếp: <strong>{backup.nextScheduledVn || '03:00 (UTC+7)'}</strong>
                  </p>
                  {!backup.secretConfigured && (
                    <p className="text-amber-700 dark:text-amber-300 font-medium pt-1">
                      Cần đặt biến <code>BACKUP_SECRET</code> trên Railway để kích hoạt backup mã hóa.
                    </p>
                  )}
                </div>

                <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] p-3 space-y-1">
                  <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">Cảnh báo &amp; Báo cáo Telegram</p>
                  <p className="text-[#475569] dark:text-[#A1A1AA]">
                    Trạng thái:{' '}
                    <strong className={telegram.configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {telegram.configured ? `Đã bật (Chat ${telegram.chatIdMasked})` : 'Chưa cấu hình biến môi trường'}
                    </strong>
                  </p>
                  <p className="text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                    Báo cáo 2h tiếp theo: <strong>{sys.nextDigestVn || 'Mốc giờ chẵn (UTC+7)'}</strong>
                  </p>
                  {telegram.lastSentAt && (
                    <p className="text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                      Gửi gần nhất: {formatVnDateTime(telegram.lastSentAt)} ({telegram.totalSent || 0} tin)
                    </p>
                  )}
                  {telegram.lastError && (
                    <p className="text-rose-600 dark:text-rose-400 truncate" title={telegram.lastError}>
                      Lỗi gần nhất: {telegram.lastError}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Recent R2 Backups Table */}
          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                Các bản sao lưu gần nhất trên Cloudflare R2 ({backup.recentBackups?.length || 0})
              </h3>
              <span className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                Prefix <code>backups/</code> · Đã nén gzip + mã hóa AES-256-GCM
              </span>
            </div>

            {backup.listError && (
              <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs border-b border-amber-200 dark:border-amber-800/50">
                Không thể liệt kê bản backup trên R2: {backup.listError}
              </div>
            )}

            {backup.recentBackups && backup.recentBackups.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
                      <th className="px-4 py-2.5 font-semibold">Tên file backup</th>
                      <th className="px-4 py-2.5 font-semibold">Dung lượng</th>
                      <th className="px-4 py-2.5 font-semibold">Thời gian tạo (giờ VN)</th>
                      <th className="px-4 py-2.5 font-semibold">Bảo mật</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                    {backup.recentBackups.map((item, idx) => (
                      <tr key={item.key || idx} className="hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]/40 transition-colors">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-[#0F172A] dark:text-[#FAFAFA]">
                          {item.fileName || item.key}
                          {idx === 0 && (
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 font-sans text-[10px] font-semibold">
                              Mới nhất
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-[#0F172A] dark:text-[#FAFAFA] font-medium">
                          {formatBytes(item.sizeBytes)}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-[#475569] dark:text-[#A1A1AA]">
                          {formatVnDateTime(item.lastModified)}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-[#0F172A] dark:text-[#FAFAFA] text-[11px] font-medium">
                            <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> AES-256-GCM
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="px-4 py-8 text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
                Chưa có bản sao lưu nào trên Cloudflare R2. Nhấn <strong>&ldquo;Backup ngay lên R2&rdquo;</strong> ở góc trên để tạo bản sao lưu mã hóa đầu tiên.
              </div>
            )}
          </div>
        </>
      )}
        </>
      )}
    </div>
  );
}
