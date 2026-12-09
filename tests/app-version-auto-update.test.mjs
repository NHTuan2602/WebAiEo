import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  hasAlreadyReloadedForBuild,
  isBuildUpdateAvailable,
  isProtectedWorkState,
  RELOADED_BUILD_SESSION_KEY
} from '../src/utils/appVersionGuard.js';
import { createProductionServer } from '../server.js';
import { createTelegramNotifier } from '../telegramNotifier.js';

test('appVersionGuard detects build mismatch in production, skips dev, and prevents reload loops', () => {
  assert.equal(isBuildUpdateAvailable('abc-2', 'abc-1', { isDev: false }), true);
  assert.equal(isBuildUpdateAvailable('abc-1', 'abc-1', { isDev: false }), false);
  assert.equal(isBuildUpdateAvailable('abc-2', 'abc-1', { isDev: true }), false);
  assert.equal(isBuildUpdateAvailable('', 'abc-1', { isDev: false }), false);
  assert.equal(isBuildUpdateAvailable('abc-2', '', { isDev: false }), false);

  const mem = new Map();
  const fakeStorage = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v))
  };
  assert.equal(hasAlreadyReloadedForBuild('abc-2', fakeStorage), false);
  fakeStorage.setItem(RELOADED_BUILD_SESSION_KEY, 'abc-2');
  assert.equal(hasAlreadyReloadedForBuild('abc-2', fakeStorage), true);
  assert.equal(hasAlreadyReloadedForBuild('abc-3', fakeStorage), false);
});

test('isProtectedWorkState protects active exams, speaking room, builder, grading modal, and live game matches', () => {
  assert.equal(isProtectedWorkState({ view: 'EXAM_MODE' }), true);
  assert.equal(isProtectedWorkState({ view: 'SPEAKING_EXAM_ROOM' }), true);
  assert.equal(isProtectedWorkState({ view: 'EXAM_BUILDER' }), true);
  assert.equal(isProtectedWorkState({ view: 'TEACHER_DASHBOARD', hasOpenGradingModal: true }), true);
  assert.equal(isProtectedWorkState({ view: 'GAME_ARENA', gameSubState: 'PLAYING' }), true);

  assert.equal(isProtectedWorkState({ view: 'HOME' }), false);
  assert.equal(isProtectedWorkState({ view: 'AUTH' }), false);
  assert.equal(isProtectedWorkState({ view: 'RESULT_VIEW' }), false);
  assert.equal(isProtectedWorkState({ view: 'TEACHER_DASHBOARD', hasOpenGradingModal: false }), false);
  assert.equal(isProtectedWorkState({ view: 'GAME_ARENA', gameSubState: 'MENU' }), false);
});

test('Server exposes /api/version, /health buildId, and /api/sync/state buildId with no-store headers', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-ver-'));
  const stateFile = path.join(tmpDir, 'state.json');
  process.env.DISABLE_BOOT_TELEGRAM = '1';
  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile: stateFile,
    notifier: createTelegramNotifier({
      getConfig: () => ({ botToken: '', chatId: '', threadId: '' })
    })
  });
  await new Promise(resolve => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const verRes = await fetch(`${baseUrl}/api/version`);
    assert.equal(verRes.status, 200);
    assert.ok(String(verRes.headers.get('cache-control') || '').includes('no-store'));
    const verJson = await verRes.json();
    assert.equal(verJson.ok, true);
    assert.equal(typeof verJson.buildId, 'string');
    assert.ok(verJson.buildId.length >= 4);

    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.buildId, verJson.buildId);

    const stateRes = await fetch(`${baseUrl}/api/sync/state`);
    assert.equal(stateRes.status, 200);
    const stateJson = await stateRes.json();
    assert.equal(stateJson.buildId, verJson.buildId);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
