import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

import { createProductionServer } from '../server.js';
import {
  gradeEssayTownSentenceDeterministic,
  normalizeEssayTownConfig,
  normalizeEssayTownProfile
} from '../essayTownService.js';
import {
  ESSAY_TOWN_BUILDINGS,
  ESSAY_TOWN_DECORATIONS,
  ESSAY_TOWN_DEFAULT_LAYOUT_RECTS,
  ESSAY_TOWN_ESSAYS,
  ESSAY_TOWN_FISH_TYPES,
  ESSAY_TOWN_LIBRARY_LANDMARK,
  ESSAY_TOWN_LIVESTOCK,
  ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY,
  ESSAY_TOWN_NPC_TOWNS,
  ESSAY_TOWN_PLOT_ITEM,
  ESSAY_TOWN_RESIDENTS,
  ESSAY_TOWN_STARTER_HOUSES,
  ESSAY_TOWN_ZONES,
  formatBuildDuration,
  snapEssayTownCoord,
  validateEssayTownPlacement
} from '../src/constants/essayTownData.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function httpJson(baseUrl, reqPath, { method = 'GET', cookie = '', body = null, headers: extraHeaders = null } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(reqPath, baseUrl);
    const payload = body !== null ? JSON.stringify(body) : null;
    const headers = { ...(extraHeaders && typeof extraHeaders === 'object' ? extraHeaders : {}) };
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
          } catch {
            json = null;
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

async function loginAs(baseUrl, username, password) {
  const r = await httpJson(baseUrl, '/api/sync/auth/login', {
    method: 'POST',
    body: { username, password }
  });
  assert.equal(r.status, 200, `Login failed for ${username}: ${r.text}`);
  const setCookie = r.headers['set-cookie']?.[0] || '';
  const cookie = setCookie.split(';')[0];
  assert.ok(cookie.includes('ielts_session='), `Missing ielts_session cookie for ${username}`);
  return cookie;
}

async function createTestServer({ studentAccess = false, extraStore = {} } = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'essaytown-v2-'));
  const storePath = path.join(tmpDir, 'sync-state.json');

  const seedStore = {
    version: 1,
    seeded: true,
    users: {
      tuanpro123s: { username: 'tuanpro123s', passwordHash: makeScryptHash('adminpass123'), role: 'teacher', isSuperAdmin: true, name: 'Admin Tuan', displayName: 'Admin Tuan', status: 'active' },
      teacher1: { username: 'teacher1', passwordHash: makeScryptHash('teacherpass123'), role: 'teacher', name: 'Cô Lan', displayName: 'Cô Lan', status: 'active' },
      student1: { username: 'student1', passwordHash: makeScryptHash('studentpass123'), role: 'student', name: 'Học sinh A', displayName: 'Học sinh A', status: 'active' },
      student2: { username: 'student2', passwordHash: makeScryptHash('studentpass123'), role: 'student', name: 'Học sinh B', displayName: 'Học sinh B', status: 'active' }
    },
    tests: [],
    attempts: [],
    classes: {},
    essayTownConfig: normalizeEssayTownConfig({ studentAccess }),
    essayTownProfiles: {},
    essayTownTournaments: [],
    ...extraStore
  };
  fs.writeFileSync(storePath, JSON.stringify(seedStore));

  const server = createProductionServer({ host: '127.0.0.1', port: 0, persistFile: storePath });
  await new Promise(resolve => (server.listening ? resolve() : server.once('listening', resolve)));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    storePath,
    cleanup: () => new Promise(resolve => {
      server.close(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        resolve();
      });
    })
  };
}

test('EssayTown v3 data structure: 21 essays across 4 playable zones (16 factories + 5 residents)', () => {
  assert.equal(ESSAY_TOWN_ESSAYS.length, 21);
  assert.equal(ESSAY_TOWN_ESSAYS.filter(e => e.zoneId === 'zone_1').length, 15);
  assert.equal(ESSAY_TOWN_ESSAYS.filter(e => e.zoneId === 'zone_2').length, 2);
  assert.equal(ESSAY_TOWN_ESSAYS.filter(e => e.zoneId === 'zone_3').length, 2);
  assert.equal(ESSAY_TOWN_ESSAYS.filter(e => e.zoneId === 'zone_4').length, 2);
  assert.equal(ESSAY_TOWN_BUILDINGS.length, 16);
  assert.equal(ESSAY_TOWN_RESIDENTS.length, 5);
  assert.equal(ESSAY_TOWN_ZONES.length, 4);
  assert.equal(ESSAY_TOWN_ZONES.find(z => z.id === 'zone_4')?.comingSoon, false);
  for (const e of ESSAY_TOWN_ESSAYS) {
    assert.ok(['zone_1', 'zone_2', 'zone_3', 'zone_4'].includes(e.zoneId));
    assert.equal(e.sentences.length, 8, `Essay ${e.id} must have 8 sentences`);
    assert.ok(e.sentences.slice(0, 2).every(s => s.phase === 'plant'));
    assert.ok(e.sentences.slice(2, 6).every(s => s.phase === 'process'));
    assert.ok(e.sentences.slice(6, 8).every(s => s.phase === 'deliver'));
  }
  // Ensure NPC demo towns never carry essay text
  for (const npc of Object.values(ESSAY_TOWN_NPC_TOWNS)) {
    assert.equal(npc.sentenceTexts, undefined);
    assert.equal(npc.sentenceScores, undefined);
    assert.equal(npc.essays, undefined);
  }
});

test('EssayTown v2 deterministic rubric: 0 / 1-3 / 4-6 / 7-10 Xu', () => {
  const s1 = ESSAY_TOWN_ESSAYS[0].sentences[0];
  assert.equal(gradeEssayTownSentenceDeterministic(s1, '').score, 0);
  assert.equal(gradeEssayTownSentenceDeterministic(s1, 'Chính phủ nên trả học phí').score, 0);
  assert.equal(gradeEssayTownSentenceDeterministic(s1, 'I like blue bananas every morning.').score, 0);

  const weak = gradeEssayTownSentenceDeterministic(s1, 'goverment should pay tution fees for studens');
  assert.ok(weak.score >= 1 && weak.score <= 3, `Expected weak 1-3, got ${weak.score}`);

  const fair = gradeEssayTownSentenceDeterministic(s1, 'Whether governments should pay university fees for students is still debated.');
  assert.ok(fair.score >= 4 && fair.score <= 6, `Expected fair 4-6, got ${fair.score}`);

  const strong = gradeEssayTownSentenceDeterministic(s1, s1.modelEn);
  assert.ok(strong.score >= 7 && strong.score <= 10, `Expected strong 7-10, got ${strong.score}`);
});

test('EssayTown v2 v1->v2 migration strips passive helpers and keeps compact < 2.5 KB', () => {
  const legacyV1 = {
    friendCode: 'ET-OLD1',
    onboardingDone: true,
    coins: 120,
    totalCoinsEarned: 150,
    seeds: 5,
    helpers: { planter: { level: 3, lastTickMs: Date.now() - 60000 } },
    regions: { tomato_education: { plots: [{ state: 'ready' }] } },
    ownedItems: ['outfit:chef']
  };
  const migrated = normalizeEssayTownProfile(legacyV1, 'ET-FALL');
  assert.equal(migrated.schemaVersion, 3);
  assert.equal(migrated.energy, 50);
  assert.equal(migrated.friendCode, 'ET-OLD1');
  assert.equal(migrated.helpers, undefined);
  assert.equal(migrated.regions, undefined);
  assert.equal(migrated.seeds.tomato, 5);
  assert.deepEqual(migrated.unlockedEssays, ['z1_e01_education']);
  assert.ok(Buffer.byteLength(JSON.stringify(migrated), 'utf8') < 2500);
});

test('EssayTown v2 LIVE RBAC lock, super-admin toggle & reset-test', async () => {
  const srv = await createTestServer({ studentAccess: false });
  try {
    // Unauth -> 401
    const unauth = await httpJson(srv.baseUrl, '/api/sync/essaytown/state');
    assert.equal(unauth.status, 401);

    const adminCookie = await loginAs(srv.baseUrl, 'tuanpro123s', 'adminpass123');
    const teacherCookie = await loginAs(srv.baseUrl, 'teacher1', 'teacherpass123');
    const studentCookie = await loginAs(srv.baseUrl, 'student1', 'studentpass123');

    // Student blocked on state & endpoints -> 403 ESSAYTOWN_LOCKED
    const sRes = await httpJson(srv.baseUrl, '/api/sync/essaytown/state', { cookie: studentCookie });
    assert.equal(sRes.status, 403);
    assert.equal(sRes.json?.code, 'ESSAYTOWN_LOCKED');
    const sVisit = await httpJson(srv.baseUrl, '/api/sync/essaytown/visit/ET-DEMO1', { cookie: studentCookie });
    assert.equal(sVisit.status, 403);

    // Plain teacher ALLOWED to test EssayTown even while studentAccess === false,
    // still BLOCKED from toggling studentAccess & unlock_all sandbox
    const tStateWhileLocked = await httpJson(srv.baseUrl, '/api/sync/essaytown/state', { cookie: teacherCookie });
    assert.equal(tStateWhileLocked.status, 200);
    assert.equal(tStateWhileLocked.json.profile.schemaVersion, 3);
    const tToggleWhileLocked = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/config', {
      method: 'POST',
      cookie: teacherCookie,
      body: { studentAccess: true }
    });
    assert.equal(tToggleWhileLocked.status, 403);
    assert.equal(tToggleWhileLocked.json?.code, 'SUPER_ADMIN_ONLY');
    const tSandboxWhileLocked = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/sandbox', {
      method: 'POST',
      cookie: teacherCookie,
      body: { action: 'unlock_all' }
    });
    assert.equal(tSandboxWhileLocked.status, 403);
    assert.equal(tSandboxWhileLocked.json?.code, 'SUPER_ADMIN_ONLY');

    // Super-admin CAN unlock all Lv.21 via sandbox and reset back to Lv.1
    const aUnlockAll = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/sandbox', {
      method: 'POST',
      cookie: adminCookie,
      body: { action: 'unlock_all' }
    });
    assert.equal(aUnlockAll.status, 200);
    assert.equal(aUnlockAll.json.profile.townLevel, 21);
    assert.equal(aUnlockAll.json.profile.unlockedFactories.length, 16);
    assert.equal(aUnlockAll.json.profile.unlockedResidents.length, 5);
    assert.equal(aUnlockAll.json.profile.unlockedZones.length, 4);
    assert.equal(aUnlockAll.json.profile.completedEssays.length, 21);
    assert.equal(aUnlockAll.json.profile.tutorialDone, true);
    assert.ok(aUnlockAll.json.profile.placedItems.length >= 10, 'Test Full should showcase curated decorations');
    assert.ok(aUnlockAll.json.profile.coins >= 9999);

    const aResetBack = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/reset-test', {
      method: 'POST',
      cookie: adminCookie
    });
    assert.equal(aResetBack.status, 200);
    assert.equal(aResetBack.json.profile.townLevel, 1);
    assert.equal(aResetBack.json.profile.tutorialDone, false);
    assert.equal(aResetBack.json.profile.plots.length, 1, 'Reset Lv.1 should keep only 1 starter empty plot');
    assert.equal(aResetBack.json.profile.placedItems.length, 0, 'Reset Lv.1 should clear all placed decorations');
    assert.equal(aResetBack.json.profile.unlockedFactories.length, 0, 'Reset Lv.1 should clear all factories');
    assert.equal(aResetBack.json.profile.unlockedResidents.length, 0, 'Reset Lv.1 should clear all residents');
    assert.equal(aResetBack.json.profile.decorations.length, 0, 'Reset Lv.1 should clear decorations');

    // Guided tutorial completion persists cleanly
    const tutDone = await httpJson(srv.baseUrl, '/api/sync/essaytown/tutorial/complete', {
      method: 'POST',
      cookie: adminCookie
    });
    assert.equal(tutDone.status, 200);
    assert.equal(tutDone.json.profile.tutorialDone, true);

    // Replaying tutorial via /tutorial/start resets tutorialDone=false so 2s timer activates again
    const tutStart = await httpJson(srv.baseUrl, '/api/sync/essaytown/tutorial/start', {
      method: 'POST',
      cookie: adminCookie
    });
    assert.equal(tutStart.status, 200);
    assert.equal(tutStart.json.profile.tutorialDone, false);
    const fastPlant = await httpJson(srv.baseUrl, '/api/sync/essaytown/plots/plant', {
      method: 'POST',
      cookie: adminCookie,
      body: { plotId: 'plot_1', seedId: 'tomato' }
    });
    assert.equal(fastPlant.status, 200);
    assert.equal(fastPlant.json.growSeconds, 2, 'Replay tutorial plant must take 2 seconds');

    // Super-admin CAN toggle studentAccess on/off
    const aToggleOn = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/config', {
      method: 'POST',
      cookie: adminCookie,
      body: { studentAccess: true }
    });
    assert.equal(aToggleOn.status, 200);
    assert.equal(aToggleOn.json.config.studentAccess, true);

    const sAllowed = await httpJson(srv.baseUrl, '/api/sync/essaytown/state', { cookie: studentCookie });
    assert.equal(sAllowed.status, 200);

    // Once open, plain teacher can play & reset own test town, still BLOCKED from config/sandbox
    const tState = await httpJson(srv.baseUrl, '/api/sync/essaytown/state', { cookie: teacherCookie });
    assert.equal(tState.status, 200);
    assert.equal(tState.json.profile.schemaVersion, 3);
    const tToggle = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/config', {
      method: 'POST',
      cookie: teacherCookie,
      body: { studentAccess: false }
    });
    assert.equal(tToggle.status, 403);
    assert.equal(tToggle.json?.code, 'SUPER_ADMIN_ONLY');
    const tUnlockAll = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/sandbox', {
      method: 'POST',
      cookie: teacherCookie,
      body: { action: 'unlock_all' }
    });
    assert.equal(tUnlockAll.status, 403);
    assert.equal(tUnlockAll.json?.code, 'SUPER_ADMIN_ONLY');
    const tReset = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/reset-test', {
      method: 'POST',
      cookie: teacherCookie
    });
    assert.equal(tReset.status, 200);
    assert.equal(tReset.json.profile.townLevel, 1);
    assert.equal(tReset.json.profile.coins, 20);
  } finally {
    await srv.cleanup();
  }
});

