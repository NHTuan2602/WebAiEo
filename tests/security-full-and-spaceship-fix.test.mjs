import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import ExcelJS from 'exceljs';

import { createProductionServer } from '../server.js';
import { isBlockedInternalSmtpHost } from '../mailService.js';
import { generateFinanceExcelBuffer, sanitizeExcelCellString } from '../financeService.js';
import { sanitizeCambridgeHtml } from '../src/utils/htmlSanitizer.js';
import { isProtectedWorkState } from '../src/utils/appVersionGuard.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function createSeededState() {
  const users = {
    tuanpro123s: {
      username: 'tuanpro123s',
      name: 'Quản Trị Hệ Thống',
      role: 'teacher',
      isSuperAdmin: true,
      hiddenFromTeacher: true,
      tokenVersion: 1,
      passwordHash: makeScryptHash('AdminPass!2026')
    },
    teacher_a: {
      username: 'teacher_a',
      name: 'Ms. Như A',
      role: 'teacher',
      tokenVersion: 1,
      passwordHash: makeScryptHash('TeacherA!2026')
    },
    teacher_b: {
      username: 'teacher_b',
      name: 'Ms. Như B',
      role: 'teacher',
      tokenVersion: 1,
      passwordHash: makeScryptHash('TeacherB!2026')
    },
    stu_legacy4: {
      username: 'stu_legacy4',
      name: 'Học Viên Cũ 4 Ký Tự',
      role: 'student',
      tokenVersion: 1,
      passwordHash: makeScryptHash('1234')
    },
    stu_alice: {
      username: 'stu_alice',
      name: 'Alice',
      role: 'student',
      tokenVersion: 1,
      purchasedTestIds: ['test_paid_100k'],
      passwordHash: makeScryptHash('Alice!2026')
    },
    stu_bob: {
      username: 'stu_bob',
      name: 'Bob',
      role: 'student',
      tokenVersion: 1,
      passwordHash: makeScryptHash('BobPass!2026')
    },
    prompt_hacker: {
      username: 'prompt_hacker',
      name: 'Prompt Prefix Tester',
      role: 'student',
      tokenVersion: 1,
      passwordHash: makeScryptHash('Prompt!2026')
    },
    guest_u1: {
      username: 'guest_u1',
      name: 'Khách 1',
      role: 'student',
      isGuest: true,
      tokenVersion: 1,
      passwordHash: makeScryptHash('GuestPass!2026')
    }
  };

  // Seed 30 classroom students sharing 1 Wi-Fi IP
  for (let i = 1; i <= 30; i += 1) {
    const uname = `cls_stu_${String(i).padStart(2, '0')}`;
    users[uname] = {
      username: uname,
      name: `Học Viên Lớp ${i}`,
      role: 'student',
      tokenVersion: 1,
      passwordHash: makeScryptHash('ClassPass!2026')
    };
  }

  return {
    version: 100,
    catalogVersion: 10,
    liveVersion: 20,
    gameVersion: 10,
    seeded: true,
    users,
    classes: {
      cls_vip: { id: 'cls_vip', name: 'Lớp VIP 7.5', studentUsernames: ['stu_alice'] }
    },
    tests: [
      {
        id: 'test_private_1',
        title: 'Private Draft Exam',
        visibility: 'private',
        testMode: 'single_skill',
        focusSkill: 'listening',
        listening: { audioUrl: '/api/sync/audio/spk_prompt_private_audio', tracks: [], questions: [] }
      },
      {
        id: 'test_class_only',
        title: 'Class VIP Only Exam',
        visibility: 'public',
        assignedClassIds: ['cls_vip'],
        testMode: 'single_skill',
        focusSkill: 'reading',
        reading: { passages: [], questions: [] }
      },
      {
        id: 'test_paid_100k',
        title: 'Paid Real Exam 100k',
        visibility: 'public',
        testMode: 'full_exam',
        examCategory: 'real_exam',
        priceVnd: 100000,
        maxAttempts: 1,
        listening: { audioUrl: '/api/sync/audio/spk_prompt_paid_audio', tracks: [], questions: [] }
      },
      {
        id: 'test_password_locked',
        title: 'Password Locked Exam',
        visibility: 'public',
        testMode: 'single_skill',
        focusSkill: 'reading',
        examPassword: 'CLASS-SECRET-2026',
        reading: { passages: [], questions: [] }
      },
      {
        id: 'test_future_open',
        title: 'Future Scheduled Exam',
        visibility: 'public',
        testMode: 'single_skill',
        focusSkill: 'reading',
        openAt: Date.now() + 3600_000,
        reading: { passages: [], questions: [] }
      },
      {
        id: 'test_expired_lock',
        title: 'Expired Deadline Exam',
        visibility: 'public',
        testMode: 'single_skill',
        focusSkill: 'reading',
        scheduleMode: 'deadline_lock',
        dueAt: Date.now() - 3600_000,
        reading: { passages: [], questions: [] }
      },
      {
        id: 'test_max1_public',
        title: 'One-Attempt Public Reading',
        visibility: 'public',
        testMode: 'single_skill',
        focusSkill: 'reading',
        maxAttempts: 1,
        reading: { passages: [], questions: [] }
      },
      {
        id: 'test_public_free_listening',
        title: 'Public Free Listening',
        visibility: 'public',
        testMode: 'single_skill',
        focusSkill: 'listening',
        priceVnd: 0,
        listening: { audioUrl: '/api/sync/audio/spk_prompt_public_free_1', tracks: [], questions: [] }
      }
    ],
    attempts: [
      {
        id: 'att_existing_max1',
        testId: 'test_max1_public',
        studentId: 'stu_bob',
        submittedAt: '15/12/2026, 09:00:00'
      }
    ],
    rooms: {
      '101010': {
        pin: '101010',
        name: 'Phòng Chờ Bảo Mật',
        pass: 'roomsecret',
        status: 'LOBBY',
        maxPlayers: 30,
        lobbyPlayers: {
          teacher_a: { username: 'teacher_a', name: 'Ms. Như A', role: 'teacher', ready: true, approved: true }
        },
        liveMatch: {},
        players: {}
      },
      '202020': {
        pin: '202020',
        name: 'Phòng Đang Đấu',
        pass: 'playpass',
        status: 'PLAYING',
        startedAt: Date.now() - 5000,
        matchId: 'match_202020_1',
        maxPlayers: 30,
        lobbyPlayers: {
          stu_alice: { username: 'stu_alice', name: 'Alice', role: 'student', ready: true, approved: true }
        },
        liveMatch: {},
        players: {}
      },
      '303030': {
        pin: '303030',
        name: 'Phòng Lớp 30 Bạn',
        pass: '',
        status: 'PLAYING',
        startedAt: Date.now() - 2000,
        matchId: 'match_303030_class',
        maxPlayers: 30,
        lobbyPlayers: Object.fromEntries(
          Array.from({ length: 30 }, (_, i) => {
            const u = `cls_stu_${String(i + 1).padStart(2, '0')}`;
            return [u, { username: u, name: `Học Viên Lớp ${i + 1}`, role: 'student', ready: true, approved: true }];
          })
        ),
        liveMatch: {},
        players: {}
      }
    }
  };
}

