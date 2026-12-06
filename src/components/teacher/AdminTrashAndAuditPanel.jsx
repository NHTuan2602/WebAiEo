import { useMemo, useState } from 'react';
import {
  Clock,
  FileText,
  History,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2
} from 'lucide-react';
import {
  AUDIT_CATEGORY_META,
  getTrashRemainingDays
} from '../../utils/adminOpsHelpers';

export default function AdminTrashAndAuditPanel({
  deletedTests = [],
  adminAuditLogs = [],
  dispatchSyncAction,
  showToast
}) {
  const [subTab, setSubTab] = useState('trash'); // 'trash' | 'audit'
  const [trashQuery, setTrashQuery] = useState('');
  const [auditCategory, setAuditCategory] = useState('all');
  const [auditQuery, setAuditQuery] = useState('');
  const [busyId, setBusyId] = useState('');
  const [nowMs] = useState(() => Date.now());

  const filteredTrash = useMemo(() => {
    const q = trashQuery.trim().toLowerCase();
    return (Array.isArray(deletedTests) ? deletedTests : []).filter(entry => {
      if (!entry?.test) return false;
      if (!q) return true;
      return (
        String(entry.test.title || '').toLowerCase().includes(q) ||
        String(entry.deletedByName || entry.deletedBy || '').toLowerCase().includes(q)
      );
    });
  }, [deletedTests, trashQuery]);

  const filteredLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    return (Array.isArray(adminAuditLogs) ? adminAuditLogs : []).filter(log => {
      if (!log) return false;
      if (auditCategory !== 'all' && log.category !== auditCategory) return false;
      if (!q) return true;
      const hay = `${log.summary || ''} ${log.actorName || ''} ${log.actorUsername || ''} ${log.targetLabel || ''} ${log.action || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [adminAuditLogs, auditCategory, auditQuery]);

  const handleRestore = async (testId, title) => {
    if (!testId || busyId) return;
    setBusyId(testId);
    try {
      const snap = await dispatchSyncAction?.('RESTORE_DELETED_TEST', { testId });
      if (snap) {
        showToast?.(`Đã khôi phục đề "${title}" về kho đề thi!`);
      }
    } finally {
      setBusyId('');
    }
  };

  const handlePurge = async (testId, title) => {
    if (!testId || busyId) return;
    if (!window.confirm(`Xóa vĩnh viễn đề "${title}" khỏi Thùng rác? Thao tác này không thể hoàn tác.`)) {
      return;
    }
    setBusyId(testId);
    try {
      const snap = await dispatchSyncAction?.('PURGE_DELETED_TEST', { testId });
      if (snap) {
        showToast?.(`Đã xóa vĩnh viễn đề "${title}".`, 'info');
      }
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
        <div>
          <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
            Thùng Rác Đề Thi (30 Ngày) &amp; Nhật Ký Thao Tác QTV
          </h2>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
            Khôi phục đề bị xóa nhầm trong 30 ngày và theo dõi lịch sử mọi thao tác nhạy cảm của Quản trị viên / Giáo viên.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
          <button
            type="button"
            onClick={() => setSubTab('trash')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              subTab === 'trash'
                ? 'bg-[#0369A1] text-white'
                : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Thùng Rác ({deletedTests.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              subTab === 'audit'
                ? 'bg-[#0369A1] text-white'
                : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Nhật Ký QTV ({adminAuditLogs.length})</span>
          </button>
        </div>
      </div>

      {subTab === 'trash' ? (
        <div className="space-y-3">
          <div className="relative max-w-md">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={trashQuery}
              onChange={e => setTrashQuery(e.target.value)}
              placeholder="Tìm tên đề hoặc người xóa..."
              className="w-full pl-8 pr-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA]"
            />
          </div>

          {filteredTrash.length === 0 ? (
            <div className="py-10 text-center rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-dashed border-[#CBD5E1] dark:border-[#27272A] text-xs text-[#64748B] dark:text-[#A1A1AA]">
              Thùng rác đề thi đang trống. Khi xóa đề, đề sẽ được lưu an toàn tại đây 30 ngày trước khi tự động dọn.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredTrash.map(entry => {
                const t = entry.test;
                const daysLeft = getTrashRemainingDays(entry, nowMs);
                const isBusy = busyId === t.id;
                return (
                  <div
                    key={t.id}
                    className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                        <span className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                          {t.title || t.id}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Còn {daysLeft} ngày
                        </span>
                      </div>
                      <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                        Xóa bởi <b>{entry.deletedByName || entry.deletedBy}</b> ·{' '}
                        {entry.deletedAtMs ? new Date(entry.deletedAtMs).toLocaleString('vi-VN') : ''} ·{' '}
                        {t.testMode === 'single_skill' ? `Daily (${(t.focusSkill || '').toUpperCase()})` : 'Đề Full IELTS'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRestore(t.id, t.title || t.id)}
                        className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Khôi Phục
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handlePurge(t.id, t.title || t.id)}
                        className="px-3 py-1.5 rounded-md bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Xóa Hẳn
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'Tất cả' },
                ...Object.entries(AUDIT_CATEGORY_META).map(([id, meta]) => ({ id, label: meta.label }))
              ].map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setAuditCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition ${
                    auditCategory === cat.id
                      ? 'bg-[#0F172A] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] border-[#0F172A] dark:border-[#FAFAFA]'
                      : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditQuery}
                onChange={e => setAuditQuery(e.target.value)}
                placeholder="Tìm thao tác, người thực hiện..."
                className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA]"
              />
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="py-10 text-center rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-dashed border-[#CBD5E1] dark:border-[#27272A] text-xs text-[#64748B] dark:text-[#A1A1AA]">
              Chưa có nhật ký thao tác nào khớp bộ lọc.
            </div>
          ) : (
            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {filteredLogs.map(log => {
                const meta = AUDIT_CATEGORY_META[log.category] || AUDIT_CATEGORY_META.test;
                return (
                  <div
                    key={log.id}
                    className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex flex-col sm:flex-row justify-between items-start gap-2 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${meta.badgeCls}`}>
                          {meta.label}
                        </span>
                        <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{log.summary}</span>
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                        Thực hiện: <b>{log.actorName}</b> (@{log.actorUsername}) · Mã tác vụ:{' '}
                        <code className="text-[10px]">{log.action}</code>
                      </p>
                    </div>
                    <span className="text-[11px] text-[#64748B] dark:text-[#A1A1AA] tabular-nums shrink-0">
                      {log.tsText || (log.tsMs ? new Date(log.tsMs).toLocaleString('vi-VN') : '')}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
