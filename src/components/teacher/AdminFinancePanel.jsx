import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  CloudUpload,
  DollarSign,
  Download,
  Edit3,
  ExternalLink,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Users,
  Wallet
} from 'lucide-react';

function formatVnd(amount) {
  const n = Math.round(Number(amount) || 0);
  return `${n.toLocaleString('vi-VN')} ₫`;
}

function formatOrigAmount(amount, currency) {
  const n = Number(amount) || 0;
  if (currency === 'USD') return `$${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  return formatVnd(n);
}

const EMPTY_FORM = {
  id: '',
  entryKind: 'expense',
  name: '',
  amount: '',
  currency: 'VND',
  frequency: 'recurring_monthly',
  category: 'Vận hành',
  dateKey: new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10),
  active: true,
  note: ''
};

export default function AdminFinancePanel({ showToast }) {
  const [selectedMonth, setSelectedMonth] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedback, setFeedback] = useState(null); // { type: 'success'|'error', text, url? }
  const [syncingDrive, setSyncingDrive] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [savingRate, setSavingRate] = useState(false);
  const [usdRateDraft, setUsdRateDraft] = useState('25500');
  const [accountQuery, setAccountQuery] = useState('');
  const [filterAccountKey, setFilterAccountKey] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);

  const fetchFinance = useCallback(async (monthOverride = null, { silent = false } = {}) => {
    if (!silent) setRefreshing(true);
    setErrorMsg('');
    const targetMonth = monthOverride !== null ? monthOverride : selectedMonth;
    try {
      const qs = targetMonth ? `?month=${encodeURIComponent(targetMonth)}` : '';
      const resp = await fetch(`/api/sync/admin/finance${qs}`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store'
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok) {
        throw new Error(json?.error || `HTTP ${resp.status}`);
      }
      setData(json);
      if (!targetMonth && json.monthKey) {
        setSelectedMonth(json.monthKey);
      }
      if (json.usdToVndRate) {
        setUsdRateDraft(String(json.usdToVndRate));
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Không thể tải dữ liệu quản lý thu chi.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    fetchFinance('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleMonthChange = (nextMonth) => {
    setSelectedMonth(nextMonth);
    fetchFinance(nextMonth);
  };

  const handleSaveRate = async (e) => {
    e.preventDefault();
    const parsed = Math.round(Number(usdRateDraft));
    if (!Number.isFinite(parsed) || parsed < 1000 || parsed > 200_000) {
      showToast?.('Tỉ giá USD -> VND không hợp lệ!', 'error');
      return;
    }
    setSavingRate(true);
    try {
      const resp = await fetch('/api/sync/admin/finance/config', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usdToVndRate: parsed, monthKey: selectedMonth })
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok) throw new Error(json?.error || 'Lưu tỉ giá thất bại');
      showToast?.(`Đã cập nhật tỉ giá USD = ${formatVnd(parsed)}`, 'success');
      await fetchFinance(selectedMonth, { silent: true });
    } catch (err) {
      showToast?.(err?.message || 'Lỗi lưu tỉ giá.', 'error');
    } finally {
      setSavingRate(false);
    }
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    const cleanName = String(form.name || '').trim();
    const parsedAmount = Number(form.amount);
    if (!cleanName || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showToast?.('Vui lòng nhập đầy đủ tên khoản và số tiền lớn hơn 0!', 'error');
      return;
    }
    setSavingExpense(true);
    try {
      const resp = await fetch('/api/sync/admin/finance/expense', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthKey: selectedMonth,
          expense: {
            ...(form.id ? { id: form.id } : {}),
            entryKind: form.entryKind,
            name: cleanName,
            amount: parsedAmount,
            currency: form.currency,
            frequency: form.frequency,
            category: form.category || (form.entryKind === 'income' ? 'Thu ngoài hệ thống' : 'Vận hành'),
            dateKey: form.dateKey,
            active: form.active !== false,
            note: form.note
          }
        })
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok) throw new Error(json?.error || 'Lưu khoản chi thất bại');
      showToast?.(form.id ? 'Đã cập nhật khoản thu/chi!' : 'Đã thêm khoản thu/chi mới!', 'success');
      setForm(EMPTY_FORM);
      await fetchFinance(selectedMonth, { silent: true });
    } catch (err) {
      showToast?.(err?.message || 'Lỗi khi lưu khoản thu/chi.', 'error');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleToggleActive = async (exp) => {
    try {
      const resp = await fetch('/api/sync/admin/finance/expense', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthKey: selectedMonth,
          expense: { ...exp, active: !exp.active }
        })
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok) throw new Error(json?.error || 'Cập nhật thất bại');
      await fetchFinance(selectedMonth, { silent: true });
    } catch (err) {
      showToast?.(err?.message || 'Lỗi cập nhật trạng thái.', 'error');
    }
  };

  const handleDeleteExpense = async (exp) => {
    if (!window.confirm(`Xóa khoản "${exp.name}"?`)) return;
    try {
      const resp = await fetch('/api/sync/admin/finance/expense/delete', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: exp.id, monthKey: selectedMonth })
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok) throw new Error(json?.error || 'Xóa thất bại');
      showToast?.(`Đã xóa "${exp.name}"`, 'info');
      if (form.id === exp.id) setForm(EMPTY_FORM);
      await fetchFinance(selectedMonth, { silent: true });
    } catch (err) {
      showToast?.(err?.message || 'Lỗi khi xóa khoản chi.', 'error');
    }
  };

  const handleSyncDriveNow = async () => {
    setSyncingDrive(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/sync/admin/finance/sync-drive', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monthKey: selectedMonth })
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok) {
        const msg = json?.error || 'Đẩy file Excel lên Google Drive thất bại.';
        setFeedback({ type: 'error', text: msg });
        showToast?.(msg, 'error');
      } else {
        const msg = `Đã đẩy ${json.fileName} (${(json.sizeBytes / 1024).toFixed(1)} KB) lên Google Drive thành công!`;
        setFeedback({ type: 'success', text: msg, url: json.url });
        showToast?.(msg, 'success');
        await fetchFinance(selectedMonth, { silent: true });
      }
    } catch (err) {
      const msg = err?.message || 'Lỗi kết nối khi đẩy file lên Google Drive.';
      setFeedback({ type: 'error', text: msg });
      showToast?.(msg, 'error');
    } finally {
      setSyncingDrive(false);
    }
  };

  const handleDownloadExcel = () => {
    const qs = selectedMonth ? `?month=${encodeURIComponent(selectedMonth)}` : '';
    window.open(`/api/sync/admin/finance/export-xlsx${qs}`, '_blank', 'noopener');
  };

  const totals = data?.totals || { totalRevenueVnd: 0, totalExpenseVnd: 0, netProfitVnd: 0, revenueCount: 0, expenseCount: 0 };
  const drive = data?.drive || { configured: false, folderUrl: '' };
  const availableMonths = Array.isArray(data?.availableMonths) ? data.availableMonths : [];
  const expensesCatalog = Array.isArray(data?.expensesCatalog) ? data.expensesCatalog : [];
  const revenueRows = Array.isArray(data?.revenueRows) ? data.revenueRows : [];
  const revenueByAccount = Array.isArray(data?.revenueByAccount) ? data.revenueByAccount : [];
  const byMonth = Array.isArray(data?.byMonth) ? data.byMonth : [];
  const usdRate = Number(data?.usdToVndRate) || 25500;

  const cleanAccQuery = accountQuery.trim().toLowerCase();
  const filteredAccounts = revenueByAccount.filter(acc => {
    if (!cleanAccQuery) return true;
    return (
      String(acc.username || '').toLowerCase().includes(cleanAccQuery) ||
      String(acc.userName || '').toLowerCase().includes(cleanAccQuery) ||
      String(acc.itemsSummary || '').toLowerCase().includes(cleanAccQuery)
    );
  });

  const filteredRevenueRows = revenueRows.filter(r => {
    if (filterAccountKey) {
      const rKey = r.username ? `u:${r.username.toLowerCase()}` : `m:${String(r.userName || 'manual').toLowerCase()}`;
      if (rKey !== filterAccountKey) return false;
    }
    if (!cleanAccQuery) return true;
    return (
      String(r.username || '').toLowerCase().includes(cleanAccQuery) ||
      String(r.userName || '').toLowerCase().includes(cleanAccQuery) ||
      String(r.orderCode || '').toLowerCase().includes(cleanAccQuery) ||
      String(r.itemLabel || '').toLowerCase().includes(cleanAccQuery)
    );
  });

  return (
    <div className="space-y-5" data-testid="admin-finance-panel">
      {/* Header & Controls */}
      <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
              <Wallet className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
              Quản Lý Thu Chi &amp; Xuất Excel Google Drive
            </h2>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border ${
                drive.configured
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
              }`}
            >
              <CloudUpload className="w-3 h-3" />
              {drive.configured ? 'Auto Drive 23:55 VN: Đang bật' : 'Auto Drive: Chưa cài biến môi trường'}
            </span>
          </div>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
            Tự động tổng hợp Thu từ giao dịch thanh toán + quản lý Chi cố định/phát sinh, xuất file <code>.xlsx</code> 3 sheet và tự đẩy lên Google Drive mỗi tối 23:55 (giờ VN).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={selectedMonth}
            onChange={e => handleMonthChange(e.target.value)}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A]"
          >
            {availableMonths.map(m => (
              <option key={m} value={m}>
                Tháng {m}
              </option>
            ))}
            <option value="all">Toàn thời gian</option>
          </select>

          <button
            type="button"
            onClick={() => fetchFinance(selectedMonth)}
            disabled={refreshing}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-[#09090B] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Làm mới
          </button>

          <button
            type="button"
            onClick={handleDownloadExcel}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 transition-colors inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Tải Excel (.xlsx)
          </button>

          <button
            type="button"
            onClick={handleSyncDriveNow}
            disabled={syncingDrive}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            {syncingDrive ? 'Đang đẩy lên Drive...' : 'Đẩy lên Drive ngay'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-lg px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-lg px-4 py-3 text-xs font-medium border flex flex-wrap items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </span>
          {feedback.url && (
            <a
              href={feedback.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold underline"
            >
              Mở trên Google Drive <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      {loading && !data ? (
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-8 text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
          Đang tải sổ thu chi...
        </div>
      ) : (
        <>
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
                <span>Tổng Thu ({selectedMonth === 'all' ? 'Tất cả' : selectedMonth})</span>
                <ArrowUpCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatVnd(totals.totalRevenueVnd)}
              </div>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                {totals.revenueCount} giao dịch đã thanh toán
              </p>
            </div>

            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
                <span>Tổng Chi ({selectedMonth === 'all' ? 'Tất cả' : selectedMonth})</span>
                <ArrowDownCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              </div>
              <div className="text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                {formatVnd(totals.totalExpenseVnd)}
              </div>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                {totals.expenseCount} khoản chi cố định &amp; phát sinh
              </p>
            </div>

            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
                <span>Lãi / Lỗ Ròng</span>
                <Wallet className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
              </div>
              <div
                className={`text-2xl font-bold tabular-nums ${
                  totals.netProfitVnd >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {totals.netProfitVnd >= 0 ? '+' : ''}
                {formatVnd(totals.netProfitVnd)}
              </div>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                {totals.netProfitVnd >= 0 ? 'Đang có lãi (Thu ≥ Chi)' : 'Đang âm (Chi > Thu)'}
              </p>
            </div>

            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
                <span>Tỉ giá USD &amp; Google Drive</span>
                <DollarSign className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <form onSubmit={handleSaveRate} className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1000}
                  max={200000}
                  step={100}
                  value={usdRateDraft}
                  onChange={e => setUsdRateDraft(e.target.value)}
                  className="w-full min-w-0 px-2.5 py-1.5 text-xs font-semibold tabular-nums bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md"
                />
                <button
                  type="submit"
                  disabled={savingRate}
                  className="px-2.5 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-semibold shrink-0"
                >
                  Lưu
                </button>
              </form>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                <span className="truncate">Lịch: {drive.nextScheduledVn || '23:55 VN'}</span>
                {drive.folderUrl && (
                  <a
                    href={drive.folderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#0369A1] dark:text-[#38BDF8] font-semibold hover:underline inline-flex items-center gap-0.5 shrink-0"
                  >
                    Thư mục Drive <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Expense Management Form + List */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Add / Edit Expense Form */}
            <form
              onSubmit={handleSaveExpense}
              className="xl:col-span-4 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-4 sm:p-5 space-y-3 h-fit"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                  {form.id ? 'Chỉnh sửa khoản thu / chi' : 'Thêm khoản chi (hoặc thu ngoài)'}
                </h3>
                {form.id && (
                  <button
                    type="button"
                    onClick={() => setForm(EMPTY_FORM)}
                    className="text-xs text-[#475569] dark:text-[#A1A1AA] hover:underline"
                  >
                    Hủy sửa
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setForm(prev => ({ ...prev, entryKind: 'expense' }))}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                    form.entryKind === 'expense'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                  }`}
                >
                  Khoản Chi
                </button>
                <button
                  type="button"
                  onClick={() => setForm(prev => ({ ...prev, entryKind: 'income', frequency: 'one_time' }))}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                    form.entryKind === 'income'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
                  }`}
                >
                  Thu ngoài hệ thống
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
                  Tên khoản {form.entryKind === 'income' ? 'thu' : 'chi'}
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="VD: Gemini Pro, Key API, Domain, Thu học phí..."
                  className="w-full px-3 py-2 text-xs bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">Số tiền</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step={form.currency === 'USD' ? '0.01' : '1000'}
                    value={form.amount}
                    onChange={e => setForm(prev => ({ ...prev, amount: e.target.value }))}
                    placeholder={form.currency === 'USD' ? 'VD: 6' : 'VD: 132000'}
                    className="w-full px-3 py-2 text-xs tabular-nums bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">Đơn vị</label>
                  <select
                    value={form.currency}
                    onChange={e => setForm(prev => ({ ...prev, currency: e.target.value }))}
                    className="w-full px-2.5 py-2 text-xs font-semibold bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md"
                  >
                    <option value="VND">VND</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">Chu kỳ</label>
                  <select
                    value={form.frequency}
                    onChange={e => setForm(prev => ({ ...prev, frequency: e.target.value }))}
                    disabled={form.entryKind === 'income'}
                    className="w-full px-2.5 py-2 text-xs bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md disabled:opacity-60"
                  >
                    <option value="recurring_monthly">Cố định hàng tháng</option>
                    <option value="one_time">Phát sinh 1 lần</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">Ngày áp dụng</label>
                  <input
                    type="date"
                    value={form.dateKey}
                    onChange={e => setForm(prev => ({ ...prev, dateKey: e.target.value }))}
                    className="w-full px-2.5 py-2 text-xs bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">Ghi chú</label>
                <input
                  type="text"
                  value={form.note}
                  onChange={e => setForm(prev => ({ ...prev, note: e.target.value }))}
                  placeholder="Ghi chú thêm (không bắt buộc)..."
                  className="w-full px-3 py-2 text-xs bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md"
                />
              </div>

              <button
                type="submit"
                disabled={savingExpense}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingExpense ? 'Đang lưu...' : form.id ? 'Cập nhật khoản này' : 'Lưu vào sổ Thu - Chi'}
              </button>
            </form>

            {/* Expenses Catalog Table */}
            <div className="xl:col-span-8 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                  Danh sách khoản Chi &amp; Thu thủ công ({expensesCatalog.length})
                </h3>
                <span className="text-xs text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                  1 USD = {formatVnd(usdRate)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
                      <th className="px-4 py-2.5 font-semibold">Khoản mục</th>
                      <th className="px-4 py-2.5 font-semibold">Chu kỳ</th>
                      <th className="px-4 py-2.5 font-semibold">Gốc</th>
                      <th className="px-4 py-2.5 font-semibold">Quy đổi VNĐ</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                    {expensesCatalog.map(exp => {
                      const vndVal = exp.currency === 'USD' ? Math.round(exp.amount * usdRate) : Math.round(exp.amount);
                      const isIncome = exp.entryKind === 'income';
                      return (
                        <tr key={exp.id} className={`${exp.active ? '' : 'opacity-50'} hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]/40`}>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  isIncome
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {isIncome ? 'THU' : 'CHI'}
                              </span>
                              <span className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{exp.name}</span>
                            </div>
                            {exp.note && <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] mt-0.5">{exp.note}</p>}
                          </td>
                          <td className="px-4 py-2.5 text-[#475569] dark:text-[#A1A1AA]">
                            {exp.frequency === 'recurring_monthly' ? 'Hàng tháng' : exp.dateKey}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-[#0F172A] dark:text-[#FAFAFA]">
                            {formatOrigAmount(exp.amount, exp.currency)}
                          </td>
                          <td
                            className={`px-4 py-2.5 font-bold tabular-nums ${
                              isIncome ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {isIncome ? '+' : '-'}
                            {formatVnd(vndVal)}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => handleToggleActive(exp)}
                              className="px-2 py-1 rounded border border-[#E2E8F0] dark:border-[#27272A] text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-white"
                            >
                              {exp.active ? 'Tạm tắt' : 'Bật lại'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setForm({ ...exp, amount: String(exp.amount) })}
                              title="Chỉnh sửa"
                              className="p-1.5 rounded text-[#475569] dark:text-[#A1A1AA] hover:text-[#0369A1] dark:hover:text-[#38BDF8]"
                            >
                              <Edit3 className="w-3.5 h-3.5 inline" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteExpense(exp)}
                              title="Xóa"
                              className="p-1.5 rounded text-[#475569] dark:text-[#A1A1AA] hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Transparent Per-Account Deposit Breakdown */}
          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                  Minh bạch theo từng tài khoản nạp ({filteredAccounts.length} tài khoản · {formatVnd(totals.totalRevenueVnd)})
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                  Bấm vào bất kỳ tài khoản nào để lọc chi tiết từng giao dịch của tài khoản đó bên dưới (cũng được xuất thành sheet riêng trong file Excel).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#475569] dark:text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={accountQuery}
                    onChange={e => setAccountQuery(e.target.value)}
                    placeholder="Tìm @username, tên, gói..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A] rounded-md w-52"
                  />
                </div>
                {filterAccountKey && (
                  <button
                    type="button"
                    onClick={() => setFilterAccountKey('')}
                    className="px-2.5 py-1.5 rounded-md bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60 text-xs font-semibold"
                  >
                    Bỏ lọc TK
                  </button>
                )}
              </div>
            </div>

            {filteredAccounts.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
                Chưa có tài khoản nào nạp tiền trong kỳ này.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
                      <th className="px-3.5 py-2 font-semibold">#</th>
                      <th className="px-3.5 py-2 font-semibold">Tài khoản nạp</th>
                      <th className="px-3.5 py-2 font-semibold">Họ tên</th>
                      <th className="px-3.5 py-2 font-semibold text-center">Số lần</th>
                      <th className="px-3.5 py-2 font-semibold">Gói / Nội dung đã nạp</th>
                      <th className="px-3.5 py-2 font-semibold">Kênh</th>
                      <th className="px-3.5 py-2 font-semibold">Gần nhất</th>
                      <th className="px-3.5 py-2 font-semibold text-right">Tổng đã nạp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                    {filteredAccounts.map((acc, idx) => {
                      const isSelected = filterAccountKey === acc.accountKey;
                      return (
                        <tr
                          key={acc.accountKey}
                          onClick={() => setFilterAccountKey(prev => (prev === acc.accountKey ? '' : acc.accountKey))}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-sky-50 dark:bg-sky-950/40'
                              : 'hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]/40'
                          }`}
                        >
                          <td className="px-3.5 py-2 tabular-nums text-[#475569] dark:text-[#A1A1AA]">{idx + 1}</td>
                          <td className="px-3.5 py-2 font-mono font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                            {acc.username ? `@${acc.username}` : 'Thu thủ công'}
                          </td>
                          <td className="px-3.5 py-2 font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{acc.userName}</td>
                          <td className="px-3.5 py-2 text-center tabular-nums font-semibold text-[#0F172A] dark:text-[#FAFAFA]">
                            {acc.txCount}
                          </td>
                          <td className="px-3.5 py-2 text-[#475569] dark:text-[#A1A1AA]">{acc.itemsSummary}</td>
                          <td className="px-3.5 py-2 text-[#475569] dark:text-[#A1A1AA]">{acc.gateways}</td>
                          <td className="px-3.5 py-2 tabular-nums text-[#475569] dark:text-[#A1A1AA] whitespace-nowrap">{acc.lastPaidAtVn}</td>
                          <td className="px-3.5 py-2 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            +{formatVnd(acc.totalAmountVnd)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Monthly Overview + Detailed Per-Transaction Revenue */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-4 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">Tổng hợp theo tháng</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
                      <th className="px-3.5 py-2 font-semibold">Tháng</th>
                      <th className="px-3.5 py-2 font-semibold">Thu</th>
                      <th className="px-3.5 py-2 font-semibold">Chi</th>
                      <th className="px-3.5 py-2 font-semibold">Lãi / Lỗ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                    {byMonth.map(m => (
                      <tr key={m.monthKey} className="hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]/40">
                        <td className="px-3.5 py-2 font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{m.monthKey}</td>
                        <td className="px-3.5 py-2 tabular-nums text-emerald-700 dark:text-emerald-400">{formatVnd(m.revenueVnd)}</td>
                        <td className="px-3.5 py-2 tabular-nums text-rose-700 dark:text-rose-400">{formatVnd(m.expenseVnd)}</td>
                        <td
                          className={`px-3.5 py-2 font-bold tabular-nums ${
                            m.netVnd >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {m.netVnd >= 0 ? '+' : ''}
                          {formatVnd(m.netVnd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="xl:col-span-8 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                  Chi tiết từng giao dịch nạp ({filteredRevenueRows.length}
                  {filterAccountKey ? ` / ${revenueRows.length}` : ''})
                </h3>
                <span className="text-xs text-[#475569] dark:text-[#A1A1AA]">Mã đơn · @tài khoản · Kênh · Người xác nhận</span>
              </div>
              {filteredRevenueRows.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
                  Chưa có giao dịch thu nào khớp bộ lọc.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
                        <th className="px-3.5 py-2 font-semibold">Thời gian</th>
                        <th className="px-3.5 py-2 font-semibold">Mã GD</th>
                        <th className="px-3.5 py-2 font-semibold">Tài khoản nạp</th>
                        <th className="px-3.5 py-2 font-semibold">Nội dung / Gói</th>
                        <th className="px-3.5 py-2 font-semibold">Kênh / Duyệt</th>
                        <th className="px-3.5 py-2 font-semibold text-right">Số tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                      {filteredRevenueRows.map(r => (
                        <tr key={r.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]/40">
                          <td className="px-3.5 py-2 text-[#475569] dark:text-[#A1A1AA] tabular-nums whitespace-nowrap">{r.timeLabel}</td>
                          <td className="px-3.5 py-2 font-mono text-[11px] text-[#475569] dark:text-[#A1A1AA]">{r.orderCode || r.id}</td>
                          <td className="px-3.5 py-2">
                            <p className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{r.userName}</p>
                            {r.username && <p className="font-mono text-[11px] text-[#0369A1] dark:text-[#38BDF8]">@{r.username}</p>}
                          </td>
                          <td className="px-3.5 py-2 text-[#0F172A] dark:text-[#FAFAFA]">
                            <p>{r.itemLabel}</p>
                            {r.note && <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">{r.note}</p>}
                          </td>
                          <td className="px-3.5 py-2 text-[#475569] dark:text-[#A1A1AA]">
                            <p>{r.gateway}</p>
                            {r.confirmedBy && <p className="text-[11px]">Duyệt: {r.confirmedBy}</p>}
                          </td>
                          <td className="px-3.5 py-2 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            +{formatVnd(r.amountVnd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
