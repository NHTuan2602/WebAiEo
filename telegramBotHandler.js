/**
 * Interactive Telegram Admin Bot handler for webhook updates (callback buttons & slash commands).
 * Strictly restricts all actions to the configured TELEGRAM_CHAT_ID (and optional TELEGRAM_ALLOWED_USER_IDS).
 */
import { formatVietnamReadableTime } from './backupService.js';
import {
  escapeTelegramHtml,
  formatUptimeVi,
  truncateTelegramCallbackData
} from './telegramNotifier.js';

export const TELEGRAM_BOT_COMMANDS = [
  { command: 'pending', description: 'Danh sách đơn chuyển khoản chờ duyệt' },
  { command: 'stats', description: 'Xem nhanh tình trạng server & online' },
  { command: 'revenue', description: 'Báo cáo doanh thu tháng này' },
  { command: 'user', description: 'Tra cứu tài khoản học viên (/user ten)' },
  { command: 'reply', description: 'Trả lời góp ý (/reply fb_xxx noi dung)' },
  { command: 'backup', description: 'Chạy backup mã hóa lên Cloudflare R2' },
  { command: 'help', description: 'Menu thao tác nhanh cho Admin' }
];

export function buildPendingTxKeyboard(txId, username = '') {
  const cleanTxId = String(txId || '').trim();
  const cleanUser = String(username || '').trim();
  const rows = [
    [
      {
        text: '✅ Duyệt & Mở khóa ngay',
        callback_data: truncateTelegramCallbackData(`pay_ok:${cleanTxId}`)
      },
      {
        text: '❌ Hủy / Từ chối',
        callback_data: truncateTelegramCallbackData(`pay_no:${cleanTxId}`)
      }
    ]
  ];
  if (cleanUser) {
    rows.push([
      {
        text: '👤 Xem tài khoản',
        callback_data: truncateTelegramCallbackData(`usr:${cleanUser.slice(0, 48)}`)
      }
    ]);
  }
  return { inline_keyboard: rows };
}

export function buildRejectConfirmKeyboard(txId) {
  const cleanTxId = String(txId || '').trim();
  return {
    inline_keyboard: [
      [
        {
          text: '⚠️ Xác nhận Hủy đơn này',
          callback_data: truncateTelegramCallbackData(`pay_no_c:${cleanTxId}`)
        },
        {
          text: '↩️ Quay lại',
          callback_data: truncateTelegramCallbackData(`pay_back:${cleanTxId}`)
        }
      ]
    ]
  };
}

export function buildQuickMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '📋 Đơn chờ duyệt', callback_data: 'cmd:pending' },
        { text: '📊 Hệ thống', callback_data: 'cmd:stats' }
      ],
      [
        { text: '💰 Doanh thu tháng', callback_data: 'cmd:revenue' },
        { text: '💾 Backup R2 ngay', callback_data: 'cmd:backup' }
      ]
    ]
  };
}

function formatActorName(fromUser) {
  if (!fromUser || typeof fromUser !== 'object') return 'Admin (Telegram)';
  const full = [fromUser.first_name, fromUser.last_name].filter(Boolean).join(' ').trim();
  if (fromUser.username) return full ? `${full} (@${fromUser.username})` : `@${fromUser.username}`;
  return full || 'Admin (Telegram)';
}

function formatVndDefault(amount) {
  const num = Math.max(0, Math.round(Number(amount) || 0));
  return `${num.toLocaleString('vi-VN')}đ`;
}

function getCurrentMonthKeyVn(nowMs = Date.now()) {
  const vn = new Date(nowMs + 7 * 60 * 60 * 1000);
  return `${vn.getUTCFullYear()}-${String(vn.getUTCMonth() + 1).padStart(2, '0')}`;
}

function getTodayDateKeyVn(nowMs = Date.now()) {
  const vn = new Date(nowMs + 7 * 60 * 60 * 1000);
  return `${vn.getUTCFullYear()}-${String(vn.getUTCMonth() + 1).padStart(2, '0')}-${String(vn.getUTCDate()).padStart(2, '0')}`;
}