test('EssayTown v2 anti-farm delta cap, 1 Level = 1 Essay & Zone 2 gate', async () => {
  const srv = await createTestServer({ studentAccess: true });
  try {
    const cookie = await loginAs(srv.baseUrl, 'student1', 'studentpass123');
    const init = await httpJson(srv.baseUrl, '/api/sync/essaytown/state', { cookie });
    const startCoins = init.json.profile.coins;
    const e1 = ESSAY_TOWN_ESSAYS[0];
    const s1 = e1.sentences[0];

    // Weak attempt (1-3 Xu)
    const g1 = await httpJson(srv.baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie,
      body: { sentenceId: s1.id, text: 'goverment should pay tution fees for studens' }
    });
    assert.equal(g1.status, 200);
    assert.ok(g1.json.coinDelta >= 1 && g1.json.coinDelta <= 3);
    const afterWeak = g1.json.profile.coins;
    assert.equal(afterWeak, startCoins + g1.json.coinDelta);

    // Duplicate answer returns 0 Xu
    const dup = await httpJson(srv.baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie,
      body: { sentenceId: s1.id, text: 'goverment should pay tution fees for studens' }
    });
    assert.equal(dup.json.coinDelta, 0);
    assert.equal(dup.json.code, 'DUPLICATE_ANSWER');

    // Strong rewrite pays ONLY delta up to max 10
    const g2 = await httpJson(srv.baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie,
      body: { sentenceId: s1.id, text: s1.modelEn }
    });
    assert.equal(g2.json.coinDelta, g2.json.newBest - g1.json.newBest);
    assert.ok(g2.json.newBest <= 10);

    // Cannot deliver essay 1 before all 8/8 sentences completed
    const earlyDeliver = await httpJson(srv.baseUrl, '/api/sync/essaytown/orders/deliver', {
      method: 'POST',
      cookie,
      body: { essayId: e1.id }
    });
    assert.equal(earlyDeliver.status, 400);

    // Complete remaining 7 sentences of Essay 1
    for (const s of e1.sentences.slice(1)) {
      const r = await httpJson(srv.baseUrl, '/api/sync/essaytown/grade-sentence', {
        method: 'POST',
        cookie,
        body: { sentenceId: s.id, text: s.modelEn }
      });
      assert.equal(r.status, 200);
    }

    // Deliver Essay 1 -> Level 1 + juice_factory inaugurated!
    const deliv = await httpJson(srv.baseUrl, '/api/sync/essaytown/orders/deliver', {
      method: 'POST',
      cookie,
      body: { essayId: e1.id }
    });
    assert.equal(deliv.status, 200);
    assert.deepEqual(deliv.json.inaugurated, { type: 'factory', id: 'juice_factory' });
    assert.ok(deliv.json.profile.unlockedFactories.includes('juice_factory'));
    assert.ok(deliv.json.profile.completedEssays.includes(e1.id));

    // Zone 2 MUST be blocked before 12/12 essays & 1800 Xu
    const z2Fail = await httpJson(srv.baseUrl, '/api/sync/essaytown/zones/unlock', {
      method: 'POST',
      cookie,
      body: { zoneId: 'zone_2' }
    });
    assert.equal(z2Fail.status, 400);

    // Zone 4 (Coming Soon) MUST be blocked
    const z4Fail = await httpJson(srv.baseUrl, '/api/sync/essaytown/zones/unlock', {
      method: 'POST',
      cookie,
      body: { zoneId: 'zone_4' }
    });
    assert.equal(z4Fail.status, 400);
  } finally {
    await srv.cleanup();
  }
});

test('EssayTown v2 friend visit privacy (zero essay text) & seed-only gifting (0 Xu, 429 limits)', async () => {
  const srv = await createTestServer({ studentAccess: true });
  try {
    const c1 = await loginAs(srv.baseUrl, 'student1', 'studentpass123');
    const c2 = await loginAs(srv.baseUrl, 'student2', 'studentpass123');

    const s2State = await httpJson(srv.baseUrl, '/api/sync/essaytown/state', { cookie: c2 });
    const s2Code = s2State.json.profile.friendCode;

    // Student 2 writes a secret sentence
    await httpJson(srv.baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      cookie: c2,
      body: { sentenceId: 'e01_s1', text: 'UNIQUE_SECRET_ESSAY_TEXT_DO_NOT_LEAK.' }
    });

    // Student 1 visits Student 2 -> STRICT PRIVACY check
    const visit = await httpJson(srv.baseUrl, `/api/sync/essaytown/visit/${s2Code}`, { cookie: c1 });
    assert.equal(visit.status, 200);
    assert.equal(visit.text.includes('UNIQUE_SECRET_ESSAY_TEXT_DO_NOT_LEAK'), false);
    assert.equal(visit.json.town.sentenceTexts, undefined);
    assert.equal(visit.json.town.sentenceScores, undefined);
    assert.equal(visit.json.town.essays, undefined);
    assert.equal(visit.json.town.chains, undefined);

    // Seed-only gifting (+1 seed both sides, 0 coins!)
    const before1 = await httpJson(srv.baseUrl, '/api/sync/essaytown/state', { cookie: c1 });
    const before2 = await httpJson(srv.baseUrl, '/api/sync/essaytown/state', { cookie: c2 });

    const gift = await httpJson(srv.baseUrl, `/api/sync/essaytown/visit/${s2Code}/gift-seed`, {
      method: 'POST',
      cookie: c1
    });
    assert.equal(gift.status, 200);
    assert.equal(gift.json.coinsReward, 0);
    assert.equal(gift.json.profile.coins, before1.json.profile.coins);
    assert.equal(gift.json.profile.seeds.tomato, (before1.json.profile.seeds.tomato || 0) + 1);

    const after2 = await httpJson(srv.baseUrl, '/api/sync/essaytown/state', { cookie: c2 });
    assert.equal(after2.json.profile.seeds.tomato, (before2.json.profile.seeds.tomato || 0) + 1);

    // Repeat same friend same day -> 429
    const dupGift = await httpJson(srv.baseUrl, `/api/sync/essaytown/visit/${s2Code}/gift-seed`, {
      method: 'POST',
      cookie: c1
    });
    assert.equal(dupGift.status, 429);
    assert.equal(ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY, 5);

    // Visit NPC ET-DEMO2 -> privacy-safe full town
    const npc2 = await httpJson(srv.baseUrl, '/api/sync/essaytown/visit/ET-DEMO2', { cookie: c1 });
    assert.equal(npc2.status, 200);
    assert.equal(npc2.json.town.unlockedFactories.length, 10);
    assert.equal(npc2.json.town.unlockedResidents.length, 5);
    assert.equal(npc2.json.town.sentenceTexts, undefined);
  } finally {
    await srv.cleanup();
  }
});

test('EssayTown v2 Tournament lifecycle & idempotent payout', async () => {
  const srv = await createTestServer({ studentAccess: true });
  try {
    const adminCookie = await loginAs(srv.baseUrl, 'tuanpro123s', 'adminpass123');
    const s1Cookie = await loginAs(srv.baseUrl, 'student1', 'studentpass123');

    const createRes = await httpJson(srv.baseUrl, '/api/sync/essaytown/tournaments', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: 'Giải Mùa Thu v2',
        customEssayText: `${ESSAY_TOWN_ESSAYS[0].sentences[0].vi} | ${ESSAY_TOWN_ESSAYS[0].sentences[0].modelEn}`,
        prizes: { rank1: 150, rank2: 90, rank3: 50, participation: 20 }
      }
    });
    assert.equal(createRes.status, 200);
    const tid = createRes.json.tournament.id;

    const join = await httpJson(srv.baseUrl, `/api/sync/essaytown/tournaments/${tid}/start`, {
      method: 'POST',
      cookie: s1Cookie
    });
    assert.equal(join.status, 200);
    assert.ok(join.json.tournament.myEntry.startedAtMs > 0);

    const sub = await httpJson(srv.baseUrl, `/api/sync/essaytown/tournaments/${tid}/submit-sentence`, {
      method: 'POST',
      cookie: s1Cookie,
      body: { sentenceId: 't_s1', text: ESSAY_TOWN_ESSAYS[0].sentences[0].modelEn }
    });
    assert.equal(sub.status, 200);
    assert.equal(sub.json.tournament.leaderboard[0].eligible, true);

    const fin1 = await httpJson(srv.baseUrl, `/api/sync/essaytown/tournaments/${tid}/finalize`, {
      method: 'POST',
      cookie: adminCookie
    });
    assert.equal(fin1.json.paidCount, 1);

    // Calling finalize again pays 0 (idempotent)
    const fin2 = await httpJson(srv.baseUrl, `/api/sync/essaytown/tournaments/${tid}/finalize`, {
      method: 'POST',
      cookie: adminCookie
    });
    assert.equal(fin2.json.alreadyFinalized, true);
    assert.equal(fin2.json.paidCount, 0);
  } finally {
    await srv.cleanup();
  }
});

