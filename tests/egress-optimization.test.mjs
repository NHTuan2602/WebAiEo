import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';
import { createR2PresignedUrl, isR2S3Configured } from '../r2Storage.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function rawHttpRequest(urlStr, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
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
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks)
          });
        });
      }
    );
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function makeHeavyRooms(count = 12) {
  const bigVocab = Array.from({ length: 180 }, (_, idx) => `word_${idx}: Vietnamese meaning for academic vocabulary entry #${idx}`).join('\n');
  const rooms = {};
  for (let i = 0; i < count; i += 1) {
    const pin = `OLD${100 + i}`;
    const players = {};
    const liveMatch = {};
    const questionSolves = {};
    for (let p = 0; p < 20; p += 1) {
      const uname = `hist_stu_${p}`;
      players[uname] = {
        name: `Student ${p}`,
        score: 2000 + p * 100,
        streak: 5,
        status: 'Hoàn thành',
        missed: Array.from({ length: 15 }, (_, m) => `missed_${i}_${p}_${m}`)
      };
      liveMatch[uname] = {
        username: uname,
        name: `Student ${p}`,
        score: 2000 + p * 100,
        lives: 3,
        missed: Array.from({ length: 15 }, (_, m) => `missed_${i}_${p}_${m}`)
      };
      questionSolves[`1:word_${p}`] = [
        { username: uname, name: `Student ${p}`, reactionMs: 1200, rank: 1, bonus: 60, solvedAt: Date.now() }
      ];
    }
    rooms[pin] = {
      pin,
      name: `Old Room #${pin}`,
      pass: 'secret_pass',
      status: 'ENDED',
      maxPlayers: 30,
      rawVocab: bigVocab,
      selectedWords: Array.from({ length: 120 }, (_, w) => `WORD_${w}`),
      lobbyPlayers: {},
      liveMatch,
      players,
      questionSolves,
      chatMessages: Array.from({ length: 20 }, (_, c) => ({
        id: `c_${i}_${c}`,
        username: 'hist_stu_0',
        name: 'Student 0',
        text: `Old chat line #${c}`,
        createdAt: Date.now()
      }))
    };
  }
  rooms['ACTIVE99'] = {
    pin: 'ACTIVE99',
    name: 'Live Classroom Match',
    pass: 'ielts',
    status: 'PLAYING',
    maxPlayers: 30,
    rawVocab: 'ubiquitous: phổ biến\nephemereal: ngắn ngủi\ncogent: thuyết phục',
    lobbyPlayers: {
      stu_alice: { username: 'stu_alice', name: 'Alice', role: 'student', approved: true, ready: true }
    },
    liveMatch: {
      stu_alice: { username: 'stu_alice', name: 'Alice', score: 100, lives: 3, round: 1, eliminated: false }
    },
    players: {},
    questionSolves: {
      '1:ubiquitous': [{ username: 'stu_alice', name: 'Alice', reactionMs: 1400, rank: 1, bonus: 60, solvedAt: Date.now() }]
    }
  };
  return rooms;
}

test('createR2PresignedUrl generates valid AWS SigV4 query-signed URL for GET and HEAD', () => {
  const prevEnv = {
    R2_ACCOUNT_ENDPOINT: process.env.R2_ACCOUNT_ENDPOINT,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME
  };
  try {
    process.env.R2_ACCOUNT_ENDPOINT = 'https://abc123.r2.cloudflarestorage.com';
    process.env.R2_ACCESS_KEY_ID = 'AKIAEXAMPLE123';
    process.env.R2_SECRET_ACCESS_KEY = 'supersecretkey456';
    process.env.R2_BUCKET_NAME = 'ielts-media';

    assert.equal(isR2S3Configured(), true);
    const fixedNow = Date.UTC(2026, 11, 18, 7, 30, 0);
    const getUrl = createR2PresignedUrl('audio/spk_test_1.mp3', { method: 'GET', expiresInSeconds: 2700, nowMs: fixedNow });
    const headUrl = createR2PresignedUrl('audio/spk_test_1.mp3', { method: 'HEAD', expiresInSeconds: 2700, nowMs: fixedNow });

    const parsedGet = new URL(getUrl);
    assert.equal(parsedGet.origin, 'https://abc123.r2.cloudflarestorage.com');
    assert.equal(parsedGet.pathname, '/ielts-media/audio/spk_test_1.mp3');
    assert.equal(parsedGet.searchParams.get('X-Amz-Algorithm'), 'AWS4-HMAC-SHA256');
    assert.equal(parsedGet.searchParams.get('X-Amz-Credential'), 'AKIAEXAMPLE123/20261218/auto/s3/aws4_request');
    assert.equal(parsedGet.searchParams.get('X-Amz-Date'), '20261218T073000Z');
    assert.equal(parsedGet.searchParams.get('X-Amz-Expires'), '2700');
    assert.equal(parsedGet.searchParams.get('X-Amz-SignedHeaders'), 'host');
    assert.match(parsedGet.searchParams.get('X-Amz-Signature') || '', /^[a-f0-9]{64}$/);

    const parsedHead = new URL(headUrl);
    assert.notEqual(
      parsedHead.searchParams.get('X-Amz-Signature'),
      parsedGet.searchParams.get('X-Amz-Signature'),
      'HEAD presigned URL must have a distinct SigV4 signature from GET'
    );
  } finally {
    Object.entries(prevEnv).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    });
  }
});

