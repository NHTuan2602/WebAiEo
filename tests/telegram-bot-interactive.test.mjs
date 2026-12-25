import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createProductionServer } from '../server.js';
import {
  computeTelegramWebhookSecret,
  createTelegramNotifier
} from '../telegramNotifier.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function httpRequest(port, reqPath, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const rawBody =
      body === null || body === undefined
        ? null
        : typeof body === 'string'
        ? body
        : JSON.stringify(body);
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers: {
          ...(rawBody ? { 'Content-Length': Buffer.byteLength(rawBody) } : {}),
          ...headers
        }
      },
      res => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {}
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (rawBody) req.write(rawBody);
    req.end();
  });
}

async function loginAndGetCookie(port, username, password) {
  const res = await httpRequest(port, '/api/sync/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { username, password }
  });
  assert.equal(res.status, 200, `Login failed for ${username}: ${res.text}`);
  const setCookies = Array.isArray(res.headers['set-cookie']) ? res.headers['set-cookie'] : [];
  return setCookies.map(c => c.split(';')[0]).join('; ');
}

test('Interactive Telegram Admin Bot: 1-click approve, 2-step reject, feedback reply, commands, and security', async t => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-tg-bot-'));
  const persistFile = path.join(tmpDir, 'state.json');
  const botToken = '123456:TEST_BOT_TOKEN';
  const adminChatId = '999888777';
  const expectedSecret = computeTelegramWebhookSecret(botToken);

  const apiCalls = [];
  let nextMsgId = 100;
  const mockNotifier = createTelegramNotifier({
    getConfig: () => ({ botToken, chatId: adminChatId, threadId: '' }),
    fetchImpl: async (url, opts) => {
      const method = String(url).split('/').pop();
      const body = JSON.parse(opts.body || '{}');
      apiCalls.push({ method, body });
      const messageId = method === 'sendMessage' ? ++nextMsgId : body.message_id || null;
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, result: { message_id: messageId } })
      };
    }
  });

  const seededStore = {
    version: 1,
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Admin Tuấn',
        role: 'teacher',
        isSuperAdmin: true,
        tokenVersion: 1,
        passwordHash: makeScryptHash('AdminPass!2026')
      },
      hv_minh: {
        username: 'hv_minh',
        name: 'Trần Minh',
        role: 'student',
        tokenVersion: 1,
        passwordHash: makeScryptHash('MinhPass!2026')
      }
    },
    paymentConfig: {
      bankCode: 'MB',
      accountNumber: '0335613426',
      accountName: 'NGUYEN HOANG TUAN',
      aieoVipPrice: 50000,
      coverUnlockPrice: 15000
    },
    paymentOrders: [
      {
        id: 'ord_vip_1',
        orderCode: 'MKNVIP111',
        username: 'hv_minh',
        itemType: 'aieo_vip',
        itemId: '',
        itemLabel: 'Gói IELTS VIP (1 Tháng Full Quyền)',
        amount: 50000,
        status: 'pending',
        createdAt: Date.now(),
        expiresAt: Date.now() + 30 * 60 * 1000
      }
    ]
  };
  fs.writeFileSync(persistFile, JSON.stringify(seededStore), 'utf8');

  process.env.DISABLE_BOOT_TELEGRAM = '1';
  const server = createProductionServer({
    persistFile,
    port: 0,
    host: '127.0.0.1',
    notifier: mockNotifier
  });
  await new Promise(resolve => server.once('listening', resolve));
  const port = server.address().port;

  t.after(async () => {
    delete process.env.DISABLE_BOOT_TELEGRAM;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const studentCookie = await loginAndGetCookie(port, 'hv_minh', 'MinhPass!2026');
  const sendWebhook = (update, secret = expectedSecret) =>
    httpRequest(port, '/api/sync/telegram/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(secret ? { 'X-Telegram-Bot-Api-Secret-Token': secret } : {})
      },
      body: update
    });

  // 1. Security: missing or invalid webhook secret returns 401
  const noSecretRes = await sendWebhook({ message: { chat: { id: adminChatId }, text: '/pending' } }, '');
  assert.equal(noSecretRes.status, 401);
  const badSecretRes = await sendWebhook({ message: { chat: { id: adminChatId }, text: '/pending' } }, 'wrong_secret');
  assert.equal(badSecretRes.status, 401);

  // 2. Security: valid secret from unauthorized chat is ignored safely
  const unauthChatRes = await sendWebhook({
    message: {
      message_id: 1,
      chat: { id: 111222333 },
      from: { id: 111222333, first_name: 'Stranger' },
      text: '/pending'
    }
  });
  assert.equal(unauthChatRes.status, 200);
  assert.equal(unauthChatRes.json?.ignored, 'unauthorized_chat');
  assert.equal(apiCalls.length, 0);

  // 3. Student reports manual bank transfer for IELTS VIP -> alert includes inline approve/reject buttons
  const reqVipRes = await httpRequest(port, '/api/sync/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
    body: { type: 'REQUEST_COVER_UNLOCK', payload: { itemType: 'aieo_vip' } }
  });
  assert.equal(reqVipRes.status, 200);
  await new Promise(r => setTimeout(r, 30));

  const vipAlert = apiCalls.find(
    c => c.method === 'sendMessage' && String(c.body.text).includes('[BÁO CHUYỂN KHOẢN]')
  );
  assert.ok(vipAlert, 'Expected Telegram pending transfer alert');
  const vipButtons = vipAlert.body.reply_markup?.inline_keyboard?.flat() || [];
  const approveBtn = vipButtons.find(b => String(b.callback_data).startsWith('pay_ok:'));
  const rejectBtn = vipButtons.find(b => String(b.callback_data).startsWith('pay_no:'));
  assert.ok(approveBtn && rejectBtn, 'Expected approve and reject inline buttons');
  const vipTxId = approveBtn.callback_data.slice('pay_ok:'.length);

  // 4. Admin taps "Duyệt & Mở khóa ngay" on Telegram -> unlocks VIP & updates order to paid
  const approveRes = await sendWebhook({
    callback_query: {
      id: 'cb_approve_1',
      from: { id: 999888777, first_name: 'Tuấn', username: 'tuanadmin' },
      message: {
        message_id: 101,
        chat: { id: Number(adminChatId) },
        text: vipAlert.body.text
      },
      data: approveBtn.callback_data
    }
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.json?.approved, true);

  const afterApproveState = await httpRequest(port, '/api/sync/state', {
    headers: { Cookie: studentCookie }
  });
  const firstVipExpiry = Number(afterApproveState.json?.users?.hv_minh?.aieoVipExpiresAt || 0);
  assert.ok(firstVipExpiry > Date.now(), 'Expected IELTS VIP to be activated immediately');

  const persistedAfterApprove = JSON.parse(fs.readFileSync(persistFile, 'utf8'));
  const paidTx = persistedAfterApprove.paymentTransactions.find(t => t.id === vipTxId);
  assert.equal(paidTx?.status, 'paid');
  const paidOrder = persistedAfterApprove.paymentOrders.find(o => o.orderCode === 'MKNVIP111');
  assert.equal(paidOrder?.status, 'paid');
  assert.equal(paidOrder?.gateway, 'telegram_approve');

  const editCall = apiCalls.find(c => c.method === 'editMessageText' && c.body.message_id === 101);
  assert.ok(editCall && String(editCall.body.text).includes('ĐÃ DUYỆT QUA TELEGRAM'));
  assert.deepEqual(editCall.body.reply_markup, { inline_keyboard: [] });

  // 5. Idempotency: tapping approve a second time does NOT double-extend VIP
  const doubleTapRes = await sendWebhook({
    callback_query: {
      id: 'cb_approve_2',
      from: { id: 999888777, first_name: 'Tuấn' },
      message: { message_id: 101, chat: { id: Number(adminChatId) }, text: vipAlert.body.text },
      data: approveBtn.callback_data
    }
  });
  assert.equal(doubleTapRes.status, 200);
  assert.equal(doubleTapRes.json?.alreadyPaid, true);
  const afterDoubleTap = await httpRequest(port, '/api/sync/state', {
    headers: { Cookie: studentCookie }
  });
  assert.equal(Number(afterDoubleTap.json?.users?.hv_minh?.aieoVipExpiresAt || 0), firstVipExpiry);

  // 6. 2-Step Rejection flow: pay_no -> pay_back -> pay_no -> pay_no_c
  apiCalls.length = 0;
  const reqCoverRes = await httpRequest(port, '/api/sync/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
    body: { type: 'REQUEST_COVER_UNLOCK', payload: { itemType: 'cover', renew: true } }
  });
  assert.equal(reqCoverRes.status, 200);
  await new Promise(r => setTimeout(r, 30));

  const coverAlert = apiCalls.find(c => c.method === 'sendMessage');
  const coverRejectBtn = coverAlert.body.reply_markup.inline_keyboard.flat().find(b => b.callback_data.startsWith('pay_no:'));
  const coverTxId = coverRejectBtn.callback_data.slice('pay_no:'.length);

  // First click shows confirmation prompt without deleting transaction
  const promptRes = await sendWebhook({
    callback_query: {
      id: 'cb_no_1',
      from: { id: 999888777, first_name: 'Tuấn' },
      message: { message_id: 102, chat: { id: Number(adminChatId) }, text: coverAlert.body.text },
      data: `pay_no:${coverTxId}`
    }
  });
  assert.equal(promptRes.json?.action, 'pay_no_prompt');
  const markupConfirm = apiCalls.find(c => c.method === 'editMessageReplyMarkup' && c.body.message_id === 102);
  assert.ok(markupConfirm.body.reply_markup.inline_keyboard.flat().some(b => b.callback_data === `pay_no_c:${coverTxId}`));

  // Cancel returns original buttons
  const backRes = await sendWebhook({
    callback_query: {
      id: 'cb_back_1',
      from: { id: 999888777, first_name: 'Tuấn' },
      message: { message_id: 102, chat: { id: Number(adminChatId) }, text: coverAlert.body.text },
      data: `pay_back:${coverTxId}`
    }
  });
  assert.equal(backRes.json?.action, 'pay_back');

  // Confirm rejection deletes pending tx & clears student's pending flag
  const rejectConfirmRes = await sendWebhook({
    callback_query: {
      id: 'cb_no_confirm',
      from: { id: 999888777, first_name: 'Tuấn' },
      message: { message_id: 102, chat: { id: Number(adminChatId) }, text: coverAlert.body.text },
      data: `pay_no_c:${coverTxId}`
    }
  });
  assert.equal(rejectConfirmRes.json?.rejected, true);
  const afterRejectPersisted = JSON.parse(fs.readFileSync(persistFile, 'utf8'));
  assert.equal(afterRejectPersisted.paymentTransactions.some(t => t.id === coverTxId), false);
  assert.equal(afterRejectPersisted.users.hv_minh.coverUnlockRequestedAt, 0);

  // 7. Native swipe-reply to feedback message saves reply into store.adminFeedbacks
  apiCalls.length = 0;
  await httpRequest(port, '/api/sync/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
    body: {
      type: 'SUBMIT_ADMIN_FEEDBACK',
      payload: { category: 'feature', isPrivate: false, content: 'Cho thêm nút nghe chậm Speaking ạ!' }
    }
  });
  await new Promise(r => setTimeout(r, 30));
  const fbAlert = apiCalls.find(c => c.method === 'sendMessage' && String(c.body.text).includes('[GÓP Ý MỚI]'));
  assert.ok(fbAlert, 'Expected feedback alert with fb_id');
  const fbIdMatch = /\b(fb_[a-zA-Z0-9_]+)\b/.exec(fbAlert.body.text);
  assert.ok(fbIdMatch, 'Expected feedback ID inside Telegram alert');

  const swipeReplyRes = await sendWebhook({
    message: {
      message_id: 50,
      chat: { id: Number(adminChatId) },
      from: { id: 999888777, first_name: 'Admin Tuấn' },
      text: 'Ok em, tuần này anh cập nhật nhé!',
      reply_to_message: { text: fbAlert.body.text }
    }
  });
  assert.equal(swipeReplyRes.status, 200);
  assert.equal(swipeReplyRes.json?.ok, true);
  assert.equal(swipeReplyRes.json?.feedbackId, fbIdMatch[1]);

  const afterFbPersisted = JSON.parse(fs.readFileSync(persistFile, 'utf8'));
  const fbRecord = afterFbPersisted.adminFeedbacks.find(f => f.id === fbIdMatch[1]);
  assert.ok(fbRecord.messages.some(m => m.isAdmin && m.text === 'Ok em, tuần này anh cập nhật nhé!'));

  // 8. Admin slash commands: /help, /pending, /stats, /revenue, /user
  const runCmd = async (text) => {
    apiCalls.length = 0;
    const r = await sendWebhook({
      message: {
        message_id: ++nextMsgId,
        chat: { id: Number(adminChatId) },
        from: { id: 999888777, first_name: 'Admin Tuấn' },
        text
      }
    });
    assert.equal(r.status, 200);
    const reply = apiCalls.find(c => c.method === 'sendMessage');
    assert.ok(reply, `Expected reply for command ${text}`);
    return reply.body;
  };

  const helpReply = await runCmd('/help');
  assert.ok(helpReply.text.includes('/pending') && helpReply.reply_markup?.inline_keyboard?.length === 2);

  const pendingReply = await runCmd('/pending');
  assert.ok(pendingReply.text.includes('không có đơn'));

  const statsReply = await runCmd('/stats');
  assert.ok(statsReply.text.includes('TRẠNG THÁI HỆ THỐNG'));

  const revReply = await runCmd('/revenue');
  assert.ok(revReply.text.includes('BÁO CÁO THU CHI') && revReply.text.includes('50.000đ'));

  const userReply = await runCmd('/user hv_minh');
  assert.ok(userReply.text.includes('@hv_minh') && userReply.text.includes('Trần Minh'));
});