test('EssayTown v2 static contracts: zero em-dash, lazy chunk & no passive polling', () => {
  const files = [
    'src/constants/essayTownData.js',
    'essayTownService.js',
    'src/pages/EssayTown.jsx',
    'src/pages/IeltsWorldHub.jsx',
    'src/components/essaytown/essayTownSprites.js',
    'src/components/essaytown/EssayTownIsoMap.jsx',
    'src/components/essaytown/EssayTownFishingModal.jsx',
    'src/components/essaytown/EssayTownShopPanel.jsx',
    'src/components/essaytown/EssayTownSocialAndEvents.jsx',
    'src/components/essaytown/EssayTownTranslationPanel.jsx',
    'src/components/essaytown/EssayTownTutorialOverlay.jsx'
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.resolve(rel), 'utf8');
    assert.equal(content.includes('\u2014'), false, `Found banned em-dash in ${rel}`);
  }
  const pageSrc = fs.readFileSync(path.resolve('src/pages/EssayTown.jsx'), 'utf8');
  assert.equal(pageSrc.includes('setInterval'), false, 'EssayTown.jsx must have ZERO polling intervals');
  assert.equal(pageSrc.includes('autoDeliver'), false, 'EssayTown.jsx must have ZERO auto-deliver');
  assert.equal(pageSrc.includes('runAfkHelpersCatchup'), false, 'EssayTown.jsx must have ZERO AFK helpers');
  assert.equal(pageSrc.includes('scrollIntoView'), false, 'EssayTown.jsx must NOT scroll the outer page');
  assert.ok(pageSrc.includes('h-[100dvh]'), 'EssayTown.jsx must use full-viewport 100dvh shell');
  assert.ok(pageSrc.includes('overflow-hidden'), 'EssayTown.jsx must lock outer overflow');
  assert.equal(pageSrc.includes('/96'), false, 'EssayTown.jsx must NOT use unsupported Tailwind CDN /96 opacity');

  const mapSrc = fs.readFileSync(path.resolve('src/components/essaytown/EssayTownIsoMap.jsx'), 'utf8');
  assert.ok(mapSrc.includes('world_map_v2_bg'), 'EssayTownIsoMap.jsx must render watercolor backdrop');
  assert.ok(mapSrc.includes('IsoSpriteOrFallback'), 'EssayTownIsoMap.jsx must render watercolor .webp sprites');
  assert.ok(mapSrc.includes('etArchSignPath'), 'EssayTownIsoMap.jsx must curve ESSAYTOWN text along wooden plank');
  assert.ok(mapSrc.includes('animateMotion'), 'EssayTownIsoMap.jsx must animate ambient seagulls');
  assert.equal(mapSrc.includes('pondDuck'), false, 'Floating duck must be removed per user request');
  assert.equal(mapSrc.includes('EmptyFencedLot'), false, 'Empty wooden fences must be completely removed');
  assert.equal(mapSrc.includes('<Butterfly'), false, 'Distracting butterflies must be removed');
  assert.ok(mapSrc.includes('starterEntities?.house'), 'Map must render 1 pre-built Starter House per zone from manifest');
  assert.ok(mapSrc.includes('validateEssayTownPlacement'), 'Map must run live collision & bounds validation');
  assert.ok(mapSrc.includes('scale(-1, 1)'), 'Map must support clean horizontal sprite mirroring via FlipWrap');
  assert.ok(mapSrc.includes('onRotateLayout'), 'Map must wire rotate button to server handler');
  assert.ok(mapSrc.includes('clampCam'), 'EssayTownIsoMap.jsx must clamp camera pan/zoom to prevent green void borders');

  const shopSrc = fs.readFileSync(path.resolve('src/components/essaytown/EssayTownShopPanel.jsx'), 'utf8');
  assert.equal(shopSrc.includes('dark:bg-[#09090B]'), false, 'Shop cards must stay warm cream without dark mode overrides');
  assert.ok(shopSrc.includes('ESSAY_TOWN_SPRITES'), 'Shop must show illustrated .webp thumbnails');
  assert.ok(shopSrc.includes('formatBuildDuration'), 'Shop must display explicit build durations via formatBuildDuration');
  assert.ok(shopSrc.includes('tutorialStepId'), 'Shop must enforce spotlight & locks via tutorialStepId');
  assert.equal(shopSrc.includes('Không hàng rào, đặt sát cạnh nhau'), false, 'Cluttered plot copy must be removed from Shop');
  assert.equal(mapSrc.includes('FactoryConveyorFx'), false, 'Conveyor belts must be completely removed');
  assert.equal(mapSrc.includes('FACTORY_CONVEYOR_PATHS'), false, 'Conveyor paths must be completely removed');
  assert.equal(mapSrc.includes('BeltItemSprite'), false, 'BeltItemSprite must be completely removed');
  assert.equal(mapSrc.includes('et-belt-scroll'), false, 'et-belt-scroll CSS must be completely removed');
  assert.equal(mapSrc.includes("viewedZoneId === 'zone_1'"), false, 'Map must NOT hardcode zone_1 JSX branches');
  assert.equal(mapSrc.includes("viewedZoneId === 'zone_2'"), false, 'Map must NOT hardcode zone_2 JSX branches');
  assert.equal(mapSrc.includes("viewedZoneId === 'zone_3'"), false, 'Map must NOT hardcode zone_3 JSX branches');
  assert.equal(mapSrc.includes("viewedZoneId === 'zone_4'"), false, 'Map must NOT hardcode zone_4 JSX branches');
  assert.ok(mapSrc.includes('data-layer="TerrainLayer"'), 'Map must render TerrainLayer');
  assert.ok(mapSrc.includes('data-layer="EntitiesLayer"'), 'Map must render EntitiesLayer');
  assert.ok(mapSrc.includes('data-layer="ChunkOverlayLayer"'), 'Map must render ChunkOverlayLayer');
  assert.ok(mapSrc.includes('data-layer="AmbientLayer"'), 'Map must render AmbientLayer');
  assert.ok(mapSrc.includes('data-layer="PlacementGhostLayer"'), 'Map must render PlacementGhostLayer');
  assert.equal(pageSrc.includes('EssayTownWardrobePanel'), false, 'Character creation / wardrobe UI must be removed');
  assert.ok(pageSrc.includes('essaytown-town-name-input'), 'First-time onboarding must prompt for Town Name');
  assert.ok(mapSrc.includes('WorkshopWorkingFx'), 'Map must render authentic workshop crafting FX');
  assert.ok(mapSrc.includes('WORKSHOP_ACTIVITY_BADGE'), 'Map must display NPC activity badge while crafting');
  assert.ok(mapSrc.includes('essaytown-fishing-pier'), 'Zone 3 must render interactive fishing pier hotspot');
  assert.ok(pageSrc.includes('EssayTownFishingModal'), 'EssayTown.jsx must wire EssayTownFishingModal');
  const fishModalSrc = fs.readFileSync(path.resolve('src/components/essaytown/EssayTownFishingModal.jsx'), 'utf8');
  assert.ok(fishModalSrc.includes('fishing_scene_bg'), 'Fishing modal must use watercolor backdrop sprite');
  assert.ok(fishModalSrc.includes('5000'), 'Fishing modal must include 5-10s wait delay');
  assert.ok(fishModalSrc.includes('hitsNeeded'), 'Fishing modal must implement multi-hit reeling');
  assert.ok(ESSAY_TOWN_FISH_TYPES.fish_mackerel.hitsNeeded < ESSAY_TOWN_FISH_TYPES.fish_salmon.hitsNeeded);
  assert.ok(ESSAY_TOWN_FISH_TYPES.fish_salmon.hitsNeeded < ESSAY_TOWN_FISH_TYPES.fish_tuna.hitsNeeded);
  assert.ok(ESSAY_TOWN_FISH_TYPES.fish_tuna.hitsNeeded < ESSAY_TOWN_FISH_TYPES.fish_lobster.hitsNeeded);
  assert.ok(ESSAY_TOWN_FISH_TYPES.fish_mackerel.speed < ESSAY_TOWN_FISH_TYPES.fish_lobster.speed);
  assert.ok(mapSrc.includes('ConstructionSiteFx'), 'Map must render animated construction crew while building');
  assert.ok(mapSrc.includes('et-hammer-swing'), 'Map CSS must define et-hammer-swing animation');
  for (const rel of [
    'src/constants/zones/zone1Sunvale.js',
    'src/constants/zones/zone2HarborBay.js',
    'src/constants/zones/zone3Pier.js',
    'src/constants/zones/zone4Sakura.js',
    'src/constants/zones/index.js',
    'src/services/zoneExpansionService.js'
  ]) {
    assert.equal(fs.readFileSync(path.resolve(rel), 'utf8').includes('\u2014'), false, `Found banned em-dash in ${rel}`);
  }
  assert.ok(ESSAY_TOWN_PLOT_ITEM.buildSeconds <= 10, 'Plots must build quickly (<= 10s)');
  assert.ok(ESSAY_TOWN_BUILDINGS[0].buildSeconds >= 30, 'Factories must take longer to build (>= 30s)');
  assert.ok(ESSAY_TOWN_DECORATIONS.every(d => d.buildSeconds >= 3 && d.buildSeconds <= 30), 'Decorations build times must be 3s-30s');
  assert.equal(formatBuildDuration(5), '5s');
  assert.equal(formatBuildDuration(60), '1m');
  assert.equal(formatBuildDuration(90), '1m 30s');
  assert.ok(mapSrc.includes('CropWateringActionFx'), 'EssayTownIsoMap.jsx must animate farmer watering crops');
  assert.ok(mapSrc.includes('EggCollectActionFx'), 'EssayTownIsoMap.jsx must animate egg collection');
  assert.equal(mapSrc.includes('SmallDecorationSvg'), false, 'Primitive SVG decorations must be replaced with real .webp');
  assert.equal(mapSrc.includes('StrollingNpc'), false, 'Sliding road cutouts must be replaced with station task actions');

  assert.ok(pageSrc.includes('EssayTownTutorialOverlay'), 'EssayTown.jsx must wire Milo guided tutorial');
  assert.ok(pageSrc.includes('clockOffsetRef'), 'EssayTown.jsx must sync countdown clock to serverNowMs');
  const tutSrc = fs.readFileSync(path.resolve('src/components/essaytown/EssayTownTutorialOverlay.jsx'), 'utf8');
  assert.ok(tutSrc.includes('z-[60]'), 'Tutorial dialogue must stay above Shop/Bag modals (z-[60])');
  assert.ok(tutSrc.includes('max-w-[780px]'), 'Tutorial dialogue must be wide RPG banner (max-w-[780px])');
  assert.ok(tutSrc.includes('milo_portrait'), 'Tutorial dialogue must display dedicated Milo portrait');
  assert.equal(tutSrc.includes('bottom-16 left-3'), false, 'Tutorial card must NOT overlap plot_1 at bottom-left');
  assert.ok(ESSAY_TOWN_STARTER_HOUSES.zone_2.x < 700, 'Zone 2 starter house must sit on dry hill off the river');
  assert.ok(ESSAY_TOWN_STARTER_HOUSES.zone_1.y < 200, 'Zone 1 starter house must sit above can_factory');
  assert.ok(pageSrc.includes('essaytown-zone-switcher'), 'EssayTown.jsx must render bottom Zone Switcher bar');
  assert.ok(pageSrc.includes('viewedZoneId'), 'EssayTown.jsx must track active themed zone');

  const spritesSrc = fs.readFileSync(path.resolve('src/components/essaytown/essayTownSprites.js'), 'utf8');
  const spriteMatches = [...spritesSrc.matchAll(/['"]\/assets\/essaytown\/([^'"]+\.webp)['"]/g)];
  assert.ok(spriteMatches.length >= 42, `Expected >= 42 registered EssayTown sprites, got ${spriteMatches.length}`);
  for (const m of spriteMatches) {
    assert.ok(fs.existsSync(path.resolve('public/assets/essaytown', m[1])), `Missing sprite file: ${m[1]}`);
  }

  const appSrc = fs.readFileSync(path.resolve('src/App.jsx'), 'utf8');
  assert.ok(appSrc.includes("lazyWithRetry(() => import('./pages/EssayTown')"), 'EssayTown must remain lazy-loaded');
  assert.ok(appSrc.includes("view !== 'ESSAY_TOWN'"), 'App.jsx must hide global Navbar inside EssayTown');

  const bttSrc = fs.readFileSync(path.resolve('src/components/common/BackToTopButton.jsx'), 'utf8');
  assert.ok(bttSrc.includes("view === 'ESSAY_TOWN'"), 'BackToTopButton must hide inside EssayTown');
});

