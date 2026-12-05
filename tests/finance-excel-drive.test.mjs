import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';

import {
  buildFinanceSummary,
  generateFinanceExcelBuffer,
  pushFinanceExcelToDrive
} from '../financeService.js';
import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

test('1. Finance ledger & ExcelJS .xlsx generation: seeds Gemini Pro 132k + API $6 + Railway $5 and computes Thu-Chi accurately', async () => {
  const store = {
    paymentTransactions: [
      {
        id: 'ptx_1',
        orderCode: 'ORD1001',
        username: 'hs01',
        userName: 'Nguyễn Minh',
        itemType: 'real_exam',
        itemLabel: 'Combo 5 lượt Thực Chiến',
        amount: 350_000,
        status: 'paid',
        gateway: 'sepay',
        paidAt: Date.UTC(2026, 11, 5, 4, 0, 0), // 2026-12-05 11:00 VN
        createdAt: Date.UTC(2026, 11, 5, 4, 0, 0)
      },
      {
        id: 'ptx_2',
        orderCode: 'ORD1002',
        username: 'hs02',
        userName: 'Trần Lan',
        itemType: 'vip',
        itemLabel: 'Gói AIEO VIP',
        amount: 200_000,
        status: 'paid',
        gateway: 'payos',
        paidAt: Date.UTC(2026, 11, 5, 6, 0, 0),
        createdAt: Date.UTC(2026, 11, 5, 6, 0, 0)
      },
      {
        id: 'ptx_pending',
        username: 'hs03',
        amount: 999_000,
        status: 'reported', // must NOT be counted as paid revenue
        gateway: 'manual_request',
        createdAt: Date.UTC(2026, 11, 5, 7, 0, 0)
      },
      {
        id: 'ptx_wallet',
        username: 'hs01',
        amount: 100_000,
        status: 'paid',
        gateway: 'credit_wallet', // must NOT double-count combo credit spend
        paidAt: Date.UTC(2026, 11, 5, 8, 0, 0)
      }
    ]
  };

  const summary = buildFinanceSummary(store, { monthKey: '2026-12' });
  assert.equal(summary.totals.totalRevenueVnd, 550_000);
  // 132,000 + (6 * 25,500 = 153,000) + (5 * 25,500 = 127,500) = 412,500 VND
  assert.equal(summary.totals.totalExpenseVnd, 412_500);
  assert.equal(summary.totals.netProfitVnd, 137_500);
  assert.equal(summary.expensesCatalog.length, 3);

  // Generate real .xlsx buffer & parse back with ExcelJS
  const { buffer, fileName } = await generateFinanceExcelBuffer(store, { monthKey: '2026-12' });
  assert.equal(fileName, 'ThuChi-IELTS-2026-12.xlsx');
  assert.equal(buffer[0], 0x50); // 'P'
  assert.equal(buffer[1], 0x4b); // 'K' (valid ZIP/XLSX)

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheetNames = wb.worksheets.map(w => w.name);
  assert.deepEqual(sheetNames, ['Tổng Quan', 'Chi Tiết Thu', 'Theo Tài Khoản Nạp', 'Chi Tiết Chi']);

  const wsRev = wb.getWorksheet('Chi Tiết Thu');
  assert.equal(wsRev.getCell('D2').value, '@hs02');
  assert.equal(wsRev.getCell('G2').value, 200_000); // newest first
  assert.equal(wsRev.getCell('D3').value, '@hs01');
  assert.equal(wsRev.getCell('G3').value, 350_000);

  const wsAcc = wb.getWorksheet('Theo Tài Khoản Nạp');
  assert.equal(wsAcc.getCell('B2').value, '@hs01'); // sorted by highest totalAmountVnd
  assert.equal(wsAcc.getCell('E2').value, 350_000);
  assert.equal(wsAcc.getCell('B3').value, '@hs02');
  assert.equal(wsAcc.getCell('E3').value, 200_000);

  // Mock Google Apps Script webhook upload
  let capturedBody = null;
  const pushRes = await pushFinanceExcelToDrive(store, {
    monthKey: '2026-12',
    webhookUrl: 'https://script.google.com/macros/s/mock/exec',
    secret: 'test-secret',
    fetchImpl: async (_url, opts) => {
      capturedBody = JSON.parse(opts.body);
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, fileId: 'drv_123', fileName: capturedBody.fileName, url: 'https://drive.google.com/file/d/drv_123/view' })
      };
    }
  });
  assert.equal(pushRes.ok, true);
  assert.equal(pushRes.fileId, 'drv_123');
  assert.equal(capturedBody.secret, 'test-secret');
  assert.equal(capturedBody.fileName, 'ThuChi-IELTS-2026-12.xlsx');
  assert.ok(Buffer.from(capturedBody.fileBase64, 'base64').length === buffer.length);
});

