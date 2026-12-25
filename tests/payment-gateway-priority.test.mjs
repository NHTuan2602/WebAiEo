import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createProductionServer } from '../server.js';
import {
  normalizePaymentConfig,
  resolvePaymentGatewayMode
} from '../src/constants/profileCustomization.js';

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
          } catch {
            // non-JSON
          }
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
  const cookieHeader = setCookies.map(c => c.split(';')[0]).join('; ');
  assert.ok(cookieHeader.length > 0, 'Expected session cookie');
  return cookieHeader;
}

test('resolvePaymentGatewayMode prioritizes direct personal bank over PayOS by default', () => {
  const legacyCfg = normalizePaymentConfig({
    bankCode: 'MB',
    accountNumber: '0335613426',
    accountName: 'NGUYEN HOANG TUAN'
  });
  assert.equal(legacyCfg.preferredGateway, 'direct');

  // 1. Personal bank + Bank Bridge + full PayOS keys -> direct_bridge wins (NO PayOS)
  const bridgeAndPayos = resolvePaymentGatewayMode(legacyCfg, {
    bankBridgeSecret: 'aieo_bk_secret_1234567890',
    payosClientId: 'cid',
    payosApiKey: 'akey',
    payosChecksumKey: 'ckey'
  });
  assert.equal(bridgeAndPayos.useDirectPersonal, true);
  assert.equal(bridgeAndPayos.usePayos, false);
  assert.equal(bridgeAndPayos.activeGateway, 'direct_bridge');
  assert.equal(bridgeAndPayos.autoVerifyEnabled, true);

  // 2. Personal bank + SePay + full PayOS keys -> direct_sepay wins
  const sepayAndPayos = resolvePaymentGatewayMode(legacyCfg, {
    sepayApiKey: 'sepay_live_key',
    payosClientId: 'cid',
    payosApiKey: 'akey',
    payosChecksumKey: 'ckey'
  });
  assert.equal(sepayAndPayos.useDirectPersonal, true);
  assert.equal(sepayAndPayos.usePayos, false);
  assert.equal(sepayAndPayos.activeGateway, 'direct_sepay');
  assert.equal(sepayAndPayos.autoVerifyEnabled, true);

  // 3. Personal bank WITHOUT bridge/SePay + leftover PayOS keys -> direct_manual wins, autoVerify=false
  const manualAndPayos = resolvePaymentGatewayMode(legacyCfg, {
    payosClientId: 'cid',
    payosApiKey: 'akey',
    payosChecksumKey: 'ckey'
  });
  assert.equal(manualAndPayos.useDirectPersonal, true);
  assert.equal(manualAndPayos.usePayos, false);
  assert.equal(manualAndPayos.activeGateway, 'direct_manual');
  assert.equal(manualAndPayos.autoVerifyEnabled, false);

  // 4. NO personal bank + full PayOS keys -> falls back cleanly to PayOS
  const payosOnly = resolvePaymentGatewayMode(
    { bankCode: '', accountNumber: '', customQrUrl: '' },
    { payosClientId: 'cid', payosApiKey: 'akey', payosChecksumKey: 'ckey' }
  );
  assert.equal(payosOnly.useDirectPersonal, false);
  assert.equal(payosOnly.usePayos, true);
  assert.equal(payosOnly.activeGateway, 'payos');
  assert.equal(payosOnly.autoVerifyEnabled, true);

  // 5. Admin explicitly picks preferredGateway='payos' + full PayOS keys -> PayOS active
  const optInPayos = resolvePaymentGatewayMode(
    { ...legacyCfg, preferredGateway: 'payos' },
    {
      bankBridgeSecret: 'aieo_bk_secret_1234567890',
      payosClientId: 'cid',
      payosApiKey: 'akey',
      payosChecksumKey: 'ckey'
    }
  );
  assert.equal(optInPayos.useDirectPersonal, false);
  assert.equal(optInPayos.usePayos, true);
  assert.equal(optInPayos.activeGateway, 'payos');
  assert.equal(optInPayos.autoVerifyEnabled, true);

  // 6. Custom static QR image always beats PayOS even if preferredGateway='payos'
  const customQrWins = resolvePaymentGatewayMode(
    { ...legacyCfg, preferredGateway: 'payos', customQrUrl: 'https://example.com/my-qr.png' },
    { payosClientId: 'cid', payosApiKey: 'akey', payosChecksumKey: 'ckey' }
  );
  assert.equal(customQrWins.useDirectPersonal, true);
  assert.equal(customQrWins.usePayos, false);
});

