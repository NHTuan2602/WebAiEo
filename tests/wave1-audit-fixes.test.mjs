import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';

function hashPasswordLikeServer(raw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(String(raw), salt, 64).toString('hex');
  return `scrypt$${salt}$${key}`;
}

test('Wave 1 Server E2E: [C2] liveVersion bumps on webhook/config/grade-writing, [C3] blocks student overwrite of submitted attempts, [C4] hides unapproved teacherOverride drafts, [C5] preserves 4 criteria + manual task band, [M8] locks /tts', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-wave1-'));
  const dataFile = path.join(tmpDir, 'sync-state.json');

  const seedStore = {
    version: 5,
    catalogVersion: 3,
    liveVersion: 5,
    gameVersion: 1,
    seeded: true,
    paymentSecrets: {
      sepayApiKey: 'wave1-sepay-secret-key',
      payosClientId: '',
      payosApiKey: '',
      payosChecksumKey: ''
    },
    paymentConfig: {
      pricingSchemaVersion: 3,
      bankCode: 'MB',
      accountNo: '0123456789',
      accountName: 'IELTS NHA TRANG',
      coverPrice: 50000
    },
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Quản Trị Hệ Thống',
        role: 'teacher',
        isSuperAdmin: true,
        hiddenFromTeacher: true,
        targetBand: 9.0,
        tokenVersion: 1,
        passwordHash: hashPasswordLikeServer('AdminPass!2026')
      },
      hv_wave1: {
        username: 'hv_wave1',
        name: 'Học Viên Wave 1',
        role: 'student',
        targetBand: 7.0,
        tokenVersion: 1,
        passwordHash: hashPasswordLikeServer('StuPass!2026')
      }
    },
    tests: [
      {
        id: 'test-full-4skill',
        title: 'Full Mock Test Wave 1',
        testMode: 'full',
        published: true,
        reading: {
          passages: [{ id: 'p1', title: 'P1', content: 'Sample passage text.' }],
          questions: [{ id: 'q1', number: 1, type: 'SHORT_ANSWER', prompt: 'Q1', answer: 'yes' }]
        },
        writing: {
          task1: { prompt: 'Summarize the chart trends.', minWords: 150 },
          task2: { prompt: 'Discuss both views.', minWords: 250 }
        }
      }
    ],
    attempts: [],
    rooms: {}
  };
  fs.writeFileSync(dataFile, JSON.stringify(seedStore, null, 2));

  process.env.SESSION_SECRET = 'wave1-audit-test-secret-0123456789abcdef';
  process.env.SUPER_ADMIN_PASS = 'AdminPass!2026';
  process.env.TEACHER_DEFAULT_PASS = 'TeacherPass!2026';
  process.env.DISABLE_BOOT_TELEGRAM = '1';

  const mockNotifier = createTelegramNotifier({
    getConfig: () => ({ botToken: '', chatId: '', threadId: '' })
  });
  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile: dataFile,
    notifier: mockNotifier
  });
  await new Promise(resolve => {
    if (server.listening) return resolve();
    server.once('listening', resolve);
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const apiCall = async (endpoint, { method = 'GET', cookie = '', headers = {}, body = null } = {}) => {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const setCookie = res.headers.get('set-cookie') || '';
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json, setCookie };
  };

  try {
    const adminLogin = await apiCall('/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'tuanpro123s', password: 'AdminPass!2026' }
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.setCookie.split(';')[0];

    const stuLogin = await apiCall('/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'hv_wave1', password: 'StuPass!2026' }
    });
    assert.equal(stuLogin.status, 200);
    const studentCookie = stuLogin.setCookie.split(';')[0];

    // 1. [M8] Unauthenticated GET /api/sync/tts MUST return 401
    const anonTts = await apiCall('/api/sync/tts?text=hello&lang=en');
    assert.equal(anonTts.status, 401, 'Unauthenticated GET /api/sync/tts must return 401');

    // 2. [C2] Payment Webhook MUST bump liveVersion so GET /state?scope=live&sinceVersion returns 200 (never 304)
    const createOrderRes = await apiCall('/api/sync/payment/create-order', {
      method: 'POST',
      cookie: studentCookie,
      body: { itemType: 'cover' }
    });
    assert.equal(createOrderRes.status, 200);
    assert.ok(createOrderRes.json?.order?.orderCode, 'Order code must be created');

    const beforeWebhookLive = await apiCall('/api/sync/state?scope=live', { cookie: studentCookie });
    assert.equal(beforeWebhookLive.status, 200);
    const prevLiveVer = beforeWebhookLive.json.liveVersion;
    const prevCatalogVer = beforeWebhookLive.json.catalogVersion;

    const webhookRes = await apiCall('/api/sync/payment/webhook', {
      method: 'POST',
      headers: { Authorization: 'Apikey wave1-sepay-secret-key' },
      body: {
        id: 'tx_wave1_001',
        transferType: 'in',
        transferAmount: Number(createOrderRes.json.order.amount) || 50000,
        content: `Thanh toan ${createOrderRes.json.order.orderCode}`
      }
    });
    assert.equal(webhookRes.status, 200);
    assert.equal(webhookRes.json.unlocked, true);

    const afterWebhookLive = await apiCall(`/api/sync/state?scope=live&sinceVersion=${prevLiveVer}`, {
      cookie: studentCookie
    });
    assert.equal(afterWebhookLive.status, 200, 'Live sync after payment webhook MUST return 200 (not 304)');
    assert.ok(afterWebhookLive.json.liveVersion > prevLiveVer, 'Payment webhook MUST bump liveVersion');
    assert.equal(afterWebhookLive.json.catalogVersion, prevCatalogVer, 'Payment webhook MUST NOT bump catalogVersion');

    // 3. [C2] /mail/config and /payment/config MUST also bump liveVersion
    const lvBeforeMail = afterWebhookLive.json.liveVersion;
    const mailCfgRes = await apiCall('/api/sync/mail/config', {
      method: 'POST',
      cookie: adminCookie,
      body: { provider: 'none', fromName: 'Wave1 Mail' }
    });
    assert.equal(mailCfgRes.status, 200);
    const afterMailLive = await apiCall(`/api/sync/state?scope=live&sinceVersion=${lvBeforeMail}`, { cookie: adminCookie });
    assert.equal(afterMailLive.status, 200);
    assert.ok(afterMailLive.json.liveVersion > lvBeforeMail, '/mail/config must bump liveVersion');

    const lvBeforePay = afterMailLive.json.liveVersion;
    const payCfgRes = await apiCall('/api/sync/payment/config', {
      method: 'POST',
      cookie: adminCookie,
      body: { paymentConfig: { bankCode: 'MB', coverPrice: 50000 } }
    });
    assert.equal(payCfgRes.status, 200);
    const afterPayLive = await apiCall(`/api/sync/state?scope=live&sinceVersion=${lvBeforePay}`, { cookie: adminCookie });
    assert.equal(afterPayLive.status, 200);
    assert.ok(afterPayLive.json.liveVersion > lvBeforePay, '/payment/config must bump liveVersion');

    // 4. [C3] Student submits ungraded attempt, then tries to overwrite answers & wipe antiCheatLogs -> 403
    const attId = 'att_wave1_writing_1';
    const submitRes = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: studentCookie,
      body: {
        type: 'UPSERT_ATTEMPT',
        payload: {
          attempt: {
            id: attId,
            testId: 'test-full-4skill',
            testTitle: 'Full Mock Test Wave 1',
            testMode: 'full',
            answers: {
              q1: 'yes',
              writingTask1: 'Original Task 1 response with clear overview and numbers.',
              writingTask2: 'Original Task 2 essay with balanced arguments.'
            },
            tabSwitchCount: 4,
            antiCheatLogs: [{ type: 'tab_switch', detail: 'Left exam tab', time: '10:00' }],
            durationSeconds: 1800
          }
        }
      }
    });
    assert.equal(submitRes.status, 200);

    const overwriteRes = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: studentCookie,
      body: {
        type: 'UPSERT_ATTEMPT',
        payload: {
          attempt: {
            id: attId,
            testId: 'test-full-4skill',
            testTitle: 'Full Mock Test Wave 1',
            testMode: 'full',
            answers: {
              q1: 'yes',
              writingTask1: 'CHEATED REWRITTEN ESSAY AFTER SUBMISSION',
              writingTask2: 'CHEATED REWRITTEN TASK 2'
            },
            tabSwitchCount: 0,
            antiCheatLogs: [],
            durationSeconds: 10
          }
        }
      }
    });
    assert.equal(overwriteRes.status, 403, 'Student must be blocked (403) from overwriting an already-submitted ungraded attempt');

    const teacherCheckRes = await apiCall('/api/sync/state?scope=live', { cookie: adminCookie });
    const storedAfterCheat = (teacherCheckRes.json.attempts || []).find(a => a.id === attId);
    assert.equal(storedAfterCheat.tabSwitchCount, 4, 'Original tabSwitchCount must remain intact');
    assert.equal(storedAfterCheat.antiCheatLogs.length, 1, 'Original antiCheatLogs must remain intact');
    assert.match(storedAfterCheat.answers.writingTask1, /^Original Task 1/);

    // 5. [C4] Teacher saves DRAFT override (publishToStudent: false) + inlineAnnotations -> MUST be hidden from student
    const draftOverrideRes = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        type: 'TEACHER_OVERRIDE_ATTEMPT_SCORE',
        payload: {
          attemptId: attId,
          studentId: 'hv_wave1',
          teacherNote: 'Internal draft note student must NOT see yet',
          publishToStudent: false,
          writing: {
            writingTaskScope: 'both',
            task1Criteria: { ta: 6.5, cc: 6.5, lr: 6.0, gra: 6.0 },
            task1ManualBand: 7.0,
            task2Criteria: { tr: 7.0, cc: 6.5, lr: 6.5, gra: 6.5 },
            task2ManualBand: 7.5
          }
        }
      }
    });
    assert.equal(draftOverrideRes.status, 200);

    // Attach draft inlineAnnotations via teacher UPSERT_ATTEMPT while still unapproved
    const currentDraftAtt = draftOverrideRes.json.snapshot.attempts.find(a => a.id === attId);
    const attachAnnRes = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        type: 'UPSERT_ATTEMPT',
        payload: {
          attempt: {
            ...currentDraftAtt,
            teacherGraded: false,
            inlineAnnotations: [{ id: 'ann1', task: 'writingTask1', quote: 'Original', note: 'Secret draft note' }]
          }
        }
      }
    });
    assert.equal(attachAnnRes.status, 200);

    const studentDraftSnapRes = await apiCall('/api/sync/state?scope=live', { cookie: studentCookie });
    assert.equal(studentDraftSnapRes.status, 200);
    const studentViewDraft = (studentDraftSnapRes.json.attempts || []).find(a => a.id === attId);
    assert.ok(studentViewDraft, 'Student should see attempt entry');
    assert.equal(studentViewDraft.teacherGraded, false);
    assert.equal(studentViewDraft.overallBand, null);
    assert.equal(studentViewDraft.teacherOverride, undefined, 'Draft teacherOverride MUST NOT leak to student');
    assert.equal(studentViewDraft.teacherOverrideNote, undefined, 'Draft teacherOverrideNote MUST NOT leak to student');
    assert.equal(studentViewDraft.aiOriginalScores, undefined, 'Draft aiOriginalScores MUST NOT leak to student');
    assert.equal(studentViewDraft.inlineAnnotations, undefined, 'Draft inlineAnnotations MUST NOT leak to student');

    // 6. [C5] Publish override with 4 criteria + manual task bands -> preserved for both teacher & student
    const publishOverrideRes = await apiCall('/api/sync/action', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        type: 'TEACHER_OVERRIDE_ATTEMPT_SCORE',
        payload: {
          attemptId: attId,
          studentId: 'hv_wave1',
          teacherNote: 'Approved 4-criteria note',
          publishToStudent: true,
          writing: {
            writingTaskScope: 'both',
            task1Criteria: { ta: 6.5, cc: 6.5, lr: 6.0, gra: 6.0 },
            task1ManualBand: 7.0,
            task2Criteria: { tr: 7.0, cc: 6.5, lr: 6.5, gra: 6.5 },
            task2ManualBand: 7.5
          }
        }
      }
    });
    assert.equal(publishOverrideRes.status, 200);
    const updatedAtt = publishOverrideRes.json.snapshot.attempts.find(a => a.id === attId);
    assert.equal(updatedAtt.teacherGraded, true);
    assert.equal(updatedAtt.scores.writing.task1Band, 7.0, 'task1ManualBand must be preserved');
    assert.equal(updatedAtt.scores.writing.task2Band, 7.5, 'task2ManualBand must be preserved');
    assert.deepEqual(updatedAtt.teacherOverride.writing.task1Criteria, { ta: 6.5, cc: 6.5, lr: 6.0, gra: 6.0 });
    assert.deepEqual(updatedAtt.teacherOverride.writing.task2Criteria, { tr: 7.0, cc: 6.5, lr: 6.5, gra: 6.5 });

    // 7. [C2] /grade-writing MUST bump liveVersion when saving graded attempt
    const lvBeforeGradeWr = publishOverrideRes.json.snapshot.liveVersion;
    const gradeWrRes = await apiCall('/api/sync/grade-writing', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        attemptId: attId,
        writingTaskScope: 'both',
        task1Prompt: 'Summarize the chart trends.',
        task1Text: 'The chart shows a steady increase from 2010 to 2020 across all three categories.',
        task2Prompt: 'Discuss both views.',
        task2Text: 'In modern societies, education plays a decisive role in shaping long-term economic resilience.'
      }
    });
    assert.equal(gradeWrRes.status, 200);
    const afterGradeWrLive = await apiCall(`/api/sync/state?scope=live&sinceVersion=${lvBeforeGradeWr}`, {
      cookie: adminCookie
    });
    assert.equal(afterGradeWrLive.status, 200, 'Live sync after /grade-writing MUST return 200 (not 304)');
    assert.ok(afterGradeWrLive.json.liveVersion > lvBeforeGradeWr, '/grade-writing MUST bump liveVersion');
  } finally {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Wave 1 Static Contracts: [C1] CoverCheckoutModal ref-stabilized polling, [C5+H3+M6] GradingModal 2-way 4-criteria sync, [C6+M8] server.js async catch & R2 catalogVersion bump', () => {
  const checkoutSrc = fs.readFileSync(path.resolve('src/components/modals/CoverCheckoutModal.jsx'), 'utf8');
  assert.match(checkoutSrc, /const onPullSyncRef = useRef\(onPullSync\)/, '[C1] CoverCheckoutModal must store onPullSync in a ref');
  assert.doesNotMatch(
    checkoutSrc,
    /\[isOpen,\s*isUnlocked,\s*itemType,[^\]]*onPullSync\]/,
    '[C1] create-order useEffect must not depend on onPullSync'
  );
  assert.doesNotMatch(
    checkoutSrc,
    /\[isOpen,\s*isUnlocked,\s*order\?\.orderCode,\s*onPullSync\]/,
    '[C1] 5s polling useEffect must not depend on onPullSync'
  );

  const editorSrc = fs.readFileSync(path.resolve('src/components/teacher/TeacherWritingAiEditor.jsx'), 'utf8');
  assert.match(editorSrc, /onSyncCriterion/, '[H3] TeacherWritingAiEditor must support 2-way onSyncCriterion callback');
  assert.match(editorSrc, /roundIeltsBand/, '[H3] TeacherWritingAiEditor must use unified roundIeltsBand');

  const gradingModalSrc = fs.readFileSync(path.resolve('src/components/modals/TeacherGradingModal.jsx'), 'utf8');
  assert.match(gradingModalSrc, /onSyncCriterion=\{\(/, '[H3] TeacherGradingModal must wire onSyncCriterion into TeacherWritingAiEditor');
  assert.match(gradingModalSrc, /writingTaskScope,/, '[M6] TeacherGradingModal must pass writingTaskScope to saveTeacherGrading');
  assert.match(gradingModalSrc, /savingOverride/, '[C5] TeacherGradingModal must lock quick override button while saving');

  const appSrc = fs.readFileSync(path.resolve('src/App.jsx'), 'utf8');
  assert.match(appSrc, /if \(!res\) \{/, '[C5] saveTeacherScoreOverride must abort when dispatchSyncAction returns null');
  assert.match(appSrc, /Array\.isArray\(res\?\.attempts\)/, '[C5] saveTeacherScoreOverride must read res.attempts directly');
  assert.match(appSrc, /task1ManualBand/, '[C5] saveTeacherScoreOverride must send task1ManualBand when manually adjusted');
  assert.match(appSrc, /inferredDailySubScope/, '[M6] saveTeacherGrading must infer Daily Writing Task 1/2 scope from dailySubCategory');

  const serverSrc = fs.readFileSync(path.resolve('server.js'), 'utf8');
  assert.match(serverSrc, /maybePromise\.catch\(handleSyncMiddlewareError\)/, '[C6] server.js must catch async sync middleware promise rejections');
  assert.match(serverSrc, /store\.catalogVersion = \(Number\(store\.catalogVersion\) \|\| 1\) \+ 1/, '[M8] server.js R2 auto-migrate must bump store.catalogVersion');
});