test('EssayTown v2 sequential Zone 3 unlock, plot harvest, factory craft, build bag & drag move', async () => {
  const z1Ids = ESSAY_TOWN_ESSAYS.filter(e => e.zoneId === 'zone_1').map(e => e.id);
  const z2Essays = ESSAY_TOWN_ESSAYS.filter(e => e.zoneId === 'zone_2');
  const srv = await createTestServer({
    studentAccess: true,
    extraStore: {
      essayTownProfiles: {
        student1: normalizeEssayTownProfile({
          schemaVersion: 2,
          friendCode: 'ET-SEQ1',
          onboardingDone: true,
          tutorialDone: true,
          coins: 10000,
          totalCoinsEarned: 10000,
          townLevel: 12,
          unlockedZones: ['zone_1'],
          unlockedEssays: [...z1Ids],
          completedEssays: [...z1Ids],
          unlockedFactories: ['juice_factory'],
          seeds: { tomato: 3 },
          inventory: { tomato: 1 },
          plots: [{ id: 'plot_1', zoneId: 'zone_1', x: 256, y: 620, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }]
        }, 'ET-SEQ1')
      }
    }
  });
  try {
    const c = await loginAs(srv.baseUrl, 'student1', 'studentpass123');

    // 1. Strict sequential gate: Zone 3 MUST be blocked while Zone 2 is locked
    const z3Early = await httpJson(srv.baseUrl, '/api/sync/essaytown/zones/unlock', {
      method: 'POST', cookie: c, body: { zoneId: 'zone_3' }
    });
    assert.equal(z3Early.status, 400);

    // Unlock Zone 2 (12/12 Zone 1 + 1800 Xu) -> OK, spawns Zone 2 starter plots
    const z2Ok = await httpJson(srv.baseUrl, '/api/sync/essaytown/zones/unlock', {
      method: 'POST', cookie: c, body: { zoneId: 'zone_2' }
    });
    assert.equal(z2Ok.status, 200);
    assert.ok(z2Ok.json.profile.unlockedZones.includes('zone_2'));
    assert.ok(z2Ok.json.profile.plots.some(p => p.zoneId === 'zone_2'));

    // Zone 3 STILL blocked until 2/2 Zone 2 essays are completed!
    const z3StillBlocked = await httpJson(srv.baseUrl, '/api/sync/essaytown/zones/unlock', {
      method: 'POST', cookie: c, body: { zoneId: 'zone_3' }
    });
    assert.equal(z3StillBlocked.status, 400);

    // Complete both Zone 2 essays
    for (const e of z2Essays) {
      await httpJson(srv.baseUrl, '/api/sync/essaytown/essays/unlock', {
        method: 'POST', cookie: c, body: { essayId: e.id }
      });
      for (const s of e.sentences) {
        await httpJson(srv.baseUrl, '/api/sync/essaytown/grade-sentence', {
          method: 'POST', cookie: c, body: { sentenceId: s.id, text: s.modelEn }
        });
      }
      const deliv = await httpJson(srv.baseUrl, '/api/sync/essaytown/orders/deliver', {
        method: 'POST', cookie: c, body: { essayId: e.id }
      });
      assert.equal(deliv.status, 200);
    }

    // Now Zone 3 unlocks cleanly with NO dirt plots (Zone 3 uses the Pier Fishing Minigame!)
    const z3Ok = await httpJson(srv.baseUrl, '/api/sync/essaytown/zones/unlock', {
      method: 'POST', cookie: c, body: { zoneId: 'zone_3' }
    });
    assert.equal(z3Ok.status, 200);
    assert.ok(z3Ok.json.profile.unlockedZones.includes('zone_3'));
    assert.equal(z3Ok.json.profile.plots.some(p => p.zoneId === 'zone_3'), false, 'Zone 3 must NOT spawn dirt plots');

    // 2. Interactive plot plant -> early harvest blocked
    const coinsBeforeFarm = z3Ok.json.profile.coins;
    const plantRes = await httpJson(srv.baseUrl, '/api/sync/essaytown/plots/plant', {
      method: 'POST', cookie: c, body: { plotId: 'plot_1', seedId: 'tomato' }
    });
    assert.equal(plantRes.status, 200);
    assert.equal(plantRes.json.profile.seeds.tomato, 2);

    const earlyHarvest = await httpJson(srv.baseUrl, '/api/sync/essaytown/plots/harvest', {
      method: 'POST', cookie: c, body: { plotId: 'plot_1' }
    });
    assert.equal(earlyHarvest.status, 400);

    // 3. Factory start-craft requires recipe inputQty (juice_factory needs 2 tomatoes!)
    const craftFail = await httpJson(srv.baseUrl, '/api/sync/essaytown/factories/start-craft', {
      method: 'POST', cookie: c, body: { buildingId: 'juice_factory' }
    });
    assert.equal(craftFail.status, 400, '1 tomato must fail juice_factory recipe requiring 2');

    // Harvest is skipped here so verify recipe input check directly
    assert.equal(plantRes.json.profile.coins, coinsBeforeFarm);

    // 4. Buy plot_extra & deco_pond into buildBag -> place (with build timer) -> move
    const buyPlot = await httpJson(srv.baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST', cookie: c, body: { itemType: 'plot', itemId: 'plot_extra' }
    });
    assert.equal(buyPlot.status, 200);
    assert.equal(buyPlot.json.addedToBag, 'plot_extra');
    assert.equal(buyPlot.json.profile.buildBag.plot_extra, 1);

    const buyPond = await httpJson(srv.baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST', cookie: c, body: { itemType: 'decoration', itemId: 'deco_pond' }
    });
    assert.equal(buyPond.status, 200);
    assert.equal(buyPond.json.addedToBag, 'deco_pond');
    assert.equal(buyPond.json.profile.buildBag.deco_pond, 1);

    const placeOverlap = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/place', {
      method: 'POST', cookie: c, body: { itemId: 'plot_extra', zoneId: 'zone_1', x: 256, y: 620 }
    });
    assert.equal(placeOverlap.status, 400, 'Overlapping placement directly on plot_1 must fail');
    assert.equal(placeOverlap.json.code, 'INVALID_PLACEMENT');

    const placeOutOfBounds = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/place', {
      method: 'POST', cookie: c, body: { itemId: 'plot_extra', zoneId: 'zone_1', x: 50, y: 50 }
    });
    assert.equal(placeOutOfBounds.status, 400, 'Out-of-bounds placement must fail');
    assert.equal(placeOutOfBounds.json.code, 'INVALID_PLACEMENT');

    const placePlotInZone3 = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/place', {
      method: 'POST', cookie: c, body: { itemId: 'plot_extra', zoneId: 'zone_3', x: 300, y: 650 }
    });
    assert.equal(placePlotInZone3.status, 400, 'Placing dirt plot in Zone 3 harbor must be blocked');
    assert.equal(placePlotInZone3.json.code, 'INVALID_PLACEMENT');

    // Fence-free plot placed flush diagonally next to plot_1 (256+64, 620+40) succeeds!
    const placePlot = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/place', {
      method: 'POST', cookie: c, body: { itemId: 'plot_extra', zoneId: 'zone_1', x: 320, y: 660 }
    });
    assert.equal(placePlot.status, 200);
    assert.equal(placePlot.json.profile.buildBag.plot_extra, undefined);
    assert.ok(placePlot.json.placed.readyBuildAtMs > Date.now());

    const placePond = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/place', {
      method: 'POST', cookie: c, body: { itemId: 'deco_pond', zoneId: 'zone_2', x: 550, y: 660, flip: true }
    });
    assert.equal(placePond.status, 200);
    assert.equal(placePond.json.placed.flip, true, 'Placed item must persist flip: true');
    assert.equal(placePond.json.profile.buildBag.deco_pond, undefined);
    assert.ok(placePond.json.placed.readyBuildAtMs > Date.now());

    // Toggle rotate on plot, placed pond, and factory; verify flip survives layout/move
    const rotPlot1 = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/rotate', {
      method: 'POST', cookie: c, body: { kind: 'plot', id: placePlot.json.placed.id }
    });
    assert.equal(rotPlot1.status, 200);
    assert.equal(rotPlot1.json.flipped, true);

    const rotPlot2 = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/rotate', {
      method: 'POST', cookie: c, body: { kind: 'plot', id: placePlot.json.placed.id }
    });
    assert.equal(rotPlot2.status, 200);
    assert.equal(rotPlot2.json.flipped, false);

    const rotFactory = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/rotate', {
      method: 'POST', cookie: c, body: { kind: 'building', id: 'juice_factory' }
    });
    assert.equal(rotFactory.status, 200);
    assert.equal(rotFactory.json.flipped, true);

    const moveOverlap = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/move', {
      method: 'POST', cookie: c, body: { kind: 'building', id: 'juice_factory', x: 745, y: 125 }
    });
    assert.equal(moveOverlap.status, 400, 'Moving factory onto Starter House must fail');

    const moveRes = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/move', {
      method: 'POST', cookie: c, body: { kind: 'building', id: 'juice_factory', x: 480, y: 200 }
    });
    assert.equal(moveRes.status, 200);
    assert.deepEqual(moveRes.json.profile.customPositions.juice_factory, { x: 480, y: 200, flip: true });

    const movePlaced = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/move', {
      method: 'POST', cookie: c, body: { kind: 'placed', id: placePond.json.placed.uid, x: 460, y: 630 }
    });
    assert.equal(movePlaced.status, 200);
    const movedPond = movePlaced.json.profile.placedItems.find(it => it.uid === placePond.json.placed.uid);
    assert.equal(movedPond.x, 460);
    assert.equal(movedPond.y, 630);

    // 5. Store-to-bag: storing empty extra plot & placed pond returns to buildBag
    const storePlot = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/store', {
      method: 'POST', cookie: c, body: { kind: 'plot', id: placePlot.json.placed.id }
    });
    assert.equal(storePlot.status, 200);
    assert.equal(storePlot.json.profile.buildBag.plot_extra, 1);

    const storePond = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/store', {
      method: 'POST', cookie: c, body: { kind: 'placed', id: placePond.json.placed.uid }
    });
    assert.equal(storePond.status, 200);
    assert.equal(storePond.json.profile.buildBag.deco_pond, 1);

    // Storing a planted plot must fail
    const storePlanted = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/store', {
      method: 'POST', cookie: c, body: { kind: 'plot', id: 'plot_1' }
    });
    assert.equal(storePlanted.status, 400);
  } finally {
    await srv.cleanup();
  }
});

