/**
 * Lightweight Telegram Bot alert & periodic report notifier with anti-spam deduplication.
 * Reads process.env.TELEGRAM_BOT_TOKEN and process.env.TELEGRAM_CHAT_ID.
 * Gracefully degrades (warns once, never crashes) when env vars are omitted.
 */
import { formatVietnamReadableTime } from './backupService.js';

export const DEFAULT_DEDUP_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

export function escapeTelegramHtml(input) {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function formatUptimeVi(uptimeSeconds) {
  const sec = Math.max(0, Math.floor(Number(uptimeSeconds) || 0));
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${sec % 60}s`;
}

export function createTelegramNotifier({
  getConfig = () => ({
    botToken: String(process.env.TELEGRAM_BOT_TOKEN || '').trim(),
    chatId: String(process.env.TELEGRAM_CHAT_ID || '').trim(),
    threadId: String(process.env.TELEGRAM_THREAD_ID || '').trim()
  }),
  fetchImpl = (...args) => fetch(...args),
  nowFn = () => Date.now(),
  defaultCooldownMs = DEFAULT_DEDUP_WINDOW_MS
} = {}) {
  const dedupState = new Map(); // dedupKey -> { lastSentAt, suppressedCount }
  let warnedMissingConfig = false;
  let lastSentAt = null;
  let lastError = null;
  let totalSent = 0;

  const isConfigured = () => {
    const cfg = getConfig();
    return Boolean(cfg.botToken && cfg.chatId);
  };

  const getStatus = () => {
    const cfg = getConfig();
    return {
      configured: Boolean(cfg.botToken && cfg.chatId),
      chatIdMasked: cfg.chatId
        ? cfg.chatId.length > 4
          ? `${cfg.chatId.slice(0, 2)}***${cfg.chatId.slice(-2)}`
          : '***'
        : '',
      totalSent,
      lastSentAt,
      lastError
    };
  };

  const pruneStaleDedup = (now) => {
    if (dedupState.size <= 100) return;
    for (const [k, entry] of dedupState.entries()) {
      if (now - entry.lastSentAt > defaultCooldownMs * 4) {
        dedupState.delete(k);
      }
    }
  };

  const sendMessage = async ({
    text,
    dedupKey = '',
    cooldownMs = defaultCooldownMs,
    force = false,
    parseMode = 'HTML'
  } = {}) => {
    const cfg = getConfig();
    if (!cfg.botToken || !cfg.chatId) {
      if (!warnedMissingConfig) {
        warnedMissingConfig = true;
        console.warn('[Telegram] Skipped: missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID.');
      }
      return {
        ok: false,
        skipped: true,
        reason: 'Chưa cấu hình TELEGRAM_BOT_TOKEN hoặc TELEGRAM_CHAT_ID trên máy chủ.'
      };
    }

    const now = nowFn();
    let finalText = String(text || '').trim();
    if (!finalText) {
      return { ok: false, skipped: true, reason: 'Empty Telegram message.' };
    }

    let suppressedNote = '';
    if (!force && dedupKey) {
      const existing = dedupState.get(dedupKey);
      const effectiveCooldown = Math.max(1000, Number(cooldownMs) || defaultCooldownMs);
      if (existing && now - existing.lastSentAt < effectiveCooldown) {
        existing.suppressedCount += 1;
        return {
          ok: false,
          throttled: true,
          dedupKey,
          suppressedCount: existing.suppressedCount,
          retryAfterMs: effectiveCooldown - (now - existing.lastSentAt)
        };
      }
      if (existing && existing.suppressedCount > 0) {
        suppressedNote = `\n<i>(+${existing.suppressedCount} cảnh báo trùng đã được gom trong 5 phút qua)</i>`;
      }
      dedupState.set(dedupKey, { lastSentAt: now, suppressedCount: 0 });
      pruneStaleDedup(now);
    }

    if (suppressedNote) {
      finalText += suppressedNote;
    }

    // Telegram sendMessage text limit is 4096 chars
    if (finalText.length > 3950) {
      finalText = `${finalText.slice(0, 3930)}...\n<i>(cắt bớt)</i>`;
    }

    const url = `https://api.telegram.org/bot${cfg.botToken}/sendMessage`;
    const payload = {
      chat_id: cfg.chatId,
      text: finalText,
      parse_mode: parseMode,
      disable_web_page_preview: true
    };
    if (cfg.threadId) {
      const parsedThread = Number(cfg.threadId);
      if (Number.isFinite(parsedThread)) payload.message_thread_id = parsedThread;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      timeout.unref?.();
      let resp;
      try {
        resp = await fetchImpl(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeout);
      }

      const rawBody = await resp.text().catch(() => '');
      let parsedBody = null;
      try {
        parsedBody = rawBody ? JSON.parse(rawBody) : null;
      } catch {}

      if (!resp.ok || parsedBody?.ok === false) {
        const errDesc = parsedBody?.description || `HTTP ${resp.status}`;
        lastError = `${errDesc} (${formatVietnamReadableTime(now)})`;
        console.warn(`[Telegram] sendMessage failed: ${errDesc}`);
        return { ok: false, error: errDesc, status: resp.status };
      }

      lastSentAt = new Date(now).toISOString();
      lastError = null;
      totalSent += 1;
      return { ok: true, messageId: parsedBody?.result?.message_id || null };
    } catch (err) {
      const errMsg = err?.name === 'AbortError' ? 'Telegram API timeout (10s)' : (err?.message || String(err));
      lastError = `${errMsg} (${formatVietnamReadableTime(now)})`;
      console.warn(`[Telegram] Network error: ${errMsg}`);
      return { ok: false, error: errMsg };
    }
  };

  const notifyServerBoot = async ({ r2Configured, backupConfigured, nextBackupVn, version, hostLabel = 'luyenthiieltsnhatrang.up.railway.app' } = {}) => {
    const now = nowFn();
    const text = [
      `🚀 <b>[IELTS Ms. Như] Server vừa khởi động / restart</b>`,
      `• Thời gian: <code>${escapeTelegramHtml(formatVietnamReadableTime(now))}</code>`,
      `• Host: <code>${escapeTelegramHtml(hostLabel)}</code>`,
      `• Store version: <code>v${Number(version) || 0}</code>`,
      `• Cloudflare R2: ${r2Configured ? '✅ Đã bật' : '⚠️ Chưa cấu hình'}`,
      `• Backup mã hóa R2: ${backupConfigured ? `✅ Sẵn sàng (lịch tiếp: ${escapeTelegramHtml(nextBackupVn || '03:00 VN')})` : '⚠️ Chưa bật BACKUP_SECRET'}`
    ].join('\n');
    return sendMessage({ text, dedupKey: 'server_boot', cooldownMs: 30_000 });
  };

  const notifyCriticalError = async ({ source, message, details = '', dedupKey = '' } = {}) => {
    const now = nowFn();
    const safeSource = escapeTelegramHtml(source || 'Server Error');
    const safeMsg = escapeTelegramHtml(String(message || 'Unknown error').slice(0, 600));
    const safeDetails = details ? `\n• Chi tiết: <code>${escapeTelegramHtml(String(details).slice(0, 500))}</code>` : '';
    const key = dedupKey || `err:${String(source || 'general').toLowerCase()}:${String(message || '').slice(0, 80)}`;
    const text = [
      `🚨 <b>[CẢNH BÁO SỰ CỐ] ${safeSource}</b>`,
      `• Thời gian: <code>${escapeTelegramHtml(formatVietnamReadableTime(now))}</code>`,
      `• Lỗi: <code>${safeMsg}</code>${safeDetails}`
    ].join('\n');
    return sendMessage({ text, dedupKey: key, cooldownMs: defaultCooldownMs });
  };

  const notifyRamWarning = async ({ rssMb, heapUsedMb, thresholdMb, uptimeSec } = {}) => {
    const now = nowFn();
    const text = [
      `⚠️ <b>[CẢNH BÁO RAM CAO] IELTS Ms. Như</b>`,
      `• Thời gian: <code>${escapeTelegramHtml(formatVietnamReadableTime(now))}</code>`,
      `• RAM tiến trình (RSS): <b>${Number(rssMb).toFixed(1)} MB</b> (ngưỡng ${thresholdMb} MB)`,
      `• Heap đang dùng: <code>${Number(heapUsedMb).toFixed(1)} MB</code>`,
      `• Uptime: <code>${escapeTelegramHtml(formatUptimeVi(uptimeSec))}</code>`
    ].join('\n');
    return sendMessage({ text, dedupKey: 'ram_high_warning', cooldownMs: 10 * 60 * 1000 });
  };

  const sendTwoHourDigest = async (snapshot) => {
    if (!snapshot) return { ok: false, skipped: true };
    const now = nowFn();
    const online = snapshot.online || {};
    const peaks = snapshot.peaks || {};
    const t2h = snapshot.traffic?.last2h || {};
    const tDay = snapshot.traffic?.today || {};
    const sys = snapshot.system || {};
    const text = [
      `📊 <b>[BÁO CÁO 2H] Luyện Thi IELTS Nha Trang</b>`,
      `• Mốc giờ: <code>${escapeTelegramHtml(formatVietnamReadableTime(now))}</code>`,
      `• Đang online: <b>${online.count || 0}</b> (SSE: ${online.sseConnections || 0} · Hoạt động 5p: ${online.activeUsers5m || 0})`,
      `• Đỉnh online: <b>${peaks.last2h || 0}</b> (2h qua) · <b>${peaks.today || 0}</b> (hôm nay)`,
      `• Lưu lượng 2h qua: <b>${t2h.requests || 0}</b> req · <b>${t2h.submissions || 0}</b> nộp bài · <b>${t2h.aiCalls || 0}</b> AI · <b>${t2h.errors5xx || 0}</b> lỗi 5xx`,
      `• Tổng hôm nay: ${tDay.requests || 0} req · ${tDay.submissions || 0} nộp bài · ${tDay.aiCalls || 0} AI · ${tDay.errors5xx || 0} lỗi 5xx`,
      `• Hệ thống: RAM <b>${sys.ramRssMb || 0} MB</b> · Uptime <code>${escapeTelegramHtml(formatUptimeVi(sys.uptimeSec || 0))}</code>`
    ].join('\n');
    return sendMessage({ text, force: true });
  };

  const sendTestMessage = async ({ actorName = 'Admin' } = {}) => {
    const now = nowFn();
    const text = [
      `✅ <b>[KIỂM TRA KẾT NỐI] Telegram Bot hoạt động bình thường!</b>`,
      `• Gửi bởi: <code>${escapeTelegramHtml(actorName)}</code>`,
      `• Thời gian: <code>${escapeTelegramHtml(formatVietnamReadableTime(now))}</code>`
    ].join('\n');
    return sendMessage({ text, force: true });
  };

  const formatVndSimple = (amount) => {
    const num = Math.max(0, Math.round(Number(amount) || 0));
    return `${num.toLocaleString('vi-VN')}đ`;
  };

  const notifyStudentPurchase = async ({
    displayName = '',
    username = '',
    itemLabel = '',
    itemType = '',
    amountVnd = 0,
    status = 'paid',
    gatewayLabel = '',
    orderCode = '',
    txId = '',
    note = ''
  } = {}) => {
    const now = nowFn();
    const safeName = escapeTelegramHtml(displayName || username || 'Học viên');
    const safeUser = escapeTelegramHtml(username || '');
    const safeItem = escapeTelegramHtml(itemLabel || itemType || 'Sản phẩm');
    const cleanAmt = Math.max(0, Math.round(Number(amountVnd) || 0));
    const amtText = escapeTelegramHtml(formatVndSimple(cleanAmt));

    let header = `💰 <b>[THANH TOÁN THÀNH CÔNG] +${amtText}</b>`;
    if (itemType === 'credit_redeem') {
      header = `🎫 <b>[MỞ ĐỀ BẰNG COMBO] Học viên dùng lượt thi</b>`;
    } else if (itemType === 'voucher_redeem') {
      header = `🎟️ <b>[ĐỔI VOUCHER] Học viên áp mã ưu đãi</b>`;
    } else if (status !== 'paid') {
      header = `🔔 <b>[BÁO CHUYỂN KHOẢN] ${amtText} (Chờ duyệt)</b>`;
    }

    const lines = [
      header,
      `• Học viên: <b>${safeName}</b>${safeUser ? ` (<code>@${safeUser}</code>)` : ''}`,
      `• Gói / Mục: <b>${safeItem}</b>`
    ];
    if (cleanAmt > 0) {
      lines.push(`• Số tiền: <b>${amtText}</b>`);
    }
    if (gatewayLabel || orderCode) {
      const gwPart = gatewayLabel ? escapeTelegramHtml(gatewayLabel) : '';
      const ordPart = orderCode ? ` · Mã đơn: <code>${escapeTelegramHtml(orderCode)}</code>` : '';
      lines.push(`• Kênh: <code>${gwPart || 'Hệ thống'}</code>${ordPart}`);
    }
    if (note) {
      lines.push(`• Lời nhắn: <i>${escapeTelegramHtml(String(note).slice(0, 300))}</i>`);
    }
    lines.push(`• Thời gian: <code>${escapeTelegramHtml(formatVietnamReadableTime(now))}</code>`);

    const dedupKey = txId ? `purchase:${String(txId).slice(0, 80)}` : '';
    return sendMessage({
      text: lines.join('\n'),
      dedupKey,
      cooldownMs: 60_000,
      force: !dedupKey
    });
  };

  const notifyStudentFeedback = async ({
    displayName = '',
    username = '',
    category = 'feature',
    isPrivate = false,
    content = '',
    isReply = false,
    topicPreview = ''
  } = {}) => {
    const now = nowFn();
    const safeName = escapeTelegramHtml(displayName || username || 'Học viên');
    const safeUser = escapeTelegramHtml(username || '');
    const catMap = {
      feature: 'Đề xuất tính năng',
      bug: 'Báo lỗi',
      ui: 'Giao diện / Trải nghiệm',
      other: 'Góp ý khác'
    };
    const catLabel = catMap[category] || 'Góp ý';
    const header = isReply
      ? `💬 <b>[PHẢN HỒI GÓP Ý] Tin nhắn mới từ học viên</b>`
      : `💬 <b>[GÓP Ý MỚI] Từ học viên</b>`;

    const lines = [
      header,
      `• Học viên: <b>${safeName}</b>${safeUser ? ` (<code>@${safeUser}</code>)` : ''}`,
      `• Phân loại: <code>${escapeTelegramHtml(catLabel)}</code>${isPrivate ? ' · 🔒 Riêng tư' : ''}`
    ];
    if (isReply && topicPreview) {
      lines.push(`• Luồng gốc: <i>${escapeTelegramHtml(String(topicPreview).slice(0, 140))}</i>`);
    }
    const cleanBody = String(content || '').trim().slice(0, 1500);
    if (cleanBody) {
      lines.push(`• Nội dung:\n<blockquote>${escapeTelegramHtml(cleanBody)}</blockquote>`);
    }
    lines.push(`• Thời gian: <code>${escapeTelegramHtml(formatVietnamReadableTime(now))}</code>`);

    return sendMessage({
      text: lines.join('\n'),
      force: true
    });
  };

  return {
    isConfigured,
    getStatus,
    sendMessage,
    notifyServerBoot,
    notifyCriticalError,
    notifyRamWarning,
    sendTwoHourDigest,
    sendTestMessage,
    notifyStudentPurchase,
    notifyStudentFeedback,
    _clearDedupForTests: () => dedupState.clear()
  };
}

export const telegramNotifier = createTelegramNotifier();