test('Egress optimization end-to-end: gzip/304 content-ETag, immutable /assets, uncompressed SSE, room deltas, and auth-gated R2 302 presigned redirects', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-egress-opt-'));
  const tmpStateFile = path.join(tmpDir, 'sync-state.json');
  const audioDir = path.join(tmpDir, 'audio');
  const mediaDir = path.join(tmpDir, 'media');
  fs.mkdirSync(audioDir, { recursive: true });
  fs.mkdirSync(mediaDir, { recursive: true });

  // Local fallback audio (NOT on R2)
  const localAudioBuf = Buffer.from('LOCAL-AUDIO-BYTES-0123456789-FALLBACK', 'utf8');
  fs.writeFileSync(path.join(audioDir, 'spk_prompt_local_only.bin'), localAudioBuf);
  fs.writeFileSync(
    path.join(audioDir, 'spk_prompt_local_only.meta.json'),
    JSON.stringify({ audioId: 'spk_prompt_local_only', mimeType: 'audio/mpeg', ext: 'mp3', isPrompt: true, uploaderRole: 'teacher' })
  );

  // R2-backed personal student audio metadata (stored locally as meta, binary on R2)
  fs.writeFileSync(
    path.join(audioDir, 'spk_stu_alice_private.meta.json'),
    JSON.stringify({
      audioId: 'spk_stu_alice_private',
      mimeType: 'audio/webm',
      ext: 'webm',
      r2Key: 'audio/spk_stu_alice_private.webm',
      username: 'stu_alice',
      uploaderRole: 'student'
    })
  );

  // Mock Cloudflare R2 S3 server (serves HEAD 200 and GET 200 for seeded keys)
  const r2Objects = new Map([
    ['audio/spk_prompt_paid_r2.mp3', { contentType: 'audio/mpeg', body: Buffer.from('R2-PAID-EXAM-MP3-DATA') }],
    ['audio/spk_prompt_private_r2.mp3', { contentType: 'audio/mpeg', body: Buffer.from('R2-PRIVATE-EXAM-MP3-DATA') }],
    ['audio/spk_stu_alice_private.webm', { contentType: 'audio/webm', body: Buffer.from('R2-ALICE-PERSONAL-WEBM') }],
    ['media/med_0123456789abcdef0123.jpg', { contentType: 'image/jpeg', body: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]) }]
  ]);
  const r2Server = http.createServer((req, res) => {
    const cleanPath = (req.url || '/').split('?')[0];
    const prefix = '/test-r2-bucket/';
    const key = cleanPath.startsWith(prefix) ? decodeURIComponent(cleanPath.slice(prefix.length)) : '';
    const obj = r2Objects.get(key);
    if (!obj) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', obj.contentType);
    res.setHeader('Content-Length', String(obj.body.length));
    res.setHeader('Accept-Ranges', 'bytes');
    if (req.method === 'HEAD') {
      res.end();
    } else {
      res.end(obj.body);
    }
  });
  await new Promise(resolve => r2Server.listen(0, '127.0.0.1', resolve));
  const r2Port = r2Server.address().port;

  const prevEnv = {
    DISABLE_BOOT_TELEGRAM: process.env.DISABLE_BOOT_TELEGRAM,
    R2_ACCOUNT_ENDPOINT: process.env.R2_ACCOUNT_ENDPOINT,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
    R2_PUBLIC_URL: process.env.R2_PUBLIC_URL
  };
  process.env.DISABLE_BOOT_TELEGRAM = '1';
  process.env.R2_ACCOUNT_ENDPOINT = `http://127.0.0.1:${r2Port}`;
  process.env.R2_ACCESS_KEY_ID = 'TEST_R2_KEY';
  process.env.R2_SECRET_ACCESS_KEY = 'TEST_R2_SECRET_VALUE';
  process.env.R2_BUCKET_NAME = 'test-r2-bucket';
  process.env.R2_PUBLIC_URL = '';

  const seededTests = Array.from({ length: 40 }, (_, idx) => ({
    id: `pub_test_${idx + 1}`,
    title: `Public Practice Test #${idx + 1}`,
    visibility: 'public',
    testMode: 'single_skill',
    focusSkill: 'reading',
    reading: {
      passages: [
        {
          title: `Passage ${idx + 1}`,
          passageText: `Academic paragraph ${idx + 1}: `.repeat(25)
        }
      ],
      questions: [{ id: `q_${idx}`, type: 'mcq', text: 'Question?', options: ['A', 'B', 'C', 'D'], correct: 'A' }]
    }
  }));
  seededTests.push(
    {
      id: 'test_paid_r2',
      title: 'Paid R2 Listening Exam',
      visibility: 'public',
      testMode: 'full_exam',
      examCategory: 'real_exam',
      priceVnd: 100000,
      listening: { audioUrl: '/api/sync/audio/spk_prompt_paid_r2', tracks: [], questions: [] }
    },
    {
      id: 'test_private_r2',
      title: 'Private R2 Listening Draft',
      visibility: 'private',
      testMode: 'single_skill',
      focusSkill: 'listening',
      listening: { audioUrl: '/api/sync/audio/spk_prompt_private_r2', tracks: [], questions: [] }
    }
  );

  const seededState = {
    version: 100,
    catalogVersion: 12,
    liveVersion: 40,
    gameVersion: 15,
    seeded: true,
    classes: {
      cls_a: { id: 'cls_a', name: 'Class A', studentUsernames: ['stu_alice'] },
      cls_b: { id: 'cls_b', name: 'Class B', studentUsernames: ['stu_bob'] }
    },
    users: {
      teacher_nhu: {
        username: 'teacher_nhu',
        name: 'Ms. Như',
        role: 'teacher',
        tokenVersion: 1,
        passwordHash: makeScryptHash('Teacher!2026')
      },
      stu_alice: {
        username: 'stu_alice',
        name: 'Alice',
        role: 'student',
        tokenVersion: 1,
        purchasedTestIds: ['test_paid_r2'],
        passwordHash: makeScryptHash('Alice!2026')
      },
      stu_bob: {
        username: 'stu_bob',
        name: 'Bob',
        role: 'student',
        tokenVersion: 1,
        purchasedTestIds: [],
        passwordHash: makeScryptHash('Bob!2026')
      }
    },
    rooms: makeHeavyRooms(10),
    tests: seededTests,
    attempts: [],
    notifications: [],
    adminFeedbacks: []
  };
  fs.writeFileSync(tmpStateFile, JSON.stringify(seededState), 'utf8');

  const mockNotifier = createTelegramNotifier({
    getConfig: () => ({ botToken: '', chatId: '', threadId: '' })
  });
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
    const resp = await fetch(`${baseUrl}/api/sync/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    assert.equal(resp.status, 200);
    return (resp.headers.get('set-cookie') || '').split(';')[0];
  };

  try {
    const teacherCookie = await loginAs('teacher_nhu', 'Teacher!2026');
    const aliceCookie = await loginAs('stu_alice', 'Alice!2026');
    const bobCookie = await loginAs('stu_bob', 'Bob!2026');

    // =========================================================================
    // 1. GZIP COMPRESSION + CONTENT-HASH ETAG 304 ON /api/sync/state & /catalog
    // =========================================================================
    const rawFull = await rawHttpRequest(`${baseUrl}/api/sync/state?scope=full`, {
      headers: { Cookie: aliceCookie, 'Accept-Encoding': 'identity' }
    });
    const gzFull = await rawHttpRequest(`${baseUrl}/api/sync/state?scope=full`, {
      headers: { Cookie: aliceCookie, 'Accept-Encoding': 'gzip' }
    });
    assert.equal(gzFull.status, 200);
    assert.equal(gzFull.headers['content-encoding'], 'gzip');
    assert.ok(
      gzFull.body.length < rawFull.body.length * 0.4,
      `Expected gzip to shrink full state >60% (${gzFull.body.length} vs ${rawFull.body.length})`
    );
    const decodedFull = JSON.parse(zlib.gunzipSync(gzFull.body).toString('utf8'));
    assert.ok(decodedFull.tests.length >= 40);
    assert.equal(decodedFull.rooms.ACTIVE99.questionSolves, undefined, 'questionSolves MUST be stripped from snapshots');

    // Conditional 304 on matching ETag for /api/sync/state and /api/sync/catalog
    const stateEtag = gzFull.headers['etag'];
    assert.ok(stateEtag);
    const full304 = await rawHttpRequest(`${baseUrl}/api/sync/state?scope=full`, {
      headers: { Cookie: aliceCookie, 'Accept-Encoding': 'gzip', 'If-None-Match': stateEtag }
    });
    assert.equal(full304.status, 304);
    assert.equal(full304.body.length, 0);

    const catGz = await rawHttpRequest(`${baseUrl}/api/sync/catalog`, {
      headers: { Cookie: bobCookie, 'Accept-Encoding': 'gzip' }
    });
    assert.equal(catGz.status, 200);
    assert.equal(catGz.headers['content-encoding'], 'gzip');
    const cat304 = await rawHttpRequest(`${baseUrl}/api/sync/catalog`, {
      headers: { Cookie: bobCookie, 'Accept-Encoding': 'gzip', 'If-None-Match': catGz.headers['etag'] }
    });
    assert.equal(cat304.status, 304);
    assert.equal(cat304.body.length, 0);

    // Cross-class 304 isolation: Alice submits an exam in Class A -> Bob (Class B) STILL gets 304 on scope=live!
    const bobLive1 = await rawHttpRequest(`${baseUrl}/api/sync/state?scope=live`, {
      headers: { Cookie: bobCookie, 'Accept-Encoding': 'gzip' }
    });
    assert.equal(bobLive1.status, 200);
    const bobLiveEtag = bobLive1.headers['etag'];

    const aliceSubmit = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
      body: JSON.stringify({
        type: 'UPSERT_ATTEMPT',
        payload: {
          attempt: { id: 'att_cls_a_1', testId: 'pub_test_1', studentId: 'stu_alice', studentName: 'Alice', answers: { q_0: 'A' } }
        }
      })
    });
    assert.equal(aliceSubmit.status, 200);

    const bobLiveAfterAlice = await rawHttpRequest(`${baseUrl}/api/sync/state?scope=live`, {
      headers: { Cookie: bobCookie, 'Accept-Encoding': 'gzip', 'If-None-Match': bobLiveEtag }
    });
    assert.equal(
      bobLiveAfterAlice.status,
      304,
      'Bob in Class B MUST get 304 Not Modified when unrelated student Alice in Class A submits an exam'
    );
    assert.equal(bobLiveAfterAlice.body.length, 0);

    // =========================================================================
    // 2. SINGLE-ROOM DELTA & LIGHTWEIGHT /auth/session?checkOnly=1
    // =========================================================================
    const fullGameResp = await rawHttpRequest(`${baseUrl}/api/sync/state?scope=game`, {
      headers: { Cookie: aliceCookie, 'Accept-Encoding': 'gzip' }
    });
    const pinGameResp = await rawHttpRequest(`${baseUrl}/api/sync/state?scope=game&pin=ACTIVE99`, {
      headers: { Cookie: aliceCookie, 'Accept-Encoding': 'gzip' }
    });
    assert.equal(pinGameResp.status, 200);
    const pinGameJson = JSON.parse(
      (pinGameResp.headers['content-encoding'] === 'gzip' ? zlib.gunzipSync(pinGameResp.body) : pinGameResp.body).toString('utf8')
    );
    assert.equal(pinGameJson.scope, 'game_room');
    assert.ok(pinGameJson.patchedRooms?.ACTIVE99);
    assert.equal(pinGameJson.rooms, undefined);
    assert.ok(
      pinGameResp.body.length < fullGameResp.body.length * 0.5,
      `Expected ?scope=game&pin=ACTIVE99 (${pinGameResp.body.length}B) to be <50% of full game scope (${fullGameResp.body.length}B)`
    );

    // UPDATE_LIVE_SCORE with X-Sync-Room-Delta: 1 returns compact patchedRooms delta instead of all rooms
    const deltaScoreRes = await rawHttpRequest(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: aliceCookie,
        'Accept-Encoding': 'gzip',
        'X-Sync-Room-Delta': '1'
      },
      body: JSON.stringify({
        type: 'UPDATE_LIVE_SCORE',
        payload: {
          pin: 'ACTIVE99',
          username: 'stu_alice',
          entry: { name: 'Alice', score: 220, clientBaseScore: 160, lives: 3, round: 1, wordIdx: 1 }
        }
      })
    });
    assert.equal(deltaScoreRes.status, 200);
    const deltaScoreJson = JSON.parse(
      (deltaScoreRes.headers['content-encoding'] === 'gzip' ? zlib.gunzipSync(deltaScoreRes.body) : deltaScoreRes.body).toString('utf8')
    );
    assert.equal(deltaScoreJson.snapshot.scope, 'game_room');
    assert.ok(deltaScoreJson.snapshot.patchedRooms?.ACTIVE99?.liveMatch?.stu_alice);
    assert.equal(deltaScoreJson.snapshot.rooms, undefined);

    // /auth/session?checkOnly=1 returns tiny auth check (<500B instead of full snapshot)
    const lightSession = await rawHttpRequest(`${baseUrl}/api/sync/auth/session?checkOnly=1`, {
      headers: { Cookie: aliceCookie }
    });
    assert.equal(lightSession.status, 200);
    assert.ok(lightSession.body.length < 500, `Expected checkOnly session <500B, got ${lightSession.body.length}B`);
    const lightSessionJson = JSON.parse(lightSession.body.toString('utf8'));
    assert.equal(lightSessionJson.authenticated, true);
    assert.equal(lightSessionJson.snapshot, undefined);

    // =========================================================================
    // 3. STATIC /assets/* IMMUTABLE CACHE + UNCOMPRESSED SSE /api/sync/stream
    // =========================================================================
    const distAssetsDir = path.join(process.cwd(), 'dist', 'assets');
    if (fs.existsSync(distAssetsDir)) {
      const jsAsset = fs.readdirSync(distAssetsDir).find(f => f.endsWith('.js'));
      if (jsAsset) {
        const assetResp = await rawHttpRequest(`${baseUrl}/assets/${jsAsset}`, {
          headers: { 'Accept-Encoding': 'gzip' }
        });
        assert.equal(assetResp.status, 200);
        assert.equal(assetResp.headers['cache-control'], 'public, max-age=31536000, immutable');
        assert.equal(assetResp.headers['content-encoding'], 'gzip');
      }
      const htmlResp = await rawHttpRequest(`${baseUrl}/`, {
        headers: { 'Accept-Encoding': 'gzip' }
      });
      assert.equal(htmlResp.status, 200);
      assert.match(htmlResp.headers['cache-control'] || '', /no-cache/i);
    }

    // SSE stream MUST NOT be compressed and MUST flush immediately
    await new Promise((resolve, reject) => {
      const u = new URL(`${baseUrl}/api/sync/stream`);
      const req = http.request(
        {
          hostname: u.hostname,
          port: u.port,
          path: u.pathname,
          method: 'GET',
          headers: { Cookie: aliceCookie, 'Accept-Encoding': 'br, gzip' }
        },
        res => {
          try {
            assert.equal(res.statusCode, 200);
            assert.match(String(res.headers['content-type'] || ''), /text\/event-stream/i);
            assert.equal(res.headers['content-encoding'], undefined, 'SSE MUST NOT set Content-Encoding');
          } catch (err) {
            req.destroy();
            reject(err);
            return;
          }
          let buf = '';
          res.on('data', chunk => {
            buf += chunk.toString('utf8');
            if (buf.includes('event: sync_version') || buf.includes('event: sync_ack')) {
              req.destroy();
              resolve();
            }
          });
        }
      );
      req.on('error', err => {
        if (err?.code === 'ECONNRESET') resolve();
        else reject(err);
      });
      req.setTimeout(3000, () => {
        req.destroy();
        reject(new Error('SSE stream timed out (possible compression buffering!)'));
      });
      req.end();
    });

    // =========================================================================
    // 4. R2 PRESIGNED 302 REDIRECT WITH FULL COMMIT 67378ec SECURITY ENFORCED
    // =========================================================================
    // 4a. Private exam audio on R2 -> anonymous=401, student=403, NEVER leaks Location/Presigned URL!
    const privAnon = await rawHttpRequest(`${baseUrl}/api/sync/audio/spk_prompt_private_r2`);
    assert.equal(privAnon.status, 401);
    assert.equal(privAnon.headers['location'], undefined);

    const privStudent = await rawHttpRequest(`${baseUrl}/api/sync/audio/spk_prompt_private_r2`, {
      headers: { Cookie: bobCookie }
    });
    assert.equal(privStudent.status, 403);
    assert.equal(privStudent.headers['location'], undefined, 'Forbidden student MUST NOT receive R2 Presigned URL');

    const privTeacher = await rawHttpRequest(`${baseUrl}/api/sync/audio/spk_prompt_private_r2`, {
      headers: { Cookie: teacherCookie }
    });
    assert.equal(privTeacher.status, 302);
    assert.match(privTeacher.headers['location'] || '', /X-Amz-Algorithm=AWS4-HMAC-SHA256/);
    assert.match(privTeacher.headers['location'] || '', /X-Amz-Signature=[a-f0-9]{64}/);
    assert.equal(privTeacher.headers['cache-control'], 'private, no-store');

    // 4b. Paid 100k exam audio on R2 -> Bob (unpaid) = 403 (no Location), Alice (paid) = 302 -> R2 Presigned URL!
    const paidBob = await rawHttpRequest(`${baseUrl}/api/sync/audio/spk_prompt_paid_r2`, {
      headers: { Cookie: bobCookie }
    });
    assert.equal(paidBob.status, 403);
    assert.equal(paidBob.headers['location'], undefined);

    const paidAlice = await rawHttpRequest(`${baseUrl}/api/sync/audio/spk_prompt_paid_r2`, {
      headers: { Cookie: aliceCookie }
    });
    assert.equal(paidAlice.status, 302);
    assert.ok(paidAlice.headers['location']);
    // Following the presigned URL directly to mock R2 succeeds with the actual MP3 bytes
    const r2Follow = await rawHttpRequest(paidAlice.headers['location']);
    assert.equal(r2Follow.status, 200);
    assert.equal(r2Follow.body.toString('utf8'), 'R2-PAID-EXAM-MP3-DATA');

    // HEAD on authorized R2 audio returns 302 signed for HEAD
    const paidAliceHead = await rawHttpRequest(`${baseUrl}/api/sync/audio/spk_prompt_paid_r2`, {
      method: 'HEAD',
      headers: { Cookie: aliceCookie }
    });
    assert.equal(paidAliceHead.status, 302);
    assert.notEqual(paidAliceHead.headers['location'], paidAlice.headers['location']);

    // 4c. Student personal recording on R2 -> Bob gets 403 (no Location), Alice (owner) gets 302!
    const aliceRecByBob = await rawHttpRequest(`${baseUrl}/api/sync/audio/spk_stu_alice_private`, {
      headers: { Cookie: bobCookie }
    });
    assert.equal(aliceRecByBob.status, 403);
    assert.equal(aliceRecByBob.headers['location'], undefined);

    const aliceRecByOwner = await rawHttpRequest(`${baseUrl}/api/sync/audio/spk_stu_alice_private`, {
      headers: { Cookie: aliceCookie }
    });
    assert.equal(aliceRecByOwner.status, 302);
    assert.match(aliceRecByOwner.headers['location'] || '', /spk_stu_alice_private\.webm/);

    // 4d. Local-only audio (NOT on R2) still falls back cleanly with 206 byte-range support (Safari/iOS!)
    const localRange = await rawHttpRequest(`${baseUrl}/api/sync/audio/spk_prompt_local_only`, {
      headers: { Range: 'bytes=0-10' }
    });
    assert.equal(localRange.status, 206);
    assert.equal(localRange.body.toString('utf8'), 'LOCAL-AUDIO');

    // 4e. Media on R2 -> normal <img> gets 302 Presigned URL; CORS canvas cropper gets same-origin 200 fallback
    const mediaNormal = await rawHttpRequest(`${baseUrl}/api/sync/media/med_0123456789abcdef0123.jpg`, {
      headers: { 'Sec-Fetch-Mode': 'no-cors' }
    });
    assert.equal(mediaNormal.status, 302);
    assert.match(mediaNormal.headers['location'] || '', /X-Amz-Signature=[a-f0-9]{64}/);

    const mediaCorsCrop = await rawHttpRequest(`${baseUrl}/api/sync/media/med_0123456789abcdef0123.jpg`, {
      headers: { 'Sec-Fetch-Mode': 'cors' }
    });
    assert.equal(mediaCorsCrop.status, 200);
    assert.equal(mediaCorsCrop.headers['content-type'], 'image/jpeg');
    assert.equal(mediaCorsCrop.body.length, 10);
  } finally {
    Object.entries(prevEnv).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    });
    await new Promise(resolve => server.close(resolve));
    await new Promise(resolve => r2Server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
