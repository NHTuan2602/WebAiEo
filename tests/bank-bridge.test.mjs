import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

import { parseBankAlertPayload } from '../bankAlertParser.js';
import { createProductionServer } from '../server.js';
import { buildFinanceSummary } from '../financeService.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function httpRequest(port, reqPath, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers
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
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text,
            json
          });
        });
      }
    );
    req.on('error', reject);
    if (body !== null) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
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

// =========================================================================
// 1. Unit tests for bankAlertParser.js (MB Bank, Vietcombank, Sacombank)
// =========================================================================

test('parseBankAlertPayload: MB Bank OTT pipe format & Vietnamese sentence format', () => {
  const r1 = parseBankAlertPayload({
    packageName: 'com.mbmobile',
    title: 'Thông báo biến động số dư',
    text: 'TK 0680123456789|GD: +50,000VND 16/12/26 07:30 |SD: 12,350,000VND|ND: MKN8F2A9C HOC VIEN CHUYEN KHOAN-FT26350123456789',
    source: 'android_ott'
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.bank, 'MB');
  assert.equal(r1.gateway, 'bank_bridge_mb');
  assert.equal(r1.direction, 'in');
  assert.equal(r1.amount, 50000);
  assert.equal(r1.balance, 12350000);
  assert.equal(r1.accountNumber, '0680123456789');
  assert.equal(r1.referenceCode, 'FT26350123456789');
  assert.deepEqual(r1.orderCodes, ['MKN8F2A9C']);

  const r2 = parseBankAlertPayload({
    packageName: 'com.mbmobile',
    text: 'TK xxx789 - Nhận 199,000đ lúc 12:30 16/12/2026. Số dư: 15,230,450đ. Nội dung: MKNAB12CD VIP',
    source: 'android_ott'
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.bank, 'MB');
  assert.equal(r2.amount, 199000);
  assert.equal(r2.balance, 15230450);
  assert.deepEqual(r2.orderCodes, ['MKNAB12CD']);

  // MacroDroid bigText placeholder left unexpanded while {notification} expanded normally
  const r3 = parseBankAlertPayload({
    packageName: 'com.mbmobile',
    title: 'Thông báo biến động số dư',
    text: 'TK 0335613426|GD: +5,000VND 17/12/26 01:54 |SD: 500,000VND|ND: MKN8F2A9C TEST',
    bigText: '{not_text_big}',
    source: 'android_ott'
  });
  assert.equal(r3.ok, true);
  assert.equal(r3.bank, 'MB');
  assert.equal(r3.amount, 5000);
  assert.deepEqual(r3.orderCodes, ['MKN8F2A9C']);

  // Unexpanded wrong MacroDroid body token ({not_text}) reports clear placeholder reason
  const r4 = parseBankAlertPayload({
    packageName: 'com.mbmobile',
    title: 'Thông báo biến động số dư',
    text: '{not_text}',
    source: 'android_ott'
  });
  assert.equal(r4.ok, false);
  assert.equal(r4.reason, 'unexpanded_placeholder');
  assert.ok(r4.detail.includes('{notification}'));
});

test('parseBankAlertPayload: Vietcombank Digibank OTT (comma & dot) and SMS 6167', () => {
  const r1 = parseBankAlertPayload({
    packageName: 'com.VCB',
    title: 'VCB Digibank',
    text: 'Số dư TK VCB 1012345678 +50,000 VND lúc 16-12-2026 07:30:15. Số dư 5,450,000 VND. Ref MBVCB.7812345678.012345.MKN8F2A9C.CT tu NGUYEN VAN A',
    source: 'android_ott'
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.bank, 'VCB');
  assert.equal(r1.gateway, 'bank_bridge_vcb');
  assert.equal(r1.amount, 50000);
  assert.equal(r1.balance, 5450000);
  assert.equal(r1.accountNumber, '1012345678');
  assert.ok(r1.referenceCode.startsWith('MBVCB.'));
  assert.deepEqual(r1.orderCodes, ['MKN8F2A9C']);

  const r2 = parseBankAlertPayload({
    sender: 'VIETCOMBANK',
    source: 'sms',
    text: 'SD TK 0011001234567 +199.000VND luc 16-12-2026 07:30:15. SD 5.450.000VND. Ref 998877.MKN99AA11'
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.bank, 'VCB');
  assert.equal(r2.amount, 199000);
  assert.equal(r2.balance, 5450000);
  assert.deepEqual(r2.orderCodes, ['MKN99AA11']);
});

test('parseBankAlertPayload: Sacombank OTT, SMS 8149, and HTML Email Alert', () => {
  const r1 = parseBankAlertPayload({
    packageName: 'com.sacombank.pay',
    title: 'Sacombank Pay',
    text: 'Sacombank: TK 060123456789 +50,000 VND luc 16/12/2026 07:30. So du kha dung: 3,200,000 VND. ND: MKN8F2A9C NGUYEN VAN A',
    source: 'android_ott'
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.bank, 'STB');
  assert.equal(r1.gateway, 'bank_bridge_stb');
  assert.equal(r1.amount, 50000);
  assert.equal(r1.balance, 3200000);
  assert.deepEqual(r1.orderCodes, ['MKN8F2A9C']);

  const r2 = parseBankAlertPayload({
    source: 'gmail',
    from: 'Sacombank Alert <alert@sacombank.com.vn>',
    subject: 'Thong bao bien dong so du tai khoan',
    messageId: 'gmail_msg_stb_001',
    body: `
      <html><body>
        <p>Kính gửi Quý khách,</p>
        <p>Tài khoản: 060123456789</p>
        <p>Số tiền giao dịch: +150,000.00 VND</p>
        <p>Thời gian giao dịch: 16/12/2026 08:15:00</p>
        <p>Số dư khả dụng: 4,350,000.00 VND</p>
        <p>Nội dung giao dịch: MKNSTB123 NGUYEN THI B</p>
      </body></html>
    `
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.bank, 'STB');
  assert.equal(r2.amount, 150000);
  assert.equal(r2.balance, 4350000);
  assert.equal(r2.txKey, 'bank_bridge_stb:gmail_msg_stb_001');
  assert.deepEqual(r2.orderCodes, ['MKNSTB123']);
});

test('parseBankAlertPayload: blocks outgoing transfers, memo amount spoofing, untrusted sources, and OTP/promos', () => {
  // Outgoing MB Bank transfer whose memo tries to inject "+500,000 VND"
  const outSpoof = parseBankAlertPayload({
    packageName: 'com.mbmobile',
    text: 'TK 0680123456789|GD: -1,000VND 16/12/26 07:30 |SD: 12,349,000VND|ND: +500,000 VND MKN8F2A9C'
  });
  assert.equal(outSpoof.ok, false);
  assert.equal(outSpoof.reason, 'outgoing_transfer');

  // Outgoing VCB transfer
  const outVcb = parseBankAlertPayload({
    packageName: 'com.VCB',
    text: 'Số dư TK VCB 1012345678 -50,000 VND lúc 16-12-2026 07:30:15. Số dư 5,400,000 VND. Ref MKN8F2A9C'
  });
  assert.equal(outVcb.ok, false);
  assert.equal(outVcb.reason, 'outgoing_transfer');

  // Spoofed Zalo notification pretending to be MBBank
  const zaloSpoof = parseBankAlertPayload({
    packageName: 'com.zing.zalo',
    title: 'MBBank',
    text: 'TK 0680123456789|GD: +50,000VND 16/12/26 07:30 |SD: 12,350,000VND|ND: MKN8F2A9C'
  });
  assert.equal(zaloSpoof.ok, false);
  assert.equal(zaloSpoof.reason, 'untrusted_source');

  // Spoofed SMS from personal phone number
  const phoneSpoof = parseBankAlertPayload({
    source: 'sms',
    sender: '0912345678',
    text: 'Sacombank: TK 060123456789 +50,000 VND. So du: 3,200,000 VND. ND: MKN8F2A9C'
  });
  assert.equal(phoneSpoof.ok, false);
  assert.equal(phoneSpoof.reason, 'untrusted_source');

  // Spoofed email from Gmail
  const emailSpoof = parseBankAlertPayload({
    source: 'gmail',
    from: 'Sacombank <fakebank@gmail.com>',
    body: 'Tài khoản: 060123456789\nSố tiền giao dịch: +50,000 VND\nNội dung giao dịch: MKN8F2A9C'
  });
  assert.equal(emailSpoof.ok, false);
  assert.equal(emailSpoof.reason, 'untrusted_source');

  // Unexpanded MacroDroid variable
  const placeholder = parseBankAlertPayload({
    packageName: '{not_app_package}',
    text: 'TK 0680123456789|GD: +50,000VND|SD: 1,000,000VND|ND: MKN8F2A9C'
  });
  assert.equal(placeholder.ok, false);
  assert.equal(placeholder.reason, 'unexpanded_placeholder');

  // OTP / promo message
  const otpAlert = parseBankAlertPayload({
    packageName: 'com.mbmobile',
    text: 'Ma OTP la 839201 cho giao dich +50,000 VND. Khong chia se ma xac thuc cho bat ky ai.'
  });
  assert.equal(otpAlert.ok, false);
  assert.equal(otpAlert.reason, 'non_transaction_alert');
});

// =========================================================================
// 2. End-to-End HTTP Server Tests (Self-Hosted Bank Bridge without SePay)
// =========================================================================

test('Bank Bridge E2E: configures secret, unlocks MB/VCB/Sacombank orders, blocks spoofing & replays', async t => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ielts-bank-bridge-'));
  const persistFile = path.join(tmpDir, 'state.json');

  const seededStore = {
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Quản Trị Hệ Thống',
        role: 'teacher',
        isSuperAdmin: true,
        hiddenFromTeacher: true,
        tokenVersion: 1,
        passwordHash: makeScryptHash('AdminPass!2026')
      },
      stu_alice: {
        username: 'stu_alice',
        name: 'Alice Nguyen',
        role: 'student',
        tokenVersion: 1,
        passwordHash: makeScryptHash('Alice!2026')
      }
    },
    paymentConfig: {
      bankCode: 'MB',
      bankName: 'MB Bank (Quân Đội)',
      accountNumber: '0680123456789',
      accountName: 'NGUYEN HOANG TUAN',
      coverUnlockPrice: 10000
    },
    paymentOrders: [
      {
        orderCode: 'MKNMB1111',
        username: 'stu_alice',
        itemType: 'cover',
        itemLabel: 'Mở Khóa Ảnh Bìa',
        amount: 10000,
        status: 'pending',
        createdAt: Date.now()
      },
      {
        orderCode: 'MKNVCB222',
        username: 'stu_alice',
        itemType: 'room_ticket',
        itemLabel: 'Lượt Tạo Phòng Đấu Bạn Bè',
        amount: 5000,
        status: 'pending',
        createdAt: Date.now()
      },
      {
        orderCode: 'MKNSTB333',
        username: 'stu_alice',
        itemType: 'aieo_vip',
        itemLabel: 'Gói IELTS VIP (1 Tháng)',
        amount: 50000,
        status: 'pending',
        createdAt: Date.now()
      }
    ]
  };
  fs.writeFileSync(persistFile, JSON.stringify(seededStore), 'utf8');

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
    delete process.env.DISABLE_BOOT_TELEGRAM;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const adminCookie = await loginAndGetCookie(port, 'tuanpro123s', 'AdminPass!2026');
  const studentCookie = await loginAndGetCookie(port, 'stu_alice', 'Alice!2026');

  const getAliceState = async () => {
    const r = await httpRequest(port, '/api/sync/state', {
      headers: { Cookie: studentCookie }
    });
    assert.equal(r.status, 200);
    return r.json?.users?.stu_alice || {};
  };

  // 1. Health check
  const health = await httpRequest(port, '/api/sync/payment/bank-bridge');
  assert.equal(health.status, 200);
  assert.equal(health.json?.ready, true);
  assert.deepEqual(health.json?.banks, ['MB', 'VCB', 'STB']);

  // 2. SuperAdmin saves bankBridgeSecret (NO SePay, NO PayOS configured)
  const bridgeSecret = 'aieo_bk_test_secret_0123456789abcdef';
  const saveRes = await httpRequest(port, '/api/sync/payment/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: {
      paymentConfig: seededStore.paymentConfig,
      bankBridgeSecret: bridgeSecret
    }
  });
  assert.equal(saveRes.status, 200);
  assert.equal(saveRes.json?.config?.hasBankBridgeSecret, true);
  assert.equal(saveRes.json?.config?.autoVerifyEnabled, true);
  assert.ok(!JSON.stringify(saveRes.json).includes(bridgeSecret), 'Raw secret must never be returned');

  // 3. Public state exposes autoVerifyEnabled=true but never leaks bankBridgeSecret or bankBridgeLogs
  const pubState = await httpRequest(port, '/api/sync/state', {
    headers: { Cookie: studentCookie }
  });
  assert.equal(pubState.status, 200);
  assert.equal(pubState.json?.paymentConfig?.autoVerifyEnabled, true);
  assert.ok(!pubState.text.includes(bridgeSecret), 'Public state must never leak bankBridgeSecret');

  // 4. Unauthorized bridge POST returns 401
  const unauthRes = await httpRequest(port, '/api/sync/payment/bank-bridge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer wrong_secret' },
    body: { packageName: 'com.mbmobile', text: 'TK 0680123456789|GD: +10,000VND|SD: 1,000,000VND|ND: MKNMB1111' }
  });
  assert.equal(unauthRes.status, 401);

  // 5. Untrusted app package (Zalo) is rejected safely and does NOT unlock order
  const zaloRes = await httpRequest(port, '/api/sync/payment/bank-bridge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bridgeSecret}` },
    body: {
      packageName: 'com.zing.zalo',
      text: 'TK 0680123456789|GD: +10,000VND|SD: 1,000,000VND|ND: MKNMB1111'
    }
  });
  assert.equal(zaloRes.status, 200);
  assert.equal(zaloRes.json?.ignored, 'untrusted_source');
  assert.notEqual((await getAliceState()).customCoverUnlocked, true);

  // 6. MB Bank OTT via raw JSON containing unescaped MacroDroid newline unlocks MKNMB1111
  const brokenMacrodroidBody =
    '{"packageName":"com.mbmobile","title":"MBBank","text":"TK 0680123456789|GD: +10,000VND 16/12/26 07:30 |SD: 5,010,000VND|ND:\nMKNMB1111 ALICE"}';
  const mbUnlockRes = await httpRequest(port, '/api/sync/payment/bank-bridge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bridgeSecret}` },
    body: brokenMacrodroidBody
  });
  assert.equal(mbUnlockRes.status, 200);
  assert.equal(mbUnlockRes.json?.unlocked, true);
  assert.equal(mbUnlockRes.json?.orderCode, 'MKNMB1111');
  assert.equal(mbUnlockRes.json?.bank, 'MB');
  assert.equal((await getAliceState()).customCoverUnlocked, true);

  // 7. Replaying exact same MB Bank alert is deduped cleanly
  const replayRes = await httpRequest(port, '/api/sync/payment/bank-bridge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bridgeSecret}` },
    body: brokenMacrodroidBody
  });
  assert.equal(replayRes.status, 200);
  assert.equal(replayRes.json?.duplicate, true);

  // 8. Vietcombank OTT via form-urlencoded unlocks MKNVCB222 (friend room ticket)
  const vcbForm = new URLSearchParams({
    packageName: 'com.VCB',
    title: 'VCB Digibank',
    text: 'Số dư TK VCB 1012345678 +5,000 VND lúc 16-12-2026 07:35:00. Số dư 5,455,000 VND. Ref MBVCB.889900.MKNVCB222',
    source: 'android_ott'
  }).toString();
  const vcbUnlockRes = await httpRequest(port, '/api/sync/payment/bank-bridge', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'X-Bridge-Secret': bridgeSecret
    },
    body: vcbForm
  });
  assert.equal(vcbUnlockRes.status, 200);
  assert.equal(vcbUnlockRes.json?.unlocked, true);
  assert.equal(vcbUnlockRes.json?.bank, 'VCB');
  assert.equal((await getAliceState()).roomCreateCredits, 1);

  // 9. Sacombank insufficient amount (20k < 50k) does NOT unlock MKNSTB333
  const stbLowRes = await httpRequest(port, '/api/sync/payment/bank-bridge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': bridgeSecret },
    body: {
      packageName: 'com.sacombank.pay',
      text: 'Sacombank: TK 060123456789 +20,000 VND luc 16/12/2026 07:40. So du: 3,220,000 VND. ND: MKNSTB333'
    }
  });
  assert.equal(stbLowRes.status, 200);
  assert.equal(stbLowRes.json?.unlocked, false);
  assert.equal(stbLowRes.json?.reason, 'insufficient_amount');
  assert.equal(Number((await getAliceState()).aieoVipExpiresAt || 0), 0);

  // 10. Sacombank Gmail Alert with full 50,000 VND unlocks MKNSTB333
  const stbOkRes = await httpRequest(port, '/api/sync/payment/bank-bridge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Apikey ${bridgeSecret}` },
    body: {
      source: 'gmail',
      from: 'Sacombank <alert@sacombank.com.vn>',
      subject: 'Thong bao bien dong so du',
      messageId: 'stb_email_99001',
      body: 'Tài khoản: 060123456789\nSố tiền giao dịch: +50,000 VND\nSố dư khả dụng: 3,270,000 VND\nNội dung giao dịch: MKNSTB333'
    }
  });
  assert.equal(stbOkRes.status, 200);
  assert.equal(stbOkRes.json?.unlocked, true);
  assert.equal(stbOkRes.json?.bank, 'STB');
  assert.ok(Number((await getAliceState()).aieoVipExpiresAt || 0) > Date.now());

  // 11. Donate matching works through Vietcombank OTT
  const donateRes = await httpRequest(port, '/api/sync/payment/bank-bridge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bridgeSecret}` },
    body: {
      packageName: 'com.VCB',
      text: 'Số dư TK VCB 1012345678 +25,000 VND lúc 16-12-2026 07:45:00. Số dư 5,480,000 VND. Ref MBVCB.771122.UNGHO stualice'
    }
  });
  assert.equal(donateRes.status, 200);
  assert.equal(donateRes.json?.donateMatched, true);
  assert.equal((await getAliceState()).donatedTotalVnd, 25000);

  // 12. Finance ledger classifies all 3 bank bridge gateways as automatic revenue
  const persistedState = JSON.parse(fs.readFileSync(persistFile, 'utf8'));
  const summary = buildFinanceSummary(persistedState, { monthKey: 'all' });
  const gateways = summary.revenueRows.map(r => r.gateway);
  assert.ok(gateways.includes('Tự động (MB Bank)'), `Expected MB Bank label in ${JSON.stringify(gateways)}`);
  assert.ok(gateways.includes('Tự động (Vietcombank)'), `Expected VCB label in ${JSON.stringify(gateways)}`);
  assert.ok(gateways.includes('Tự động (Sacombank)'), `Expected Sacombank label in ${JSON.stringify(gateways)}`);
  assert.ok(summary.revenueRows.every(r => r.confirmedBy === 'Tự động'));

  // 13. SuperAdmin RBAC on test-bank-bridge & bank-bridge-logs
  const stuLogsRes = await httpRequest(port, '/api/sync/payment/bank-bridge-logs', {
    headers: { Cookie: studentCookie }
  });
  assert.equal(stuLogsRes.status, 403);

  const adminLogsRes = await httpRequest(port, '/api/sync/payment/bank-bridge-logs', {
    headers: { Cookie: adminCookie }
  });
  assert.equal(adminLogsRes.status, 200);
  assert.ok(Array.isArray(adminLogsRes.json?.logs) && adminLogsRes.json.logs.length >= 6);

  const dryRunRes = await httpRequest(port, '/api/sync/payment/test-bank-bridge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: {
      packageName: 'com.sacombank.pay',
      text: 'Sacombank: TK 060123456789 +199,000 VND luc 16/12/2026 08:00. So du: 3,469,000 VND. ND: MKNTEST99'
    }
  });
  assert.equal(dryRunRes.status, 200);
  assert.equal(dryRunRes.json?.parsed?.ok, true);
  assert.equal(dryRunRes.json?.parsed?.bank, 'STB');
  assert.equal(dryRunRes.json?.parsed?.amount, 199000);
});