test('EssayTown v2 elapsed harvest & factory collect yield goods with 0 passive coins', async () => {
  const past = Date.now() - 5000;
  const srv = await createTestServer({
    studentAccess: true,
    extraStore: {
      essayTownProfiles: {
        student1: normalizeEssayTownProfile({
          schemaVersion: 2,
          friendCode: 'ET-HRV1',
          onboardingDone: true,
          tutorialDone: true,
          coins: 500,
          totalCoinsEarned: 500,
          townLevel: 2,
          unlockedZones: ['zone_1'],
          unlockedEssays: ['z1_e01_education'],
          completedEssays: ['z1_e01_education'],
          unlockedFactories: ['juice_factory'],
          seeds: {},
          inventory: {},
          plots: [{ id: 'plot_1', zoneId: 'zone_1', x: 188, y: 558, seedId: 'tomato', plantedAtMs: past - 25000, readyAtMs: past, readyBuildAtMs: 0 }],
          factoryJobs: { juice_factory: { productId: 'tomato_juice', startedAtMs: past - 30000, readyAtMs: past } }
        }, 'ET-HRV1')
      }
    }
  });
  try {
    const c = await loginAs(srv.baseUrl, 'student1', 'studentpass123');
    const h = await httpJson(srv.baseUrl, '/api/sync/essaytown/plots/harvest', {
      method: 'POST', cookie: c, body: { plotId: 'plot_1' }
    });
    assert.equal(h.status, 200);
    assert.equal(h.json.harvestedProductId, 'tomato');
    assert.equal(h.json.harvestedQty, 2);
    assert.equal(h.json.coinsAdded, 0);
    assert.equal(h.json.profile.coins, 500);
    assert.equal(h.json.profile.inventory.tomato, 2);

    const col = await httpJson(srv.baseUrl, '/api/sync/essaytown/factories/collect', {
      method: 'POST', cookie: c, body: { buildingId: 'juice_factory' }
    });
    assert.equal(col.status, 200);
    assert.equal(col.json.collectedProductId, 'tomato_juice');
    assert.equal(col.json.collectedQty, 1);
    assert.equal(col.json.coinsAdded, 0);
    assert.equal(col.json.profile.coins, 500);
    assert.equal(col.json.profile.inventory.tomato_juice, 1);
  } finally {
    await srv.cleanup();
  }
});

test('EssayTown v2 wooden fence, 2s interactive tutorial flow & 3-level essay-gated factory upgrades', async () => {
  const srv = await createTestServer({ studentAccess: true });
  try {
    const c = await loginAs(srv.baseUrl, 'student1', 'studentpass123');
    const st = await httpJson(srv.baseUrl, '/api/sync/essaytown/state', { cookie: c });
    assert.equal(st.json.profile.tutorialDone, false);
    assert.ok(Number(st.json.serverNowMs) > 0, '/essaytown/state must return serverNowMs');

    // 1. Tutorial 2s planting -> harvest yields +3 tomatoes (0 coins)
    const plant = await httpJson(srv.baseUrl, '/api/sync/essaytown/plots/plant', {
      method: 'POST', cookie: c, body: { plotId: 'plot_1', seedId: 'tomato' }
    });
    assert.equal(plant.status, 200);
    assert.equal(plant.json.growSeconds, 2, 'Tutorial plant must take 2 seconds');
    assert.ok(Number(plant.json.serverNowMs) > 0, '/plots/plant must return serverNowMs');

    await new Promise(r => setTimeout(r, 2100));
    const harv = await httpJson(srv.baseUrl, '/api/sync/essaytown/plots/harvest', {
      method: 'POST', cookie: c, body: { plotId: 'plot_1' }
    });
    assert.equal(harv.status, 200);
    assert.equal(harv.json.harvestedQty, 3, 'Tutorial harvest must grant 3 tomatoes');
    assert.equal(harv.json.coinsAdded, 0);

    // 2. Anti-soft-lock: selling all 3 tomatoes OR buying non-factory items before juice_factory MUST be blocked!
    const sellAllBlocked = await httpJson(srv.baseUrl, '/api/sync/essaytown/market/sell', {
      method: 'POST', cookie: c, body: { productId: 'tomato', qty: 3 }
    });
    assert.equal(sellAllBlocked.status, 400);
    assert.equal(sellAllBlocked.json.code, 'TUTORIAL_KEEP_TOMATOES');

    const buyOtherBlocked = await httpJson(srv.baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST', cookie: c, body: { itemType: 'seed', itemId: 'tomato', qty: 1 }
    });
    assert.equal(buyOtherBlocked.status, 400);
    assert.equal(buyOtherBlocked.json.code, 'TUTORIAL_BUY_JUICE_FIRST');

    const buyFenceEarlyBlocked = await httpJson(srv.baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST', cookie: c, body: { itemType: 'decoration', itemId: 'deco_fence', qty: 1 }
    });
    assert.equal(buyFenceEarlyBlocked.status, 400);
    assert.equal(buyFenceEarlyBlocked.json.code, 'TUTORIAL_BUY_JUICE_FIRST');

    // Sell 1 tomato (+6 Xu -> 26 Xu) so player has 25 Xu for juice_factory & 2 tomatoes left!
    const sell = await httpJson(srv.baseUrl, '/api/sync/essaytown/market/sell', {
      method: 'POST', cookie: c, body: { productId: 'tomato', qty: 1 }
    });
    assert.equal(sell.status, 200);
    assert.equal(sell.json.profile.coins, 34);

    // 3. Buy juice_factory (25 Xu) into buildBag & place (2s build timer)
    const buyFac = await httpJson(srv.baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST', cookie: c, body: { itemType: 'factory', itemId: 'juice_factory' }
    });
    assert.equal(buyFac.status, 200);
    assert.equal(buyFac.json.addedToBag, 'juice_factory');

    const placeFac = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/place', {
      method: 'POST', cookie: c, body: { itemId: 'juice_factory', zoneId: 'zone_1', x: 520, y: 260 }
    });
    assert.equal(placeFac.status, 200);
    assert.equal(placeFac.json.buildSeconds, 2);

    // Wait 2s build, craft juice_factory with 2 tomatoes (2s craft timer), collect 1 juice
    await new Promise(r => setTimeout(r, 2100));
    const craft = await httpJson(srv.baseUrl, '/api/sync/essaytown/factories/start-craft', {
      method: 'POST', cookie: c, body: { buildingId: 'juice_factory' }
    });
    assert.equal(craft.status, 200);
    assert.equal(craft.json.inputQty, 2);
    assert.equal(craft.json.craftSeconds, 2);
    assert.equal(craft.json.profile.inventory.tomato, undefined);

    await new Promise(r => setTimeout(r, 2100));
    const collect = await httpJson(srv.baseUrl, '/api/sync/essaytown/factories/collect', {
      method: 'POST', cookie: c, body: { buildingId: 'juice_factory' }
    });
    assert.equal(collect.status, 200);
    assert.equal(collect.json.collectedQty, 1);
    assert.equal(collect.json.coinsAdded, 0);

    // 4. Buy & place wooden fence decoration (deco_fence, 15 Xu)
    await httpJson(srv.baseUrl, '/api/sync/essaytown/market/sell', {
      method: 'POST', cookie: c, body: { productId: 'tomato_juice', qty: 1 }
    });
    const buyFence = await httpJson(srv.baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST', cookie: c, body: { itemType: 'decoration', itemId: 'deco_fence' }
    });
    assert.equal(buyFence.status, 200);
    assert.equal(buyFence.json.profile.buildBag.deco_fence, 1);

    // 5. 3-level factory upgrade strictly gated by Essay 1 progress
    const upgFail1 = await httpJson(srv.baseUrl, '/api/sync/essaytown/factories/upgrade', {
      method: 'POST', cookie: c, body: { buildingId: 'juice_factory' }
    });
    assert.equal(upgFail1.status, 400);
    assert.equal(upgFail1.json.code, 'ESSAY_REQUIRED');

    const e1 = ESSAY_TOWN_ESSAYS[0];
    for (const s of e1.sentences.slice(0, 4)) {
      await httpJson(srv.baseUrl, '/api/sync/essaytown/grade-sentence', {
        method: 'POST', cookie: c, body: { sentenceId: s.id, text: s.modelEn }
      });
    }
    const upgLv2 = await httpJson(srv.baseUrl, '/api/sync/essaytown/factories/upgrade', {
      method: 'POST', cookie: c, body: { buildingId: 'juice_factory' }
    });
    assert.equal(upgLv2.status, 200);
    assert.equal(upgLv2.json.newLevel, 2);

    const upgFail2 = await httpJson(srv.baseUrl, '/api/sync/essaytown/factories/upgrade', {
      method: 'POST', cookie: c, body: { buildingId: 'juice_factory' }
    });
    assert.equal(upgFail2.status, 400);

    for (const s of e1.sentences.slice(4)) {
      await httpJson(srv.baseUrl, '/api/sync/essaytown/grade-sentence', {
        method: 'POST', cookie: c, body: { sentenceId: s.id, text: s.modelEn }
      });
    }
    await httpJson(srv.baseUrl, '/api/sync/essaytown/orders/deliver', {
      method: 'POST', cookie: c, body: { essayId: e1.id }
    });
    const upgLv3 = await httpJson(srv.baseUrl, '/api/sync/essaytown/factories/upgrade', {
      method: 'POST', cookie: c, body: { buildingId: 'juice_factory' }
    });
    assert.equal(upgLv3.status, 200);
    assert.equal(upgLv3.json.newLevel, 3);
  } finally {
    await srv.cleanup();
  }
});