async function bootTestEnv() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-sec-full-'));
  const tmpStateFile = path.join(tmpDir, 'lexiprep-sync-state.json');
  fs.writeFileSync(tmpStateFile, JSON.stringify(createSeededState()), 'utf8');

  let telegramAlerts = 0;
  const mockNotifier = {
    notifyCriticalError: async () => {
      telegramAlerts += 1;
      return { ok: true };
    },
    notifyServerStarted: async () => ({ ok: true })
  };

  process.env.DISABLE_BOOT_TELEGRAM = '1';
  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile: tmpStateFile,
    notifier: mockNotifier
  });
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const loginAs = async (username, password) => {
    const res = await fetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json().catch(() => ({}));
    const cookie = (res.headers.get('set-cookie') || '').split(';')[0];
    return { status: res.status, data, cookie };
  };

  const cleanup = async () => {
    delete process.env.DISABLE_BOOT_TELEGRAM;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  };

  return {
    baseUrl,
    port,
    tmpDir,
    tmpStateFile,
    loginAs,
    getTelegramAlertCount: () => telegramAlerts,
    cleanup
  };
}

test('Part A: Space Shooter stability guards (TRANSITION protection, stale snapshot rejection, host-pull safety, malformed vocab safety)', () => {
  // 1. appVersionGuard protects TRANSITION as well as PLAYING and COUNTDOWN
  assert.equal(isProtectedWorkState({ view: 'GAME_ARENA', gameSubState: 'PLAYING' }), true);
  assert.equal(isProtectedWorkState({ view: 'GAME_ARENA', gameSubState: 'COUNTDOWN' }), true);
  assert.equal(isProtectedWorkState({ view: 'GAME_ARENA', gameSubState: 'TRANSITION' }), true);
  assert.equal(isProtectedWorkState({ view: 'GAME_ARENA', gameSubState: 'JOIN' }), false);

  // 2. Static contract checks on App.jsx & GameArena.jsx fixes
  const appSrc = fs.readFileSync(path.resolve('src/App.jsx'), 'utf8');
  assert.match(appSrc, /snapScope === 'game' && typeof snap\.gameVersion === 'number' && snap\.gameVersion < lastGameVersionRef\.current/);
  assert.match(appSrc, /snapScope === 'live' && typeof snap\.liveVersion === 'number' && snap\.liveVersion < lastLiveVersionRef\.current/);
  assert.match(appSrc, /activeSub === 'TRANSITION'/);
  assert.match(appSrc, /Array\.isArray\(q\.distractors\)/);
  assert.match(appSrc, /arr\.length > 140/);

  const arenaSrc = fs.readFileSync(path.resolve('src/pages/GameArena.jsx'), 'utf8');
  assert.match(arenaSrc, /curSub === 'TRANSITION'/);
  assert.match(arenaSrc, /String\(activeQuestion\.word \|\| ''\)/);
});

