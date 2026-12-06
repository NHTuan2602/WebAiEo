// ==========================================
// QTV OPERATIONS HELPERS
// Test Trash (30-Day Soft Delete), Admin Audit Logs, Vouchers/Giftcodes & VIP/Credit Retention Radar
// ==========================================

export const TEST_TRASH_RETENTION_DAYS = 30;
export const TEST_TRASH_RETENTION_MS = TEST_TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const ADMIN_AUDIT_LOG_LIMIT = 500;
export const VIP_EXPIRING_SOON_MS = 3 * 24 * 60 * 60 * 1000; // <= 3 ngày

export const AUDIT_CATEGORY_META = {
  test: { label: 'Đề thi', badgeCls: 'bg-sky-50 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60' },
  user: { label: 'Tài khoản', badgeCls: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60' },
  vip_credit: { label: 'VIP & Lượt thi', badgeCls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60' },
  gacha_price: { label: 'Gacha & Giá', badgeCls: 'bg-fuchsia-50 dark:bg-fuchsia-950/40 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-200 dark:border-fuchsia-800/60' },
  voucher: { label: 'Mã ưu đãi', badgeCls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60' }
};

export const VOUCHER_KIND_META = {
  real_exam_credits: { label: 'Tặng lượt Thực Chiến', unit: 'lượt' },
  vip_days: { label: 'Tặng ngày IELTS VIP', unit: 'ngày' },
  vip_discount_pct: { label: 'Giảm giá gói VIP (%)', unit: '%' }
};

export function normalizeVoucherCode(raw = '') {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
}

export function normalizeVoucherRecord(raw = {}, nowMs = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const code = normalizeVoucherCode(raw.code);
  if (!code) return null;

  const kind = Object.prototype.hasOwnProperty.call(VOUCHER_KIND_META, raw.kind)
    ? raw.kind
    : 'real_exam_credits';
  const rawVal = Math.floor(Number(raw.value) || 0);
  const value =
    kind === 'vip_discount_pct'
      ? Math.max(5, Math.min(90, rawVal || 10))
      : Math.max(1, Math.min(365, rawVal || 1));
  const maxUses = Math.max(0, Math.min(100_000, Math.floor(Number(raw.maxUses) || 0)));
  const usedBy = Array.isArray(raw.usedBy)
    ? raw.usedBy
        .filter(u => u && typeof u === 'object' && u.username)
        .map(u => ({
          username: String(u.username),
          name: String(u.name || u.username),
          usedAtMs: Number(u.usedAtMs) || nowMs
        }))
        .slice(0, 500)
    : [];
  const usedCount = Math.max(usedBy.length, Math.floor(Number(raw.usedCount) || 0));
  const expiresAtMs = Number(raw.expiresAtMs) > 0 ? Math.floor(Number(raw.expiresAtMs)) : 0;

  return {
    id: String(raw.id || `vch_${code}_${nowMs}`),
    code,
    label: String(raw.label || '').trim().slice(0, 120) || `${VOUCHER_KIND_META[kind].label} (${value}${VOUCHER_KIND_META[kind].unit})`,
    kind,
    value,
    maxUses,
    usedCount,
    usedBy,
    expiresAtMs,
    active: raw.active !== false,
    createdAtMs: Number(raw.createdAtMs) > 0 ? Math.floor(Number(raw.createdAtMs)) : nowMs,
    createdBy: String(raw.createdBy || 'admin').slice(0, 60)
  };
}

export function validateVoucherForUser(voucher, username = '', nowMs = Date.now()) {
  if (!voucher) return { ok: false, error: 'Mã ưu đãi không tồn tại.' };
  if (!voucher.active) return { ok: false, error: 'Mã ưu đãi này đang tạm khóa.' };
  if (voucher.expiresAtMs > 0 && nowMs > voucher.expiresAtMs) {
    return { ok: false, error: 'Mã ưu đãi đã hết hạn sử dụng.' };
  }
  if (voucher.maxUses > 0 && voucher.usedCount >= voucher.maxUses) {
    return { ok: false, error: 'Mã ưu đãi đã hết lượt sử dụng.' };
  }
  const uLower = String(username || '').trim().toLowerCase();
  if (uLower && (voucher.usedBy || []).some(u => String(u.username || '').toLowerCase() === uLower)) {
    return { ok: false, error: 'Bạn đã sử dụng mã ưu đãi này trước đó.' };
  }
  return { ok: true, error: '' };
}

export function pruneExpiredDeletedTests(deletedTests = [], nowMs = Date.now()) {
  if (!Array.isArray(deletedTests)) return [];
  return deletedTests.filter(entry => {
    if (!entry || typeof entry !== 'object' || !entry.test?.id) return false;
    const expiresAtMs = Number(entry.expiresAtMs) || (Number(entry.deletedAtMs) || nowMs) + TEST_TRASH_RETENTION_MS;
    return expiresAtMs > nowMs;
  });
}

export function getTrashRemainingDays(entry, nowMs = Date.now()) {
  const expiresAtMs =
    Number(entry?.expiresAtMs) || (Number(entry?.deletedAtMs) || nowMs) + TEST_TRASH_RETENTION_MS;
  return Math.max(0, Math.ceil((expiresAtMs - nowMs) / (24 * 60 * 60 * 1000)));
}

/**
 * Compute student retention lists for QTV:
 * - expiringVipStudents: active VIP expiring within <= 3 days (or expired in last 7 days)
 * - zeroCreditStudents: official students with 0 real exam credits
 */
export function computeVipAndCreditRetentionLists(usersDb = {}, nowMs = Date.now()) {
  const users = Object.values(usersDb || {}).filter(
    u =>
      u &&
      typeof u === 'object' &&
      u.username &&
      u.role !== 'teacher' &&
      !u.isSuperAdmin &&
      !u.isSystemAdmin &&
      !u.isGuest &&
      !u.hiddenFromTeacher
  );

  const expiringVipStudents = [];
  const zeroCreditStudents = [];

  for (const u of users) {
    const vipExp = Number(u.aieoVipExpiresAt) || 0;
    if (vipExp > 0) {
      const remainingMs = vipExp - nowMs;
      if (remainingMs > 0 && remainingMs <= VIP_EXPIRING_SOON_MS) {
        expiringVipStudents.push({
          username: u.username,
          name: u.name || u.username,
          vipExpiresAt: vipExp,
          remainingHours: Math.max(1, Math.ceil(remainingMs / (60 * 60 * 1000))),
          status: 'expiring_soon'
        });
      } else if (remainingMs <= 0 && remainingMs >= -7 * 24 * 60 * 60 * 1000) {
        expiringVipStudents.push({
          username: u.username,
          name: u.name || u.username,
          vipExpiresAt: vipExp,
          remainingHours: 0,
          status: 'recently_expired'
        });
      }
    }

    const credits = Math.max(0, Math.floor(Number(u.realExamCredits) || 0));
    if (credits === 0) {
      zeroCreditStudents.push({
        username: u.username,
        name: u.name || u.username,
        purchasedCount: Math.max(0, Math.floor(Number(u.purchasedExamCount) || 0)),
        hasActiveVip: vipExp > nowMs
      });
    }
  }

  expiringVipStudents.sort((a, b) => a.vipExpiresAt - b.vipExpiresAt);
  zeroCreditStudents.sort((a, b) => b.purchasedCount - a.purchasedCount || a.name.localeCompare(b.name));

  return {
    expiringVipStudents,
    zeroCreditStudents
  };
}
