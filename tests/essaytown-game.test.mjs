import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

import { createProductionServer } from '../server.js';
import { gradeEssayTownSentenceDeterministic, normalizeEssayTownConfig } from '../essayTownService.js';
import { ESSAY_TOWN_CHAINS, ESSAY_TOWN_NPC_TOWNS } from '../src/constants/essayTownData.js';
import {
  buildSmoothWalkPath,
  computeEasedWalkSpeed,
  computeSmoothWalkGait,
  computeWalkFacing,
  samplePolylineAt
} from '../src/components/essaytown/essayTownMotion.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function httpJson(baseUrl, reqPath, { method = 'GET', cookie = '', body = null } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(reqPath, baseUrl);
    const payload = body !== null ? JSON.stringify(body) : null;
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (payload !== null) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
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
    if (payload !== null) req.write(payload);
    req.end();
  });
}

function extractSessionCookie(headers) {
  const sc = headers['set-cookie'];
  if (!sc) return '';
  const list = Array.isArray(sc) ? sc : [sc];
  return list.map(x => String(x).split(';')[0]).join('; ');
}

test('Deterministic grader: 0 Xu gate, 1-5 Xu typos/grammar, 9-10 Xu Band 9 model', () => {
  const s1 = ESSAY_TOWN_CHAINS[0].sentences[0];
  const s2 = ESSAY_TOWN_CHAINS[0].sentences[1];

  // 0 Xu cases
  assert.equal(gradeEssayTownSentenceDeterministic(s1, '').score, 0);
  assert.equal(gradeEssayTownSentenceDeterministic(s1, 'Miễn học phí đại học rất tốt.').score, 0);
  assert.equal(gradeEssayTownSentenceDeterministic(s1, 'asdfghjkl zxcvbnm qwerty bbbbb').score, 0);
  assert.equal(gradeEssayTownSentenceDeterministic(s1, 'I like eating delicious pizza every weekend.').score, 0);

  // 1-5 Xu weak/typo/grammar error case
  const weak = gradeEssayTownSentenceDeterministic(
    s2,
    'students should to pay tution fees because goverment fund education'
  );
  assert.ok(weak.score >= 1 && weak.score <= 5, `Expected 1-5, got ${weak.score}`);
  assert.ok(weak.errors.length >= 2);

  // 9-10 Xu Band 8-9 case
  const strong = gradeEssayTownSentenceDeterministic(s1, s1.modelEn);
  assert.equal(strong.score, 10);
  assert.equal(strong.passed, true);
});

