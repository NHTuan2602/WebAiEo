/**
 * Lightweight Telegram Bot alert & periodic report notifier with anti-spam deduplication.
 * Reads process.env.TELEGRAM_BOT_TOKEN and process.env.TELEGRAM_CHAT_ID.
 * Gracefully degrades (warns once, never crashes) when env vars are omitted.
 */
import crypto from 'node:crypto';
import { formatVietnamReadableTime } from './backupService.js';

export const DEFAULT_DEDUP_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

export function computeTelegramWebhookSecret(botToken = '', explicitSecret = '') {
  const cleanExplicit = String(explicitSecret || '')
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 256);
  if (cleanExplicit) return cleanExplicit;
  const cleanToken = String(botToken || '').trim();
  if (!cleanToken) return '';
  return crypto
    .createHmac('sha256', cleanToken)
    .update('webaieo_tg_webhook_v1')
    .digest('hex')
    .slice(0, 48);
}

export function truncateTelegramCallbackData(value, maxBytes = 64) {
  const str = String(value || '');
  if (Buffer.byteLength(str, 'utf8') <= maxBytes) return str;
  let out = '';
  for (const ch of str) {
    if (Buffer.byteLength(out + ch, 'utf8') > maxBytes) break;
    out += ch;
  }
  return out;
}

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

  const getConfiguredChatId = () => {
    const cfg = getConfig();
    return String(cfg.chatId || '').trim();
  };

  const getWebhookSecret = () => {
    const cfg = getConfig();
    return computeTelegramWebhookSecret(cfg.botToken, process.env.TELEGRAM_WEBHOOK_SECRET || '');
  };

  const getStatus = () => {
    const cfg = getConfig();
    return {
      configured: Boolean(cfg.botToken && cfg.chatId),
      webhookConfigured: Boolean(cfg.botToken && cfg.chatId && getWebhookSecret()),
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

  const callTelegramApi = async (method, payload = {}, { timeoutMs = 10_000, trackSent = false } = {}) => {
    const cfg = getConfig();
    if (!cfg.botToken) {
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
    const url = `https://api.telegram.org/bot${cfg.botToken}/${method}`;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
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
        console.warn(`[Telegram] ${method} failed: ${errDesc}`);
        return { ok: false, error: errDesc, status: resp.status };
      }

      if (trackSent) {
        lastSentAt = new Date(now).toISOString();
        lastError = null;
        totalSent += 1;
      }
      return { ok: true, result: parsedBody?.result ?? null, messageId: parsedBody?.result?.message_id || null };
    } catch (err) {
      const errMsg = err?.name === 'AbortError' ? `Telegram API timeout (${Math.round(timeoutMs / 1000)}s)` : (err?.message || String(err));
      lastError = `${errMsg} (${formatVietnamReadableTime(now)})`;
      console.warn(`[Telegram] Network error on ${method}: ${errMsg}`);
      return { ok: false, error: errMsg };
    }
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
    parseMode = 'HTML',
    replyMarkup = null,
    replyToMessageId = null,
    chatIdOverride = ''
  } = {}) => {
    const cfg = getConfig();
    const targetChatId = String(chatIdOverride || cfg.chatId || '').trim();
    if (!cfg.botToken || !targetChatId) {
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

    const payload = {
      chat_id: targetChatId,
      text: finalText,
      parse_mode: parseMode,
      disable_web_page_preview: true
    };
    if (!chatIdOverride && cfg.threadId) {
      const parsedThread = Number(cfg.threadId);
      if (Number.isFinite(parsedThread)) payload.message_thread_id = parsedThread;
    }
    if (replyMarkup && typeof replyMarkup === 'object') {
      payload.reply_markup = replyMarkup;
    }
    const parsedReplyId = Number(replyToMessageId);
    if (Number.isInteger(parsedReplyId) && parsedReplyId > 0) {
      payload.reply_to_message_id = parsedReplyId;
    }

    return callTelegramApi('sendMessage', payload, { trackSent: true });
  };

  const answerCallbackQuery = async ({ callbackQueryId, text = '', showAlert = false } = {}) => {
    const cleanId = String(callbackQueryId || '').trim();
    if (!cleanId) return { ok: false, skipped: true };
    const payload = { callback_query_id: cleanId };
    if (text) payload.text = String(text).slice(0, 200);
    if (showAlert) payload.show_alert = true;
    return callTelegramApi('answerCallbackQuery', payload);
  };

  const editMessageText = async ({ chatId = '', messageId, text, parseMode = 'HTML', replyMarkup = null } = {}) => {
    const targetChatId = String(chatId || getConfig().chatId || '').trim();
    const targetMsgId = Number(messageId);
    if (!targetChatId || !Number.isInteger(targetMsgId) || targetMsgId <= 0) {
      return { ok: false, skipped: true };
    }
    let finalText = String(text || '').trim();
    if (finalText.length > 3950) {
      finalText = `${finalText.slice(0, 3930)}...\n<i>(cắt bớt)</i>`;
    }
    const payload = {
      chat_id: targetChatId,
      message_id: targetMsgId,
      text: finalText,
      parse_mode: parseMode,
      disable_web_page_preview: true
    };
    if (replyMarkup && typeof replyMarkup === 'object') {
      payload.reply_markup = replyMarkup;
    }
    return callTelegramApi('editMessageText', payload);
  };

  const editMessageReplyMarkup = async ({ chatId = '', messageId, replyMarkup = null } = {}) => {
    const targetChatId = String(chatId || getConfig().chatId || '').trim();
    const targetMsgId = Number(messageId);
    if (!targetChatId || !Number.isInteger(targetMsgId) || targetMsgId <= 0) {
      return { ok: false, skipped: true };
    }
    const payload = {
      chat_id: targetChatId,
      message_id: targetMsgId,
      reply_markup: replyMarkup && typeof replyMarkup === 'object' ? replyMarkup : { inline_keyboard: [] }
    };
    return callTelegramApi('editMessageReplyMarkup', payload);
  };

  const setWebhook = async ({ webhookUrl, secretToken = '', allowedUpdates = ['message', 'callback_query'] } = {}) => {
    const cleanUrl = String(webhookUrl || '').trim();
    if (!cleanUrl) return { ok: false, skipped: true, reason: 'Missing webhookUrl' };
    const payload = {
      url: cleanUrl,
      allowed_updates: allowedUpdates,
      drop_pending_updates: false
    };
    const effectiveSecret = String(secretToken || getWebhookSecret() || '').trim();
    if (effectiveSecret) payload.secret_token = effectiveSecret;
    return callTelegramApi('setWebhook', payload);
  };

  const setMyCommands = async (commands = []) => {
    if (!Array.isArray(commands) || commands.length === 0) return { ok: false, skipped: true };
    return callTelegramApi('setMyCommands', { commands });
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
    txRecordId = '',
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

    const cleanRecordId = String(txRecordId || '').trim();
    const cleanUsernameRaw = String(username || '').trim();
    let replyMarkup = null;
    if (status !== 'paid' && cleanRecordId) {
      const inlineKeyboard = [
        [
          {
            text: '✅ Duyệt & Mở khóa ngay',
            callback_data: truncateTelegramCallbackData(`pay_ok:${cleanRecordId}`)
          },
          {
            text: '❌ Hủy / Từ chối',
            callback_data: truncateTelegramCallbackData(`pay_no:${cleanRecordId}`)
          }
        ]
      ];
      if (cleanUsernameRaw) {
        inlineKeyboard.push([
          {
            text: '👤 Xem tài khoản',
            callback_data: truncateTelegramCallbackData(`usr:${cleanUsernameRaw.slice(0, 48)}`)
          }
        ]);
      }
      replyMarkup = { inline_keyboard: inlineKeyboard };
    }

    const dedupKey = txId ? `purchase:${String(txId).slice(0, 80)}` : '';
    return sendMessage({
      text: lines.join('\n'),
      dedupKey,
      cooldownMs: 60_000,
      force: !dedupKey,
      replyMarkup
    });
  };

  const notifyStudentFeedback = async ({
    displayName = '',
    username = '',
    category = 'feature',
    isPrivate = false,
    content = '',
    isReply = false,
    topicPreview = '',
    feedbackId = ''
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
    const cleanFbId = String(feedbackId || '').trim();
    if (cleanFbId) {
      lines.push(`• Mã góp ý: <code>${escapeTelegramHtml(cleanFbId)}</code>`);
    }
    lines.push(`• Thời gian: <code>${escapeTelegramHtml(formatVietnamReadableTime(now))}</code>`);

    const cleanUsernameRaw = String(username || '').trim();
    let replyMarkup = null;
    if (cleanFbId) {
      const row = [
        {
          text: '💬 Cách trả lời nhanh',
          callback_data: truncateTelegramCallbackData(`fb_hint:${cleanFbId}`)
        }
      ];
      if (cleanUsernameRaw) {
        row.push({
          text: '👤 Xem học viên',
          callback_data: truncateTelegramCallbackData(`usr:${cleanUsernameRaw.slice(0, 48)}`)
        });
      }
      replyMarkup = { inline_keyboard: [row] };
    }

    return sendMessage({
      text: lines.join('\n'),
      force: true,
      replyMarkup
    });
  };

  return {
    isConfigured,
    getConfiguredChatId,
    getWebhookSecret,
    getStatus,
    sendMessage,
    answerCallbackQuery,
    editMessageText,
    editMessageReplyMarkup,
    setWebhook,
    setMyCommands,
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