function isAllowedTelegramUser(fromUser) {
  const rawList = String(process.env.TELEGRAM_ALLOWED_USER_IDS || '').trim();
  if (!rawList) return true;
  const allowSet = new Set(
    rawList
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
  );
  if (allowSet.size === 0) return true;
  return allowSet.has(String(fromUser?.id ?? '').trim());
}

export function extractFeedbackIdFromText(text = '') {
  const match = /\b(fb_[a-zA-Z0-9_]+)\b/.exec(String(text || ''));
  return match ? match[1] : '';
}

function formatPendingTransactionCard(tx, formatVnd) {
  const safeName = escapeTelegramHtml(tx.userName || tx.username || 'Học viên');
  const safeUser = escapeTelegramHtml(tx.username || '');
  const safeItem = escapeTelegramHtml(tx.itemLabel || tx.itemType || 'Thanh toán');
  const amtText = escapeTelegramHtml(formatVnd(tx.amount));
  const lines = [
    `🔔 <b>[CHỜ DUYỆT] ${amtText}</b>`,
    `• Học viên: <b>${safeName}</b>${safeUser ? ` (<code>@${safeUser}</code>)` : ''}`,
    `• Gói / Mục: <b>${safeItem}</b>`,
    `• Số tiền: <b>${amtText}</b>`
  ];
  if (tx.orderCode) {
    lines.push(`• Mã đơn: <code>${escapeTelegramHtml(tx.orderCode)}</code>`);
  }
  if (tx.note) {
    lines.push(`• Lời nhắn: <i>${escapeTelegramHtml(String(tx.note).slice(0, 200))}</i>`);
  }
  lines.push(`• Lúc báo: <code>${escapeTelegramHtml(formatVietnamReadableTime(tx.createdAt || Date.now()))}</code>`);
  return lines.join('\n');
}

function buildOriginalTxBaseText(origText = '', tx = null, formatVnd = formatVndDefault) {
  const cleaned = String(origText || '').trim();
  if (cleaned) return escapeTelegramHtml(cleaned);
  if (tx) return formatPendingTransactionCard(tx, formatVnd);
  return '🔔 <b>[BÁO CHUYỂN KHOẢN]</b>';
}