test('EssayTown v2 Zone 3 pier fishing minigame -> sushi crafting chain (0 passive coins, single-use token)', async () => {
  const srv = await createTestServer({
    studentAccess: true,
    extraStore: {
      essayTownProfiles: {
        student1: normalizeEssayTownProfile({
          schemaVersion: 2,
          friendCode: 'ET-FISH',
          onboardingDone: true,
          tutorialDone: true,
          coins: 500,
          totalCoinsEarned: 500,
          townLevel: 16,
          unlockedZones: ['zone_1', 'zone_2', 'zone_3'],
          unlockedFactories: ['zone3_harbor_market'],
          inventory: { fish_salmon: 2 },
          plots: [{ id: 'plot_1', zoneId: 'zone_1', x: 256, y: 620, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }]
        }, 'ET-FISH')
      }
    }
  });
  try {
    const c = await loginAs(srv.baseUrl, 'student1', 'studentpass123');
    // Cast & catch -> adds fish to inventory with 0 passive coins
    const cast = await httpJson(srv.baseUrl, '/api/sync/essaytown/fishing/cast', {
      method: 'POST', cookie: c
    });
    assert.equal(cast.status, 200);
    assert.ok(cast.json.castId);
    assert.ok(cast.json.fish?.id);

    const reel = await httpJson(srv.baseUrl, '/api/sync/essaytown/fishing/reel', {
      method: 'POST', cookie: c, body: { castId: cast.json.castId, hitQuality: 'good' }
    });
    assert.equal(reel.status, 200);
    assert.equal(reel.json.caught, true);
    assert.equal(reel.json.coinsAdded, 0);
    assert.equal(reel.json.profile.coins, 500);
    assert.ok(reel.json.profile.inventory[cast.json.fish.id] >= 1);

    // Replay same castId -> 400 blocked
    const replay = await httpJson(srv.baseUrl, '/api/sync/essaytown/fishing/reel', {
      method: 'POST', cookie: c, body: { castId: cast.json.castId, hitQuality: 'perfect' }
    });
    assert.equal(replay.status, 400);

    // Craft sushi_platter at zone3_harbor_market consuming 2x fish_salmon
    const startSushi = await httpJson(srv.baseUrl, '/api/sync/essaytown/factories/start-craft', {
      method: 'POST', cookie: c, body: { buildingId: 'zone3_harbor_market' }
    });
    assert.equal(startSushi.status, 200);
    assert.equal(startSushi.json.inputQty, 2);
    assert.equal(startSushi.json.job.productId, 'sushi_platter');

    // Also verify normalized profile size stays well under 2.5 KB
    const compactCheck = normalizeEssayTownProfile(reel.json.profile, 'ET-FISH');
    assert.ok(Buffer.byteLength(JSON.stringify(compactCheck), 'utf8') < 2500);

    // Locked player (zone_3 not unlocked) -> 403 on fishing/cast
    const c2 = await loginAs(srv.baseUrl, 'student2', 'studentpass123');
    const lockedCast = await httpJson(srv.baseUrl, '/api/sync/essaytown/fishing/cast', {
      method: 'POST', cookie: c2
    });
    assert.equal(lockedCast.status, 403);
  } finally {
    await srv.cleanup();
  }
});

test('EssayTown v3: 50 Energy regen, gathering, Cafe items, tiered crop timers, Speed Fertilizer, Library, Travel 15/15 & Admin QA', async () => {
  const pastMs = Date.now() - 125_000;
  const srv = await createTestServer({
    studentAccess: false,
    extraStore: {
      essayTownProfiles: {
        tuanpro123s: normalizeEssayTownProfile({
          schemaVersion: 3,
          friendCode: 'ET-V3QA',
          onboardingDone: true,
          tutorialDone: true,
          coins: 500,
          totalCoinsEarned: 500,
          energy: 40,
          lastEnergyUpdatedAtMs: pastMs,
          seeds: { wheat: 2, corn: 1, cacao: 1 },
          plots: [{ id: 'plot_1', zoneId: 'zone_1', x: 256, y: 620, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }]
        }, 'ET-V3QA')
      }
    }
  });
  try {
    const stuCookie = await loginAs(srv.baseUrl, 'student1', 'studentpass123');
    const teacherCookie = await loginAs(srv.baseUrl, 'teacher1', 'teacherpass123');
    const staffCookie = await loginAs(srv.baseUrl, 'tuanpro123s', 'adminpass123');

    for (const [m, p, b] of [
      ['POST', '/api/sync/essaytown/gather', { nodeId: 'z1_wood_1' }],
      ['POST', '/api/sync/essaytown/energy/use', { itemId: 'berry_snack', buyIfMissing: true }],
      ['POST', '/api/sync/essaytown/plots/fertilize', { plotId: 'plot_1', buyIfMissing: true }],
      ['POST', '/api/sync/essaytown/factories/build', { buildingId: 'juice_factory' }],
      ['GET', '/api/sync/essaytown/library', null],
      ['POST', '/api/sync/essaytown/travel', { targetZoneId: 'zone_2' }],
      ['POST', '/api/sync/essaytown/admin/qa', { action: 'instant_harvest' }]
    ]) {
      const r = await httpJson(srv.baseUrl, p, { method: m, cookie: stuCookie, body: b });
      assert.equal(r.status, 403, `Expected 403 for student on ${m} ${p}, got ${r.status}`);
    }
    const tStateCheck = await httpJson(srv.baseUrl, '/api/sync/essaytown/state', { cookie: teacherCookie });
    assert.equal(tStateCheck.status, 200, 'Plain teacher must be allowed to enter & test EssayTown while locked for students');

    const st = await httpJson(srv.baseUrl, '/api/sync/essaytown/state', { cookie: staffCookie });
    assert.equal(st.status, 200);
    assert.equal(st.json.energyInfo.max, 50);
    assert.ok(st.json.energyInfo.current >= 42 && st.json.energyInfo.current <= 43);

    const gWood = await httpJson(srv.baseUrl, '/api/sync/essaytown/gather', {
      method: 'POST', cookie: staffCookie, body: { nodeId: 'z1_wood_1' }
    });
    assert.equal(gWood.status, 200);
    assert.equal(gWood.json.gathered.energySpent, 5);
    assert.equal(gWood.json.profile.inventory.wood, 2);
    assert.ok(gWood.json.gathered.xpGain > 0);

    const gAgain = await httpJson(srv.baseUrl, '/api/sync/essaytown/gather', {
      method: 'POST', cookie: staffCookie, body: { nodeId: 'z1_wood_1' }
    });
    assert.equal(gAgain.status, 400);

    const buyEd = await httpJson(srv.baseUrl, '/api/sync/essaytown/shop/buy', {
      method: 'POST', cookie: staffCookie, body: { itemType: 'consumable', itemId: 'energy_drink', qty: 1 }
    });
    assert.equal(buyEd.status, 200);
    assert.equal(buyEd.json.profile.consumables.energy_drink, 1);

    const useEd = await httpJson(srv.baseUrl, '/api/sync/essaytown/energy/use', {
      method: 'POST', cookie: staffCookie, body: { itemId: 'energy_drink', buyIfMissing: false }
    });
    assert.equal(useEd.status, 200);
    assert.equal(useEd.json.energyInfo.current, 50);

    const plWheat = await httpJson(srv.baseUrl, '/api/sync/essaytown/plots/plant', {
      method: 'POST', cookie: staffCookie, body: { plotId: 'plot_1', seedId: 'wheat' }
    });
    assert.equal(plWheat.status, 200);
    assert.equal(plWheat.json.growSeconds, 30);

    const fert = await httpJson(srv.baseUrl, '/api/sync/essaytown/plots/fertilize', {
      method: 'POST', cookie: staffCookie, body: { plotId: 'plot_1', buyIfMissing: true }
    });
    assert.equal(fert.status, 200);

    const harv = await httpJson(srv.baseUrl, '/api/sync/essaytown/plots/harvest', {
      method: 'POST', cookie: staffCookie, body: { plotId: 'plot_1' }
    });
    assert.equal(harv.status, 200);
    assert.equal(harv.json.coinsAdded, 0);
    assert.ok(harv.json.xpGain > 0);

    const grade = await httpJson(srv.baseUrl, '/api/sync/essaytown/grade-sentence', {
      method: 'POST', cookie: staffCookie,
      body: { sentenceId: 'e01_s1', text: ESSAY_TOWN_ESSAYS[0].sentences[0].modelEn }
    });
    assert.equal(grade.status, 200);
    assert.ok(grade.json.xpGain > 0);

    const lib = await httpJson(srv.baseUrl, '/api/sync/essaytown/library', { cookie: staffCookie });
    assert.equal(lib.status, 200);
    assert.equal(lib.json.stats.totalTown1Essays, 15);
    assert.ok(lib.json.stats.translatedSentencesCount >= 1);
    assert.ok(lib.json.stats.totalWordsWritten > 5);
    const e1Lib = lib.json.essays.find(e => e.id === 'z1_e01_education');
    const s1Lib = e1Lib.sentences.find(s => s.id === 'e01_s1');
    const s2Lib = e1Lib.sentences.find(s => s.id === 'e01_s2');
    assert.equal(s1Lib.modelUnlocked, true, 'Scored >= 7/10 sentence should unlock its modelEn');
    assert.ok(s1Lib.modelEn.length > 10);
    assert.equal(s2Lib.modelUnlocked, false, 'Unanswered sentence must NOT unlock modelEn');
    assert.equal(s2Lib.modelEn, '', 'Unanswered sentence modelEn must be masked');
    assert.equal(e1Lib.paragraphs[0].modelText.includes(ESSAY_TOWN_ESSAYS[0].sentences[1].modelEn), false, 'Paragraph modelText must NOT leak unanswered sentence');
    const e2Lib = lib.json.essays.find(e => e.id === 'z1_e02_environment');
    if (e2Lib && !e2Lib.unlocked) {
      assert.equal(e2Lib.sentences[0].modelEn, '');
      assert.equal(e2Lib.sentences[0].vi, '');
    }

    const travelBlocked = await httpJson(srv.baseUrl, '/api/sync/essaytown/travel', {
      method: 'POST', cookie: staffCookie, body: { targetZoneId: 'zone_2' }
    });
    assert.equal(travelBlocked.status, 400);

    const drain = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/qa', {
      method: 'POST', cookie: staffCookie, body: { action: 'drain_energy' }
    });
    assert.equal(drain.status, 200);
    assert.equal(drain.json.energyInfo.current, 0);

    const refill = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/qa', {
      method: 'POST', cookie: staffCookie, body: { action: 'refill_energy' }
    });
    assert.equal(refill.status, 200);
    assert.equal(refill.json.energyInfo.current, 50);

    const root = process.cwd();
    const barnSrc = fs.readFileSync(path.join(root, 'src/components/essaytown/EssayTownBarnModal.jsx'), 'utf8');
    assert.equal(barnSrc.includes('data-testid="essaytown-barn-grid"'), true);
    const pageSrc = fs.readFileSync(path.join(root, 'src/pages/EssayTown.jsx'), 'utf8');
    assert.equal(pageSrc.includes('setInterval'), false);
    assert.equal(pageSrc.includes('EssayTownLibraryModal'), true);
    assert.equal(pageSrc.includes('EssayTownRoadTripCutscene'), true);
    assert.equal(pageSrc.includes('essaytown-admin-qa-bar'), true);
    for (const f of ['src/pages/EssayTown.jsx', 'src/components/essaytown/EssayTownBarnModal.jsx', 'src/components/essaytown/EssayTownLibraryModal.jsx', 'src/components/essaytown/EssayTownRoadTripCutscene.jsx']) {
      assert.equal(fs.readFileSync(path.join(root, f), 'utf8').includes('\u2014'), false, `Em-dash found in ${f}`);
    }
  } finally {
    await srv.cleanup();
  }
});