test('EssayTown E2E: RBAC lock, SSE isolation, delta Xu cap, hints, friends/NPC visit rewards, and tournament payout', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-essaytown-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');

  const seedState = {
    version: 1,
    seeded: true,
    essayTownConfig: { studentAccess: false },
    essayTownProfiles: {},
    essayTownTournaments: [],
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Admin Hội Trưởng',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('admin12345')
      },
      stu_alpha: {
        username: 'stu_alpha',
        name: 'Alpha Student',
        role: 'student',
        passwordHash: makeScryptHash('stu12345')
      },
      stu_beta: {
        username: 'stu_beta',
        name: 'Beta Student',
        role: 'student',
        passwordHash: makeScryptHash('stu12345')
      }
    },
    classes: {},
    tests: [],
    attempts: [],
    rooms: {}
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');

  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile: stateFile
  });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Login all 3 users
    const adminLogin = await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'tuanpro123s', password: 'admin12345' }
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = extractSessionCookie(adminLogin.headers);

    const alphaLogin = await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'stu_alpha', password: 'stu12345' }
    });
    assert.equal(alphaLogin.status, 200);
    const alphaCookie = extractSessionCookie(alphaLogin.headers);

    const betaLogin = await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'stu_beta', password: 'stu12345' }
    });
    assert.equal(betaLogin.status, 200);
    const betaCookie = extractSessionCookie(betaLogin.headers);

    // 1. RBAC: Student MUST get 403 when essayTownStudentAccess === false
    const stuBlocked = await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie: alphaCookie });
    assert.equal(stuBlocked.status, 403);
    assert.equal(stuBlocked.json?.code, 'ESSAYTOWN_LOCKED');

    // Admin/Teacher MUST access normally
    const adminState = await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie: adminCookie });
    assert.equal(adminState.status, 200);
    assert.equal(adminState.json?.studentAccess, false);
    assert.match(adminState.json?.profile?.friendCode, /^ET-/);

    // Check SSE scope=live NEVER leaks essayTownProfiles or essayTownTournaments
    const liveSnap = await httpJson(baseUrl, '/api/sync/state?scope=live', { cookie: adminCookie });
    assert.equal(liveSnap.status, 200);
    assert.equal(liveSnap.json?.essayTownStudentAccess, false);
    assert.equal(liveSnap.json?.essayTownProfiles, undefined);
    assert.equal(liveSnap.json?.essayTownTournaments, undefined);

    // 2. Sentence grading 1-10 Xu & anti-farm delta cap
    const t2 = ESSAY_TOWN_CHAINS[0].sentences[1];
    const weakGrade = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        sentenceId: t2.id,
        text: 'students should to pay tution fees because goverment fund education'
      }
    });
    assert.equal(weakGrade.status, 200);
    const firstScore = weakGrade.json.grade.score;
    assert.ok(firstScore >= 1 && firstScore <= 5);
    assert.equal(weakGrade.json.coinDelta, firstScore);

    // Rewrite same weak sentence by SAME user MUST be rejected with DUPLICATE_ANSWER
    const repeatGrade = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        sentenceId: t2.id,
        text: 'students should to pay tution fees because goverment fund education'
      }
    });
    assert.equal(repeatGrade.status, 400);
    assert.equal(repeatGrade.json?.code, 'DUPLICATE_ANSWER');

    // Upgrade to Band 9 -> ONLY receives delta (10 - firstScore)
    const upgraded = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        sentenceId: t2.id,
        text: t2.modelEn
      }
    });
    assert.equal(upgraded.json.grade.score, 10);
    assert.equal(upgraded.json.coinDelta, 10 - firstScore);
    assert.equal(upgraded.json.profile.coins, 10);

    // Resubmitting ANYTHING after reaching 10/10 MUST be rejected with ALREADY_MASTERED
    const masteredBlock = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        sentenceId: t2.id,
        text: 'Another completely valid university tuition fee sentence for testing.'
      }
    });
    assert.equal(masteredBlock.status, 400);
    assert.equal(masteredBlock.json?.code, 'ALREADY_MASTERED');

    // 3. Visit NPC town (ET-DEMO1, ET-DEMO2) & daily +5 Xu reward cap
    const visitDemo = await httpJson(baseUrl, '/api/sync/essaytown/visit/ET-DEMO2', { cookie: adminCookie });
    assert.equal(visitDemo.status, 200);
    assert.equal(visitDemo.json?.town?.friendCode, 'ET-DEMO2');
    assert.equal(visitDemo.json?.town?.factoriesCount, 3);

    const rew1 = await httpJson(baseUrl, '/api/sync/essaytown/visit/ET-DEMO2/reward', {
      method: 'POST',
      cookie: adminCookie
    });
    assert.equal(rew1.status, 200);
    assert.equal(rew1.json?.rewardCoins, 5);

    // Spam visiting same NPC same day MUST be blocked with 429
    const rew2 = await httpJson(baseUrl, '/api/sync/essaytown/visit/ET-DEMO2/reward', {
      method: 'POST',
      cookie: adminCookie
    });
    assert.equal(rew2.status, 429);
    assert.equal(rew2.json?.code, 'ALREADY_REWARDED_TODAY');

    // 4. Enable student access via Admin config -> students can now join
    const openCfg = await httpJson(baseUrl, '/api/sync/essaytown/admin/config', {
      method: 'POST',
      cookie: adminCookie,
      body: { studentAccess: true }
    });
    assert.equal(openCfg.status, 200);
    assert.equal(openCfg.json?.studentAccess, true);

    const alphaState = await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie: alphaCookie });
    assert.equal(alphaState.status, 200);
    const betaState = await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie: betaCookie });
    assert.equal(betaState.status, 200);

    // Cross-user SHA-256 grade cache check (alpha submits exact same weak text admin already cached)
    const alphaCached = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie: alphaCookie,
      body: {
        sentenceId: t2.id,
        text: 'students should to pay tution fees because goverment fund education'
      }
    });
    assert.equal(alphaCached.status, 200);
    assert.equal(alphaCached.json.grade.cached, true);

    // Student adds friend by code
    const addFr = await httpJson(baseUrl, '/api/sync/essaytown/friends/add', {
      method: 'POST',
      cookie: alphaCookie,
      body: { friendCode: betaState.json.profile.friendCode }
    });
    assert.equal(addFr.status, 200);
    assert.ok(addFr.json.friends.some(f => f.friendCode === betaState.json.profile.friendCode));

    // 5. Tournament lifecycle: create -> start -> submit -> enforce >=7.0 avg -> rank -> idempotent payout
    const customEssay = [
      'Trong xã hội hiện đại, việc có nên miễn học phí đại học cho tất cả sinh viên hay không vẫn là một chủ đề gây nhiều tranh cãi. | In modern society, whether university education should be free for all students remains a widely debated issue.'
    ].join('\n');

    const createdT = await httpJson(baseUrl, '/api/sync/essaytown/tournaments/create', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: 'Đấu Giải Test Tuần 1',
        customEssayText: customEssay,
        status: 'active',
        durationDays: 7,
        prizes: { rank1: 150, rank2: 80, rank3: 40, participation: 20 }
      }
    });
    assert.equal(createdT.status, 200);
    const tid = createdT.json.tournament.id;

    // Alpha starts and submits weak (<7) sentence -> NOT eligible for leaderboard rank
    await httpJson(baseUrl, `/api/sync/essaytown/tournaments/${tid}/start`, { method: 'POST', cookie: alphaCookie });
    const alphaLow = await httpJson(baseUrl, `/api/sync/essaytown/tournaments/${tid}/submit-sentence`, {
      method: 'POST',
      cookie: alphaCookie,
      body: {
        sentenceId: 'evt_s_1',
        text: 'university educaton is free for studens in goverment society'
      }
    });
    assert.equal(alphaLow.status, 200);
    const alphaRowLow = alphaLow.json.tournament.leaderboard.find(r => r.username === 'stu_alpha');
    assert.equal(alphaRowLow.eligible, false);
    assert.equal(alphaRowLow.rank, null);

    // Beta starts and submits perfect Band 9 sentence -> eligible Rank #1
    await httpJson(baseUrl, `/api/sync/essaytown/tournaments/${tid}/start`, { method: 'POST', cookie: betaCookie });
    const betaGood = await httpJson(baseUrl, `/api/sync/essaytown/tournaments/${tid}/submit-sentence`, {
      method: 'POST',
      cookie: betaCookie,
      body: {
        sentenceId: 'evt_s_1',
        text: 'In modern society, whether university education should be free for all students remains a widely debated issue.'
      }
    });
    assert.equal(betaGood.status, 200);
    const betaRow = betaGood.json.tournament.leaderboard.find(r => r.username === 'stu_beta');
    assert.equal(betaRow.eligible, true);
    assert.equal(betaRow.rank, 1);

    // Finalize & pay prizes ONCE
    const fin1 = await httpJson(baseUrl, `/api/sync/essaytown/tournaments/${tid}/finalize`, {
      method: 'POST',
      cookie: adminCookie
    });
    assert.equal(fin1.status, 200);
    assert.equal(fin1.json.paidCount, 1);

    const betaAfter = await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie: betaCookie });
    assert.equal(betaAfter.json.profile.coins, 150);

    // Calling finalize again MUST be idempotent (0 double payout!)
    const fin2 = await httpJson(baseUrl, `/api/sync/essaytown/tournaments/${tid}/finalize`, {
      method: 'POST',
      cookie: adminCookie
    });
    assert.equal(fin2.status, 200);
    assert.equal(fin2.json.alreadyFinalized, true);
    assert.equal(fin2.json.paidCount, 0);

    const betaAfter2 = await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie: betaCookie });
    assert.equal(betaAfter2.json.profile.coins, 150);

    // Verify NPC towns exist cleanly
    assert.equal(ESSAY_TOWN_NPC_TOWNS.length, 2);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Farm loop, escalating timers, mastery gate, NPC visit completeness & static contracts', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-essaytown-farm-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const seedState = {
    version: 1,
    seeded: true,
    essayTownConfig: { studentAccess: false },
    essayTownProfiles: {},
    essayTownTournaments: [],
    users: {
      admin_farm: {
        username: 'admin_farm',
        name: 'Admin Farm',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('admin12345')
      }
    }
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');
  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: stateFile });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const login = await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'admin_farm', password: 'admin12345' }
    });
    const cookie = extractSessionCookie(login.headers);

    // 1. Fresh profile starts with onboardingDone === false
    const st0 = await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie });
    assert.equal(st0.status, 200);
    assert.equal(st0.json.profile.onboardingDone, false);

    // 2. Complete onboarding -> grants starter tomato seed
    const ob = await httpJson(baseUrl, '/api/sync/essaytown/onboarding/complete', {
      method: 'POST',
      cookie,
      body: { avatar: { gender: 'male', skin: 'light', hairStyle: 'short', hairColor: 'brown' } }
    });
    assert.equal(ob.status, 200);
    assert.equal(ob.json.profile.onboardingDone, true);
    assert.ok(ob.json.profile.seeds.tomato >= 1);

    // 3. Plant #1 -> water #1 -> verify 15s initial grow timer AND nextGrowMs=45s immediately (before harvesting!)
    const pl = await httpJson(baseUrl, '/api/sync/essaytown/plots/plant', {
      method: 'POST',
      cookie,
      body: { regionId: 'tomato_education', plotIndex: 0 }
    });
    assert.equal(pl.status, 200);
    assert.equal(pl.json.plot.state, 'planted');

    const wt = await httpJson(baseUrl, '/api/sync/essaytown/plots/water', {
      method: 'POST',
      cookie,
      body: { regionId: 'tomato_education', plotIndex: 0 }
    });
    assert.equal(wt.status, 200);
    assert.equal(wt.json.durationMs, 15000);
    assert.equal(wt.json.nextGrowMs, 45000);
    assert.equal(wt.json.profile.totalPlanted, 1);

    const earlyH = await httpJson(baseUrl, '/api/sync/essaytown/plots/harvest', {
      method: 'POST',
      cookie,
      body: { regionId: 'tomato_education', plotIndex: 0 }
    });
    assert.equal(earlyH.status, 400);
    assert.equal(earlyH.json.code, 'CROP_NOT_READY');

    // 4. Translating Band 9 sentence awards +2 seeds AND reduces growing timer (-30s -> ready!)
    const s1 = ESSAY_TOWN_CHAINS[0].sentences[0];
    const gr = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie,
      body: { sentenceId: s1.id, text: s1.modelEn }
    });
    assert.equal(gr.status, 200);
    assert.equal(gr.json.seedsAwarded, 2);
    assert.equal(gr.json.speedupAppliedMs, 30000);

    // 4B. Buy plot #2 and plant + water BEFORE harvesting plot #1 -> MUST escalate immediately to 45s!
    // Give enough Xu by passing sentences t2..t12 & t1..
    for (const s of ESSAY_TOWN_CHAINS[0].sentences.slice(1)) {
      await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
        method: 'POST',
        cookie,
        body: { sentenceId: s.id, text: s.modelEn }
      });
    }
    const buyP2 = await httpJson(baseUrl, '/api/sync/essaytown/plots/buy', {
      method: 'POST',
      cookie,
      body: { regionId: 'tomato_education', plotIndex: 1 }
    });
    assert.equal(buyP2.status, 200);
    assert.equal(buyP2.json.autoUnlockedRegion, null);

    const pl2 = await httpJson(baseUrl, '/api/sync/essaytown/plots/plant', {
      method: 'POST',
      cookie,
      body: { regionId: 'tomato_education', plotIndex: 1 }
    });
    assert.equal(pl2.status, 200);
    const wt2 = await httpJson(baseUrl, '/api/sync/essaytown/plots/water', {
      method: 'POST',
      cookie,
      body: { regionId: 'tomato_education', plotIndex: 1 }
    });
    assert.equal(wt2.status, 200);
    assert.equal(wt2.json.durationMs, 45000, 'Second planting MUST escalate to 45s before harvesting #1');
    assert.equal(wt2.json.nextGrowMs, 90000);

    // Now plot #1 is ready to harvest because -30s beat the 15s timer
    const hv = await httpJson(baseUrl, '/api/sync/essaytown/plots/harvest', {
      method: 'POST',
      cookie,
      body: { regionId: 'tomato_education', plotIndex: 0 }
    });
    assert.equal(hv.status, 200);
    assert.equal(hv.json.nextGrowMs, 90000);

    // 5. Region 2 unlock is BLOCKED until Region 1 plots (4/4) & factories (Lv.3/3) are maxed
    const earlyR2 = await httpJson(baseUrl, '/api/sync/essaytown/chains/unlock', {
      method: 'POST',
      cookie,
      body: { chainId: 'wheat_environment' }
    });
    assert.equal(earlyR2.status, 400);
    assert.equal(earlyR2.json.code, 'REGION_NOT_MASTERED');

    // 6. NPC visit endpoints return full normalized plots/factories/regionMastery
    for (const npcCode of ['ET-DEMO1', 'ET-DEMO2']) {
      const npcRes = await httpJson(baseUrl, `/api/sync/essaytown/visit/${npcCode}`, { cookie });
      assert.equal(npcRes.status, 200);
      assert.ok(Array.isArray(npcRes.json.town.plots.tomato_education));
      assert.equal(npcRes.json.town.plots.tomato_education.length, 4);
      assert.ok(npcRes.json.town.factories.juice_factory);
      assert.ok(npcRes.json.town.regionMastery);
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Auto-unlock Region 2 when Region 1 reaches 4/4 plots + both factories Lv.3', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-essaytown-autounlock-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const seedState = {
    version: 1,
    seeded: true,
    essayTownConfig: { studentAccess: false },
    essayTownProfiles: {
      admin_auto: {
        username: 'admin_auto',
        friendCode: 'ET-AUTO',
        coins: 1000,
        totalCoinsEarned: 1000,
        onboardingDone: true,
        tutorialStep: 5,
        seeds: { tomato: 2, wheat: 0 },
        unlockedChains: ['tomato_education']
      }
    },
    essayTownTournaments: [],
    users: {
      admin_auto: {
        username: 'admin_auto',
        name: 'Admin Auto',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('admin12345')
      }
    }
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');
  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: stateFile });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const login = await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'admin_auto', password: 'admin12345' }
    });
    const cookie = extractSessionCookie(login.headers);

    for (const idx of [1, 2, 3]) {
      const r = await httpJson(baseUrl, '/api/sync/essaytown/plots/buy', {
        method: 'POST',
        cookie,
        body: { regionId: 'tomato_education', plotIndex: idx }
      });
      assert.equal(r.status, 200);
      assert.equal(r.json.autoUnlockedRegion, null);
    }

    // Upgrade juice_factory Lv.2 -> Lv.3
    await httpJson(baseUrl, '/api/sync/essaytown/factory/upgrade', { method: 'POST', cookie, body: { factoryId: 'juice_factory' } });
    const j3 = await httpJson(baseUrl, '/api/sync/essaytown/factory/upgrade', { method: 'POST', cookie, body: { factoryId: 'juice_factory' } });
    assert.equal(j3.status, 200);
    assert.equal(j3.json.autoUnlockedRegion, null);

    // Upgrade can_factory Lv.2 -> Lv.3 (final requirement -> MUST auto-unlock Region 2!)
    await httpJson(baseUrl, '/api/sync/essaytown/factory/upgrade', { method: 'POST', cookie, body: { factoryId: 'can_factory' } });
    const coinsBeforeFinal = (await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie })).json.profile.coins;
    const c3 = await httpJson(baseUrl, '/api/sync/essaytown/factory/upgrade', { method: 'POST', cookie, body: { factoryId: 'can_factory' } });
    assert.equal(c3.status, 200);
    assert.ok(c3.json.autoUnlockedRegion, 'Expected autoUnlockedRegion on completing Region 1 mastery');
    assert.equal(c3.json.autoUnlockedRegion.id, 'wheat_environment');
    assert.equal(c3.json.autoUnlockedRegion.rewardCoins, 30);
    assert.equal(c3.json.autoUnlockedRegion.bonusSeeds, 2);
    assert.ok(c3.json.profile.unlockedChains.includes('wheat_environment'));
    assert.equal(c3.json.profile.seeds.wheat, 2);
    // Spent 150 Xu for Lv.3, gained +30 Xu bonus -> net -120 Xu
    assert.equal(c3.json.profile.coins, coinsBeforeFinal - 150 + 30);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Shop packs, boosters, hiring NPC helpers & server-authoritative AFK catchup', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-essaytown-shop-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const seedState = {
    version: 1,
    seeded: true,
    essayTownConfig: { studentAccess: false },
    essayTownProfiles: {
      admin_shop: {
        username: 'admin_shop',
        friendCode: 'ET-SHOP',
        coins: 400,
        totalCoinsEarned: 400,
        onboardingDone: true,
        tutorialStep: 5,
        seeds: { tomato: 0, wheat: 0 },
        inventory: { tomato: 0, tomato_juice: 0, tomato_can: 5, wheat: 0, bread: 0 },
        unlockedChains: ['tomato_education']
      }
    },
    essayTownTournaments: [],
    users: {
      admin_shop: {
        username: 'admin_shop',
        name: 'Admin Shop',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('admin12345')
      }
    }
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');
  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: stateFile });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const login = await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'admin_shop', password: 'admin12345' }
    });
    const cookie = extractSessionCookie(login.headers);

    // 1. Buy seed_tomato_5 (22 Xu) -> -22 Xu, +5 tomato seeds
    const buySeeds = await httpJson(baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST',
      cookie,
      body: { itemId: 'seed_tomato_5' }
    });
    assert.equal(buySeeds.status, 200);
    assert.equal(buySeeds.json.spentCoins, 22);
    assert.equal(buySeeds.json.profile.seeds.tomato, 5);
    assert.equal(buySeeds.json.profile.coins, 378);

    // 2. Hire auto_planter (45 Xu) -> immediate catchup plants & waters plot #0 (uses 1 real seed)
    const hirePlanter = await httpJson(baseUrl, '/api/sync/essaytown/helpers/hire', {
      method: 'POST',
      cookie,
      body: { helperId: 'auto_planter' }
    });
    assert.equal(hirePlanter.status, 200);
    assert.equal(hirePlanter.json.level, 1);
    assert.equal(hirePlanter.json.afkReport.planted, 1);
    assert.equal(hirePlanter.json.afkReport.watered, 1);
    assert.equal(hirePlanter.json.profile.seeds.tomato, 4);
    assert.equal(hirePlanter.json.profile.plots.tomato_education[0].state, 'growing');
    assert.equal(hirePlanter.json.profile.totalPlanted, 1);

    // 3. Buy rain_cloud (18 Xu) -> reduces growing timer by 120s (15s -> ready immediately!)
    const rain = await httpJson(baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST',
      cookie,
      body: { itemId: 'rain_cloud' }
    });
    assert.equal(rain.status, 200);
    assert.equal(rain.json.effect.spedUp, 1);

    // 4. Hire auto_harvester (65 Xu) -> harvests ripe plot #0 (+2 tomato, +12 Xu) and auto_planter replants plot #0!
    // Factories stay idle until auto_chef is hired!
    const hireHarv = await httpJson(baseUrl, '/api/sync/essaytown/helpers/hire', {
      method: 'POST',
      cookie,
      body: { helperId: 'auto_harvester' }
    });
    assert.equal(hireHarv.status, 200);
    assert.equal(hireHarv.json.afkReport.harvested, 1);
    assert.equal(hireHarv.json.afkReport.factoryStarted, 0);
    assert.equal(hireHarv.json.afkReport.planted, 1);
    assert.equal(hireHarv.json.profile.factories.juice_factory.state, 'idle');
    assert.equal(hireHarv.json.profile.seeds.tomato, 3);

    // 4B. Hire auto_chef (80 Xu) -> automatically starts juice_factory using harvested tomatoes!
    const hireChef = await httpJson(baseUrl, '/api/sync/essaytown/helpers/hire', {
      method: 'POST',
      cookie,
      body: { helperId: 'auto_chef' }
    });
    assert.equal(hireChef.status, 200);
    assert.equal(hireChef.json.afkReport.factoryStarted, 1);
    assert.equal(hireChef.json.profile.factories.juice_factory.state, 'processing');

    // 5. Golden fertilizer (35 Xu) finishes both growing plot & processing juice factory immediately!
    const fert = await httpJson(baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST',
      cookie,
      body: { itemId: 'golden_fertilizer' }
    });
    assert.equal(fert.status, 200);
    assert.equal(fert.json.effect.ripenedPlots, 1);
    assert.equal(fert.json.effect.finishedFactories, 1);

    // 6. Toggle auto_planter OFF -> tick harvests & collects factory, does NOT replant!
    const tog = await httpJson(baseUrl, '/api/sync/essaytown/helpers/toggle', {
      method: 'POST',
      cookie,
      body: { helperId: 'auto_planter', enabled: false }
    });
    assert.equal(tog.status, 200);
    assert.equal(tog.json.enabled, false);

    const tick1 = await httpJson(baseUrl, '/api/sync/essaytown/helpers/tick', { method: 'POST', cookie });
    assert.equal(tick1.status, 200);
    assert.equal(tick1.json.acted, true);
    assert.equal(tick1.json.summary.harvested, 1);
    assert.equal(tick1.json.summary.factoryCollected, 1);
    assert.equal(tick1.json.summary.planted, 0, 'Paused auto_planter MUST NOT plant');
    assert.equal(tick1.json.profile.plots.tomato_education[0].state, 'empty');

    // 7. Hire auto_seller (110 Xu) with inventory.tomato_can = 5 -> sells excess 3 (keeps 2), earns +84 Xu!
    const coinsBeforeSeller = tick1.json.profile.coins;
    const hireSeller = await httpJson(baseUrl, '/api/sync/essaytown/helpers/hire', {
      method: 'POST',
      cookie,
      body: { helperId: 'auto_seller' }
    });
    assert.equal(hireSeller.status, 200);
    assert.equal(hireSeller.json.profile.inventory.tomato_can, 2);
    assert.equal(hireSeller.json.afkReport.soldQty, 3);
    assert.equal(hireSeller.json.profile.coins, coinsBeforeSeller - 110 + 3 * 28);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Admin Sandbox RBAC & 7-region unlock/reset flow', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-essaytown-sandbox-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const seedState = {
    version: 1,
    seeded: true,
    essayTownConfig: { studentAccess: true },
    essayTownProfiles: {},
    essayTownTournaments: [],
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Super Admin',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('admin12345')
      },
      plain_teacher: {
        username: 'plain_teacher',
        name: 'Teacher',
        role: 'teacher',
        isSuperAdmin: false,
        passwordHash: makeScryptHash('teach12345')
      },
      plain_student: {
        username: 'plain_student',
        name: 'Student',
        role: 'student',
        passwordHash: makeScryptHash('stu12345')
      }
    }
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');
  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: stateFile });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const adminCookie = extractSessionCookie((await httpJson(baseUrl, '/api/sync/auth/login', { method: 'POST', body: { username: 'tuanpro123s', password: 'admin12345' } })).headers);
    const teachCookie = extractSessionCookie((await httpJson(baseUrl, '/api/sync/auth/login', { method: 'POST', body: { username: 'plain_teacher', password: 'teach12345' } })).headers);
    const stuCookie = extractSessionCookie((await httpJson(baseUrl, '/api/sync/auth/login', { method: 'POST', body: { username: 'plain_student', password: 'stu12345' } })).headers);

    // Non-superadmin MUST get 403
    assert.equal((await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', { method: 'POST', cookie: stuCookie, body: { action: 'grant_all' } })).status, 403);
    assert.equal((await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', { method: 'POST', cookie: teachCookie, body: { action: 'grant_all' } })).status, 403);

    // Super Admin grant_all
    const ga = await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', { method: 'POST', cookie: adminCookie, body: { action: 'grant_all' } });
    assert.equal(ga.status, 200);
    assert.ok(ga.json.profile.coins >= 999999);
    assert.ok(ga.json.profile.seeds.grape >= 99);

    // Super Admin unlock_all_regions (all 7 regions, 4/4 plots, Lv.3 factories)
    const ur = await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', { method: 'POST', cookie: adminCookie, body: { action: 'unlock_all_regions' } });
    assert.equal(ur.status, 200);
    assert.equal(ur.json.profile.unlockedChains.length, 7);
    assert.equal(ur.json.profile.factories.grape_press.level, 3);

    // Super Admin hire_all_helpers (all 4 NPCs max level)
    const hh = await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', { method: 'POST', cookie: adminCookie, body: { action: 'hire_all_helpers' } });
    assert.equal(hh.status, 200);
    assert.equal(hh.json.profile.helpers.auto_planter.level, 3);
    assert.equal(hh.json.profile.helpers.auto_harvester.level, 3);
    assert.equal(hh.json.profile.helpers.auto_chef.level, 3);
    assert.equal(hh.json.profile.helpers.auto_seller.level, 3);

    // Super Admin reset_profile (back to solo starter: 0 NPCs, 1 region)
    const rp = await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', { method: 'POST', cookie: adminCookie, body: { action: 'reset_profile' } });
    assert.equal(rp.status, 200);
    assert.equal(rp.json.profile.unlockedChains.length, 1);
    assert.equal(rp.json.profile.helpers.auto_planter.level, 0);
    assert.equal(rp.json.profile.helpers.auto_harvester.level, 0);
    assert.equal(rp.json.profile.helpers.auto_chef.level, 0);
    assert.equal(rp.json.profile.helpers.auto_seller.level, 0);
    assert.equal(rp.json.profile.coins, 0);
    assert.equal(rp.json.profile.seeds.tomato, 1);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Tier-3 NPC perks, regional perks (dairy qty 3, coffee -45s) & structured shortage error codes', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-essaytown-perks-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const seedState = {
    version: 1,
    seeded: true,
    essayTownConfig: { studentAccess: false },
    essayTownProfiles: {
      tuanpro123s: {
        username: 'tuanpro123s',
        friendCode: 'ET-PERK',
        coins: 5,
        totalCoinsEarned: 5,
        onboardingDone: true,
        tutorialStep: 5,
        seeds: { tomato: 0, wheat: 0, milk: 0, pumpkin: 0, carrot: 0, mushroom: 0, grape: 0 },
        inventory: { tomato: 0, tomato_juice: 0, tomato_can: 4, milk: 0, pumpkin: 0 },
        unlockedChains: ['tomato_education', 'wheat_environment', 'dairy_cheese', 'coffee_cafe'],
        helpers: {
          auto_planter: { level: 3, enabled: true },
          auto_harvester: { level: 3, enabled: true },
          auto_chef: { level: 3, enabled: true },
          auto_seller: { level: 3, enabled: true }
        }
      }
    },
    essayTownTournaments: [],
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Admin Perk',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('admin12345')
      }
    }
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');
  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: stateFile });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const cookie = extractSessionCookie((await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'tuanpro123s', password: 'admin12345' }
    })).headers);

    // 1. Structured error codes: NO_SEEDS, NOT_ENOUGH_COINS, NO_RAW_MATERIAL
    const noSeed = await httpJson(baseUrl, '/api/sync/essaytown/plots/plant', {
      method: 'POST',
      cookie,
      body: { regionId: 'tomato_education', plotIndex: 0 }
    });
    assert.equal(noSeed.status, 400);
    assert.equal(noSeed.json.code, 'NO_SEEDS');

    const noCoinsPlot = await httpJson(baseUrl, '/api/sync/essaytown/plots/buy', {
      method: 'POST',
      cookie,
      body: { regionId: 'tomato_education', plotIndex: 1 }
    });
    assert.equal(noCoinsPlot.status, 400);
    assert.equal(noCoinsPlot.json.code, 'NOT_ENOUGH_COINS');

    const noCoinsFac = await httpJson(baseUrl, '/api/sync/essaytown/factory/upgrade', {
      method: 'POST',
      cookie,
      body: { factoryId: 'juice_factory' }
    });
    assert.equal(noCoinsFac.status, 400);
    assert.equal(noCoinsFac.json.code, 'NOT_ENOUGH_COINS');

    const noRaw = await httpJson(baseUrl, '/api/sync/essaytown/factory/process', {
      method: 'POST',
      cookie,
      body: { factoryId: 'juice_factory' }
    });
    assert.equal(noRaw.status, 400);
    assert.equal(noRaw.json.code, 'NO_RAW_MATERIAL');

    // 2. Grant resources via sandbox to test Lv.3 NPC seller (+40% & keepBuffer 1), dairy qty 3, coffee -45s
    // First trigger helpers/tick directly with tomato_can = 4 -> Lv.3 seller keeps 1, sells 3 at +40% (round(3*28*1.4) = 118 Xu)
    const tickSell = await httpJson(baseUrl, '/api/sync/essaytown/helpers/tick', { method: 'POST', cookie });
    assert.equal(tickSell.status, 200);
    assert.equal(tickSell.json.acted, true);
    assert.equal(tickSell.json.profile.inventory.tomato_can, 1);
    assert.equal(tickSell.json.summary.soldQty, 3);
    assert.equal(tickSell.json.summary.coinsEarned, Math.round(3 * 28 * 1.4));

    // Unlock all plots & grant seeds via sandbox -> verify dairy harvest qty + coffee -45s speedup
    await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', { method: 'POST', cookie, body: { action: 'grant_all' } });
    await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', { method: 'POST', cookie, body: { action: 'unlock_all_regions' } });

    // Disable auto_harvester & auto_planter so manual actions are isolated
    await httpJson(baseUrl, '/api/sync/essaytown/helpers/toggle', { method: 'POST', cookie, body: { helperId: 'auto_harvester', enabled: false } });
    await httpJson(baseUrl, '/api/sync/essaytown/helpers/toggle', { method: 'POST', cookie, body: { helperId: 'auto_planter', enabled: false } });
    await httpJson(baseUrl, '/api/sync/essaytown/helpers/toggle', { method: 'POST', cookie, body: { helperId: 'auto_chef', enabled: false } });
    await httpJson(baseUrl, '/api/sync/essaytown/helpers/toggle', { method: 'POST', cookie, body: { helperId: 'auto_seller', enabled: false } });

    // Dairy: plant, water, instant finish, harvest -> MUST grant qty = 3
    await httpJson(baseUrl, '/api/sync/essaytown/plots/plant', { method: 'POST', cookie, body: { regionId: 'dairy_cheese', plotIndex: 0 } });
    await httpJson(baseUrl, '/api/sync/essaytown/plots/water', { method: 'POST', cookie, body: { regionId: 'dairy_cheese', plotIndex: 0 } });
    await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', { method: 'POST', cookie, body: { action: 'instant_finish' } });
    const dairyH = await httpJson(baseUrl, '/api/sync/essaytown/plots/harvest', { method: 'POST', cookie, body: { regionId: 'dairy_cheese', plotIndex: 0 } });
    assert.equal(dairyH.status, 200);
    assert.equal(dairyH.json.harvested.qty, 3);

    // Coffee: plant, water, translate coffee sentence -> MUST apply -45000ms speedup
    await httpJson(baseUrl, '/api/sync/essaytown/plots/plant', { method: 'POST', cookie, body: { regionId: 'coffee_cafe', plotIndex: 0 } });
    await httpJson(baseUrl, '/api/sync/essaytown/plots/water', { method: 'POST', cookie, body: { regionId: 'coffee_cafe', plotIndex: 0 } });
    const coffeeChain = ESSAY_TOWN_CHAINS.find(c => c.id === 'coffee_cafe');
    const c1 = coffeeChain.sentences[0];
    const cGrade = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie,
      body: { sentenceId: c1.id, text: c1.modelEn }
    });
    assert.equal(cGrade.status, 200);
    assert.equal(cGrade.json.speedupAppliedMs, 45000);

    // Lv.3 auto_planter: seedSaveEvery === 4 refund & batch planting 4 plots on tick
    const stBefore = await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie });
    const plantedBefore = stBefore.json.profile.totalPlanted;
    const seedsBefore = stBefore.json.profile.seeds.tomato;
    await httpJson(baseUrl, '/api/sync/essaytown/helpers/toggle', { method: 'POST', cookie, body: { helperId: 'auto_planter', enabled: true } });
    const batchTick = await httpJson(baseUrl, '/api/sync/essaytown/helpers/tick', { method: 'POST', cookie });
    assert.equal(batchTick.status, 200);
    assert.ok(batchTick.json.summary.planted >= 4, 'Lv.3 auto_planter should plant up to 4 empty plots per tick');
    // Verify at least 1 seed refund when crossing multiple of 4 planted
    const plantedTomato = batchTick.json.profile.plots.tomato_education.filter(p => p.state === 'growing').length;
    assert.equal(plantedTomato, 4);
    const totalAfter = batchTick.json.profile.totalPlanted;
    const expectedRefunds = Math.floor(totalAfter / 4) - Math.floor(plantedBefore / 4);
    assert.ok(expectedRefunds >= 1);
    const tomatoUsed = Math.max(0, seedsBefore - batchTick.json.profile.seeds.tomato);
    assert.ok(tomatoUsed <= 4, 'Lv.3 seedSaveEvery must not consume more than 4 tomato seeds');
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Auto-deliver truck coins, juice->can auto-chain & customizable tutorialSteps RBAC', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-essaytown-autodeliver-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const now = Date.now();
  const seedState = {
    version: 1,
    seeded: true,
    essayTownConfig: { studentAccess: true },
    essayTownProfiles: {
      tuanpro123s: {
        username: 'tuanpro123s',
        friendCode: 'ET-DLV1',
        coins: 0,
        totalCoinsEarned: 0,
        onboardingDone: true,
        tutorialStep: 5,
        seeds: { tomato: 1 },
        inventory: { tomato: 2, tomato_juice: 0, tomato_can: 0 },
        unlockedChains: ['tomato_education'],
        helpers: {
          auto_planter: { level: 0, enabled: true },
          auto_harvester: { level: 0, enabled: true },
          auto_chef: { level: 0, enabled: true },
          auto_seller: { level: 0, enabled: true }
        },
        factories: {
          juice_factory: { level: 1, state: 'processing', startedAtMs: now - 60000, durationMs: 45000, readyAtMs: now - 1000, pendingOutputQty: 1 },
          can_factory: { level: 1, state: 'idle', startedAtMs: 0, durationMs: 0, readyAtMs: 0, pendingOutputQty: 0 }
        }
      }
    },
    essayTownTournaments: [],
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Admin DLV',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('admin12345')
      },
      stu_dlv: {
        username: 'stu_dlv',
        name: 'Student DLV',
        role: 'student',
        passwordHash: makeScryptHash('stu12345')
      }
    }
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');
  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: stateFile });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const adminCookie = extractSessionCookie((await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'tuanpro123s', password: 'admin12345' }
    })).headers);
    const stuCookie = extractSessionCookie((await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'stu_dlv', password: 'stu12345' }
    })).headers);

    // 1. Default tutorialSteps returned on GET /state
    const st0 = await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie: adminCookie });
    assert.equal(st0.status, 200);
    assert.ok(Array.isArray(st0.json.tutorialSteps) && st0.json.tutorialSteps.length >= 5);

    // 2. Student gets 403 when trying to edit tutorialSteps
    const stuEdit = await httpJson(baseUrl, '/api/sync/essaytown/admin/config', {
      method: 'POST',
      cookie: stuCookie,
      body: { tutorialSteps: [{ id: 'x', badge: 'B1', title: 'Hack', desc: 'No', targetZone: 'none' }] }
    });
    assert.equal(stuEdit.status, 403);

    // 3. Staff updates tutorialSteps without clobbering studentAccess=true
    const customSteps = [
      { id: 'c1', badge: 'Mẹo 1', title: 'Dịch bài trước khi gieo', desc: 'Bắt đầu với câu #1 để lấy 2 hạt.', targetZone: 'translation' },
      { id: 'c2', badge: 'Mẹo 2', title: 'Xe tải tự cộng Xu', desc: 'Chờ hàng ra xe tải nhận tiền ngay!', targetZone: 'truck' }
    ];
    const updCfg = await httpJson(baseUrl, '/api/sync/essaytown/admin/config', {
      method: 'POST',
      cookie: adminCookie,
      body: { tutorialSteps: customSteps }
    });
    assert.equal(updCfg.status, 200);
    assert.equal(updCfg.json.studentAccess, true);
    assert.equal(updCfg.json.tutorialSteps.length, 2);
    assert.equal(updCfg.json.tutorialSteps[0].title, 'Dịch bài trước khi gieo');

    // 4. auto-deliver: ready juice_factory chains automatically into idle can_factory!
    const ad1 = await httpJson(baseUrl, '/api/sync/essaytown/factory/auto-deliver', { method: 'POST', cookie: adminCookie });
    assert.equal(ad1.status, 200);
    assert.equal(ad1.json.delivered, true);
    assert.equal(ad1.json.deliveries[0].factoryId, 'juice_factory');
    assert.equal(ad1.json.deliveries[0].soldAtTruck, false);
    assert.equal(ad1.json.deliveries[0].autoChainedTo, 'can_factory');
    assert.equal(ad1.json.profile.factories.juice_factory.state, 'idle');
    assert.equal(ad1.json.profile.factories.can_factory.state, 'processing');
    assert.equal(ad1.json.profile.coins, 6); // juice_factory Lv.1 bonusCoins = 6

    // 5. Fast-forward can_factory & run auto-deliver -> sells at truck straight into coins!
    await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', { method: 'POST', cookie: adminCookie, body: { action: 'instant_finish' } });
    const ad2 = await httpJson(baseUrl, '/api/sync/essaytown/factory/auto-deliver', { method: 'POST', cookie: adminCookie });
    assert.equal(ad2.status, 200);
    assert.equal(ad2.json.delivered, true);
    assert.equal(ad2.json.deliveries[0].factoryId, 'can_factory');
    assert.equal(ad2.json.deliveries[0].soldAtTruck, true);
    // can_factory Lv.1 bonusCoins = 8, tomato_can sellPrice = 28 -> +36 Xu -> total 42 Xu
    assert.equal(ad2.json.deliveries[0].totalCoins, 36);
    assert.equal(ad2.json.profile.coins, 42);
    assert.equal(ad2.json.profile.factories.can_factory.state, 'idle');
    assert.equal(ad2.json.profile.inventory.tomato_can, 0);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Anti-exploit speedup lock, Staff curriculum CRUD + bulk import & test-grade', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-essaytown-curr-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const now = Date.now();
  const seedState = {
    version: 1,
    seeded: true,
    essayTownConfig: { studentAccess: true },
    essayTownProfiles: {
      staff_curr: {
        username: 'staff_curr',
        friendCode: 'ET-CUR1',
        coins: 50,
        totalCoinsEarned: 50,
        onboardingDone: true,
        tutorialStep: 5,
        seeds: { tomato: 5 },
        unlockedChains: ['tomato_education'],
        plots: {
          tomato_education: [
            { index: 0, unlocked: true, state: 'growing', plantedAtMs: now - 5000, durationMs: 90000, readyAtMs: now + 85000 },
            { index: 1, unlocked: false, state: 'empty', plantedAtMs: 0, durationMs: 0, readyAtMs: 0 },
            { index: 2, unlocked: false, state: 'empty', plantedAtMs: 0, durationMs: 0, readyAtMs: 0 },
            { index: 3, unlocked: false, state: 'empty', plantedAtMs: 0, durationMs: 0, readyAtMs: 0 }
          ]
        }
      }
    },
    essayTownTournaments: [],
    users: {
      staff_curr: {
        username: 'staff_curr',
        name: 'Staff Curr',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('admin12345')
      },
      stu_curr: {
        username: 'stu_curr',
        name: 'Student Curr',
        role: 'student',
        passwordHash: makeScryptHash('stu12345')
      }
    }
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');
  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: stateFile });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const staffCookie = extractSessionCookie((await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'staff_curr', password: 'admin12345' }
    })).headers);
    const stuCookie = extractSessionCookie((await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'stu_curr', password: 'stu12345' }
    })).headers);

    // 1. Speedup lock: first time reaching >= 8 gives 30s speedup; weaker/equal retry gives 0 speedup & preserves best text
    const t1 = ESSAY_TOWN_CHAINS[0].sentences[0];
    const goodFirst = 'In modern society, whether university education should be free for all students remains a debated issue.';
    const r1 = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie: staffCookie,
      body: { sentenceId: t1.id, text: goodFirst }
    });
    assert.equal(r1.status, 200);
    assert.ok(r1.json.grade.score >= 8 && r1.json.grade.score <= 9, `Expected 8-9, got ${r1.json.grade.score}`);
    assert.equal(r1.json.speedupAppliedMs, 30000);

    // Submit a different weaker sentence -> 0 Xu, 0 seeds, 0 speedup, original best text preserved!
    const rWeakRetry = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie: staffCookie,
      body: { sentenceId: t1.id, text: 'university educaton is free for studens in goverment society' }
    });
    assert.equal(rWeakRetry.status, 200);
    assert.equal(rWeakRetry.json.coinDelta, 0);
    assert.equal(rWeakRetry.json.seedsAwarded, 0);
    assert.equal(rWeakRetry.json.speedupAppliedMs, 0);
    assert.equal(rWeakRetry.json.profile.sentenceTexts[t1.id], goodFirst);

    // Upgrade to 10/10 -> genuine improvement grants speedup again
    const r10 = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie: staffCookie,
      body: { sentenceId: t1.id, text: t1.modelEn }
    });
    assert.equal(r10.status, 200);
    assert.equal(r10.json.grade.score, 10);
    assert.equal(r10.json.speedupAppliedMs, 30000);

    // Resubmit anything after 10/10 -> 400 ALREADY_MASTERED
    const rLocked = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie: staffCookie,
      body: { sentenceId: t1.id, text: t1.modelEn }
    });
    assert.equal(rLocked.status, 400);
    assert.equal(rLocked.json.code, 'ALREADY_MASTERED');

    // 2. RBAC: Student gets 403 on curriculum management & test-grade
    assert.equal((await httpJson(baseUrl, '/api/sync/essaytown/admin/chains', {
      method: 'POST',
      cookie: stuCookie,
      body: { chainId: 'tomato_education', bulkLines: 'A | B' }
    })).status, 403);
    assert.equal((await httpJson(baseUrl, '/api/sync/essaytown/admin/test-grade', {
      method: 'POST',
      cookie: stuCookie,
      body: { vi: 'Xin chào', modelEn: 'Hello everyone here today.', userText: 'Hello everyone here today.' }
    })).status, 403);

    // 3. Staff bulk-appends a custom sentence & verifies persistence normalization
    const bulkRes = await httpJson(baseUrl, '/api/sync/essaytown/admin/chains', {
      method: 'POST',
      cookie: staffCookie,
      body: {
        chainId: 'tomato_education',
        mode: 'append',
        bulkLines: 'Chính phủ nên đầu tư mạnh vào giao thông công cộng. | Governments should invest heavily in public transport. | invest heavily, public transport'
      }
    });
    assert.equal(bulkRes.status, 200);
    assert.ok(bulkRes.json.customChainIds.includes('tomato_education'));
    const updatedTomato = bulkRes.json.chains.find(c => c.id === 'tomato_education');
    assert.equal(updatedTomato.sentences.length, 13);
    const addedS = updatedTomato.sentences[12];

    // Confirm normalizeEssayTownConfig preserves customChains cleanly
    const persistedCfg = normalizeEssayTownConfig({ studentAccess: true, customChains: { tomato_education: updatedTomato.sentences } });
    assert.ok(persistedCfg.customChains?.tomato_education?.length === 13);

    // Grade the newly added custom sentence live!
    const customGrade = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie: staffCookie,
      body: { sentenceId: addedS.id, text: addedS.modelEn }
    });
    assert.equal(customGrade.status, 200);
    assert.equal(customGrade.json.grade.score, 10);

    // 4. Test-grade endpoint does NOT mutate player coins
    const coinsBefore = customGrade.json.profile.coins;
    const tg = await httpJson(baseUrl, '/api/sync/essaytown/admin/test-grade', {
      method: 'POST',
      cookie: staffCookie,
      body: {
        vi: 'Trường học nên dạy kỹ năng sống.',
        modelEn: 'Schools should teach essential life skills to young students.',
        userText: 'Schools should to teach skills.'
      }
    });
    assert.equal(tg.status, 200);
    assert.ok(tg.json.grade.score >= 1 && tg.json.grade.score <= 5);
    const stAfter = await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie: staffCookie });
    assert.equal(stAfter.json.profile.coins, coinsBefore);

    // 5. Reset chain restores default 12 sentences
    const rst = await httpJson(baseUrl, '/api/sync/essaytown/admin/chains', {
      method: 'POST',
      cookie: staffCookie,
      body: { chainId: 'tomato_education', reset: true }
    });
    assert.equal(rst.status, 200);
    assert.equal(rst.json.customChainIds.includes('tomato_education'), false);
    assert.equal(rst.json.chains.find(c => c.id === 'tomato_education').sentences.length, 12);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Hero 60fps motion smoothness: rounded corners, bounded step delta, cusp-free sin^2 bob, facing hysteresis', () => {
  const sampleGraph = {
    nodes: {
      factory_desk: [478, 466],
      factory_entry: [568, 522],
      south_mid: [630, 626],
      south_west: [438, 608],
      sw_road: [382, 520],
      plot1_gate: [256, 444],
      w_curve: [182, 408],
      hub_west: [118, 354],
      nw_road: [108, 286],
      plot0_gate: [176, 252]
    },
    edges: [
      ['factory_desk', 'factory_entry'],
      ['factory_entry', 'south_mid'],
      ['south_mid', 'south_west'],
      ['south_west', 'sw_road'],
      ['sw_road', 'plot1_gate'],
      ['plot1_gate', 'w_curve'],
      ['w_curve', 'hub_west'],
      ['hub_west', 'nw_road'],
      ['nw_road', 'plot0_gate']
    ],
    defaultNode: 'factory_desk'
  };

  const { metrics } = buildSmoothWalkPath(sampleGraph, 478, 466, 'plot0_gate', 24, 5);
  assert.ok(metrics.total > 500, 'Expected full multi-bend road path');

  const dt = 1 / 60;
  let dist = 0;
  let walkPhase = 0;
  let prevPos = samplePolylineAt(metrics, 0);
  let prevBob = 0;
  let facing = 1;
  const flipFrames = [];
  let maxStepPx = 0;
  let firstSpeed = 0;
  let peakSpeed = 0;

  for (let frame = 0; frame < 600 && dist < metrics.total - 0.5; frame += 1) {
    const speed = computeEasedWalkSpeed(dist, metrics.total, 215);
    if (frame === 0) firstSpeed = speed;
    if (speed > peakSpeed) peakSpeed = speed;
    const stepPx = speed * dt;
    dist = Math.min(metrics.total, dist + stepPx);
    const p = samplePolylineAt(metrics, dist);
    const lookP = samplePolylineAt(metrics, Math.min(metrics.total, dist + 28));
    const movePx = Math.hypot(p.x - prevPos.x, p.y - prevPos.y);
    if (movePx > maxStepPx) maxStepPx = movePx;
    prevPos = p;

    const nextFacing = computeWalkFacing(facing, p.dx, lookP.dx, 0.28);
    if (nextFacing !== facing) {
      flipFrames.push(frame);
      facing = nextFacing;
    }

    walkPhase += stepPx * 0.095;
    const gait = computeSmoothWalkGait(walkPhase);
    assert.ok(gait.bodyBobY <= 0.001 && gait.bodyBobY >= -2.61, `bodyBobY out of range: ${gait.bodyBobY}`);
    assert.ok(Math.abs(gait.bodyBobY - prevBob) <= 0.9, 'bodyBobY changed too abruptly between 60fps frames');
    prevBob = gait.bodyBobY;
  }

  const endSpeed = computeEasedWalkSpeed(metrics.total - 1, metrics.total, 215);
  assert.ok(firstSpeed < peakSpeed * 0.7, 'Expected ease-in start slower than peak');
  assert.ok(endSpeed < peakSpeed * 0.6, 'Expected ease-out stop slower than peak');
  assert.ok(maxStepPx <= 4.5, `Expected smooth 60fps step <= 4.5px, got ${maxStepPx}`);
  for (let i = 1; i < flipFrames.length; i += 1) {
    assert.ok(flipFrames[i] - flipFrames[i - 1] >= 10, `Rapid facing flip detected at frames ${flipFrames[i - 1]} & ${flipFrames[i]}`);
  }
});

