import { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  Crown,
  Gift,
  Plus,
  Ticket,
  Trash2,
  AlertTriangle
} from 'lucide-react';
import {
  VOUCHER_KIND_META,
  computeVipAndCreditRetentionLists,
  normalizeVoucherCode
} from '../../utils/adminOpsHelpers';

export default function AdminVoucherAndRetentionPanel({
  vouchers = [],
  usersDb = {},
  dispatchSyncAction,
  showToast
}) {
  const [subTab, setSubTab] = useState('vouchers'); // 'vouchers' | 'retention'
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState('real_exam_credits');
  const [value, setValue] = useState(1);
  const [maxUses, setMaxUses] = useState(20);
  const [expiryDate, setExpiryDate] = useState('');
  const [copiedCode, setCopiedCode] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const [nowMs] = useState(() => Date.now());

  const retention = useMemo(
    () => computeVipAndCreditRetentionLists(usersDb, nowMs),
    [usersDb, nowMs]
  );

  const handleGenerateCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    setCode(`IELTS-${suffix}`);
  };

  const handleCreateVoucher = async (e) => {
    e.preventDefault();
    const cleanCode = normalizeVoucherCode(code);
    if (!cleanCode) {
      showToast?.('Vui lòng nhập hoặc tạo mã ưu đãi!', 'error');
      return;
    }
    const expiresAtMs = expiryDate ? new Date(`${expiryDate}T23:59:59+07:00`).getTime() : 0;
    setBusyKey('create');
    try {
      const snap = await dispatchSyncAction?.('UPSERT_VOUCHER', {
        voucher: {
          code: cleanCode,
          label: label.trim(),
          kind,
          value: Number(value) || 1,
          maxUses: Math.max(0, Number(maxUses) || 0),
          expiresAtMs: Number.isFinite(expiresAtMs) && expiresAtMs > 0 ? expiresAtMs : 0,
          active: true
        }
      });
      if (snap) {
        setCode('');
        setLabel('');
        showToast?.(`Đã tạo mã ưu đãi ${cleanCode}!`);
      }
    } finally {
      setBusyKey('');
    }
  };

  const handleCopyCode = async (vCode) => {
    try {
      await navigator.clipboard.writeText(vCode);
      setCopiedCode(vCode);
      showToast?.(`Đã copy mã ${vCode}`);
      setTimeout(() => setCopiedCode(''), 1800);
    } catch {
      showToast?.('Không thể copy tự động.', 'error');
    }
  };

  const handleSendReminder = async (student, mode) => {
    if (!student?.username || busyKey) return;
    setBusyKey(`${mode}:${student.username}`);
    try {
      const title =
        mode === 'vip'
          ? 'Nhắc gia hạn gói IELTS VIP'
          : 'Nhắc bổ sung lượt thi Thực Chiến 4 Kỹ Năng';
      const body =
        mode === 'vip'
          ? student.status === 'recently_expired'
            ? `Chào ${student.name}, gói IELTS VIP của bạn vừa hết hạn. Gia hạn ngay trong Hồ Sơ để giữ kho từ vựng & quyền Đấu Trường nhé!`
            : `Chào ${student.name}, gói IELTS VIP của bạn còn khoảng ${student.remainingHours} giờ. Gia hạn sớm để không gián đoạn quá trình luyện thi nhé!`
          : `Chào ${student.name}, tài khoản của bạn hiện còn 0 lượt thi Thực Chiến 4 Kỹ Năng. Bạn có thể nạp lượt mới hoặc nhập mã ưu đãi trong Hồ Sơ cá nhân!`;

      const snap = await dispatchSyncAction?.('SEND_NOTIFICATION', {
        title,
        message: body,
        targetType: 'users',
        targetUsernames: [student.username]
      });
      if (snap) {
        showToast?.(`Đã gửi thông báo nhắc nhở tới ${student.name}!`);
      }
    } finally {
      setBusyKey('');
    }
  };

  return (
    <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
        <div>
          <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
            <Ticket className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
            Mã Ưu Đãi (Voucher / Giftcode) &amp; Nhắc Gia Hạn VIP / Hết Lượt
          </h2>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
            Tạo mã tặng lượt Thực chiến / ngày VIP / giảm giá VIP và theo dõi học viên sắp hết hạn VIP (&le; 3 ngày) hoặc còn 0 lượt thi.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
          <button
            type="button"
            onClick={() => setSubTab('vouchers')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              subTab === 'vouchers'
                ? 'bg-[#0369A1] text-white'
                : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            <span>Mã Ưu Đãi ({vouchers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('retention')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
              subTab === 'retention'
                ? 'bg-[#0369A1] text-white'
                : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>
              Cần Nhắc ({retention.expiringVipStudents.length + retention.zeroCreditStudents.length})
            </span>
          </button>
        </div>
      </div>

      {subTab === 'vouchers' ? (
        <div className="space-y-4">
          {/* Create Voucher Form */}
          <form
            onSubmit={handleCreateVoucher}
            className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end"
          >
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
                Mã Voucher / Giftcode
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={code}
                  onChange={e => setCode(e.target.value.toUpperCase())}
                  placeholder="VD: MSNHU2026"
                  className="flex-1 px-2.5 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-bold uppercase text-[#0F172A] dark:text-[#FAFAFA]"
                />
                <button
                  type="button"
                  onClick={handleGenerateCode}
                  className="px-2.5 py-2 rounded-md bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                >
                  Tạo mã
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
                Loại ưu đãi
              </label>
              <select
                value={kind}
                onChange={e => setKind(e.target.value)}
                className="w-full px-2.5 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
              >
                {Object.entries(VOUCHER_KIND_META).map(([k, meta]) => (
                  <option key={k} value={k}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
                Giá trị ({VOUCHER_KIND_META[kind]?.unit})
              </label>
              <input
                type="number"
                min={1}
                max={kind === 'vip_discount_pct' ? 90 : 365}
                value={value}
                onChange={e => setValue(e.target.value)}
                className="w-full px-2.5 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
                Giới hạn lượt (0 = ∞)
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={maxUses}
                onChange={e => setMaxUses(e.target.value)}
                className="w-full px-2.5 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA] mb-1">
                Hạn dùng (tùy chọn)
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={e => setExpiryDate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <input
                type="text"
                value={label}
                onChange={e => setLabel(e.target.value)}
                placeholder="Ghi chú ngắn (VD: Quà khai giảng lớp IELTS 6.5+...)"
                className="w-full px-2.5 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA]"
              />
            </div>

            <div className="lg:col-span-2">
              <button
                type="submit"
                disabled={busyKey === 'create'}
                className="w-full py-2 px-3 rounded-md bg-[#0369A1] hover:bg-[#075985] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Tạo Mã Ưu Đãi
              </button>
            </div>
          </form>

          {/* Voucher List */}
          {vouchers.length === 0 ? (
            <div className="py-8 text-center rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-dashed border-[#CBD5E1] dark:border-[#27272A] text-xs text-[#64748B] dark:text-[#A1A1AA]">
              Chưa có mã ưu đãi nào. Tạo mã ở trên để gửi học viên nhập trong Hồ Sơ Cá Nhân.
            </div>
          ) : (
            <div className="space-y-2">
              {vouchers.map(v => {
                const expired = v.expiresAtMs > 0 && nowMs > v.expiresAtMs;
                const meta = VOUCHER_KIND_META[v.kind] || VOUCHER_KIND_META.real_exam_credits;
                return (
                  <div
                    key={v.id}
                    className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-[#0369A1] dark:text-[#38BDF8] border border-sky-200 dark:border-sky-800/60 font-bold text-sm tracking-wide">
                          {v.code}
                        </code>
                        <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                          +{v.value} {meta.unit} · {meta.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            !v.active || expired
                              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {expired ? 'Hết hạn' : v.active ? 'Đang mở' : 'Tạm khóa'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                        {v.label} · Đã dùng: <b>{v.usedCount}</b>/{v.maxUses > 0 ? v.maxUses : '∞'}
                        {v.expiresAtMs > 0 ? ` · HSD: ${new Date(v.expiresAtMs).toLocaleDateString('vi-VN')}` : ' · Không giới hạn ngày'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(v.code)}
                        className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] font-semibold inline-flex items-center gap-1"
                      >
                        {copiedCode === v.code ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedCode === v.code ? 'Đã copy' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        onClick={() => dispatchSyncAction?.('TOGGLE_VOUCHER', { voucherId: v.id })}
                        className="px-2.5 py-1.5 rounded-md bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 font-semibold"
                      >
                        {v.active ? 'Tạm khóa' : 'Mở lại'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Xóa mã ưu đãi ${v.code}?`)) {
                            dispatchSyncAction?.('DELETE_VOUCHER', { voucherId: v.id });
                          }
                        }}
                        className="p-1.5 rounded-md bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60"
                        title="Xóa mã"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Expiring VIP <= 3 days */}
          <div className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5" />
                VIP Sắp Hết Hạn (&le; 3 ngày) · {retention.expiringVipStudents.length} HV
              </h3>
            </div>
            {retention.expiringVipStudents.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] py-4 text-center">
                Không có học viên nào sắp hết hạn VIP trong 3 ngày tới.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {retention.expiringVipStudents.map(stu => (
                  <div
                    key={stu.username}
                    className="p-2.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                        {stu.name} <span className="font-normal text-[#64748B]">(@{stu.username})</span>
                      </p>
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold">
                        {stu.status === 'recently_expired'
                          ? 'Vừa hết hạn VIP'
                          : `Còn ~${stu.remainingHours} giờ (${new Date(stu.vipExpiresAt).toLocaleDateString('vi-VN')})`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `vip:${stu.username}`}
                      onClick={() => handleSendReminder(stu, 'vip')}
                      className="px-2.5 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 text-zinc-950 font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <Bell className="w-3 h-3" /> Nhắc VIP
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 0 Real Exam Credits */}
          <div className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Học Viên Còn 0 Lượt Thực Chiến · {retention.zeroCreditStudents.length} HV
              </h3>
            </div>
            {retention.zeroCreditStudents.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-[#A1A1AA] py-4 text-center">
                Tất cả học viên đều đang còn lượt thi Thực chiến.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {retention.zeroCreditStudents.slice(0, 40).map(stu => (
                  <div
                    key={stu.username}
                    className="p-2.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                        {stu.name} <span className="font-normal text-[#64748B]">(@{stu.username})</span>
                      </p>
                      <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                        Đã nạp tổng: <b>{stu.purchasedCount}</b> đề · {stu.hasActiveVip ? 'Đang có VIP' : 'Chưa VIP'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `credit:${stu.username}`}
                      onClick={() => handleSendReminder(stu, 'credit')}
                      className="px-2.5 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] text-white font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <Bell className="w-3 h-3" /> Nhắc Lượt
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