test('Part B [Items 5, 6, 11, 12]: Unit checks for AI HTML XSS sanitizer, firebase removal, SMTP SSRF validator, and Excel Formula Injection', async () => {
  // Item 5: XSS sanitization preserves <style>, classes, <table> while stripping scripts/events/js-urls
  const maliciousHtml = `
    <!doctype html>
    <html>
      <head>
        <style>.cambridge-table { border-collapse: collapse; } body { font-family: serif; }</style>
        <meta http-equiv="refresh" content="0;url=https://evil.example">
        <base href="https://evil.example/">
        <script>alert(document.cookie)</script>
      </head>
      <body onload="fetch('//evil.example')">
        <table class="cambridge-table"><tr><td onclick="evil()">Question 1</td></tr></table>
        <a href="javascript:alert(1)">Bad link</a>
        <img src="x" onerror="alert(2)">
        <iframe src="https://evil.example"></iframe>
        <object data="data:text/html,<script>alert(3)</script>"></object>
        <embed src="evil.swf">
      </body>
    </html>
  `;
  const cleanHtml = sanitizeCambridgeHtml(maliciousHtml);
  assert.equal(/<script/i.test(cleanHtml), false, 'Must strip <script>');
  assert.equal(/<iframe/i.test(cleanHtml), false, 'Must strip <iframe>');
  assert.equal(/<object/i.test(cleanHtml), false, 'Must strip <object>');
  assert.equal(/<embed/i.test(cleanHtml), false, 'Must strip <embed>');
  assert.equal(/<base/i.test(cleanHtml), false, 'Must strip <base>');
  assert.equal(/http-equiv/i.test(cleanHtml), false, 'Must strip meta refresh');
  assert.equal(/\bon(?:load|click|error)\s*=/i.test(cleanHtml), false, 'Must strip inline event handlers');
  assert.equal(/javascript:/i.test(cleanHtml), false, 'Must neutralize javascript: URLs');
  assert.match(cleanHtml, /<style>[\s\S]*\.cambridge-table[\s\S]*<\/style>/, 'Must preserve <style> and CSS classes');
  assert.match(cleanHtml, /<table class="cambridge-table">/, 'Must preserve <table> layout');

  const extractorSrc = fs.readFileSync(path.resolve('src/components/teacher/AiExamExtractorPanel.jsx'), 'utf8');
  assert.match(extractorSrc, /sandbox=""/);
  assert.match(extractorSrc, /sanitizeCambridgeHtml/);

  // Item 6: firebase removed from package.json
  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
  assert.equal(pkg.dependencies?.firebase, undefined, 'firebase must be uninstalled');

  // Item 11: SMTP SSRF validator & fetch AbortSignal.timeout
  for (const blocked of [
    'localhost',
    '127.0.0.1',
    '127.255.0.1',
    '10.0.0.5',
    '172.16.0.1',
    '192.168.1.10',
    '169.254.169.254',
    '::1',
    '::ffff:127.0.0.1',
    'metadata.google.internal',
    'redis.internal',
    'printer.local'
  ]) {
    assert.equal(isBlockedInternalSmtpHost(blocked), true, `Must block internal host: ${blocked}`);
  }
  assert.equal(isBlockedInternalSmtpHost('smtp.gmail.com'), false);
  assert.equal(isBlockedInternalSmtpHost('smtp-relay.brevo.com'), false);

  const mailSrc = fs.readFileSync(path.resolve('mailService.js'), 'utf8');
  assert.match(mailSrc, /AbortSignal\.timeout\(/);

  // Item 12: Excel formula injection neutralized while keeping SUM formulas & numeric cells intact
  assert.equal(sanitizeExcelCellString('=CMD|" /C calc"!A0'), '\'=CMD|" /C calc"!A0');
  assert.equal(sanitizeExcelCellString('+SUM(A1:A2)'), '\'+SUM(A1:A2)');
  assert.equal(sanitizeExcelCellString('-2+3'), '\'-2+3');
  assert.equal(sanitizeExcelCellString('@SUM(1,1)'), '\'@SUM(1,1)');
  assert.equal(sanitizeExcelCellString('Nguyễn Văn An'), 'Nguyễn Văn An');

  const finStore = {
    paymentTransactions: [
      {
        id: 'ptx_inj_1',
        orderCode: '=1+1',
        username: 'hs01',
        userName: '=HYPERLINK("https://evil.example","Click")',
        itemLabel: '+2+3',
        note: '@SUM(1,2)',
        amount: 150_000,
        status: 'paid',
        gateway: 'sepay',
        paidAt: Date.UTC(2026, 11, 5, 4, 0, 0),
        createdAt: Date.UTC(2026, 11, 5, 4, 0, 0)
      }
    ]
  };
  const { buffer } = await generateFinanceExcelBuffer(finStore, { monthKey: '2026-12' });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const wsRev = wb.getWorksheet('Chi Tiết Thu');
  assert.equal(wsRev.getCell('C2').value, "'=1+1");
  assert.equal(wsRev.getCell('E2').value, '\'=HYPERLINK("https://evil.example","Click")');
  assert.equal(wsRev.getCell('F2').value, "'+2+3");
  assert.equal(wsRev.getCell('G2').value, 150_000, 'Numeric amount column must stay numeric');
  assert.equal(wsRev.getCell('J2').value, "'@SUM(1,2)");
  assert.equal(wsRev.getCell('G3').value?.formula, 'SUM(G2:G2)', 'Intentional SUM formula row must remain intact');
});

test('Part A + B [Items 1–4, 7–11, 13]: Full Server E2E security & 30-student classroom Wi-Fi SSE/Space Shooter stress test', async () => {
  const env = await bootTestEnv();
  const { baseUrl, port, tmpDir, loginAs, getTelegramAlertCount, cleanup } = env;

  const openSseStreams = [];
  const openSse = (cookie = '') =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/sync/stream',
          method: 'GET',
          headers: cookie ? { Cookie: cookie } : {}
        },
        res => {
          openSseStreams.push({ req, res });
          resolve({ status: res.statusCode, res, req });
        }
      );
      req.on('error', reject);
      req.end();
    });

  try {
    const adminCookie = (await loginAs('tuanpro123s', 'AdminPass!2026')).cookie;
    const teacherACookie = (await loginAs('teacher_a', 'TeacherA!2026')).cookie;
    const aliceCookie = (await loginAs('stu_alice', 'Alice!2026')).cookie;
    const bobCookie = (await loginAs('stu_bob', 'BobPass!2026')).cookie;
    const promptHackerCookie = (await loginAs('prompt_hacker', 'Prompt!2026')).cookie;
    const guestCookie = (await loginAs('guest_u1', 'GuestPass!2026')).cookie;

    // --- ITEM 13: HSTS header on HTTPS + min password 6 + legacy 4-char password login still works ---
    const httpsHealth = await fetch(`${baseUrl}/health`, {
      headers: { 'x-forwarded-proto': 'https' }
    });
    assert.equal(httpsHealth.status, 200);
    assert.match(httpsHealth.headers.get('strict-transport-security') || '', /max-age=31536000/);

    const legacyLogin = await loginAs('stu_legacy4', '1234');
    assert.equal(legacyLogin.status, 200, 'Legacy 4-char password account MUST still log in');

    const regShort = await fetch(`${baseUrl}/api/sync/auth/register-guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'new_guest_short', name: 'Short', password: '12345' })
    });
    assert.equal(regShort.status, 400, 'New registration with <6 char password must be rejected');

    const chgShort = await fetch(`${baseUrl}/api/sync/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: legacyLogin.cookie },
      body: JSON.stringify({ oldPassword: '1234', newPassword: '54321' })
    });
    assert.equal(chgShort.status, 400, 'Changing password to <6 chars must be rejected');

    const resetShort = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherACookie },
      body: JSON.stringify({
        type: 'RESET_USER_PASSWORD',
        payload: { username: 'stu_legacy4', password: '1234' }
      })
    });
    assert.equal(resetShort.status, 400, 'Resetting password to <6 chars must be rejected');

    // --- ITEM 1 & 10: Room authz, mass assignment, inviteToken binding, safeFallbackRoom, KICK revokes invite ---
    // Non-member cannot self-insert via UPDATE_LOBBY_PLAYER fallbackPlayer
    const spoofUpdateLobby = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({
        type: 'UPDATE_LOBBY_PLAYER',
        payload: {
          pin: '101010',
          username: 'stu_bob',
          fallbackPlayer: { username: 'stu_bob', approved: true, isHost: true, role: 'teacher' },
          patch: { approved: true, isHost: true, role: 'teacher' }
        }
      })
    });
    assert.equal(spoofUpdateLobby.status, 403);

    // Non-member cannot send chat via SEND_LOBBY_CHAT fallbackPlayer
    const spoofChat = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({
        type: 'SEND_LOBBY_CHAT',
        payload: {
          pin: '101010',
          fallbackPlayer: { username: 'stu_bob', approved: true },
          message: { id: 1, username: 'stu_bob', text: 'I bypassed password!' }
        }
      })
    });
    assert.equal(spoofChat.status, 403);

    // Non-member cannot JOIN_LOBBY on a PLAYING room
    const joinPlayingBlocked = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({
        type: 'JOIN_LOBBY',
        payload: { pin: '202020', roomPass: 'playpass', player: { username: 'stu_bob', approved: true, isHost: true } }
      })
    });
    assert.equal(joinPlayingBlocked.status, 403);

    // Teacher invites ONLY stu_alice to room 101010 -> stu_bob steals inviteToken -> MUST get 403!
    const inviteRes = await fetch(`${baseUrl}/api/sync/game/invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherACookie },
      body: JSON.stringify({ pin: '101010', usernames: ['stu_alice'] })
    });
    assert.equal(inviteRes.status, 200);
    const inviteJson = await inviteRes.json();
    assert.ok(inviteJson.inviteToken);

    const bobStealToken = await fetch(`${baseUrl}/api/sync/game/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({ pin: '101010', pass: '', inviteToken: inviteJson.inviteToken })
    });
    assert.equal(bobStealToken.status, 403, 'Uninvited student MUST NOT use stolen inviteToken');

    // Alice joins legitimately with inviteToken -> response room MUST NOT leak inviteTokens
    const aliceJoin = await fetch(`${baseUrl}/api/sync/game/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
      body: JSON.stringify({ pin: '101010', pass: '', inviteToken: inviteJson.inviteToken })
    });
    assert.equal(aliceJoin.status, 200);
    const aliceJoinJson = await aliceJoin.json();
    assert.equal(aliceJoinJson.room?.inviteTokens, undefined, 'room response must not leak inviteTokens');

    // Alice tries mass assignment in UPDATE_LOBBY_PLAYER -> isHost/role must stay student/false
    const alicePatch = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
      body: JSON.stringify({
        type: 'UPDATE_LOBBY_PLAYER',
        payload: {
          pin: '101010',
          username: 'stu_alice',
          patch: { ready: true, colorId: 'purple', isHost: true, role: 'teacher', isSuperAdmin: true }
        }
      })
    });
    assert.equal(alicePatch.status, 200);
    const alicePatchJson = await alicePatch.json();
    const alicePlayer = alicePatchJson.snapshot?.rooms?.['101010']?.lobbyPlayers?.stu_alice;
    assert.equal(alicePlayer?.colorId, 'purple');
    assert.equal(alicePlayer?.role, 'student');
    assert.equal(alicePlayer?.isHost, false);
    assert.equal(alicePlayer?.isSuperAdmin, undefined);

    // Teacher kicks Alice -> Alice's invitedUsernames & bound inviteToken are revoked so she CANNOT rejoin passwordlessly!
    const kickRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherACookie },
      body: JSON.stringify({ type: 'KICK_LOBBY_PLAYER', payload: { pin: '101010', username: 'stu_alice' } })
    });
    assert.equal(kickRes.status, 200);

    const aliceRejoinAfterKick = await fetch(`${baseUrl}/api/sync/game/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
      body: JSON.stringify({ pin: '101010', pass: '', inviteToken: inviteJson.inviteToken })
    });
    assert.equal(aliceRejoinAfterKick.status, 403, 'Kicked player must NOT rejoin passwordlessly with old invite');

    // --- ITEM 2: Block 50,000,000 score spoof on LOBBY & null liveEntry ---
    // Re-join room 101010 (LOBBY) with real password
    const bobJoinLobby = await fetch(`${baseUrl}/api/sync/game/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({ pin: '101010', pass: 'roomsecret' })
    });
    assert.equal(bobJoinLobby.status, 200);

    const spoofLobbyLive = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({
        type: 'UPDATE_LIVE_SCORE',
        payload: { pin: '101010', username: 'stu_bob', entry: { score: 50_000_000, clientBaseScore: 50_000_000 } }
      })
    });
    assert.equal(spoofLobbyLive.status, 403, 'UPDATE_LIVE_SCORE on LOBBY room must be blocked');

    const spoofLobbyScore = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({
        type: 'UPDATE_SCORE',
        payload: { pin: '101010', username: 'stu_bob', record: { name: 'Bob', score: 50_000_000, streak: 99 } }
      })
    });
    assert.equal(spoofLobbyScore.status, 403, 'UPDATE_SCORE on LOBBY room must be blocked');

    // Even on a PLAYING room (202020) where Alice has NO liveEntry yet, UPDATE_SCORE with 50M must NOT be recorded!
    const spoofNoLiveEntry = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
      body: JSON.stringify({
        type: 'UPDATE_SCORE',
        payload: { pin: '202020', username: 'stu_alice', record: { name: 'Alice', score: 50_000_000, streak: 99 } }
      })
    });
    assert.equal(spoofNoLiveEntry.status, 200);
    const spoofNoLiveSnap = await spoofNoLiveEntry.json();
    assert.equal(spoofNoLiveSnap.snapshot?.rooms?.['202020']?.players?.stu_alice, undefined, '50M spoof without liveEntry must NOT enter BXH');

    // --- ITEM 3: Non-SuperAdmin teacher CANNOT delete another teacher ---
    const delTeacherSingle = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherACookie },
      body: JSON.stringify({ type: 'DELETE_USER', payload: { username: 'teacher_b' } })
    });
    assert.equal(delTeacherSingle.status, 403);

    const delTeacherBulk = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherACookie },
      body: JSON.stringify({ type: 'DELETE_USERS_BULK', payload: { usernames: ['teacher_b', 'stu_bob'] } })
    });
    assert.equal(delTeacherBulk.status, 403);

    // SuperAdmin CAN still delete teacher_b (teacher_a remains)
    const adminDelTeacher = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ type: 'DELETE_USER', payload: { username: 'teacher_b' } })
    });
    assert.equal(adminDelTeacher.status, 200);

    // --- ITEM 4: POST /exam/session/start & START_EXAM_SESSION enforce full access controls ---
    const blockedStartCases = [
      { cookie: bobCookie, testId: 'test_private_1', label: 'private test' },
      { cookie: bobCookie, testId: 'test_class_only', label: 'unassigned class' },
      { cookie: bobCookie, testId: 'test_paid_100k', label: 'unpaid test' },
      { cookie: bobCookie, testId: 'test_password_locked', label: 'locked exam password' },
      { cookie: bobCookie, testId: 'test_future_open', label: 'not yet open' },
      { cookie: bobCookie, testId: 'test_expired_lock', label: 'deadline locked' },
      { cookie: bobCookie, testId: 'test_max1_public', label: 'maxAttempts exhausted' },
      { cookie: guestCookie, testId: 'test_public_free_listening', label: 'guest on single_skill' }
    ];
    for (const c of blockedStartCases) {
      const r1 = await fetch(`${baseUrl}/api/sync/exam/session/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: c.cookie },
        body: JSON.stringify({ testId: c.testId })
      });
      assert.equal(r1.status, 403, `POST /exam/session/start must block ${c.label}`);

      const r2 = await fetch(`${baseUrl}/api/sync/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: c.cookie },
        body: JSON.stringify({ type: 'START_EXAM_SESSION', payload: { testId: c.testId } })
      });
      assert.equal(r2.status, 403, `START_EXAM_SESSION action must block ${c.label}`);
    }

    // Authorized student (Alice bought test_paid_100k & is in cls_vip) succeeds!
    const aliceStartPaid = await fetch(`${baseUrl}/api/sync/exam/session/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
      body: JSON.stringify({ testId: 'test_paid_100k' })
    });
    assert.equal(aliceStartPaid.status, 200);

    // --- ITEM 7: POST /api/client-crash size limit, malformed JSON (0 5xx), Telegram throttle ---
    const bigCrash = await fetch(`${baseUrl}/api/client-crash`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'x'.repeat(5000)
    });
    assert.equal(bigCrash.status, 413);

    const badJsonCrash = await fetch(`${baseUrl}/api/client-crash`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json'
    });
    assert.equal(badJsonCrash.status, 204);

    for (let i = 0; i < 6; i += 1) {
      const r = await fetch(`${baseUrl}/api/client-crash`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ summary: `Unique Crash #${i}`, view: 'GAME_ARENA' })
      });
      assert.equal(r.status, 204);
    }
    assert.ok(getTelegramAlertCount() <= 3, `Telegram crash alerts must be throttled to <=3, got ${getTelegramAlertCount()}`);

    // --- ITEM 8 + PART A: SSE auth (401 unauthed) + 30 classroom students on SAME IP all connect & play Space Shooter! ---
    const unauthedSse = await openSse('');
    assert.equal(unauthedSse.status, 401, 'Unauthenticated GET /api/sync/stream must return 401');

    const classroomCookies = [];
    for (let i = 1; i <= 30; i += 1) {
      const u = `cls_stu_${String(i).padStart(2, '0')}`;
      const res = await loginAs(u, 'ClassPass!2026');
      assert.equal(res.status, 200, `Classroom student ${u} login must succeed`);
      classroomCookies.push({ username: u, cookie: res.cookie });
    }

    // All 30 students open SSE from same IP 127.0.0.1 simultaneously -> ALL 30 must get 200!
    const sseResults = await Promise.all(classroomCookies.map(s => openSse(s.cookie)));
    assert.equal(sseResults.filter(r => r.status === 200).length, 30, 'All 30 classroom students on same IP must open SSE cleanly');

    // All 30 students send Space Shooter UPDATE_LIVE_SCORE concurrently on room 303030 -> ALL 30 get 200, ZERO 429/5xx!
    const scoreResults = await Promise.all(
      classroomCookies.map((s, idx) =>
        fetch(`${baseUrl}/api/sync/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: s.cookie },
          body: JSON.stringify({
            type: 'UPDATE_LIVE_SCORE',
            payload: {
              pin: '303030',
              username: s.username,
              entry: { name: `Học Viên Lớp ${idx + 1}`, round: 1, wordIdx: 1, streak: 1, lives: 3, clientBaseScore: 180, score: 180 },
              solveEvent: { questionKey: '1:ubiquitous', word: 'ubiquitous', reactionMs: 850 + idx * 10 }
            }
          })
        })
      )
    );
    assert.equal(scoreResults.filter(r => r.status === 200).length, 30, 'All 30 concurrent Space Shooter solves must succeed with 200');

    // --- ITEM 9: Upload per-username limits, guest 15MB cap, prompt_ prefix protection, GET /audio/:id access control ---
    // Teacher uploads 3 test audio files (already referenced in seeded tests, so pass x-allow-overwrite: 1)
    for (const aid of ['spk_prompt_private_audio', 'spk_prompt_paid_audio', 'spk_prompt_public_free_1']) {
      const up = await fetch(`${baseUrl}/api/sync/audio`, {
        method: 'POST',
        headers: {
          'Content-Type': 'audio/mpeg',
          Cookie: teacherACookie,
          'x-audio-id': aid,
          'x-allow-overwrite': '1'
        },
        body: Buffer.from(`AUDIO-${aid}`)
      });
      assert.equal(up.status, 200);
    }

    // Public free Listening audio works even without cookie (Safari AVFoundation compat)
    assert.equal((await fetch(`${baseUrl}/api/sync/audio/spk_prompt_public_free_1`)).status, 200);
    // Private test audio blocked for Bob (403) and unauthed (401), allowed for Teacher (200)
    assert.equal((await fetch(`${baseUrl}/api/sync/audio/spk_prompt_private_audio`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/sync/audio/spk_prompt_private_audio`, { headers: { Cookie: bobCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/sync/audio/spk_prompt_private_audio`, { headers: { Cookie: teacherACookie } })).status, 200);
    // Paid test audio blocked for Bob (403), allowed for Alice who purchased it (200)!
    assert.equal((await fetch(`${baseUrl}/api/sync/audio/spk_prompt_paid_audio`, { headers: { Cookie: bobCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/sync/audio/spk_prompt_paid_audio`, { headers: { Cookie: aliceCookie } })).status, 200);

    // Student named "prompt_hacker" uploading audio must NOT generate spk_prompt_ ID and Bob cannot read it
    const hackerUp = await fetch(`${baseUrl}/api/sync/audio`, {
      method: 'POST',
      headers: { 'Content-Type': 'audio/webm', Cookie: promptHackerCookie },
      body: Buffer.from('SECRET-PROMPT-USER-VOICE')
    });
    assert.equal(hackerUp.status, 200);
    const hackerUpJson = await hackerUp.json();
    assert.equal(hackerUpJson.audioId.startsWith('spk_prompt_'), false, 'Student must never generate spk_prompt_ audioId');
    assert.equal((await fetch(`${baseUrl}${hackerUpJson.audioUrl}`, { headers: { Cookie: bobCookie } })).status, 403);

    // Orphan unowned personal recording (meta.username missing) fails-closed for students (403), readable by teacher (200)
    const audioDir = path.join(tmpDir, 'audio');
    fs.mkdirSync(audioDir, { recursive: true });
    fs.writeFileSync(path.join(audioDir, 'spk_orphan_legacy_1.bin'), Buffer.from('ORPHAN-VOICE'));
    fs.writeFileSync(
      path.join(audioDir, 'spk_orphan_legacy_1.meta.json'),
      JSON.stringify({ audioId: 'spk_orphan_legacy_1', mimeType: 'audio/webm', ext: 'webm', sizeBytes: 12 })
    );
    assert.equal((await fetch(`${baseUrl}/api/sync/audio/spk_orphan_legacy_1`, { headers: { Cookie: bobCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/sync/audio/spk_orphan_legacy_1`, { headers: { Cookie: teacherACookie } })).status, 200);

    // Guest per-username rate limit (15/10min) & 15MB cap do NOT block Alice on same IP!
    const guestTooBig = await fetch(`${baseUrl}/api/sync/audio`, {
      method: 'POST',
      headers: { 'Content-Type': 'audio/webm', Cookie: guestCookie },
      body: Buffer.alloc(15 * 1024 * 1024 + 256, 65)
    });
    assert.equal(guestTooBig.status, 413, 'Guest audio upload >15MB must be rejected with 413');
    // That counted as 1 request against guest's 15/10min bucket; 14 more succeed, 15th hits 429
    for (let i = 0; i < 14; i += 1) {
      const r = await fetch(`${baseUrl}/api/sync/audio`, {
        method: 'POST',
        headers: { 'Content-Type': 'audio/webm', Cookie: guestCookie },
        body: Buffer.from(`G-${i}`)
      });
      assert.equal(r.status, 200);
    }
    const guest16 = await fetch(`${baseUrl}/api/sync/audio`, {
      method: 'POST',
      headers: { 'Content-Type': 'audio/webm', Cookie: guestCookie },
      body: Buffer.from('G-16')
    });
    assert.equal(guest16.status, 429, 'Guest 16th upload must be rate-limited');
    const aliceUploadAfterGuestLimit = await fetch(`${baseUrl}/api/sync/audio`, {
      method: 'POST',
      headers: { 'Content-Type': 'audio/webm', Cookie: aliceCookie },
      body: Buffer.from('ALICE-OK')
    });
    assert.equal(aliceUploadAfterGuestLimit.status, 200, 'Another student on same IP must NOT be affected by guest rate limit');

    // --- ITEM 11: POST /mail/config SSRF block ---
    const ssrfMailRes = await fetch(`${baseUrl}/api/sync/mail/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherACookie },
      body: JSON.stringify({ provider: 'smtp', smtpHost: '169.254.169.254', smtpPort: 80 })
    });
    assert.equal(ssrfMailRes.status, 400);

    const okMailRes = await fetch(`${baseUrl}/api/sync/mail/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherACookie },
      body: JSON.stringify({ provider: 'smtp', smtpHost: 'smtp.gmail.com', smtpPort: 465 })
    });
    assert.equal(okMailRes.status, 200);
  } finally {
    for (const s of openSseStreams) {
      try {
        s.req.destroy();
      } catch {}
    }
    await cleanup();
  }
});
