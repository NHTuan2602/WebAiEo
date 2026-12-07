import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { attachSyncMiddleware, createPersistentSyncStore } from '../syncPlugin.js';
import { createTelegramNotifier } from '../telegramNotifier.js';

function makeScryptHash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

test('Telegram notifier sends formatted alerts on student purchases, donations, vouchers, and feedback', async () => {
  const sentMessages = [];
  const notifier = createTelegramNotifier({
    getConfig: () => ({ botToken: 'test-bot-token', chatId: '999888777', threadId: '' }),
    fetchImpl: async (_url, opts) => {
      const parsed = JSON.parse(opts.body);
      sentMessages.push(parsed.text);
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, result: { message_id: sentMessages.length } })
      };
    }
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-tele-pf-'));
  const { store } = createPersistentSyncStore(path.join(tmpDir, 'state.json'));

  store.users.hv_an = {
    username: 'hv_an',
    name: 'Nguyễn An',
    role: 'student',
    tokenVersion: 1,
    realExamCredits: 2,
    passwordHash: makeScryptHash('StudentPass!2026')
  };
  store.tests = [
    {
      id: 'real-test-1',
      title: 'Cambridge 19 Full Test 1',
      visibility: 'public',
      testMode: 'full_exam',
      priceVnd: 20000
    }
  ];
  store.vouchers = [
    {
      code: 'IELTSFREE3',
      kind: 'vip_days',
      value: 3,
      label: 'Tặng 3 ngày VIP',
      maxUses: 10,
      usedCount: 0,
      usedBy: [],
      active: true
    }
  ];

  const middlewares = [];
  const sseClients = new Set();
  attachSyncMiddleware(
    { use: (route, fn) => middlewares.push({ route, fn }) },
    store,
    sseClients,
    () => {},
    { notifier }
  );

  const server = http.createServer((req, res) => {
    const rawUrl = req.url || '/';
    const pathname = rawUrl.split('?')[0];
    const match = middlewares.find(m => pathname === m.route || pathname.startsWith(m.route + '/'));
    if (match) {
      req.originalUrl = rawUrl;
      req.url = rawUrl.slice(match.route.length) || '/';
      match.fn(req, res, () => {
        res.statusCode = 404;
        res.end('Not found');
      });
      return;
    }
    res.statusCode = 404;
    res.end('Not found');
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const loginRes = await fetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'hv_an', password: 'StudentPass!2026' })
    });
    assert.equal(loginRes.status, 200);
    const cookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];

    const act = async (type, payload) => {
      const r = await fetch(`${baseUrl}/api/sync/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ type, payload })
      });
      assert.equal(r.status, 200);
      return r.json();
    };

    // 1. Student reports buying VIP package
    await act('REQUEST_COVER_UNLOCK', { itemType: 'aieo_vip' });
    await new Promise(r => setTimeout(r, 20));
    assert.ok(sentMessages.some(m => m.includes('[BÁO CHUYỂN KHOẢN]') && m.includes('@hv_an') && m.includes('IELTS VIP')));

    // 2. Student donates with a note (HTML escaped)
    await act('REPORT_DONATE_PAYMENT', { amount: 25000, note: 'Cảm ơn cô <3' });
    await new Promise(r => setTimeout(r, 20));
    assert.ok(sentMessages.some(m => m.includes('Ủng hộ tùy tâm') && m.includes('Cảm ơn cô &lt;3')));

    // 3. Student redeems 1 combo credit to unlock a test
    await act('REDEEM_REAL_EXAM_CREDIT', { testId: 'real-test-1' });
    await new Promise(r => setTimeout(r, 20));
    assert.ok(sentMessages.some(m => m.includes('[MỞ ĐỀ BẰNG COMBO]') && m.includes('Cambridge 19 Full Test 1')));

    // 4. Student redeems a voucher
    await act('REDEEM_VOUCHER', { code: 'IELTSFREE3' });
    await new Promise(r => setTimeout(r, 20));
    assert.ok(sentMessages.some(m => m.includes('[ĐỔI VOUCHER]') && m.includes('IELTSFREE3')));

    // 5. Student submits feedback
    await act('SUBMIT_ADMIN_FEEDBACK', {
      category: 'feature',
      isPrivate: true,
      content: 'Em muốn có thêm chế độ dark mode cho Reading <test>!'
    });
    await new Promise(r => setTimeout(r, 20));
    assert.ok(
      sentMessages.some(
        m =>
          m.includes('[GÓP Ý MỚI]') &&
          m.includes('Đề xuất tính năng') &&
          m.includes('Riêng tư') &&
          m.includes('&lt;test&gt;')
      )
    );

    // 6. Student replies in the same feedback thread
    const fbId = store.adminFeedbacks[0]?.id;
    assert.ok(fbId);
    await act('REPLY_ADMIN_FEEDBACK', {
      feedbackId: fbId,
      text: 'Cảm ơn thầy cô đã xem góp ý ạ!'
    });
    await new Promise(r => setTimeout(r, 20));
    assert.ok(
      sentMessages.some(
        m => m.includes('[PHẢN HỒI GÓP Ý]') && m.includes('Cảm ơn thầy cô đã xem góp ý ạ!')
      )
    );

    assert.equal(sentMessages.length, 6);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