test('EssayTown 5-barn animal farm feed/collect chain (0 passive coins) & 12-plot unlock_all showcase', async () => {
  const barnIds = ['chicken', 'cow', 'sheep', 'pig', 'bee'];
  for (const id of barnIds) {
    assert.ok(ESSAY_TOWN_LIVESTOCK[id], `Missing livestock ${id}`);
    assert.ok(ESSAY_TOWN_DEFAULT_LAYOUT_RECTS[`pasture_${id}`], `Missing layout rect for pasture_${id}`);
  }
  const z1Rects = [
    ...Object.entries(ESSAY_TOWN_DEFAULT_LAYOUT_RECTS).filter(([, r]) => r.zoneId === 'zone_1').map(([k, r]) => ({ k, ...r })),
    { k: 'town_library', ...ESSAY_TOWN_LIBRARY_LANDMARK },
    { k: 'starter_house_z1', ...ESSAY_TOWN_STARTER_HOUSES.zone_1 }
  ];
  for (let i = 0; i < z1Rects.length; i += 1) {
    for (let j = i + 1; j < z1Rects.length; j += 1) {
      const a = z1Rects[i];
      const b = z1Rects[j];
      const overlap = (a.x + 20 < b.x + b.w - 20) && (a.x + a.w - 20 > b.x + 20)
        && (a.y + 22 < b.y + b.h - 22) && (a.y + a.h - 22 > b.y + 22);
      assert.equal(overlap, false, `Zone 1 layout overlap between ${a.k} and ${b.k}`);
    }
  }

  const srv = await createTestServer({
    studentAccess: false,
    extraStore: {
      essayTownProfiles: {
        tuanpro123s: normalizeEssayTownProfile({
          schemaVersion: 3,
          friendCode: 'ET-FARM',
          onboardingDone: true,
          tutorialDone: true,
          coins: 500,
          totalCoinsEarned: 500,
          livestock: { chicken: 2, cow: 0, sheep: 0, pig: 1, bee: 1 },
          inventory: { wheat: 2, corn: 1, sugarcane: 1 },
          plots: [{ id: 'plot_1', zoneId: 'zone_1', x: 256, y: 620, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }]
        }, 'ET-FARM')
      }
    }
  });
  try {
    const adminCookie = await loginAs(srv.baseUrl, 'tuanpro123s', 'adminpass123');
    const coinsBefore = 500;

    // Feed pig & bee, block early collect
    const feedPig = await httpJson(srv.baseUrl, '/api/sync/essaytown/pastures/feed', {
      method: 'POST', cookie: adminCookie, body: { animalId: 'pig' }
    });
    assert.equal(feedPig.status, 200);
    assert.equal(feedPig.json.profile.pastureJobs.pig.productId, 'bacon');

    const earlyCollect = await httpJson(srv.baseUrl, '/api/sync/essaytown/pastures/collect', {
      method: 'POST', cookie: adminCookie, body: { animalId: 'pig' }
    });
    assert.equal(earlyCollect.status, 400);
    assert.equal(earlyCollect.json.code, 'NOT_READY');

    // QA instant_harvest completes pasture job, collect yields goods + XP and 0 passive coins
    const instant = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/qa', {
      method: 'POST', cookie: adminCookie, body: { action: 'instant_harvest' }
    });
    assert.equal(instant.status, 200);

    const colPig = await httpJson(srv.baseUrl, '/api/sync/essaytown/pastures/collect', {
      method: 'POST', cookie: adminCookie, body: { animalId: 'pig' }
    });
    assert.equal(colPig.status, 200);
    assert.equal(colPig.json.productId, 'bacon');
    assert.equal(colPig.json.qty, 1);
    assert.equal(colPig.json.profile.inventory.bacon, 1);
    assert.equal(colPig.json.profile.coins, coinsBefore, 'Collecting pasture must award 0 passive coins');

    // unlock_all sets up all 5 barns & 12 seamless Zone 1 farm plots
    const unlock = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/sandbox', {
      method: 'POST', cookie: adminCookie, body: { action: 'unlock_all' }
    });
    assert.equal(unlock.status, 200);
    for (const id of barnIds) {
      assert.ok(unlock.json.profile.livestock[id] >= 3, `unlock_all must populate ${id} barn`);
      assert.ok(unlock.json.profile.pastureJobs[id], `unlock_all must ready ${id} bubble`);
    }
    const z1Plots = unlock.json.profile.plots.filter(p => (p.zoneId || 'zone_1') === 'zone_1');
    assert.equal(z1Plots.length, 12, 'unlock_all must create a seamless 12-plot Zone 1 farm block');
    assert.ok(unlock.json.profile.unlockedZones.includes('zone_4'), 'unlock_all must unlock playable zone_4');
  } finally {
    await srv.cleanup();
  }
});

test('EssayTown Town Name onboarding, ExpansionChunks gating, coupon unlock & legacy auto-migration', async () => {
  // Legacy save with a plot already placed inside z1_east_district MUST auto-unlock that chunk
  const legacyWithEastPlot = normalizeEssayTownProfile({
    schemaVersion: 2,
    friendCode: 'ET-MIGR',
    onboardingDone: true,
    coins: 200,
    plots: [
      { id: 'plot_1', zoneId: 'zone_1', x: 256, y: 620, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 },
      { id: 'plot_east', zoneId: 'zone_1', x: 1120, y: 300, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }
    ]
  }, 'ET-MIGR');
  assert.ok(legacyWithEastPlot.unlockedChunksByZone.zone_1.includes('z1_east_district'));
  assert.ok(Buffer.byteLength(JSON.stringify(legacyWithEastPlot), 'utf8') < 2500);

  const srv = await createTestServer({
    studentAccess: false,
    extraStore: {
      essayTownProfiles: {
        tuanpro123s: normalizeEssayTownProfile({
          schemaVersion: 3,
          friendCode: 'ET-CHUK',
          onboardingDone: false,
          tutorialDone: true,
          townLevel: 10,
          coins: 500,
          completedEssays: ESSAY_TOWN_ESSAYS.slice(0, 8).map(e => e.id),
          inventory: { wood: 10, stone: 10, grass: 10 },
          consumables: { expansion_coupon: 1 },
          buildBag: { deco_pond: 2 },
          plots: [{ id: 'plot_1', zoneId: 'zone_1', x: 256, y: 620, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }]
        }, 'ET-CHUK')
      }
    }
  });
  try {
    const cookie = await loginAs(srv.baseUrl, 'tuanpro123s', 'adminpass123');

    // 1. First-time onboarding sets Town Name
    const onb = await httpJson(srv.baseUrl, '/api/sync/essaytown/onboarding/complete', {
      method: 'POST', cookie, body: { townName: 'Nha Trang Bay' }
    });
    assert.equal(onb.status, 200);
    assert.equal(onb.json.profile.townName, 'Nha Trang Bay');
    assert.equal(onb.json.profile.onboardingDone, true);

    // 2. Rename Town Name
    const ren = await httpJson(srv.baseUrl, '/api/sync/essaytown/profile/town-name', {
      method: 'POST', cookie, body: { townName: 'Sunny Coast' }
    });
    assert.equal(ren.status, 200);
    assert.equal(ren.json.profile.townName, 'Sunny Coast');

    // 3. Placing inside locked chunk z1_east_district MUST be blocked with CHUNK_LOCKED
    const blockedPlace = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/place', {
      method: 'POST', cookie, body: { itemId: 'deco_pond', zoneId: 'zone_1', x: 1120, y: 300 }
    });
    assert.equal(blockedPlace.status, 400);
    assert.equal(blockedPlace.json.code, 'INVALID_PLACEMENT');
    assert.ok(String(blockedPlace.json.error || '').includes('East Craft Quarter'));

    // 4. Unlock z1_east_district using Coins & Materials
    const unlockCoins = await httpJson(srv.baseUrl, '/api/sync/essaytown/chunks/unlock', {
      method: 'POST', cookie, body: { zoneId: 'zone_1', chunkId: 'z1_east_district', useCoupon: false }
    });
    assert.equal(unlockCoins.status, 200);
    assert.equal(unlockCoins.json.usedCoupon, false);
    assert.equal(unlockCoins.json.profile.coins, 320); // 500 - 180
    assert.equal(unlockCoins.json.profile.inventory.wood, 6); // 10 - 4
    assert.ok(unlockCoins.json.profile.unlockedChunksByZone.zone_1.includes('z1_east_district'));

    // 5. Placing inside z1_east_district NOW succeeds
    const okPlace = await httpJson(srv.baseUrl, '/api/sync/essaytown/layout/place', {
      method: 'POST', cookie, body: { itemId: 'deco_pond', zoneId: 'zone_1', x: 1120, y: 300 }
    });
    assert.equal(okPlace.status, 200);

    // 6. Unlock z1_south_meadow using Land Expansion Deed coupon (0 Coins/Materials deducted!)
    const coinsBeforeCoupon = okPlace.json.profile.coins;
    const unlockCoupon = await httpJson(srv.baseUrl, '/api/sync/essaytown/chunks/unlock', {
      method: 'POST', cookie, body: { zoneId: 'zone_1', chunkId: 'z1_south_meadow', useCoupon: true }
    });
    assert.equal(unlockCoupon.status, 200);
    assert.equal(unlockCoupon.json.usedCoupon, true);
    assert.equal(unlockCoupon.json.profile.coins, coinsBeforeCoupon);
    assert.equal(unlockCoupon.json.profile.consumables.expansion_coupon, undefined);
    assert.ok(unlockCoupon.json.profile.unlockedChunksByZone.zone_1.includes('z1_south_meadow'));
  } finally {
    await srv.cleanup();
  }
});