test('2. Admin Finance HTTP endpoints: RBAC 403 for students, Admin CRUD & binary .xlsx download work', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-fin-test-'));
  const tmpStateFile = path.join(tmpDir, 'sync-state.json');

  fs.writeFileSync(
    tmpStateFile,
    JSON.stringify({
      version: 1,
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
        student_demo: {
          username: 'student_demo',
          name: 'Học Viên',
          role: 'student',
          tokenVersion: 1,
          passwordHash: makeScryptHash('StudentPass!2026')
        }
      },
      paymentTransactions: [],
      tests: [],
      attempts: []
    }),
    'utf8'
  );

  process.env.DISABLE_BOOT_TELEGRAM = '1';
  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile: tmpStateFile,
    notifier: createTelegramNotifier({ getConfig: () => ({ botToken: '', chatId: '', threadId: '' }) })
  });
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const loginAs = async (username, password) => {
    const r = await fetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    return (r.headers.get('set-cookie') || '').split(';')[0];
  };

  try {
    const adminCookie = await loginAs('tuanpro123s', 'AdminPass!2026');
    const studentCookie = await loginAs('student_demo', 'StudentPass!2026');

    // Student blocked with 403
    assert.equal((await fetch(`${baseUrl}/api/sync/admin/finance`, { headers: { Cookie: studentCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/sync/admin/finance/export-xlsx`, { headers: { Cookie: studentCookie } })).status, 403);

    // Admin fetches seeded finance summary (3 default expenses)
    const finRes = await fetch(`${baseUrl}/api/sync/admin/finance?month=2026-12`, { headers: { Cookie: adminCookie } });
    assert.equal(finRes.status, 200);
    const finJson = await finRes.json();
    assert.equal(finJson.ok, true);
    assert.equal(finJson.totals.totalExpenseVnd, 412_500);

    // Admin adds a new one-time expense (Domain 250k)
    const addRes = await fetch(`${baseUrl}/api/sync/admin/finance/expense`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        monthKey: '2026-12',
        expense: { name: 'Tên miền .vn', amount: 250_000, currency: 'VND', frequency: 'one_time', dateKey: '2026-12-05' }
      })
    });
    assert.equal(addRes.status, 200);
    const addJson = await addRes.json();
    assert.equal(addJson.summary.totals.totalExpenseVnd, 662_500);

    // Admin downloads binary Excel (.xlsx)
    const xlsxRes = await fetch(`${baseUrl}/api/sync/admin/finance/export-xlsx?month=2026-12`, { headers: { Cookie: adminCookie } });
    assert.equal(xlsxRes.status, 200);
    assert.match(xlsxRes.headers.get('content-type') || '', /spreadsheetml\.sheet/);
    const buf = Buffer.from(await xlsxRes.arrayBuffer());
    assert.equal(buf[0], 0x50);
    assert.equal(buf[1], 0x4b);
  } finally {
    delete process.env.DISABLE_BOOT_TELEGRAM;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