test('E2E: /payment/create-order uses direct personal bank over PayOS & strips stale PayOS QR', async t => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-gateway-prio-'));
  const persistFile = path.join(tmpDir, 'sync-state.json');
  const bridgeSecret = 'aieo_bk_priority_secret_9876543210';
  const now = Date.now();

  const seededStore = {
    version: 1,
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Admin Tuấn',
        passwordHash: makeScryptHash('AdminPass!2026'),
        role: 'teacher',
        isSuperAdmin: true,
        tokenVersion: 1
      },
      stu_buyer: {
        username: 'stu_buyer',
        name: 'Hoc Vien Mua Do',
        passwordHash: makeScryptHash('Buyer!2026'),
        role: 'student',
        tokenVersion: 1
      }
    },
    paymentConfig: {
      bankCode: 'MB',
      bankName: 'MB Bank (Quân Đội)',
      accountNumber: '0335613426',
      accountName: 'NGUYEN HOANG TUAN',
      coverUnlockPrice: 10000,
      friendRoomTicketPrice: 5000
      // Intentionally omit preferredGateway to verify backwards-compat default ('direct')
    },
    paymentSecrets: {
      bankBridgeSecret: bridgeSecret,
      sepayApiKey: '',
      payosClientId: 'fake-payos-client-id',
      payosApiKey: 'fake-payos-api-key',
      payosChecksumKey: 'fake-payos-checksum-key'
    },
    paymentOrders: [
      {
        id: `ord_${now}_STALE1`,
        orderCode: 'MKNSTALE1',
        numericOrderCode: 123456789,
        username: 'stu_buyer',
        itemType: 'cover',
        itemId: '',
        itemLabel: 'Ảnh Nền Riêng (1 Tháng)',
        amount: 10000,
        status: 'pending',
        createdAt: now,
        expiresAt: now + 25 * 60 * 1000,
        paidAt: 0,
        paidAmount: 0,
        txId: '',
        gateway: '',
        // Simulate an order created before the fix that cached PayOS QR data
        payosQrDataUrl: 'data:image/png;base64,OLD_PAYOS_QR',
        payosCheckoutUrl: 'https://pay.payos.vn/web/stale-link',
        payosAccountNumber: 'VQRQ_PAYOS_VIRTUAL',
        payosAccountName: 'PAYOS INTERMEDIARY'
      }
    ]
  };
  fs.writeFileSync(persistFile, JSON.stringify(seededStore), 'utf8');

  let payosFetchCalls = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const href = String(url || '');
    if (href.includes('api-merchant.payos.vn')) {
      payosFetchCalls += 1;
      return new Response(
        JSON.stringify({
          code: '00',
          desc: 'success',
          data: {
            paymentLinkId: 'mock_payos_link_1',
            checkoutUrl: 'https://pay.payos.vn/web/mock_payos_link_1',
            qrCode: '00020101021238570010A000000727012700069704220113VQRQMOCK000010208QRIBFTTA5303704540450005802VN6304ABCD',
            bin: '970422',
            accountNumber: 'VQRQMOCK00001',
            accountName: 'PAYOS VIRTUAL ACCOUNT',
            description: 'MKNMOCK'
          }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return origFetch(url, opts);
  };

  process.env.DISABLE_BOOT_TELEGRAM = '1';
  const server = createProductionServer({
    persistFile,
    port: 0,
    host: '127.0.0.1',
    notifier: {
      notifyCriticalError: async () => ({ ok: true }),
      notifyServerStarted: async () => ({ ok: true })
    }
  });
  await new Promise(resolve => server.once('listening', resolve));
  const port = server.address().port;

  t.after(async () => {
    globalThis.fetch = origFetch;
    delete process.env.DISABLE_BOOT_TELEGRAM;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const adminCookie = await loginAndGetCookie(port, 'tuanpro123s', 'AdminPass!2026');
  const studentCookie = await loginAndGetCookie(port, 'stu_buyer', 'Buyer!2026');

  // 1. Existing stale pending order (cover) must strip PayOS fields and NOT call PayOS
  const staleRes = await httpRequest(port, '/api/sync/payment/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
    body: { itemType: 'cover' }
  });
  assert.equal(staleRes.status, 200);
  assert.equal(payosFetchCalls, 0, 'Must never call PayOS when direct personal bank is prioritized');
  assert.equal(staleRes.json?.order?.orderCode, 'MKNSTALE1');
  assert.equal(staleRes.json?.order?.payosQrDataUrl, undefined);
  assert.equal(staleRes.json?.order?.payosCheckoutUrl, undefined);
  assert.equal(staleRes.json?.order?.payosAccountNumber, undefined);
  assert.equal(staleRes.json?.paymentConfig?.activeGateway, 'direct_bridge');
  assert.equal(staleRes.json?.paymentConfig?.useDirectPersonalGateway, true);
  assert.equal(staleRes.json?.paymentConfig?.usePayosGateway, false);
  assert.equal(staleRes.json?.paymentConfig?.autoVerifyEnabled, true);

  // 2. GET /payment/order also strips stale PayOS display fields under direct mode
  const pollRes = await httpRequest(port, '/api/sync/payment/order?code=MKNSTALE1', {
    headers: { Cookie: studentCookie }
  });
  assert.equal(pollRes.status, 200);
  assert.equal(pollRes.json?.order?.payosQrDataUrl, undefined);
  assert.equal(pollRes.json?.order?.payosCheckoutUrl, undefined);

  // 3. Brand new order (room_ticket) must NOT call PayOS even with all 3 PayOS keys saved
  const freshRes = await httpRequest(port, '/api/sync/payment/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
    body: { itemType: 'room_ticket' }
  });
  assert.equal(freshRes.status, 200);
  assert.equal(payosFetchCalls, 0, 'New order must skip PayOS and use direct personal VietQR');
  const roomOrderCode = freshRes.json?.order?.orderCode;
  assert.ok(/^MKN[A-Z0-9]{6}$/.test(roomOrderCode));
  assert.equal(freshRes.json?.order?.payosQrDataUrl, undefined);
  assert.equal(freshRes.json?.order?.payosCheckoutUrl, undefined);

  // 4. Direct personal Bank Bridge unlocks the room_ticket order with zero intermediary
  const bridgeUnlock = await httpRequest(port, '/api/sync/payment/bank-bridge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bridgeSecret}` },
    body: {
      packageName: 'com.mbmobile',
      text: `TK 0335613426|GD: +5,000VND 25/12/26 10:00|SD: 9,005,000VND|ND: ${roomOrderCode} STUBUYER`
    }
  });
  assert.equal(bridgeUnlock.status, 200);
  assert.equal(bridgeUnlock.json?.unlocked, true);
  assert.equal(bridgeUnlock.json?.orderCode, roomOrderCode);

  // 5. If Admin explicitly switches preferredGateway='payos', PayOS opt-in still works
  const switchPayosRes = await httpRequest(port, '/api/sync/payment/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: {
      paymentConfig: {
        ...seededStore.paymentConfig,
        preferredGateway: 'payos'
      }
    }
  });
  assert.equal(switchPayosRes.status, 200);
  assert.equal(switchPayosRes.json?.config?.preferredGateway, 'payos');
  assert.equal(switchPayosRes.json?.config?.activeGateway, 'payos');
  assert.equal(switchPayosRes.json?.config?.usePayosGateway, true);

  const payosOrderRes = await httpRequest(port, '/api/sync/payment/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
    body: { itemType: 'gacha_wish_1' }
  });
  assert.equal(payosOrderRes.status, 200);
  assert.equal(payosFetchCalls, 1, 'PayOS must only be called when Admin explicitly opts into PayOS');
  assert.ok(String(payosOrderRes.json?.order?.payosQrDataUrl || '').startsWith('data:image/png;base64,'));
  assert.equal(payosOrderRes.json?.order?.payosCheckoutUrl, 'https://pay.payos.vn/web/mock_payos_link_1');

  // 6. Switching back to 'direct' immediately restores direct personal bank priority
  const switchDirectRes = await httpRequest(port, '/api/sync/payment/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: {
      paymentConfig: {
        ...seededStore.paymentConfig,
        preferredGateway: 'direct'
      }
    }
  });
  assert.equal(switchDirectRes.status, 200);
  assert.equal(switchDirectRes.json?.config?.activeGateway, 'direct_bridge');
  assert.equal(switchDirectRes.json?.config?.useDirectPersonalGateway, true);
});