test('EssayTown lock sync: admin config toggle bumps liveVersion/ETag immediately for student & teacher and never leaks via catalog scope', async () => {
  const srv = await createTestServer({ studentAccess: false });
  try {
    const adminCookie = await loginAs(srv.baseUrl, 'tuanpro123s', 'adminpass123');
    const teacherCookie = await loginAs(srv.baseUrl, 'teacher1', 'teacherpass123');
    const studentCookie = await loginAs(srv.baseUrl, 'student1', 'studentpass123');

    // 1. Locked by default: both teacher & student receive essayTownStudentAccess=false on live,
    //    and catalog scope MUST NOT carry essayTownStudentAccess (prevents stale catalog overwrite on F5)
    const sLive0 = await httpJson(srv.baseUrl, '/api/sync/state?scope=live', { cookie: studentCookie });
    const tLive0 = await httpJson(srv.baseUrl, '/api/sync/state?scope=live', { cookie: teacherCookie });
    const sCat0 = await httpJson(srv.baseUrl, '/api/sync/state?scope=catalog', { cookie: studentCookie });
    assert.equal(sLive0.status, 200);
    assert.equal(tLive0.status, 200);
    assert.equal(sCat0.status, 200);
    assert.equal(sLive0.json.essayTownStudentAccess, false);
    assert.equal(tLive0.json.essayTownStudentAccess, false);
    assert.equal(sCat0.json.essayTownStudentAccess, undefined, 'catalog scope must not overwrite live essayTownStudentAccess');

    const sEtag0 = sLive0.headers.etag || '';
    const sLiveVer0 = sLive0.json.liveVersion;
    const sBoot0 = sLive0.json.bootId;
    const sDate0 = sLive0.json.dateKey;

    // 2. Super Admin opens EssayTown -> MUST bump liveVersion & invalidate ETag/sinceVersion 304 cache
    const openRes = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/config', {
      method: 'POST',
      cookie: adminCookie,
      body: { studentAccess: true }
    });
    assert.equal(openRes.status, 200);
    assert.equal(openRes.json.config.studentAccess, true);

    const sLiveOpen = await httpJson(
      srv.baseUrl,
      `/api/sync/state?scope=live&sinceVersion=${sLiveVer0}&bootId=${encodeURIComponent(sBoot0)}&dateKey=${encodeURIComponent(sDate0)}&user=student1`,
      { cookie: studentCookie, headers: sEtag0 ? { 'If-None-Match': sEtag0 } : null }
    );
    assert.equal(sLiveOpen.status, 200, 'Student must NOT receive stale 304 after admin opens EssayTown');
    assert.equal(sLiveOpen.json.essayTownStudentAccess, true);
    assert.ok(sLiveOpen.json.liveVersion > sLiveVer0, 'liveVersion must increment when EssayTown access toggles ON');

    const tLiveOpen = await httpJson(
      srv.baseUrl,
      `/api/sync/state?scope=live&sinceVersion=${tLive0.json.liveVersion}&bootId=${encodeURIComponent(tLive0.json.bootId)}&dateKey=${encodeURIComponent(tLive0.json.dateKey)}&user=teacher1`,
      { cookie: teacherCookie, headers: tLive0.headers.etag ? { 'If-None-Match': tLive0.headers.etag } : null }
    );
    assert.equal(tLiveOpen.status, 200, 'Teacher must NOT receive stale 304 after admin opens EssayTown');
    assert.equal(tLiveOpen.json.essayTownStudentAccess, true);

    // 3. Super Admin closes EssayTown again -> student & teacher MUST immediately receive essayTownStudentAccess=false (no stale button -> Coming Soon!)
    const closeRes = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/config', {
      method: 'POST',
      cookie: adminCookie,
      body: { studentAccess: false }
    });
    assert.equal(closeRes.status, 200);
    assert.equal(closeRes.json.config.studentAccess, false);

    const sLiveClosed = await httpJson(
      srv.baseUrl,
      `/api/sync/state?scope=live&sinceVersion=${sLiveOpen.json.liveVersion}&bootId=${encodeURIComponent(sLiveOpen.json.bootId)}&dateKey=${encodeURIComponent(sLiveOpen.json.dateKey)}&user=student1`,
      { cookie: studentCookie, headers: sLiveOpen.headers.etag ? { 'If-None-Match': sLiveOpen.headers.etag } : null }
    );
    assert.equal(sLiveClosed.status, 200, 'Student must NOT receive stale 304 after admin locks EssayTown');
    assert.equal(sLiveClosed.json.essayTownStudentAccess, false);
    assert.ok(sLiveClosed.json.liveVersion > sLiveOpen.json.liveVersion, 'liveVersion must increment when EssayTown access toggles OFF');

    const tLiveClosed = await httpJson(
      srv.baseUrl,
      `/api/sync/state?scope=live&sinceVersion=${tLiveOpen.json.liveVersion}&bootId=${encodeURIComponent(tLiveOpen.json.bootId)}&dateKey=${encodeURIComponent(tLiveOpen.json.dateKey)}&user=teacher1`,
      { cookie: teacherCookie, headers: tLiveOpen.headers.etag ? { 'If-None-Match': tLiveOpen.headers.etag } : null }
    );
    assert.equal(tLiveClosed.status, 200, 'Teacher must NOT receive stale 304 after admin locks EssayTown');
    assert.equal(tLiveClosed.json.essayTownStudentAccess, false);

    // 4. Static UI checks: EssayTown stays visible next to Đấu Trường for both Teacher & Student
    //    (showing Coming Soon when locked by Super Admin) and syncs lock state cleanly
    const navbarSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/common/Navbar.jsx'), 'utf8');
    const teacherDashSrc = fs.readFileSync(path.join(process.cwd(), 'src/pages/TeacherDashboard.jsx'), 'utf8');
    const studentHomeSrc = fs.readFileSync(path.join(process.cwd(), 'src/pages/StudentHome.jsx'), 'utf8');
    const essayTownSrc = fs.readFileSync(path.join(process.cwd(), 'src/pages/EssayTown.jsx'), 'utf8');
    assert.match(navbarSrc, /id:\s*'GAME_ARENA'[\s\S]{0,220}id:\s*'ESSAY_TOWN'/);
    assert.match(teacherDashSrc, /data-testid="teacher-open-essaytown-btn"/);
    assert.match(teacherDashSrc, /data-testid="teacher-reset-essaytown-btn"/);
    assert.match(teacherDashSrc, /\/api\/sync\/essaytown\/admin\/reset-test/);
    assert.match(teacherDashSrc, /GV \/ Admin Test/);
    assert.match(studentHomeSrc, /EssayTown · Coming Soon/);
    assert.match(essayTownSrc, /data-testid="essaytown-reset-lv1-btn"/);
    assert.match(essayTownSrc, /bottom-\[56px\] left-3/);
    assert.match(essayTownSrc, /ESSAYTOWN_LOCKED[\s\S]{0,120}onStudentAccessChangedRef\.current\?\.\(false\)/);
  } finally {
    await srv.cleanup();
  }
});

test('EssayTown isometric plot lattice snapping & seamless 4x3 unlock_all grid', async () => {
  const anchor = { x: 272, y: 484 };
  const flushSE = snapEssayTownCoord(272 + 56 + 10, 484 + 30 - 6, true, anchor);
  assert.deepEqual(flushSE, { x: 328, y: 514 });
  const flushSW = snapEssayTownCoord(272 - 56 - 8, 484 + 30 + 5, true, anchor);
  assert.deepEqual(flushSW, { x: 216, y: 514 });
  const flushNE = snapEssayTownCoord(272 + 56 + 5, 484 - 30 + 4, true, anchor);
  assert.deepEqual(flushNE, { x: 328, y: 454 });
  const flushNW = snapEssayTownCoord(272 - 56 - 5, 484 - 30 - 4, true, anchor);
  assert.deepEqual(flushNW, { x: 216, y: 454 });

  const srv = await createTestServer({ studentAccess: false });
  try {
    const adminCookie = await loginAs(srv.baseUrl, 'tuanpro123s', 'adminpass123');
    const res = await httpJson(srv.baseUrl, '/api/sync/essaytown/admin/sandbox', {
      method: 'POST',
      cookie: adminCookie,
      body: { action: 'unlock_all' }
    });
    assert.equal(res.status, 200);
    const z1Plots = (res.json.profile.plots || []).filter(p => (p.zoneId || 'zone_1') === 'zone_1');
    assert.equal(z1Plots.length, 12);
    for (const p of z1Plots) {
      const dx = p.x - anchor.x;
      const dy = p.y - anchor.y;
      assert.equal(Math.abs(dx % 56), 0, `Plot ${p.id} x=${p.x} off 56px lattice`);
      assert.equal(Math.abs(dy % 30), 0, `Plot ${p.id} y=${p.y} off 30px lattice`);
      const ux = dx / 56;
      const uy = dy / 30;
      assert.equal(Math.abs((ux + uy) % 2), 0, `Plot ${p.id} (${p.x},${p.y}) not flush on diamond lattice`);
      const check = validateEssayTownPlacement({
        zoneId: 'zone_1',
        kind: 'plot',
        id: ESSAY_TOWN_PLOT_ITEM.id,
        x: p.x,
        y: p.y,
        w: ESSAY_TOWN_PLOT_ITEM.w,
        h: ESSAY_TOWN_PLOT_ITEM.h,
        profile: res.json.profile,
        excludeKey: p.id
      });
      assert.equal(check.ok, true, `Plot ${p.id} failed validation: ${check.reason}`);
    }
  } finally {
    await srv.cleanup();
  }

  // Legacy 12-plot (64,36) cluster must auto-realign onto exact (56,30) lattice on load
  const legacyPlots = Array.from({ length: 12 }, (_, i) => ({
    id: `plot_${i + 1}`,
    zoneId: 'zone_1',
    x: 248 + (i % 4) * 64,
    y: 400 + Math.floor(i / 4) * 36,
    seedId: 'wheat',
    plantedAtMs: 0,
    readyAtMs: 0,
    readyBuildAtMs: 0
  }));
  const realigned = normalizeEssayTownProfile({ schemaVersion: 3, plots: legacyPlots }, 'ET-RLG1');
  const rz1 = realigned.plots.filter(p => (p.zoneId || 'zone_1') === 'zone_1');
  assert.equal(rz1.length, 12);
  for (const p of rz1) {
    const dx = p.x - 272;
    const dy = p.y - 424;
    assert.equal(Math.abs(dx % 56), 0);
    assert.equal(Math.abs(dy % 30), 0);
    assert.equal(Math.abs((dx / 56 + dy / 30) % 2), 0);
  }

  // Small 1-2 plot custom test setup must remain untouched
  const smallProfile = normalizeEssayTownProfile({
    schemaVersion: 3,
    plots: [
      { id: 'plot_1', zoneId: 'zone_1', x: 256, y: 620, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 },
      { id: 'plot_2', zoneId: 'zone_1', x: 320, y: 660, seedId: null, plantedAtMs: 0, readyAtMs: 0, readyBuildAtMs: 0 }
    ]
  }, 'ET-SML1');
  assert.equal(smallProfile.plots[0].x, 256);
  assert.equal(smallProfile.plots[0].y, 620);

  const cutsceneSrc = fs.readFileSync(path.resolve('src/components/essaytown/EssayTownRoadTripCutscene.jsx'), 'utf8');
  assert.equal(cutsceneSrc.includes('ChibiAvatarSvg'), false, 'Road trip cutscene must NOT render ChibiAvatarSvg NPC badge');
  const socialSrc = fs.readFileSync(path.resolve('src/components/essaytown/EssayTownSocialAndEvents.jsx'), 'utf8');
  assert.equal(socialSrc.includes('ChibiAvatarSvg'), false, 'Social panel must NOT render ChibiAvatarSvg NPC badges');
});