test('Streaming incremental +Xu factory payouts pay partial deltas mid-batch and exact remainder on finish (zero double-payout)', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-essaytown-stream-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const now = Date.now();
  // Bakery Lv.1: outputQty=1, bonusCoins=10, sellPrice=26 -> totalBatchCoins = 36 Xu
  // Put bakery at 50% elapsed (22.5s of 45s) and can_factory at 60% elapsed (30s of 50s, total = 8+28 = 36 Xu)
  const seedState = {
    version: 1,
    seeded: true,
    essayTownConfig: { studentAccess: false },
    essayTownProfiles: {
      tuanpro123s: {
        username: 'tuanpro123s',
        friendCode: 'ET-STRM',
        coins: 100,
        totalCoinsEarned: 100,
        onboardingDone: true,
        tutorialStep: 5,
        unlockedChains: ['tomato_education', 'wheat_environment'],
        inventory: { tomato: 0, tomato_juice: 0, tomato_can: 0, wheat: 0, bread: 0 },
        factories: {
          bakery: {
            level: 1,
            state: 'processing',
            startedAtMs: now - 22500,
            durationMs: 45000,
            readyAtMs: now + 22500,
            pendingOutputQty: 1,
            creditedCoins: 0,
            totalBatchCoins: 36
          },
          can_factory: {
            level: 1,
            state: 'processing',
            startedAtMs: now - 30000,
            durationMs: 50000,
            readyAtMs: now + 20000,
            pendingOutputQty: 1,
            creditedCoins: 0,
            totalBatchCoins: 36
          }
        }
      }
    },
    essayTownTournaments: [],
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Admin Stream',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('admin12345')
      }
    }
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');
  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: stateFile });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const login = await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'tuanpro123s', password: 'admin12345' }
    });
    const cookie = extractSessionCookie(login.headers);

    // 1. Mid-batch streaming tick pays real partial +Xu immediately
    const tick1 = await httpJson(baseUrl, '/api/sync/essaytown/factory/auto-deliver', {
      method: 'POST',
      cookie,
      body: { streaming: true }
    });
    assert.equal(tick1.status, 200);
    assert.equal(tick1.json.streamed, true);
    assert.equal(tick1.json.delivered, false);
    const bakeryTick = tick1.json.streamingPayouts.find(p => p.factoryId === 'bakery');
    const canTick = tick1.json.streamingPayouts.find(p => p.factoryId === 'can_factory');
    assert.ok(bakeryTick && bakeryTick.deltaCoins >= 16 && bakeryTick.deltaCoins < 36, `Unexpected bakery delta: ${JSON.stringify(bakeryTick)}`);
    assert.ok(canTick && canTick.deltaCoins >= 19 && canTick.deltaCoins < 36, `Unexpected can delta: ${JSON.stringify(canTick)}`);
    assert.equal(tick1.json.profile.coins, 100 + bakeryTick.deltaCoins + canTick.deltaCoins);

    // 2. Immediate repeat at same time pays ZERO duplicate delta
    const tickDup = await httpJson(baseUrl, '/api/sync/essaytown/factory/auto-deliver', {
      method: 'POST',
      cookie,
      body: { streaming: true }
    });
    assert.equal(tickDup.status, 200);
    assert.equal(tickDup.json.streamed, false);
    assert.equal(tickDup.json.totalCoinsEarned, 0);
    assert.equal(tickDup.json.profile.coins, tick1.json.profile.coins);

    // 3. Finish factories via instant_finish sandbox and verify EXACT remainder (zero double payout)
    const fin = await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', {
      method: 'POST',
      cookie,
      body: { action: 'instant_finish' }
    });
    assert.equal(fin.status, 200);

    // 3a. Settle bakery via auto-deliver
    const doneBakery = await httpJson(baseUrl, '/api/sync/essaytown/factory/auto-deliver', {
      method: 'POST',
      cookie,
      body: { factoryId: 'bakery' }
    });
    assert.equal(doneBakery.status, 200);
    assert.equal(doneBakery.json.delivered, true);
    assert.equal(doneBakery.json.deliveries[0].fullBatchCoins, 36);
    assert.equal(doneBakery.json.deliveries[0].alreadyStreamedCoins, bakeryTick.deltaCoins);
    assert.equal(doneBakery.json.deliveries[0].totalCoins, 36 - bakeryTick.deltaCoins);
    assert.equal(doneBakery.json.profile.factories.bakery.creditedCoins, 0);
    assert.equal(doneBakery.json.profile.factories.bakery.totalBatchCoins, 0);
    assert.equal(doneBakery.json.profile.inventory.bread, 0);

    // 3b. Settle can_factory via manual /factory/collect -> exact remainder only, no duplicate inventory!
    const doneCan = await httpJson(baseUrl, '/api/sync/essaytown/factory/collect', {
      method: 'POST',
      cookie,
      body: { factoryId: 'can_factory' }
    });
    assert.equal(doneCan.status, 200);
    assert.equal(doneCan.json.collected.bonusCoins, 36 - canTick.deltaCoins);
    assert.equal(doneCan.json.profile.inventory.tomato_can, 0);
    assert.equal(doneCan.json.profile.factories.can_factory.creditedCoins, 0);
    // Grand total across both full batches MUST strictly equal 100 + 36 + 36 = 172 Xu!
    assert.equal(doneCan.json.profile.coins, 172);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Full New-Player Journey: Onboarding -> Tutorial 1-5 -> Zero-Waste Boosters -> Dairy -> Streaming -> Wardrobe', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-essaytown-journey-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const seedState = {
    version: 1,
    seeded: true,
    essayTownConfig: { studentAccess: false },
    essayTownProfiles: {
      tuanpro123s: {
        username: 'tuanpro123s',
        friendCode: 'ET-JRN1',
        coins: 0,
        totalCoinsEarned: 0,
        onboardingDone: false,
        tutorialStep: 0,
        seeds: { tomato: 0 },
        unlockedChains: ['tomato_education']
      }
    },
    essayTownTournaments: [],
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'New Player Admin',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('admin12345')
      }
    }
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');
  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: stateFile });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const login = await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'tuanpro123s', password: 'admin12345' }
    });
    const cookie = extractSessionCookie(login.headers);

    // 1. Onboarding creates avatar & awards 1 starter tomato seed (tutorialStep -> 1)
    const ob = await httpJson(baseUrl, '/api/sync/essaytown/onboarding/complete', {
      method: 'POST',
      cookie,
      body: { avatar: { gender: 'female', skin: 'fair', hairStyle: 'bob', hairColor: 'brown' } }
    });
    assert.equal(ob.status, 200);
    assert.equal(ob.json.profile.onboardingDone, true);
    assert.equal(ob.json.profile.tutorialStep, 1);
    assert.equal(ob.json.profile.seeds.tomato, 1);

    // 2. Translate t1 with Band 9 text -> +10 Xu, +2 seeds (total 3), tutorialStep -> 2
    const gr = await httpJson(baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie,
      body: {
        sentenceId: 't1',
        text: 'In modern society, whether university education should be free for all students remains a widely debated issue.'
      }
    });
    assert.equal(gr.status, 200);
    assert.equal(gr.json.coinDelta, 10);
    assert.equal(gr.json.seedsAwarded, 2);
    assert.equal(gr.json.profile.seeds.tomato, 3);
    assert.equal(gr.json.profile.tutorialStep, 2);

    // 3. Zero-waste guard: buying rain_cloud or golden_fertilizer when NO plot/factory is active MUST return 400 and NOT charge Xu!
    const grant = await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', {
      method: 'POST',
      cookie,
      body: { action: 'grant_all' }
    });
    assert.equal(grant.status, 200);
    const coinsBeforeWaste = grant.json.profile.coins;

    const wasteRain = await httpJson(baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST',
      cookie,
      body: { itemId: 'rain_cloud' }
    });
    assert.equal(wasteRain.status, 400);
    assert.equal(wasteRain.json.code, 'NO_BOOSTER_TARGET');

    const wasteFert = await httpJson(baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST',
      cookie,
      body: { itemId: 'golden_fertilizer' }
    });
    assert.equal(wasteFert.status, 400);
    assert.equal(wasteFert.json.code, 'NO_BOOSTER_TARGET');

    const stAfterWaste = await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie });
    assert.equal(stAfterWaste.json.profile.coins, coinsBeforeWaste);

    // 4. Plant plot #0 (tutorialStep -> 3) -> golden_fertilizer MUST ripen even a 'planted' plot!
    const pl = await httpJson(baseUrl, '/api/sync/essaytown/plots/plant', {
      method: 'POST',
      cookie,
      body: { regionId: 'tomato_education', plotIndex: 0 }
    });
    assert.equal(pl.status, 200);
    assert.equal(pl.json.profile.tutorialStep, 3);
    assert.equal(pl.json.profile.plots.tomato_education[0].state, 'planted');

    const fertOnPlanted = await httpJson(baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST',
      cookie,
      body: { itemId: 'golden_fertilizer' }
    });
    assert.equal(fertOnPlanted.status, 200);
    assert.equal(fertOnPlanted.json.effect.ripenedPlots, 1);
    assert.equal(fertOnPlanted.json.profile.plots.tomato_education[0].state, 'growing');

    // 5. Harvest plot #0 (tutorialStep -> 5)
    const hv = await httpJson(baseUrl, '/api/sync/essaytown/plots/harvest', {
      method: 'POST',
      cookie,
      body: { regionId: 'tomato_education', plotIndex: 0 }
    });
    assert.equal(hv.status, 200);
    assert.equal(hv.json.profile.tutorialStep, 5);

    // 6. Buy seed pack + wardrobe item
    const buySeed = await httpJson(baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST',
      cookie,
      body: { itemId: 'seed_tomato_1' }
    });
    assert.equal(buySeed.status, 200);
    assert.equal(buySeed.json.spentCoins, 5);

    const av = await httpJson(baseUrl, '/api/sync/essaytown/profile/avatar', {
      method: 'POST',
      cookie,
      body: { avatar: { gender: 'female', skin: 'fair', hairStyle: 'bob', hairColor: 'teal', outfit: 'chef', accessory: 'chef_hat' } }
    });
    assert.equal(av.status, 200);
    assert.ok(av.json.spentCoins > 0);
    assert.equal(av.json.profile.avatar.outfit, 'chef');

    // 7. Run juice_factory -> auto-deliver chains into can_factory -> streaming pays partial delta
    const pJuice = await httpJson(baseUrl, '/api/sync/essaytown/factory/process', {
      method: 'POST',
      cookie,
      body: { factoryId: 'juice_factory' }
    });
    assert.equal(pJuice.status, 200);
    await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', { method: 'POST', cookie, body: { action: 'instant_finish' } });
    const chained = await httpJson(baseUrl, '/api/sync/essaytown/factory/auto-deliver', {
      method: 'POST',
      cookie,
      body: {}
    });
    assert.equal(chained.status, 200);
    assert.equal(chained.json.deliveries[0].autoChainedTo, 'can_factory');
    assert.equal(chained.json.profile.factories.can_factory.state, 'processing');
    assert.ok(chained.json.profile.factories.can_factory.totalBatchCoins > 0);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Plain teacher CANNOT toggle EssayTown studentAccess (403 SUPER_ADMIN_ONLY), CAN edit tutorialSteps, and CAN create aieo_vip payment order', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-teacher-rbac-vip-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const seedState = {
    version: 1,
    seeded: true,
    essayTownConfig: { studentAccess: false },
    essayTownProfiles: {},
    essayTownTournaments: [],
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Super Admin',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('admin12345')
      },
      plain_teacher: {
        username: 'plain_teacher',
        name: 'Teacher Demo',
        role: 'teacher',
        isSuperAdmin: false,
        passwordHash: makeScryptHash('teach12345')
      },
      plain_student: {
        username: 'plain_student',
        name: 'Student Demo',
        role: 'student',
        passwordHash: makeScryptHash('stu12345')
      }
    }
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');
  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: stateFile });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const adminCookie = extractSessionCookie((await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'tuanpro123s', password: 'admin12345' }
    })).headers);
    const teachCookie = extractSessionCookie((await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'plain_teacher', password: 'teach12345' }
    })).headers);

    // 1. Plain teacher MUST get 403 SUPER_ADMIN_ONLY when toggling studentAccess
    const teachToggle = await httpJson(baseUrl, '/api/sync/essaytown/admin/config', {
      method: 'POST',
      cookie: teachCookie,
      body: { studentAccess: true }
    });
    assert.equal(teachToggle.status, 403);
    assert.equal(teachToggle.json.code, 'SUPER_ADMIN_ONLY');

    const stillLocked = await httpJson(baseUrl, '/api/sync/essaytown/state', { cookie: adminCookie });
    assert.equal(stillLocked.json.studentAccess, false);

    // 2. Plain teacher CAN still edit tutorialSteps without touching studentAccess
    const teachGuide = await httpJson(baseUrl, '/api/sync/essaytown/admin/config', {
      method: 'POST',
      cookie: teachCookie,
      body: {
        tutorialSteps: [
          { id: 'g1', badge: 'B1', title: 'Hướng dẫn GV', desc: 'GV vẫn sửa được hướng dẫn.', targetZone: 'translation' }
        ]
      }
    });
    assert.equal(teachGuide.status, 200);
    assert.equal(teachGuide.json.studentAccess, false);
    assert.equal(teachGuide.json.tutorialSteps[0].title, 'Hướng dẫn GV');

    // 3. Super Admin CAN toggle studentAccess = true
    const adminToggle = await httpJson(baseUrl, '/api/sync/essaytown/admin/config', {
      method: 'POST',
      cookie: adminCookie,
      body: { studentAccess: true }
    });
    assert.equal(adminToggle.status, 200);
    assert.equal(adminToggle.json.studentAccess, true);

    // 4. Plain teacher CAN create aieo_vip payment order & submit manual unlock request
    const vipOrder = await httpJson(baseUrl, '/api/sync/payment/create-order', {
      method: 'POST',
      cookie: teachCookie,
      body: { itemType: 'aieo_vip' }
    });
    assert.equal(vipOrder.status, 200);
    assert.equal(vipOrder.json.alreadyUnlocked, false);
    assert.equal(vipOrder.json.order.itemType, 'aieo_vip');
    assert.ok(vipOrder.json.order.amount > 0);

    const reqUnlock = await httpJson(baseUrl, '/api/sync/action', {
      method: 'POST',
      cookie: teachCookie,
      body: { type: 'REQUEST_COVER_UNLOCK', payload: { itemType: 'aieo_vip' } }
    });
    assert.equal(reqUnlock.status, 200);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('On-demand streaming coin settlement prevents polling leak and double-payout', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-essaytown-ondemand-'));
  const stateFile = path.join(tmpDir, 'sync-state.json');
  const now = Date.now();
  const seedState = {
    version: 1,
    seeded: true,
    essayTownConfig: { studentAccess: true },
    essayTownProfiles: {
      tuanpro123s: {
        username: 'tuanpro123s',
        friendCode: 'ET-ONDEM',
        coins: 100,
        totalCoinsEarned: 100,
        onboardingDone: true,
        tutorialStep: 5,
        seeds: { tomato: 1, wheat: 1 },
        inventory: { tomato: 0, wheat: 0, bread: 0 },
        unlockedChains: ['tomato_education', 'wheat_environment'],
        factories: {
          bakery: {
            level: 1,
            state: 'processing',
            startedAtMs: now - 10000,
            durationMs: 20000,
            readyAtMs: now + 10000,
            pendingOutputQty: 1,
            creditedCoins: 0,
            totalBatchCoins: 36
          }
        }
      }
    },
    essayTownTournaments: [],
    users: {
      tuanpro123s: {
        username: 'tuanpro123s',
        name: 'Super Admin',
        role: 'teacher',
        isSuperAdmin: true,
        passwordHash: makeScryptHash('admin12345')
      }
    }
  };
  fs.writeFileSync(stateFile, JSON.stringify(seedState), 'utf8');
  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: stateFile });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const cookie = extractSessionCookie((await httpJson(baseUrl, '/api/sync/auth/login', {
      method: 'POST',
      body: { username: 'tuanpro123s', password: 'admin12345' }
    })).headers);

    // 1. Player has 100 Xu & bakery at ~50% of 36 Xu (~18 Xu elapsed).
    // Buy plot #2 (index 2, 115? Check ESSAY_TOWN_PLOT_COSTS - buy auto_seller costing 110 Xu!) WITHOUT polling streaming: true first!
    const hireSeller = await httpJson(baseUrl, '/api/sync/essaytown/helpers/hire', {
      method: 'POST',
      cookie,
      body: { helperId: 'auto_seller' }
    });
    assert.equal(hireSeller.status, 200);
    const midCredited = Number(hireSeller.json.profile.factories.bakery.creditedCoins || 0);
    assert.ok(midCredited >= 18 && midCredited < 36, `Expected >=18 settled on-demand, got ${midCredited}`);
    assert.equal(hireSeller.json.profile.coins, 100 + midCredited - 110);

    // 2. Finish bakery instantly and run single final auto-deliver -> exact remainder (36 - midCredited), zero double-payout!
    const finish = await httpJson(baseUrl, '/api/sync/essaytown/admin/sandbox', {
      method: 'POST',
      cookie,
      body: { action: 'instant_finish' }
    });
    assert.equal(finish.status, 200);

    const deliver = await httpJson(baseUrl, '/api/sync/essaytown/factory/auto-deliver', {
      method: 'POST',
      cookie,
      body: {}
    });
    assert.equal(deliver.status, 200);
    assert.equal(deliver.json.delivered, true);
    const delivery = deliver.json.deliveries.find(d => d.factoryId === 'bakery');
    assert.ok(delivery);
    assert.equal(delivery.fullBatchCoins, 36);
    assert.equal(delivery.alreadyStreamedCoins, midCredited);
    assert.equal(delivery.totalCoins, 36 - midCredited);
    assert.equal(deliver.json.profile.coins, 100 + 36 - 110);
    assert.equal(deliver.json.profile.totalCoinsEarned, 100 + 36);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Static contracts: IeltsWorldHub lazy-loaded, GameArena clean, no zoom, zero em-dash', () => {
  const root = process.cwd();
  const appSrc = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /const\s+EssayTown\s*=\s*lazyWithRetry\(/);
  assert.match(appSrc, /const\s+IeltsWorldHub\s*=\s*lazyWithRetry\(/);
  assert.match(appSrc, /const\s+CaseClosedPreview\s*=\s*lazyWithRetry\(/);
  assert.equal(appSrc.includes('handleEssayTownStudentAccessChanged'), true);
  const navSrc = fs.readFileSync(path.join(root, 'src/components/common/Navbar.jsx'), 'utf8');
  assert.equal(navSrc.includes('EssayTown'), true);
  assert.equal(navSrc.includes('Case Closed'), true);
  const arenaSrc = fs.readFileSync(path.join(root, 'src/pages/GameArena.jsx'), 'utf8');
  assert.equal(arenaSrc.includes('open-essaytown-btn'), false);
  const mapSrc = fs.readFileSync(path.join(root, 'src/components/essaytown/EssayTownIsoMap.jsx'), 'utf8');
  assert.equal(mapSrc.includes('Phóng to bản đồ'), false);
  assert.equal(mapSrc.includes('aspect-[1120/680]'), true);
  assert.equal(mapSrc.includes('xMidYMid meet'), true);
  assert.equal(mapSrc.includes('requestAnimationFrame'), true);
  const motionSrc = fs.readFileSync(path.join(root, 'src/components/essaytown/essayTownMotion.js'), 'utf8');
  assert.equal(motionSrc.includes('findRoadPath'), true);
  assert.equal(mapSrc.includes('et-road-walk-a'), false);
  assert.equal(mapSrc.includes('PlotSoilStageOverlay'), true);
  assert.equal(mapSrc.includes('RegionChefArtwork'), true);
  assert.equal(mapSrc.includes('HarvesterNpcArtwork'), true);
  assert.equal(mapSrc.includes('blur(6px)'), true);
  assert.equal(mapSrc.includes('vùng bí ẩn'), true);
  assert.equal(mapSrc.includes('AmbientWorldMotion'), true);
  assert.equal(mapSrc.includes('et-spin'), true);
  assert.equal(mapSrc.includes('PlanterNpcArtwork'), true);
  assert.equal(mapSrc.includes('SellerNpcArtwork'), true);
  assert.equal(mapSrc.includes('NpcRoleIcon'), true);
  const shopSrc = fs.readFileSync(path.join(root, 'src/components/essaytown/EssayTownShopPanel.jsx'), 'utf8');
  assert.equal(shopSrc.includes('NpcRoleIcon'), true);
  assert.equal(shopSrc.includes('helper-roadmap-'), true);
  const pageSrc = fs.readFileSync(path.join(root, 'src/pages/EssayTown.jsx'), 'utf8');
  assert.equal(pageSrc.includes('shortage-ielts-modal'), true);
  assert.equal(pageSrc.includes('fixed inset-0 z-50'), true);
  assert.equal(pageSrc.includes('floatingNotice='), true);
  assert.equal(pageSrc.includes('handleFactoryAction(zone'), true);
  assert.equal(pageSrc.includes('pendingHeroTask'), true);
  assert.equal(pageSrc.includes('onHeroArrive'), true);
  assert.equal(pageSrc.includes('executePlotAction'), true);
  assert.equal(pageSrc.includes('executeFactoryAction'), true);
  assert.equal(pageSrc.includes('hud-open-guide'), true);
  assert.equal(pageSrc.includes('guide-editor-panel'), true);
  assert.equal(mapSrc.includes('auto-deliver'), false);
  assert.equal(pageSrc.includes('auto-deliver'), true);
  assert.equal(pageSrc.includes('onStudentAccessChangedRef'), true);
  assert.equal(pageSrc.includes('hasLoadedOnceRef'), true);
  assert.equal(pageSrc.includes('visualBonusCoins'), true);
  assert.equal(pageSrc.includes('document.hidden'), true);
  assert.equal(pageSrc.includes('streaming: true'), false);
  assert.equal(mapSrc.includes('vineMask'), false);
  assert.equal(mapSrc.includes('renderBackFence'), false);
  assert.equal(mapSrc.includes('document.hidden'), true);
  assert.equal(mapSrc.includes('emptyPlotsSpriteKey'), true);
  assert.equal(mapSrc.includes('patchPoly'), true);
  assert.equal(mapSrc.includes('y < 145'), true);
  const spritesSrc = fs.readFileSync(path.join(root, 'src/components/essaytown/essayTownSprites.js'), 'utf8');
  for (const key of ['tomato', 'wheat', 'coffee', 'carrot', 'mushroom', 'vineyard']) {
    assert.equal(spritesSrc.includes(`empty_plots_${key}`), true, `Missing sprite key empty_plots_${key}`);
    const webpPath = path.join(root, 'public/assets/essaytown', `empty_plots_${key}.webp`);
    assert.equal(fs.existsSync(webpPath), true, `Missing file empty_plots_${key}.webp`);
    const sizeBytes = fs.statSync(webpPath).size;
    assert.ok(sizeBytes > 1024 && sizeBytes < 160 * 1024, `empty_plots_${key}.webp size out of range: ${sizeBytes}`);
  }
  assert.equal(pageSrc.includes('truckCoinPops'), true);
  assert.equal(mapSrc.includes('truckCoinPops'), true);
  assert.equal(mapSrc.includes('et-coin-pop-stream'), true);
  assert.equal(mapSrc.includes('truck-coin-pop'), true);
  assert.equal(mapSrc.includes('truckDeliveryFx='), false);
  assert.equal(pageSrc.includes('truckDeliveryFx='), true);
  // Dairy pasture logic & dynamic unlock contracts
  assert.equal(mapSrc.includes('Chưa cho ăn'), true);
  assert.equal(mapSrc.includes('Cần cho uống'), true);
  assert.equal(mapSrc.includes('Đang cho bò ăn...'), true);
  assert.equal(mapSrc.includes('Đang cho bò uống...'), true);
  assert.equal(mapSrc.includes('Đang vắt sữa...'), true);
  assert.equal(mapSrc.includes('carrot_juice'), true);
  assert.equal(mapSrc.includes('mushroom_jar'), true);
  assert.equal(mapSrc.includes('gridQuad'), true);
  assert.equal(pageSrc.includes('Sang Vùng 2 ngay'), false);
  assert.equal(pageSrc.includes('handleScrollToTranslation'), true);
  assert.match(pageSrc, /isSuperAdmin && !visitingTown && \(\s*<button[^>]*data-testid="essaytown-toggle-student-access"/);
  const vipPopupSrc = fs.readFileSync(path.join(root, 'src/components/modals/VipPromoPopupModal.jsx'), 'utf8');
  assert.equal(vipPopupSrc.includes("currentUser.role === 'teacher'"), false);
  const teacherDashSrc = fs.readFileSync(path.join(root, 'src/pages/TeacherDashboard.jsx'), 'utf8');
  assert.equal(teacherDashSrc.includes('teacher-buy-vip-btn'), true);
  const stuProfSrc = fs.readFileSync(path.join(root, 'src/pages/StudentProfile.jsx'), 'utf8');
  assert.equal(stuProfSrc.includes('teacher-profile-buy-vip-btn'), true);
  const svcSrc = fs.readFileSync(path.join(root, 'essayTownService.js'), 'utf8');
  assert.equal(svcSrc.includes('streamingPayouts'), true);
  assert.equal(svcSrc.includes('settleInFlightStreamingCoins'), true);
  assert.equal(svcSrc.includes('creditedCoins'), true);
  assert.equal(svcSrc.includes('NO_BOOSTER_TARGET'), true);
  const mfSrc = fs.readFileSync(path.join(root, 'src/components/essaytown/EssayTownMultiFloorFactory.jsx'), 'utf8');
  assert.equal(mfSrc.includes('f3BackPath'), true);
  assert.equal(mfSrc.includes('f2BackPath'), true);
  assert.equal(mfSrc.includes('et-v3-f1-inner'), true);
  assert.equal(mfSrc.includes('scale={0.7'), false);
  assert.equal(mfSrc.includes('scale={0.8'), false);
  assert.match(mfSrc, /scale\s*=\s*1\.2[0-9]*/);
  assert.equal(mapSrc.includes('useLayoutEffect'), true);
  assert.equal(mapSrc.includes('StationWorkAnimation'), true);
  assert.equal(mapSrc.includes('et-breathe'), true);
  assert.equal(mapSrc.includes('chef_station'), true);
  assert.equal(mapSrc.includes('essayTownMotion'), true);
  assert.equal(mapSrc.includes('EssayTownMapStyles'), true);
  assert.equal(mapSrc.includes('heroBodyRef'), true);
  assert.equal(mapSrc.includes('heroFootLRef'), true);
  assert.equal(mapSrc.includes('et-hero-walking'), false);
  assert.equal(mapSrc.includes('et-step-fast-l'), false);
  assert.equal(mapSrc.includes('Math.abs(Math.sin(st.walkPhase))'), false);
  assert.equal(mapSrc.includes('pendingHeroTask'), true);
  assert.equal(mapSrc.includes('onHeroArrive'), true);
  assert.equal(mapSrc.includes('workDurationMs'), true);
  assert.equal(mapSrc.includes('Đang tưới nước...'), true);
  assert.equal(mapSrc.includes('Đang gieo hạt...'), true);
  assert.equal(mapSrc.includes('hero-work-progress'), true);
  assert.equal(mapSrc.includes('!st.isWalking && !st.pendingTask'), false);
  assert.equal(mapSrc.includes("['plot0_gate', 'west_mid']"), true);
  assert.equal(mapSrc.includes("['bakery_door', 'east_south']"), true);
  assert.equal(mfSrc.includes('MiniFloorWorker'), true);
  assert.equal(mfSrc.includes('MotionBeltItems'), true);
  assert.equal(mfSrc.includes('et-milk-glass'), false);
  assert.equal(mfSrc.includes('et-oak-barrel'), false);
  assert.equal(mfSrc.includes('et-mush-cap'), false);
  assert.equal(mapSrc.includes('transform={`translate(${heroInitPos'), false);
  assert.equal(mapSrc.includes('BeltItemSprite'), true);
  assert.equal(mapSrc.includes('CreativeBeltTrack'), true);
  assert.equal(mapSrc.includes('BeltMechanicalGadget'), false);
  assert.equal(mapSrc.includes('EssayTownMultiFloorFactory'), true);
  assert.equal(mapSrc.includes('grape_bottle'), true);
  assert.equal(mapSrc.includes('tutorial-map-pointer'), true);
  assert.equal(pageSrc.includes('hud-open-curriculum'), true);
  assert.equal(pageSrc.includes('EssayTownCurriculumModal'), true);
  const dataSrc = fs.readFileSync(path.join(root, 'src/constants/essayTownData.js'), 'utf8');
  assert.equal(dataSrc.includes('ESSAY_TOWN_TUTORIAL_STEPS'), true);
  const hubSrc = fs.readFileSync(path.join(root, 'src/pages/IeltsWorldHub.jsx'), 'utf8');
  assert.equal(hubSrc.includes('world-hub-coming-soon'), true);
  for (const rel of [
    'src/constants/essayTownData.js',
    'src/components/essaytown/essayTownSprites.js',
    'src/components/essaytown/essayTownMotion.js',
    'src/components/essaytown/EssayTownIsoMap.jsx',
    'src/components/essaytown/EssayTownMultiFloorFactory.jsx',
    'src/components/essaytown/EssayTownCurriculumModal.jsx',
    'src/components/essaytown/EssayTownShopPanel.jsx',
    'src/components/essaytown/EssayTownTranslationPanel.jsx',
    'src/components/essaytown/EssayTownSocialAndEvents.jsx',
    'src/pages/IeltsWorldHub.jsx',
    'src/pages/CaseClosedPreview.jsx',
    'src/pages/EssayTown.jsx'
  ]) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.equal(content.includes('\u2014'), false, `Unexpected em-dash in ${rel}`);
  }
});