export function createTelegramBotHandler({
  store,
  notifier,
  helpers = {},
  nowFn = () => Date.now()
} = {}) {
  const formatVnd = typeof helpers.formatVnd === 'function' ? helpers.formatVnd : formatVndDefault;
  const findUserKey = typeof helpers.findUserKey === 'function'
    ? helpers.findUserKey
    : (uname) => {
        const lower = String(uname || '').trim().toLowerCase();
        if (!lower || !store?.users) return '';
        return Object.keys(store.users).find(k => k.toLowerCase() === lower) || '';
      };

  const isAuthorizedChat = (chatId, fromUser) => {
    const configured = String(notifier?.getConfiguredChatId?.() || '').trim();
    if (!configured) return false;
    if (String(chatId ?? '').trim() !== configured) return false;
    return isAllowedTelegramUser(fromUser);
  };

  const sendReply = async ({ chatId, text, replyMarkup = null, replyToMessageId = null }) =>
    notifier.sendMessage({
      text,
      force: true,
      replyMarkup,
      replyToMessageId,
      chatIdOverride: String(chatId || '')
    });

  const handleHelpCommand = async ({ chatId, replyToMessageId = null }) => {
    const text = [
      `🤖 <b>[IELTS Ms. Như] Menu Quản Trị Nhanh qua Telegram</b>`,
      `• <code>/pending</code> — Danh sách đơn chuyển khoản chờ duyệt`,
      `• <code>/stats</code> — Xem nhanh online, RAM, uptime, lỗi 5xx`,
      `• <code>/revenue</code> — Báo cáo thu chi tháng này & hôm nay`,
      `• <code>/user &lt;username&gt;</code> — Tra cứu tài khoản học viên`,
      `• <code>/reply &lt;fb_id&gt; &lt;nội dung&gt;</code> — Trả lời góp ý học viên`,
      `• <code>/backup</code> — Chạy backup mã hóa lên Cloudflare R2`,
      ``,
      `💡 <i>Mẹo: Vuốt trả lời trực tiếp tin nhắn góp ý của học viên để bot tự gửi phản hồi vào web!</i>`
    ].join('\n');
    await sendReply({ chatId, text, replyMarkup: buildQuickMenuKeyboard(), replyToMessageId });
    return { handled: true, command: 'help' };
  };

  const handlePendingCommand = async ({ chatId, replyToMessageId = null }) => {
    const list = (Array.isArray(store?.paymentTransactions) ? store.paymentTransactions : [])
      .filter(t => t && t.status === 'reported')
      .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));

    if (list.length === 0) {
      await sendReply({
        chatId,
        text: '✅ Hiện không có đơn chuyển khoản tay nào đang chờ duyệt.',
        replyToMessageId
      });
      return { handled: true, command: 'pending', count: 0 };
    }

    const slice = list.slice(0, 10);
    if (list.length > 10) {
      await sendReply({
        chatId,
        text: `📋 Đang có <b>${list.length}</b> đơn chờ duyệt (hiển thị 10 đơn mới nhất):`,
        replyToMessageId
      });
    } else {
      await sendReply({
        chatId,
        text: `📋 Đang có <b>${slice.length}</b> đơn chuyển khoản tay chờ duyệt:`,
        replyToMessageId
      });
    }

    for (const tx of slice) {
      await sendReply({
        chatId,
        text: formatPendingTransactionCard(tx, formatVnd),
        replyMarkup: buildPendingTxKeyboard(tx.id, tx.username)
      });
    }
    return { handled: true, command: 'pending', count: list.length };
  };

  const handleStatsCommand = async ({ chatId, replyToMessageId = null }) => {
    const snap = helpers.getTelemetrySnapshot?.() || {};
    const online = snap.online || {};
    const peaks = snap.peaks || {};
    const tDay = snap.traffic?.today || {};
    const sys = snap.system || {};
    const pendingCount = (Array.isArray(store?.paymentTransactions) ? store.paymentTransactions : []).filter(
      t => t && t.status === 'reported'
    ).length;
    const totalUsers = Object.keys(store?.users || {}).length;
    const totalAttempts = Array.isArray(store?.attempts) ? store.attempts.length : 0;

    const text = [
      `📊 <b>[TRẠNG THÁI HỆ THỐNG]</b>`,
      `• Thời gian: <code>${escapeTelegramHtml(formatVietnamReadableTime(nowFn()))}</code>`,
      `• Online: <b>${online.count || 0}</b> (SSE: ${online.sseConnections || 0} · Hoạt động 5p: ${online.activeUsers5m || 0})`,
      `• Đỉnh online: <b>${peaks.last2h || 0}</b> (2h) · <b>${peaks.today || 0}</b> (hôm nay)`,
      `• Hôm nay: <b>${tDay.requests || 0}</b> req · <b>${tDay.submissions || 0}</b> nộp bài · <b>${tDay.aiCalls || 0}</b> AI · <b>${tDay.errors5xx || 0}</b> lỗi 5xx`,
      `• Đơn CK chờ duyệt: <b>${pendingCount}</b>`,
      `• Dữ liệu: <b>${totalUsers}</b> tài khoản · <b>${totalAttempts}</b> bài nộp`,
      `• Hệ thống: RAM <b>${sys.ramRssMb || 0} MB</b> · Uptime <code>${escapeTelegramHtml(formatUptimeVi(sys.uptimeSec || 0))}</code>`
    ].join('\n');
    await sendReply({ chatId, text, replyToMessageId });
    return { handled: true, command: 'stats' };
  };

  const handleRevenueCommand = async ({ chatId, replyToMessageId = null }) => {
    const now = nowFn();
    const monthKey = getCurrentMonthKeyVn(now);
    const todayKey = getTodayDateKeyVn(now);
    const summary = helpers.getFinanceSummary?.(monthKey) || {};
    const totals = summary.totals || {};
    const revenueRows = Array.isArray(summary.revenueRows) ? summary.revenueRows : [];
    const todayRevenue = revenueRows
      .filter(r => r && String(r.dateKey || '').startsWith(todayKey))
      .reduce((acc, r) => acc + (Number(r.amountVnd ?? r.amount) || 0), 0);
    const pendingCount = (Array.isArray(store?.paymentTransactions) ? store.paymentTransactions : []).filter(
      t => t && t.status === 'reported'
    ).length;

    const text = [
      `💰 <b>[BÁO CÁO THU CHI THÁNG ${escapeTelegramHtml(monthKey)}]</b>`,
      `• Doanh thu tháng: <b>${escapeTelegramHtml(formatVnd(totals.totalRevenueVnd || 0))}</b> (${revenueRows.length} giao dịch)`,
      `• Doanh thu hôm nay (${escapeTelegramHtml(todayKey)}): <b>${escapeTelegramHtml(formatVnd(todayRevenue))}</b>`,
      `• Chi phí tháng: <b>${escapeTelegramHtml(formatVnd(totals.totalExpenseVnd || 0))}</b>`,
      `• Lợi nhuận ròng: <b>${escapeTelegramHtml(formatVnd(totals.netProfitVnd || 0))}</b>`,
      `• Đơn CK tay chờ duyệt: <b>${pendingCount}</b>`
    ].join('\n');
    await sendReply({ chatId, text, replyToMessageId });
    return { handled: true, command: 'revenue', monthKey };
  };

  const handleUserLookup = async ({ chatId, rawUsername, replyToMessageId = null }) => {
    const cleanInput = String(rawUsername || '').trim().replace(/^@/, '');
    if (!cleanInput) {
      await sendReply({
        chatId,
        text: '⚠️ Cú pháp: <code>/user &lt;username&gt;</code> (vd: <code>/user hv_an</code>)',
        replyToMessageId
      });
      return { handled: true, command: 'user', found: false };
    }

    const userKey = findUserKey(cleanInput);
    const u = userKey ? store?.users?.[userKey] : null;
    if (!userKey || !u) {
      await sendReply({
        chatId,
        text: `❌ Không tìm thấy tài khoản <code>@${escapeTelegramHtml(cleanInput)}</code>.`,
        replyToMessageId
      });
      return { handled: true, command: 'user', found: false };
    }

    const now = nowFn();
    const vipExp = Number(u.aieoVipExpiresAt) || 0;
    const vipText = vipExp > now
      ? `✅ Còn ${Math.max(1, Math.ceil((vipExp - now) / 86_400_000))} ngày (${escapeTelegramHtml(formatVietnamReadableTime(vipExp))})`
      : 'Chưa kích hoạt';
    const comboCredits = Math.max(0, Math.floor(Number(u.realExamCredits) || 0));
    const roomTickets = Math.max(0, Math.floor(Number(u.roomCreateCredits) || 0));
    const donatedTotal = Math.max(0, Math.round(Number(u.donatedTotalVnd) || 0));
    const attemptsCount = (Array.isArray(store?.attempts) ? store.attempts : []).filter(
      a => a && (a.studentId === userKey || a.studentUsername === userKey)
    ).length;

    const recentTxs = (Array.isArray(store?.paymentTransactions) ? store.paymentTransactions : [])
      .filter(t => t && String(t.username || '').toLowerCase() === userKey.toLowerCase())
      .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
      .slice(0, 3);

    const lines = [
      `👤 <b>[HỒ SƠ HỌC VIÊN]</b>`,
      `• Tên: <b>${escapeTelegramHtml(u.name || userKey)}</b> (<code>@${escapeTelegramHtml(userKey)}</code>)`,
      `• Vai trò: <code>${escapeTelegramHtml(u.isSuperAdmin ? 'Super Admin' : u.role || 'student')}${u.isGuest ? ' (Khách)' : ''}</code>`,
      `• IELTS VIP: ${vipText}`,
      `• Lượt Combo Thực Chiến: <b>${comboCredits}</b> · Vé phòng: <b>${roomTickets}</b>`,
      `• Tổng ủng hộ: <b>${escapeTelegramHtml(formatVnd(donatedTotal))}</b>`,
      `• Số bài đã nộp: <b>${attemptsCount}</b>`
    ];

    if (recentTxs.length > 0) {
      lines.push(`• Giao dịch gần đây:`);
      for (const tx of recentTxs) {
        const stIcon = tx.status === 'paid' ? '✅' : '⏳';
        lines.push(
          `  ${stIcon} ${escapeTelegramHtml(formatVnd(tx.amount))} — ${escapeTelegramHtml(tx.itemLabel || tx.itemType)}${tx.orderCode ? ` (<code>${escapeTelegramHtml(tx.orderCode)}</code>)` : ''}`
        );
      }
    } else {
      lines.push(`• Giao dịch gần đây: <i>Chưa có</i>`);
    }

    await sendReply({ chatId, text: lines.join('\n'), replyToMessageId });
    return { handled: true, command: 'user', found: true, username: userKey };
  };

  const handleFeedbackReply = async ({ chatId, feedbackId, replyText, actorLabel, replyToMessageId = null }) => {
    const cleanFbId = String(feedbackId || '').trim();
    const cleanReply = String(replyText || '').trim();
    if (!cleanFbId || !cleanReply) {
      await sendReply({
        chatId,
        text: '⚠️ Cú pháp: <code>/reply &lt;fb_id&gt; &lt;nội dung phản hồi&gt;</code>',
        replyToMessageId
      });
      return { handled: true, command: 'reply', ok: false };
    }
    const res = helpers.replyToFeedbackById?.(cleanFbId, cleanReply, actorLabel);
    if (!res?.ok) {
      await sendReply({
        chatId,
        text: res?.notFound
          ? `❌ Không tìm thấy góp ý mã <code>${escapeTelegramHtml(cleanFbId)}</code> (có thể đã bị xóa).`
          : `❌ Không thể gửi phản hồi: ${escapeTelegramHtml(res?.error || 'Lỗi không xác định')}`,
        replyToMessageId
      });
      return { handled: true, command: 'reply', ok: false, notFound: Boolean(res?.notFound) };
    }
    await sendReply({
      chatId,
      text: `✅ Đã gửi phản hồi góp ý tới <b>${escapeTelegramHtml(res.authorName || res.authorUsername)}</b> (<code>@${escapeTelegramHtml(res.authorUsername)}</code>)!`,
      replyToMessageId
    });
    return { handled: true, command: 'reply', ok: true, feedbackId: cleanFbId };
  };

  const handleBackupCommand = async ({ chatId, replyToMessageId = null }) => {
    if (typeof helpers.runBackupNow !== 'function') {
      await sendReply({ chatId, text: '⚠️ Chức năng backup R2 chưa được gắn trên server.', replyToMessageId });
      return { handled: true, command: 'backup', ok: false };
    }
    try {
      const report = await helpers.runBackupNow();
      if (!report?.ok) {
        await sendReply({
          chatId,
          text: `⚠️ Không thể chạy backup R2: <code>${escapeTelegramHtml(report?.reason || report?.error || 'Chưa cấu hình')}</code>`,
          replyToMessageId
        });
        return { handled: true, command: 'backup', ok: false };
      }
      const sizeKb = Math.max(1, Math.round((Number(report.encryptedBytes || report.sizeBytes || 0) / 1024) * 10) / 10);
      await sendReply({
        chatId,
        text: [
          `💾 <b>[BACKUP MÃ HÓA R2 THÀNH CÔNG]</b>`,
          `• File: <code>${escapeTelegramHtml(report.objectKey || report.key || 'backup.enc')}</code>`,
          `• Kích thước: <b>${sizeKb} KB</b>`,
          `• Thời gian: <code>${escapeTelegramHtml(formatVietnamReadableTime(nowFn()))}</code>`
        ].join('\n'),
        replyToMessageId
      });
      return { handled: true, command: 'backup', ok: true };
    } catch (err) {
      await sendReply({
        chatId,
        text: `❌ Backup R2 thất bại: <code>${escapeTelegramHtml(err?.message || String(err))}</code>`,
        replyToMessageId
      });
      return { handled: true, command: 'backup', ok: false };
    }
  };

  const handleCallbackQuery = async (cb) => {
    const callbackQueryId = cb.id;
    const msg = cb.message;
    const chatId = msg?.chat?.id;
    const messageId = msg?.message_id;
    const fromUser = cb.from;
    const data = String(cb.data || '').trim();

    if (!isAuthorizedChat(chatId, fromUser)) {
      return { ok: true, ignored: 'unauthorized_chat' };
    }

    const actorLabel = formatActorName(fromUser);
    const timeStr = formatVietnamReadableTime(nowFn());

    if (data.startsWith('pay_ok:')) {
      const txId = data.slice('pay_ok:'.length).trim();
      const res = helpers.approveTransactionById?.(txId, actorLabel);
      if (!res || res.notFound) {
        await notifier.answerCallbackQuery({
          callbackQueryId,
          text: 'Không tìm thấy đơn này (có thể đã được xóa hoặc xử lý).',
          showAlert: true
        });
        await notifier.editMessageReplyMarkup({ chatId, messageId, replyMarkup: { inline_keyboard: [] } });
        return { ok: true, handled: true, action: 'pay_ok', notFound: true };
      }
      if (res.alreadyPaid) {
        await notifier.answerCallbackQuery({
          callbackQueryId,
          text: '✅ Đơn này đã được duyệt trước đó rồi!',
          showAlert: false
        });
        const baseText = buildOriginalTxBaseText(msg?.text, res.record, formatVnd);
        await notifier.editMessageText({
          chatId,
          messageId,
          text: `${baseText}\n\n✅ <b>ĐÃ DUYỆT TRƯỚC ĐÓ</b>`,
          replyMarkup: { inline_keyboard: [] }
        });
        return { ok: true, handled: true, action: 'pay_ok', alreadyPaid: true, txId };
      }
      const amtText = formatVnd(res.record?.amount || 0);
      await notifier.answerCallbackQuery({
        callbackQueryId,
        text: `✅ Đã duyệt & mở khóa cho @${res.record?.username || ''} (+${amtText})!`,
        showAlert: false
      });
      const baseText = buildOriginalTxBaseText(msg?.text, res.record, formatVnd);
      await notifier.editMessageText({
        chatId,
        messageId,
        text: `${baseText}\n\n✅ <b>ĐÃ DUYỆT QUA TELEGRAM</b> bởi <i>${escapeTelegramHtml(actorLabel)}</i> lúc <code>${escapeTelegramHtml(timeStr)}</code>`,
        replyMarkup: { inline_keyboard: [] }
      });
      return { ok: true, handled: true, action: 'pay_ok', approved: true, txId };
    }

    if (data.startsWith('pay_no:')) {
      const txId = data.slice('pay_no:'.length).trim();
      await notifier.answerCallbackQuery({
        callbackQueryId,
        text: 'Bấm xác nhận lần nữa để hủy đơn này.',
        showAlert: false
      });
      await notifier.editMessageReplyMarkup({
        chatId,
        messageId,
        replyMarkup: buildRejectConfirmKeyboard(txId)
      });
      return { ok: true, handled: true, action: 'pay_no_prompt', txId };
    }

    if (data.startsWith('pay_back:')) {
      const txId = data.slice('pay_back:'.length).trim();
      const tx = (Array.isArray(store?.paymentTransactions) ? store.paymentTransactions : []).find(t => t && t.id === txId);
      await notifier.answerCallbackQuery({ callbackQueryId, text: 'Đã quay lại.' });
      await notifier.editMessageReplyMarkup({
        chatId,
        messageId,
        replyMarkup: buildPendingTxKeyboard(txId, tx?.username || '')
      });
      return { ok: true, handled: true, action: 'pay_back', txId };
    }

    if (data.startsWith('pay_no_c:')) {
      const txId = data.slice('pay_no_c:'.length).trim();
      const res = helpers.rejectTransactionById?.(txId, actorLabel);
      if (!res || res.notFound) {
        await notifier.answerCallbackQuery({
          callbackQueryId,
          text: 'Không tìm thấy đơn này (có thể đã xử lý trước đó).',
          showAlert: true
        });
        await notifier.editMessageReplyMarkup({ chatId, messageId, replyMarkup: { inline_keyboard: [] } });
        return { ok: true, handled: true, action: 'pay_no_c', notFound: true };
      }
      if (res.alreadyPaid) {
        await notifier.answerCallbackQuery({
          callbackQueryId,
          text: '⚠️ Đơn này đã được duyệt thanh toán rồi, không thể hủy!',
          showAlert: true
        });
        await notifier.editMessageReplyMarkup({ chatId, messageId, replyMarkup: { inline_keyboard: [] } });
        return { ok: true, handled: true, action: 'pay_no_c', alreadyPaid: true, txId };
      }
      await notifier.answerCallbackQuery({
        callbackQueryId,
        text: `❌ Đã hủy yêu cầu của @${res.record?.username || ''}.`,
        showAlert: false
      });
      const baseText = buildOriginalTxBaseText(msg?.text, res.record, formatVnd);
      await notifier.editMessageText({
        chatId,
        messageId,
        text: `${baseText}\n\n❌ <b>ĐÃ TỪ CHỐI / HỦY QUA TELEGRAM</b> bởi <i>${escapeTelegramHtml(actorLabel)}</i> lúc <code>${escapeTelegramHtml(timeStr)}</code>`,
        replyMarkup: { inline_keyboard: [] }
      });
      return { ok: true, handled: true, action: 'pay_no_c', rejected: true, txId };
    }

    if (data.startsWith('usr:')) {
      const targetUser = data.slice('usr:'.length).trim();
      await notifier.answerCallbackQuery({ callbackQueryId, text: `Đang tải hồ sơ @${targetUser}...` });
      return { ok: true, ...(await handleUserLookup({ chatId, rawUsername: targetUser })) };
    }

    if (data.startsWith('fb_hint:')) {
      const fbId = data.slice('fb_hint:'.length).trim();
      await notifier.answerCallbackQuery({
        callbackQueryId,
        text: `Vuốt trả lời trực tiếp tin này hoặc gõ:\n/reply ${fbId} <nội dung>`,
        showAlert: true
      });
      return { ok: true, handled: true, action: 'fb_hint', feedbackId: fbId };
    }

    if (data === 'cmd:pending') {
      await notifier.answerCallbackQuery({ callbackQueryId, text: 'Đang tải đơn chờ duyệt...' });
      return { ok: true, ...(await handlePendingCommand({ chatId })) };
    }
    if (data === 'cmd:stats') {
      await notifier.answerCallbackQuery({ callbackQueryId, text: 'Đang tải trạng thái...' });
      return { ok: true, ...(await handleStatsCommand({ chatId })) };
    }
    if (data === 'cmd:revenue') {
      await notifier.answerCallbackQuery({ callbackQueryId, text: 'Đang tổng hợp doanh thu...' });
      return { ok: true, ...(await handleRevenueCommand({ chatId })) };
    }
    if (data === 'cmd:backup') {
      await notifier.answerCallbackQuery({ callbackQueryId, text: 'Đang chạy backup R2...' });
      return { ok: true, ...(await handleBackupCommand({ chatId })) };
    }

    await notifier.answerCallbackQuery({ callbackQueryId, text: 'Lệnh không hỗ trợ.' });
    return { ok: true, handled: false, action: 'unknown_callback' };
  };

  const handleTextMessage = async (msg) => {
    const chatId = msg.chat?.id;
    const messageId = msg.message_id;
    const fromUser = msg.from;
    if (!isAuthorizedChat(chatId, fromUser)) {
      return { ok: true, ignored: 'unauthorized_chat' };
    }

    const rawText = String(msg.text || '').trim();
    if (!rawText) {
      return { ok: true, handled: false };
    }

    const actorLabel = formatActorName(fromUser);
    const cmdMatch = /^\/([a-z_]+)(?:@[a-zA-Z0-9_]+)?(?:\s+([\s\S]*))?$/i.exec(rawText);
    if (cmdMatch) {
      const cmd = cmdMatch[1].toLowerCase();
      const args = String(cmdMatch[2] || '').trim();
      if (cmd === 'help' || cmd === 'start') {
        return { ok: true, ...(await handleHelpCommand({ chatId, replyToMessageId: messageId })) };
      }
      if (cmd === 'pending' || cmd === 'don') {
        return { ok: true, ...(await handlePendingCommand({ chatId, replyToMessageId: messageId })) };
      }
      if (cmd === 'stats' || cmd === 'status') {
        return { ok: true, ...(await handleStatsCommand({ chatId, replyToMessageId: messageId })) };
      }
      if (cmd === 'revenue' || cmd === 'doanhthu') {
        return { ok: true, ...(await handleRevenueCommand({ chatId, replyToMessageId: messageId })) };
      }
      if (cmd === 'user' || cmd === 'hocvien') {
        return { ok: true, ...(await handleUserLookup({ chatId, rawUsername: args, replyToMessageId: messageId })) };
      }
      if (cmd === 'reply') {
        const parts = /^(\S+)\s+([\s\S]+)$/.exec(args);
        if (!parts) {
          await sendReply({
            chatId,
            text: '⚠️ Cú pháp: <code>/reply &lt;fb_id&gt; &lt;nội dung phản hồi&gt;</code>',
            replyToMessageId: messageId
          });
          return { ok: true, handled: true, command: 'reply', invalidArgs: true };
        }
        return {
          ok: true,
          ...(await handleFeedbackReply({
            chatId,
            feedbackId: parts[1],
            replyText: parts[2],
            actorLabel,
            replyToMessageId: messageId
          }))
        };
      }
      if (cmd === 'backup') {
        return { ok: true, ...(await handleBackupCommand({ chatId, replyToMessageId: messageId })) };
      }
      return { ok: true, handled: false, command: cmd };
    }

    // Native swipe-reply to a feedback alert message
    const repliedText = String(msg.reply_to_message?.text || msg.reply_to_message?.caption || '');
    const fbId = extractFeedbackIdFromText(repliedText);
    if (fbId) {
      return {
        ok: true,
        ...(await handleFeedbackReply({
          chatId,
          feedbackId: fbId,
          replyText: rawText,
          actorLabel,
          replyToMessageId: messageId
        }))
      };
    }

    return { ok: true, handled: false };
  };

  const handleUpdate = async (update) => {
    if (!update || typeof update !== 'object') {
      return { ok: true, ignored: 'invalid_update' };
    }
    if (update.callback_query) {
      return handleCallbackQuery(update.callback_query);
    }
    if (update.message) {
      return handleTextMessage(update.message);
    }
    return { ok: true, handled: false, ignored: 'unsupported_update' };
  };

  return {
    handleUpdate,
    handleCallbackQuery,
    handleTextMessage
  };
}
