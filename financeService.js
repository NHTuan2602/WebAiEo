/**
 * Financial ledger (Thu - Chi), styled Excel (.xlsx) generator via exceljs,
 * and automatic daily Google Drive push (via Google Apps Script Web App webhook).
 *
 * Env vars:
 * - GDRIVE_SYNC_WEBHOOK_URL: Apps Script Web App /exec URL
 * - GDRIVE_SYNC_SECRET: Shared secret matching SECRET in Apps Script
 */
import ExcelJS from 'exceljs';
import { computeMsUntilNextVietnamTime, formatVietnamReadableTime } from './backupService.js';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
export const DEFAULT_USD_TO_VND_RATE = 25_500;
export const DEFAULT_DRIVE_FOLDER_URL = 'https://drive.google.com/drive/u/0/folders/1y8VWZq0xjGPvT1881R76JkggAHiv08kT';

/**
 * Neutralizes Excel/CSV formula injection (CWE-1236) in user-controlled text cells.
 * Any string starting with =, +, -, @, \t, or \r (even after leading spaces) is prefixed with "'".
 */
export function sanitizeExcelCellString(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (!str) return '';
  if (/^[=+\-@\t\r]/.test(str) || /^[ \u00a0]+[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function formatExcelUsernameCell(username) {
  const raw = String(username || '').trim();
  if (!raw) return 'Thu thủ công';
  // Preserve harmless "@username" display for normal alphanumeric usernames while blocking formula payloads like "@SUM(1,2)"
  if (/^[a-z0-9_.-]{1,64}$/i.test(raw)) {
    return `@${raw}`;
  }
  return sanitizeExcelCellString(`@${raw}`);
}

export const DEFAULT_FINANCE_EXPENSES = [
  {
    id: 'exp_default_gemini_pro',
    name: 'Gemini Pro',
    amount: 132_000,
    currency: 'VND',
    frequency: 'recurring_monthly',
    category: 'AI & Phần mềm',
    dateKey: '2026-01-01',
    active: true,
    note: 'Gói Gemini Pro cố định hàng tháng'
  },
  {
    id: 'exp_default_api_key',
    name: 'Key API (Gemini / OpenRouter)',
    amount: 6,
    currency: 'USD',
    frequency: 'recurring_monthly',
    category: 'AI API',
    dateKey: '2026-01-01',
    active: true,
    note: 'Chi phí API chấm bài & tạo đề hàng tháng ($6/tháng)'
  },
  {
    id: 'exp_default_railway',
    name: 'Railway Hosting',
    amount: 5,
    currency: 'USD',
    frequency: 'recurring_monthly',
    category: 'Server & Hạ tầng',
    dateKey: '2026-01-01',
    active: true,
    note: 'Gói Railway Hobby hàng tháng ($5/tháng)'
  }
];

let lastDriveSyncResult = null;
let driveSyncInProgress = null;

export function getVietnamMonthKey(ms = Date.now()) {
  const d = new Date(ms + VN_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export function getVietnamDateKeyFinance(ms = Date.now()) {
  const d = new Date(ms + VN_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function readDriveEnv(overrides = {}) {
  const webhookUrl = String(
    overrides.webhookUrl !== undefined ? overrides.webhookUrl : (process.env.GDRIVE_SYNC_WEBHOOK_URL || '')
  ).trim();
  const secret = String(
    overrides.secret !== undefined ? overrides.secret : (process.env.GDRIVE_SYNC_SECRET || '')
  ).trim();
  return { webhookUrl, secret };
}

export function isDriveSyncConfigured(overrides = {}) {
  const cfg = readDriveEnv(overrides);
  return Boolean(cfg.webhookUrl && cfg.secret);
}

export function getDriveSyncStatus(overrides = {}) {
  const cfg = readDriveEnv(overrides);
  return {
    configured: Boolean(cfg.webhookUrl && cfg.secret),
    folderUrl: DEFAULT_DRIVE_FOLDER_URL,
    scheduleLabel: '23:55 hàng ngày (giờ VN UTC+7)',
    lastDriveSyncResult
  };
}

export function normalizeFinanceExpense(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim().slice(0, 120);
  if (!name) return null;
  const currency = String(raw.currency || 'VND').toUpperCase() === 'USD' ? 'USD' : 'VND';
  const amount = Math.max(0, Number(raw.amount) || 0);
  const frequency = raw.frequency === 'one_time' ? 'one_time' : 'recurring_monthly';
  const entryKind = raw.entryKind === 'income' ? 'income' : 'expense';
  const rawDate = String(raw.dateKey || '').trim();
  const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getVietnamDateKeyFinance();
  return {
    id: String(raw.id || `fin_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).slice(0, 80),
    entryKind,
    name,
    amount: currency === 'USD' ? Number(amount.toFixed(2)) : Math.round(amount),
    currency,
    frequency,
    category: String(raw.category || (entryKind === 'income' ? 'Thu ngoài hệ thống' : 'Vận hành')).trim().slice(0, 60),
    dateKey,
    active: raw.active !== false,
    note: String(raw.note || '').trim().slice(0, 240),
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now()
  };
}

export function ensureFinanceStateOnStore(store) {
  if (!store || typeof store !== 'object') return false;
  let changed = false;
  if (!store.financeConfig || typeof store.financeConfig !== 'object') {
    store.financeConfig = {
      usdToVndRate: DEFAULT_USD_TO_VND_RATE,
      autoSyncEnabled: true,
      seededDefaults: false
    };
    changed = true;
  }
  const rate = Number(store.financeConfig.usdToVndRate);
  if (!Number.isFinite(rate) || rate < 1000 || rate > 200_000) {
    store.financeConfig.usdToVndRate = DEFAULT_USD_TO_VND_RATE;
    changed = true;
  }
  if (!Array.isArray(store.financeExpenses)) {
    store.financeExpenses = [];
    changed = true;
  }
  if (!store.financeConfig.seededDefaults) {
    const existingIds = new Set(store.financeExpenses.map(e => e?.id).filter(Boolean));
    for (const def of DEFAULT_FINANCE_EXPENSES) {
      if (!existingIds.has(def.id)) {
        store.financeExpenses.push(normalizeFinanceExpense(def));
      }
    }
    store.financeConfig.seededDefaults = true;
    changed = true;
  }
  return changed;
}

export function convertToVnd(amount, currency, usdToVndRate = DEFAULT_USD_TO_VND_RATE) {
  const num = Number(amount) || 0;
  if (String(currency || 'VND').toUpperCase() === 'USD') {
    return Math.round(num * (Number(usdToVndRate) || DEFAULT_USD_TO_VND_RATE));
  }
  return Math.round(num);
}

function gatewayLabelVi(gateway) {
  switch (String(gateway || '')) {
    case 'payos':
      return 'PayOS';
    case 'sepay':
      return 'SePay';
    case 'bank_bridge_mb':
      return 'Tự động (MB Bank)';
    case 'bank_bridge_vcb':
      return 'Tự động (Vietcombank)';
    case 'bank_bridge_stb':
      return 'Tự động (Sacombank)';
    case 'bank_bridge':
      return 'Tự động (Trực tiếp)';
    case 'manual_donate':
      return 'Ủng hộ tùy tâm';
    case 'manual_request':
      return 'Chuyển khoản tay';
    case 'credit_wallet':
      return 'Ví lượt combo';
    case 'manual_income':
      return 'Thu thủ công';
    default:
      return 'Hệ thống';
  }
}

/**
 * Build comprehensive Thu (Revenue) & Chi (Expense) summary for a specific Vietnam month (`YYYY-MM`) or `'all'`.
 */
export function buildFinanceSummary(store, { monthKey = '' } = {}) {
  ensureFinanceStateOnStore(store);
  const currentMonth = getVietnamMonthKey(Date.now());
  const cleanMonth =
    monthKey === 'all'
      ? 'all'
      : /^\d{4}-\d{2}$/.test(String(monthKey || '').trim())
      ? String(monthKey).trim()
      : currentMonth;

  const usdToVndRate = Number(store.financeConfig?.usdToVndRate) || DEFAULT_USD_TO_VND_RATE;
  const allExpensesRaw = (Array.isArray(store.financeExpenses) ? store.financeExpenses : [])
    .map(normalizeFinanceExpense)
    .filter(Boolean);

  // 1. Collect all paid revenue rows from store.paymentTransactions + any manual income entries
  const allRevenueRows = [];
  const rawTxs = Array.isArray(store.paymentTransactions) ? store.paymentTransactions : [];
  for (const tx of rawTxs) {
    if (!tx || tx.status !== 'paid') continue;
    if (tx.gateway === 'credit_wallet') continue; // avoid double-counting combo credit redemptions
    const amountVnd = Math.max(0, Math.round(Number(tx.amount) || 0));
    if (amountVnd <= 0) continue;
    const ts = Number(tx.paidAt) || Number(tx.createdAt) || Date.now();
    const txMonth = getVietnamMonthKey(ts);
    const txDate = getVietnamDateKeyFinance(ts);
    allRevenueRows.push({
      id: tx.id || `tx_${ts}`,
      orderCode: tx.orderCode || tx.txId || '',
      username: tx.username || '',
      userName: tx.userName || tx.username || '',
      itemType: tx.itemType || 'payment',
      itemLabel: tx.itemLabel || tx.itemType || 'Thanh toán',
      gateway: gatewayLabelVi(tx.gateway),
      confirmedBy:
        tx.confirmedBy ||
        (tx.gateway === 'sepay' || tx.gateway === 'payos' || String(tx.gateway || '').startsWith('bank_bridge')
          ? 'Tự động'
          : ''),
      amountVnd,
      monthKey: txMonth,
      dateKey: txDate,
      timestamp: ts,
      timeLabel: formatVietnamReadableTime(ts),
      note: tx.note || '',
      source: 'system_payment'
    });
  }

  for (const entry of allExpensesRaw) {
    if (entry.entryKind !== 'income' || !entry.active) continue;
    const mKey = entry.dateKey.slice(0, 7);
    allRevenueRows.push({
      id: entry.id,
      orderCode: 'MANUAL',
      username: '',
      userName: entry.category || 'Thu ngoài hệ thống',
      itemType: 'manual_income',
      itemLabel: entry.name,
      gateway: 'Thu thủ công',
      confirmedBy: 'Admin',
      amountVnd: convertToVnd(entry.amount, entry.currency, usdToVndRate),
      monthKey: mKey,
      dateKey: entry.dateKey,
      timestamp: entry.createdAt || Date.now(),
      timeLabel: `${entry.dateKey} (VN)`,
      note: entry.note || '',
      source: 'manual_income'
    });
  }

  allRevenueRows.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

  // Discover available months across revenue, one-time expenses, and current month
  const availableMonthsSet = new Set([currentMonth]);
  allRevenueRows.forEach(r => availableMonthsSet.add(r.monthKey));
  allExpensesRaw.forEach(e => {
    if (e.frequency === 'one_time' && e.dateKey) {
      availableMonthsSet.add(e.dateKey.slice(0, 7));
    }
  });
  const availableMonths = Array.from(availableMonthsSet).sort((a, b) => b.localeCompare(a));

  // 2. Filter revenue rows for target scope
  const revenueRows =
    cleanMonth === 'all' ? allRevenueRows : allRevenueRows.filter(r => r.monthKey === cleanMonth);

  // 2b. Transparent per-account deposit/payment breakdown for the selected period
  const byAccountMap = new Map();
  for (const r of revenueRows) {
    const accKey = r.username ? `u:${r.username.toLowerCase()}` : `m:${String(r.userName || 'manual').toLowerCase()}`;
    let entry = byAccountMap.get(accKey);
    if (!entry) {
      entry = {
        accountKey: accKey,
        username: r.username || '',
        userName: r.userName || r.username || 'Thu ngoài hệ thống',
        txCount: 0,
        totalAmountVnd: 0,
        gatewaysSet: new Set(),
        itemCounts: new Map(),
        lastPaidAt: 0,
        lastPaidAtVn: ''
      };
      byAccountMap.set(accKey, entry);
    }
    entry.txCount += 1;
    entry.totalAmountVnd += r.amountVnd;
    if (r.gateway) entry.gatewaysSet.add(r.gateway);
    const label = r.itemLabel || 'Thanh toán';
    entry.itemCounts.set(label, (entry.itemCounts.get(label) || 0) + 1);
    if ((r.timestamp || 0) >= entry.lastPaidAt) {
      entry.lastPaidAt = r.timestamp || 0;
      entry.lastPaidAtVn = r.timeLabel || '';
    }
  }
  const revenueByAccount = Array.from(byAccountMap.values())
    .map(e => ({
      accountKey: e.accountKey,
      username: e.username,
      userName: e.userName,
      txCount: e.txCount,
      totalAmountVnd: e.totalAmountVnd,
      gateways: Array.from(e.gatewaysSet).join(', '),
      itemsSummary: Array.from(e.itemCounts.entries())
        .map(([lbl, cnt]) => (cnt > 1 ? `${cnt}× ${lbl}` : lbl))
        .join(' · '),
      lastPaidAt: e.lastPaidAt,
      lastPaidAtVn: e.lastPaidAtVn
    }))
    .sort((a, b) => (b.totalAmountVnd !== a.totalAmountVnd ? b.totalAmountVnd - a.totalAmountVnd : b.lastPaidAt - a.lastPaidAt));

  // 3. Build expense rows for target scope
  const monthsForRecurring = cleanMonth === 'all' ? availableMonths : [cleanMonth];
  const expenseRows = [];
  for (const exp of allExpensesRaw) {
    if (exp.entryKind === 'income' || !exp.active) continue;
    const amountVnd = convertToVnd(exp.amount, exp.currency, usdToVndRate);
    if (exp.frequency === 'recurring_monthly') {
      for (const mKey of monthsForRecurring) {
        expenseRows.push({
          id: `${exp.id}_${mKey}`,
          expenseId: exp.id,
          name: exp.name,
          category: exp.category || 'Vận hành',
          frequency: 'recurring_monthly',
          frequencyLabel: 'Cố định hàng tháng',
          monthKey: mKey,
          dateLabel: `Tháng ${mKey}`,
          originalAmount: exp.amount,
          currency: exp.currency,
          usdToVndRate: exp.currency === 'USD' ? usdToVndRate : 1,
          amountVnd,
          note: exp.note || ''
        });
      }
    } else {
      const mKey = exp.dateKey.slice(0, 7);
      if (cleanMonth === 'all' || mKey === cleanMonth) {
        expenseRows.push({
          id: exp.id,
          expenseId: exp.id,
          name: exp.name,
          category: exp.category || 'Phát sinh',
          frequency: 'one_time',
          frequencyLabel: 'Chi phát sinh',
          monthKey: mKey,
          dateLabel: exp.dateKey,
          originalAmount: exp.amount,
          currency: exp.currency,
          usdToVndRate: exp.currency === 'USD' ? usdToVndRate : 1,
          amountVnd,
          note: exp.note || ''
        });
      }
    }
  }

  // Monthly breakdown across all available months (always computed for Overview chart/table)
  const byMonthMap = new Map();
  for (const mKey of availableMonths) {
    byMonthMap.set(mKey, { monthKey: mKey, revenueVnd: 0, expenseVnd: 0, netVnd: 0, txCount: 0 });
  }
  for (const r of allRevenueRows) {
    const bucket = byMonthMap.get(r.monthKey);
    if (bucket) {
      bucket.revenueVnd += r.amountVnd;
      bucket.txCount += 1;
    }
  }
  for (const exp of allExpensesRaw) {
    if (exp.entryKind === 'income' || !exp.active) continue;
    const amountVnd = convertToVnd(exp.amount, exp.currency, usdToVndRate);
    if (exp.frequency === 'recurring_monthly') {
      for (const mKey of availableMonths) {
        const bucket = byMonthMap.get(mKey);
        if (bucket) bucket.expenseVnd += amountVnd;
      }
    } else {
      const mKey = exp.dateKey.slice(0, 7);
      const bucket = byMonthMap.get(mKey);
      if (bucket) bucket.expenseVnd += amountVnd;
    }
  }
  const byMonth = Array.from(byMonthMap.values())
    .map(b => ({ ...b, netVnd: b.revenueVnd - b.expenseVnd }))
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey));

  const totalRevenueVnd = revenueRows.reduce((sum, r) => sum + r.amountVnd, 0);
  const totalExpenseVnd = expenseRows.reduce((sum, e) => sum + e.amountVnd, 0);
  const netProfitVnd = totalRevenueVnd - totalExpenseVnd;

  return {
    monthKey: cleanMonth,
    currentMonth,
    availableMonths,
    usdToVndRate,
    autoSyncEnabled: store.financeConfig?.autoSyncEnabled !== false,
    totals: {
      totalRevenueVnd,
      totalExpenseVnd,
      netProfitVnd,
      revenueCount: revenueRows.length,
      expenseCount: expenseRows.length
    },
    revenueRows,
    revenueByAccount,
    expenseRows,
    expensesCatalog: allExpensesRaw,
    byMonth,
    generatedAtVn: formatVietnamReadableTime(Date.now())
  };
}

/**
 * Generate a formatted multi-sheet Excel (.xlsx) buffer for Thu - Chi reporting.
 */
export async function generateFinanceExcelBuffer(store, { monthKey = '' } = {}) {
  const summary = buildFinanceSummary(store, { monthKey });
  const wb = new ExcelJS.Workbook();
  wb.creator = 'IELTS Nha Trang — Ms. Như';
  wb.created = new Date();

  const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
  const headerFont = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  const vndFmt = '#,##0 "₫"';
  const usdFmt = '$#,##0.00';

  const styleHeaderRow = (row) => {
    row.height = 24;
    row.eachCell(cell => {
      cell.fill = headerFill;
      cell.font = headerFont;
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
      };
    });
  };

  // =========================================================================
  // SHEET 1: TỔNG QUAN THU - CHI
  // =========================================================================
  const wsOverview = wb.addWorksheet('Tổng Quan', { views: [{ state: 'frozen', ySplit: 4 }] });
  wsOverview.columns = [
    { width: 32 },
    { width: 22 },
    { width: 22 },
    { width: 22 },
    { width: 16 }
  ];

  wsOverview.mergeCells('A1:E1');
  const titleCell = wsOverview.getCell('A1');
  titleCell.value = `BÁO CÁO THU - CHI HỆ THỐNG IELTS NHA TRANG (${summary.monthKey === 'all' ? 'TOÀN THỜI GIAN' : `THÁNG ${summary.monthKey}`})`;
  titleCell.font = { bold: true, size: 14, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  wsOverview.getRow(1).height = 28;

  wsOverview.getCell('A2').value = 'Thời điểm xuất báo cáo (VN):';
  wsOverview.getCell('B2').value = summary.generatedAtVn;
  wsOverview.getCell('C2').value = 'Tỉ giá quy đổi USD -> VND:';
  wsOverview.getCell('D2').value = summary.usdToVndRate;
  wsOverview.getCell('D2').numFmt = vndFmt;
  wsOverview.getCell('D2').font = { bold: true };

  const revLastRow = Math.max(2, summary.revenueRows.length + 1);
  const expLastRow = Math.max(2, summary.expenseRows.length + 1);

  wsOverview.addRow([]);
  const kpiHeader = wsOverview.addRow(['Chỉ tiêu kỳ báo cáo', 'Số tiền (VNĐ)', 'Số khoản', 'Ghi chú', '']);
  styleHeaderRow(kpiHeader);

  const rowTotalRev = wsOverview.addRow([
    'Tổng Thu (Doanh thu)',
    summary.revenueRows.length > 0
      ? { formula: `SUM('Chi Tiết Thu'!G2:G${revLastRow})`, result: summary.totals.totalRevenueVnd }
      : 0,
    summary.totals.revenueCount,
    'Tự động từ giao dịch đã thanh toán + thu thủ công'
  ]);
  rowTotalRev.getCell(2).numFmt = vndFmt;
  rowTotalRev.getCell(2).font = { bold: true, color: { argb: 'FF047857' } };

  const rowTotalExp = wsOverview.addRow([
    'Tổng Chi (Vận hành & Phát sinh)',
    summary.expenseRows.length > 0
      ? { formula: `SUM('Chi Tiết Chi'!G2:G${expLastRow})`, result: summary.totals.totalExpenseVnd }
      : 0,
    summary.totals.expenseCount,
    'Bao gồm các khoản cố định tháng (Gemini Pro, API, Railway...) & phát sinh'
  ]);
  rowTotalExp.getCell(2).numFmt = vndFmt;
  rowTotalExp.getCell(2).font = { bold: true, color: { argb: 'FFB91C1C' } };

  const rowNet = wsOverview.addRow([
    'Lãi / Lỗ Ròng (Thu - Chi)',
    { formula: 'B5-B6', result: summary.totals.netProfitVnd },
    '',
    summary.totals.netProfitVnd >= 0 ? 'Có lãi' : 'Đang âm (chi > thu)'
  ]);
  rowNet.getCell(1).font = { bold: true, size: 12 };
  rowNet.getCell(2).numFmt = vndFmt;
  rowNet.getCell(2).font = {
    bold: true,
    size: 12,
    color: { argb: summary.totals.netProfitVnd >= 0 ? 'FF047857' : 'FFB91C1C' }
  };
  rowNet.eachCell(c => {
    c.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: summary.totals.netProfitVnd >= 0 ? 'FFECFDF5' : 'FFFEF2F2' }
    };
  });

  wsOverview.addRow([]);
  const monthlyTitle = wsOverview.addRow(['TỔNG HỢP THEO TỪNG THÁNG']);
  monthlyTitle.getCell(1).font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };
  const monthlyHeader = wsOverview.addRow(['Tháng', 'Tổng Thu (VNĐ)', 'Tổng Chi (VNĐ)', 'Lãi / Lỗ (VNĐ)', 'Số GD Thu']);
  styleHeaderRow(monthlyHeader);

  for (const m of summary.byMonth) {
    const r = wsOverview.addRow([m.monthKey, m.revenueVnd, m.expenseVnd, m.netVnd, m.txCount]);
    r.getCell(2).numFmt = vndFmt;
    r.getCell(3).numFmt = vndFmt;
    r.getCell(4).numFmt = vndFmt;
    r.getCell(4).font = { bold: true, color: { argb: m.netVnd >= 0 ? 'FF047857' : 'FFB91C1C' } };
  }

  // =========================================================================
  // SHEET 2: CHI TIẾT THU (rõ từng tài khoản @username, họ tên, kênh & người duyệt)
  // =========================================================================
  const wsRev = wb.addWorksheet('Chi Tiết Thu', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsRev.columns = [
    { header: 'STT', key: 'stt', width: 7 },
    { header: 'Thời gian (VN)', key: 'timeLabel', width: 24 },
    { header: 'Mã đơn / GD', key: 'orderCode', width: 18 },
    { header: 'Tài khoản nạp', key: 'username', width: 20 },
    { header: 'Họ tên học viên', key: 'userName', width: 24 },
    { header: 'Nội dung / Gói', key: 'itemLabel', width: 32 },
    { header: 'Số tiền (VNĐ)', key: 'amountVnd', width: 18 },
    { header: 'Kênh thanh toán', key: 'gateway', width: 18 },
    { header: 'Xác nhận', key: 'confirmedBy', width: 16 },
    { header: 'Ghi chú', key: 'note', width: 26 }
  ];
  styleHeaderRow(wsRev.getRow(1));

  summary.revenueRows.forEach((r, idx) => {
    const row = wsRev.addRow({
      stt: idx + 1,
      timeLabel: sanitizeExcelCellString(r.timeLabel),
      orderCode: sanitizeExcelCellString(r.orderCode || r.id),
      username: formatExcelUsernameCell(r.username),
      userName: sanitizeExcelCellString(r.userName),
      itemLabel: sanitizeExcelCellString(r.itemLabel),
      amountVnd: r.amountVnd,
      gateway: sanitizeExcelCellString(r.gateway),
      confirmedBy: sanitizeExcelCellString(r.confirmedBy || '—'),
      note: sanitizeExcelCellString(r.note)
    });
    row.getCell(7).numFmt = vndFmt;
    row.getCell(7).font = { color: { argb: 'FF047857' }, bold: true };
  });

  if (summary.revenueRows.length > 0) {
    const totalRow = wsRev.addRow({
      itemLabel: 'TỔNG CỘNG THU',
      amountVnd: { formula: `SUM(G2:G${summary.revenueRows.length + 1})`, result: summary.totals.totalRevenueVnd }
    });
    totalRow.font = { bold: true };
    totalRow.getCell(7).numFmt = vndFmt;
  }

  // =========================================================================
  // SHEET 3: TỔNG HỢP THEO TÀI KHOẢN NẠP (Minh bạch theo từng user)
  // =========================================================================
  const wsAcc = wb.addWorksheet('Theo Tài Khoản Nạp', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsAcc.columns = [
    { header: 'STT', key: 'stt', width: 7 },
    { header: 'Tài khoản nạp', key: 'username', width: 22 },
    { header: 'Họ tên', key: 'userName', width: 24 },
    { header: 'Số lần nạp', key: 'txCount', width: 12 },
    { header: 'Tổng đã nạp (VNĐ)', key: 'totalAmountVnd', width: 20 },
    { header: 'Kênh thanh toán', key: 'gateways', width: 20 },
    { header: 'Các gói / nội dung đã nạp', key: 'itemsSummary', width: 38 },
    { header: 'Lần nạp gần nhất (VN)', key: 'lastPaidAtVn', width: 24 }
  ];
  styleHeaderRow(wsAcc.getRow(1));

  summary.revenueByAccount.forEach((acc, idx) => {
    const row = wsAcc.addRow({
      stt: idx + 1,
      username: formatExcelUsernameCell(acc.username),
      userName: sanitizeExcelCellString(acc.userName),
      txCount: acc.txCount,
      totalAmountVnd: acc.totalAmountVnd,
      gateways: sanitizeExcelCellString(acc.gateways),
      itemsSummary: sanitizeExcelCellString(acc.itemsSummary),
      lastPaidAtVn: sanitizeExcelCellString(acc.lastPaidAtVn)
    });
    row.getCell(5).numFmt = vndFmt;
    row.getCell(5).font = { color: { argb: 'FF047857' }, bold: true };
  });

  if (summary.revenueByAccount.length > 0) {
    const totalAccRow = wsAcc.addRow({
      userName: 'TỔNG CỘNG',
      txCount: { formula: `SUM(D2:D${summary.revenueByAccount.length + 1})`, result: summary.totals.revenueCount },
      totalAmountVnd: { formula: `SUM(E2:E${summary.revenueByAccount.length + 1})`, result: summary.totals.totalRevenueVnd }
    });
    totalAccRow.font = { bold: true };
    totalAccRow.getCell(5).numFmt = vndFmt;
  }

  // =========================================================================
  // SHEET 3: CHI TIẾT CHI
  // =========================================================================
  const wsExp = wb.addWorksheet('Chi Tiết Chi', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsExp.columns = [
    { header: 'STT', key: 'stt', width: 7 },
    { header: 'Ngày / Kỳ', key: 'dateLabel', width: 16 },
    { header: 'Tên khoản chi', key: 'name', width: 28 },
    { header: 'Phân loại', key: 'frequencyLabel', width: 20 },
    { header: 'Số tiền gốc', key: 'originalAmount', width: 15 },
    { header: 'Đơn vị', key: 'currency', width: 10 },
    { header: 'Thành tiền (VNĐ)', key: 'amountVnd', width: 18 },
    { header: 'Ghi chú', key: 'note', width: 32 }
  ];
  styleHeaderRow(wsExp.getRow(1));

  summary.expenseRows.forEach((e, idx) => {
    const row = wsExp.addRow({
      stt: idx + 1,
      dateLabel: sanitizeExcelCellString(e.dateLabel),
      name: sanitizeExcelCellString(e.name),
      frequencyLabel: sanitizeExcelCellString(e.frequencyLabel),
      originalAmount: e.originalAmount,
      currency: sanitizeExcelCellString(e.currency),
      amountVnd: e.amountVnd,
      note: sanitizeExcelCellString(e.note)
    });
    row.getCell(5).numFmt = e.currency === 'USD' ? usdFmt : vndFmt;
    row.getCell(7).numFmt = vndFmt;
    row.getCell(7).font = { color: { argb: 'FFB91C1C' }, bold: true };
  });

  if (summary.expenseRows.length > 0) {
    const totalRow = wsExp.addRow({
      frequencyLabel: 'TỔNG CỘNG CHI',
      amountVnd: { formula: `SUM(G2:G${summary.expenseRows.length + 1})`, result: summary.totals.totalExpenseVnd }
    });
    totalRow.font = { bold: true };
    totalRow.getCell(7).numFmt = vndFmt;
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const fileName =
    summary.monthKey === 'all'
      ? `ThuChi-IELTS-TatCa-${getVietnamDateKeyFinance()}.xlsx`
      : `ThuChi-IELTS-${summary.monthKey}.xlsx`;

  return { buffer, fileName, summary };
}

/**
 * Generate the Excel report and upload it to Google Drive via the configured Apps Script Web App.
 */
export async function pushFinanceExcelToDrive(
  store,
  { monthKey = '', webhookUrl, secret, reason = 'manual', fetchImpl = (...args) => fetch(...args) } = {}
) {
  const cfg = readDriveEnv({ webhookUrl, secret });
  if (!cfg.webhookUrl || !cfg.secret) {
    const res = {
      ok: false,
      skipped: true,
      error: 'Chưa cấu hình GDRIVE_SYNC_WEBHOOK_URL hoặc GDRIVE_SYNC_SECRET trên máy chủ.',
      syncedAt: new Date().toISOString()
    };
    lastDriveSyncResult = res;
    return res;
  }

  if (driveSyncInProgress) {
    return driveSyncInProgress;
  }

  driveSyncInProgress = (async () => {
    const startedAt = Date.now();
    try {
      const { buffer, fileName, summary } = await generateFinanceExcelBuffer(store, { monthKey });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30_000);
      timeout.unref?.();

      let resp;
      try {
        resp = await fetchImpl(cfg.webhookUrl, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            secret: cfg.secret,
            fileName,
            fileBase64: buffer.toString('base64')
          }),
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeout);
      }

      const rawText = await resp.text().catch(() => '');
      let parsed = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {}

      if (!resp.ok || !parsed?.ok) {
        const errMsg = parsed?.error || `Apps Script trả về HTTP ${resp.status}`;
        throw new Error(errMsg);
      }

      const finishedAt = Date.now();
      const result = {
        ok: true,
        reason,
        monthKey: summary.monthKey,
        fileName: parsed.fileName || fileName,
        fileId: parsed.fileId || '',
        url: parsed.url || DEFAULT_DRIVE_FOLDER_URL,
        sizeBytes: buffer.length,
        totals: summary.totals,
        durationMs: finishedAt - startedAt,
        syncedAt: new Date(finishedAt).toISOString(),
        syncedAtVn: formatVietnamReadableTime(finishedAt)
      };
      lastDriveSyncResult = result;
      console.log(
        `[Finance Drive Sync] Uploaded ${result.fileName} (${(buffer.length / 1024).toFixed(1)} KB) -> ${result.url}`
      );
      return result;
    } catch (err) {
      const errMsg = err?.name === 'AbortError' ? 'Google Drive webhook timeout (30s)' : (err?.message || String(err));
      const result = {
        ok: false,
        reason,
        error: errMsg,
        syncedAt: new Date().toISOString(),
        syncedAtVn: formatVietnamReadableTime(Date.now())
      };
      lastDriveSyncResult = result;
      console.error('[Finance Drive Sync] Failed:', errMsg);
      return result;
    } finally {
      driveSyncInProgress = null;
    }
  })();

  return driveSyncInProgress;
}

/**
 * Schedule automatic daily Excel upload to Google Drive at 23:55 Vietnam time (UTC+7).
 */
export function scheduleDailyFinanceDriveSync({
  store,
  targetHourVn = 23,
  targetMinuteVn = 55,
  onSuccess = null,
  onError = null
} = {}) {
  let timer = null;
  let stopped = false;
  let nextRunAt = null;
  let nextRunVn = null;

  const armNext = () => {
    if (stopped) return;
    const next = computeMsUntilNextVietnamTime(targetHourVn, targetMinuteVn, Date.now());
    nextRunAt = next.nextRunAt;
    nextRunVn = next.nextRunVn;
    timer = setTimeout(async () => {
      if (stopped) return;
      try {
        if (store?.financeConfig?.autoSyncEnabled !== false && isDriveSyncConfigured()) {
          const res = await pushFinanceExcelToDrive(store, {
            monthKey: getVietnamMonthKey(Date.now()),
            reason: 'daily_2355_vn'
          });
          if (res?.ok) {
            onSuccess?.(res);
          } else if (!res?.skipped) {
            onError?.(new Error(res?.error || 'Daily finance Drive sync failed'));
          }
        }
      } catch (err) {
        onError?.(err);
      } finally {
        armNext();
      }
    }, next.delayMs);
    timer.unref?.();
  };

  armNext();

  return {
    getNextRun: () => ({ nextRunAt, nextRunVn }),
    stop: () => {
      stopped = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    }
  };
}
