import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';
import {
  getListeningTracks,
  normalizePlayableAudioUrl,
  resolveListeningTrackAudio
} from '../src/constants/seedData.js';

function makeScryptHash(rawPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

test('normalizePlayableAudioUrl trims, strips ephemeral blob URLs, and normalizes cloud share links', () => {
  assert.equal(normalizePlayableAudioUrl(''), '');
  assert.equal(normalizePlayableAudioUrl('   '), '');
  assert.equal(normalizePlayableAudioUrl('blob:https://luyenthiieltsnhatrang.up.railway.app/abc-123'), '');
  assert.equal(
    normalizePlayableAudioUrl('  /api/sync/audio/spk_prompt_listening_123  '),
    '/api/sync/audio/spk_prompt_listening_123'
  );
  assert.equal(
    normalizePlayableAudioUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view?usp=sharing'),
    'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMn'
  );
  assert.equal(
    normalizePlayableAudioUrl('https://www.dropbox.com/s/xyz/test.mp3?dl=0'),
    'https://www.dropbox.com/s/xyz/test.mp3?raw=1'
  );
});

test('resolveListeningTrackAudio shares single full-test audio across Parts 1-4 (bulk/manual 1-MP3 format)', () => {
  const listening = {
    audioUrl: 'https://cdn.example.com/audio/cambridge-18-test1.mp3',
    tracks: [
      { id: 'ltr_bulk_1_0', title: 'Part 1', audioUrl: 'https://cdn.example.com/audio/cambridge-18-test1.mp3', transcript: 'P1 script' },
      { id: 'ltr_bulk_1_1', title: 'Part 2', audioUrl: '', transcript: '' },
      { id: 'ltr_bulk_1_2', title: 'Part 3', audioUrl: '', transcript: '' },
      { id: 'ltr_bulk_1_3', title: 'Part 4', audioUrl: '', transcript: '' }
    ]
  };

  const p1 = resolveListeningTrackAudio(listening, 0);
  const p2 = resolveListeningTrackAudio(listening, 1);
  const p3 = resolveListeningTrackAudio(listening, 2);
  const p4 = resolveListeningTrackAudio(listening, 3);

  for (const res of [p1, p2, p3, p4]) {
    assert.equal(res.audioUrl, 'https://cdn.example.com/audio/cambridge-18-test1.mp3');
    assert.equal(res.audioKey, 'track_ltr_bulk_1_0');
    assert.equal(res.isSharedAudio, true);
    assert.equal(res.sourceTrackIdx, 0);
  }
});

test('resolveListeningTrackAudio falls back to root listening.audioUrl when all tracks have empty audioUrl', () => {
  const listening = {
    audioUrl: '/api/sync/audio/spk_prompt_listening_root_99',
    audioFileName: 'full-test.mp3',
    tracks: [
      { id: 'track-1', title: 'Part 1', audioUrl: '' },
      { id: 'track-2', title: 'Part 2', audioUrl: '' },
      { id: 'track-3', title: 'Part 3', audioUrl: '' }
    ]
  };

  const tracks = getListeningTracks(listening);
  assert.equal(tracks[0].audioUrl, '/api/sync/audio/spk_prompt_listening_root_99');

  const p2 = resolveListeningTrackAudio(listening, 1);
  assert.equal(p2.audioUrl, '/api/sync/audio/spk_prompt_listening_root_99');
  assert.equal(p2.audioKey, 'mainAudio');
  assert.equal(p2.isSharedAudio, true);
});

test('resolveListeningTrackAudio shares single audio even when teacher uploaded it on Part 3 instead of Part 1', () => {
  const listening = {
    audioUrl: '',
    tracks: [
      { id: 'track-1', title: 'Part 1', audioUrl: '' },
      { id: 'track-2', title: 'Part 2', audioUrl: '' },
      { id: 'track-3', title: 'Part 3', audioUrl: 'https://cdn.example.com/audio/part3-only.mp3' },
      { id: 'track-4', title: 'Part 4', audioUrl: '' }
    ]
  };

  const p1 = resolveListeningTrackAudio(listening, 0);
  const p4 = resolveListeningTrackAudio(listening, 3);
  assert.equal(p1.audioUrl, 'https://cdn.example.com/audio/part3-only.mp3');
  assert.equal(p4.audioUrl, 'https://cdn.example.com/audio/part3-only.mp3');
  assert.equal(p1.audioKey, p4.audioKey);
  assert.equal(p1.isSharedAudio, true);
});

test('resolveListeningTrackAudio preserves independent per-part audio when multiple distinct MP3s exist', () => {
  const listening = {
    audioUrl: 'https://cdn.example.com/audio/p1.mp3',
    tracks: [
      { id: 'track-1', title: 'Part 1', audioUrl: 'https://cdn.example.com/audio/p1.mp3' },
      { id: 'track-2', title: 'Part 2', audioUrl: 'https://cdn.example.com/audio/p2.mp3' },
      { id: 'track-3', title: 'Part 3', audioUrl: 'https://cdn.example.com/audio/p3.mp3' },
      { id: 'track-4', title: 'Part 4', audioUrl: 'https://cdn.example.com/audio/p4.mp3' }
    ]
  };

  const p1 = resolveListeningTrackAudio(listening, 0);
  const p2 = resolveListeningTrackAudio(listening, 1);
  const p4 = resolveListeningTrackAudio(listening, 3);

  assert.equal(p1.audioUrl, 'https://cdn.example.com/audio/p1.mp3');
  assert.equal(p1.audioKey, 'mainAudio');
  assert.equal(p1.isSharedAudio, false);

  assert.equal(p2.audioUrl, 'https://cdn.example.com/audio/p2.mp3');
  assert.equal(p2.audioKey, 'track_track-2');
  assert.equal(p2.isSharedAudio, false);

  assert.equal(p4.audioUrl, 'https://cdn.example.com/audio/p4.mp3');
  assert.equal(p4.audioKey, 'track_track-4');
  assert.equal(p4.isSharedAudio, false);
});

test('resolveListeningTrackAudio ignores invalid blob: URLs on another track and still plays valid R2 audio', () => {
  const listening = {
    audioUrl: 'https://cdn.example.com/audio/valid.mp3',
    tracks: [
      { id: 'track-1', title: 'Part 1', audioUrl: 'https://cdn.example.com/audio/valid.mp3' },
      { id: 'track-2', title: 'Part 2', audioUrl: 'blob:https://example.com/dead-object-url' }
    ]
  };

  const p2 = resolveListeningTrackAudio(listening, 1);
  assert.equal(p2.audioUrl, 'https://cdn.example.com/audio/valid.mp3');
  assert.equal(p2.isSharedAudio, true);
});

test('Server audio serving allows cookie-less playback for public Listening exam audio while protecting student Speaking audio', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-listening-audio-'));
  const tmpStateFile = path.join(tmpDir, 'state.json');

  const seededState = {
    version: 5,
    catalogVersion: 3,
    liveVersion: 5,
    seeded: true,
    users: {
      TeacherNhu: {
        username: 'TeacherNhu',
        name: 'Ms. Như',
        role: 'teacher',
        tokenVersion: 1,
        passwordHash: makeScryptHash('TeacherPass!2026')
      },
      hv_minh: {
        username: 'hv_minh',
        name: 'Minh',
        role: 'student',
        tokenVersion: 1,
        passwordHash: makeScryptHash('StudentPass!2026')
      },
      hv_lan: {
        username: 'hv_lan',
        name: 'Lan',
        role: 'student',
        tokenVersion: 1,
        passwordHash: makeScryptHash('StudentPass!2026')
      }
    },
    classes: {},
    tests: [],
    attempts: [],
    notifications: []
  };

  fs.writeFileSync(tmpStateFile, JSON.stringify(seededState, null, 2), 'utf8');

  const mockNotifier = createTelegramNotifier({
    getConfig: () => ({ botToken: '', chatId: '', threadId: '' })
  });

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

  try {
    const login = async (username, password) => {
      const r = await fetch(`${baseUrl}/api/sync/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      assert.equal(r.status, 200);
      return (r.headers.get('set-cookie') || '').split(';')[0];
    };

    const teacherCookie = await login('TeacherNhu', 'TeacherPass!2026');
    const minhCookie = await login('hv_minh', 'StudentPass!2026');
    const lanCookie = await login('hv_lan', 'StudentPass!2026');

    const sampleMp3Bytes = Buffer.from('ID3-SAMPLE-LISTENING-AUDIO-BYTES-0123456789');

    // 1. Teacher uploads a Listening exam MP3
    const upListening = await fetch(`${baseUrl}/api/sync/audio`, {
      method: 'POST',
      headers: {
        'Content-Type': 'audio/mpeg',
        Cookie: teacherCookie,
        'x-audio-id': 'spk_prompt_listening_test_cam18'
      },
      body: sampleMp3Bytes
    });
    assert.equal(upListening.status, 200);
    const upListeningJson = await upListening.json();
    assert.equal(upListeningJson.ok, true);
    assert.ok(upListeningJson.audioUrl.includes('spk_prompt_listening_test_cam18'));

    // 2. Teacher saves a 4-part test with audio ONLY on track 2 and empty root listening.audioUrl
    const upsertRes = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
      body: JSON.stringify({
        type: 'UPSERT_TEST',
        payload: {
          test: {
            id: 'test-cam18-l1',
            title: 'Cambridge 18 Listening Test 1',
            visibility: 'public',
            testMode: 'single_skill',
            focusSkill: 'listening',
            listening: {
              audioUrl: '',
              tracks: [
                { id: 't1', title: 'Part 1', audioUrl: '' },
                { id: 't2', title: 'Part 2', audioUrl: `  ${upListeningJson.audioUrl}  ` },
                { id: 't3', title: 'Part 3', audioUrl: 'blob:https://dead.local/abc' }
              ],
              questions: []
            }
          }
        }
      })
    });
    assert.equal(upsertRes.status, 200);
    const upsertJson = await upsertRes.json();
    assert.ok(upsertJson.snapshot.catalogVersion > 3, 'UPSERT_TEST must bump catalogVersion');
    const savedTest = upsertJson.snapshot.tests.find(t => t.id === 'test-cam18-l1');
    assert.ok(savedTest);
    assert.equal(savedTest.listening.audioUrl, upListeningJson.audioUrl);
    assert.equal(savedTest.listening.tracks[1].audioUrl, upListeningJson.audioUrl);
    assert.equal(savedTest.listening.tracks[2].audioUrl, '');

    // 3. Cookie-less browser/Safari AVFoundation request with cache-bust query & Range header succeeds!
    const publicFetch = await fetch(`${baseUrl}${upListeningJson.audioUrl}?_r=1700000001`, {
      headers: { Range: 'bytes=0-15' }
    });
    assert.equal(publicFetch.status, 206);
    const rangeBuf = Buffer.from(await publicFetch.arrayBuffer());
    assert.equal(rangeBuf.length, 16);

    // 4. Student uploads a private Speaking recording -> still strictly protected!
    const upStudent = await fetch(`${baseUrl}/api/sync/audio`, {
      method: 'POST',
      headers: {
        'Content-Type': 'audio/webm',
        Cookie: minhCookie,
        'x-audio-id': 'spk_student_minh_private_1'
      },
      body: Buffer.from('PRIVATE-SPEAKING-AUDIO-MINH')
    });
    assert.equal(upStudent.status, 200);
    const upStudentJson = await upStudent.json();

    // No cookie -> 401
    const unauthedStudentRes = await fetch(`${baseUrl}${upStudentJson.audioUrl}`);
    assert.equal(unauthedStudentRes.status, 401);

    // Another student -> 403
    const otherStudentRes = await fetch(`${baseUrl}${upStudentJson.audioUrl}`, {
      headers: { Cookie: lanCookie }
    });
    assert.equal(otherStudentRes.status, 403);

    // Owner -> 200
    const ownerRes = await fetch(`${baseUrl}${upStudentJson.audioUrl}`, {
      headers: { Cookie: minhCookie }
    });
    assert.equal(ownerRes.status, 200);

    // Teacher -> 200
    const teacherRes = await fetch(`${baseUrl}${upStudentJson.audioUrl}`, {
      headers: { Cookie: teacherCookie }
    });
    assert.equal(teacherRes.status, 200);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
