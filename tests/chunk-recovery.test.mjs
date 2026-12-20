import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  clearChunkReloadBudget,
  consumeChunkReloadBudget,
  isChunkLoadError,
  loadChunkWithRetry,
  readChunkReloadBudget
} from '../src/utils/lazyWithRetry.js';
import { buildCacheBustedReloadUrl } from '../src/utils/appVersionGuard.js';
import { createProductionServer } from '../server.js';

function createMemStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

test('isChunkLoadError identifies Safari WebKit, Chrome, Firefox, and Vite CSS preload failures', () => {
  assert.equal(isChunkLoadError(new TypeError('Importing a module script failed.')), true);
  assert.equal(isChunkLoadError(new TypeError('Load failed')), true);
  assert.equal(isChunkLoadError(new Error('Failed to fetch dynamically imported module: /assets/GameArena.js')), true);
  assert.equal(isChunkLoadError(new Error('error loading dynamically imported module')), true);
  assert.equal(isChunkLoadError(new Error('Unable to preload CSS for /assets/index.css')), true);
  assert.equal(isChunkLoadError(new Error('Failed to load module script: Expected a JavaScript module script')), true);

  assert.equal(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'foo')")), false);
  assert.equal(isChunkLoadError(new ReferenceError('x is not defined')), false);
});

test('buildCacheBustedReloadUrl replaces stale reload tokens while preserving route, query, and hash', () => {
  const u1 = buildCacheBustedReloadUrl('https://example.com/arena?room=123&_v=old&_chunk_retry=1#top', 'newtok', '_chunk_retry');
  assert.equal(u1, 'https://example.com/arena?room=123&_chunk_retry=newtok#top');

  const u2 = buildCacheBustedReloadUrl('/?room=999&_recover=123', 'b42', '_v');
  assert.equal(u2, '/?room=999&_v=b42');
});

test('loadChunkWithRetry recovers in-place from transient Safari module import blip without reloading page', async () => {
  const storage = createMemStorage();
  let calls = 0;
  let reloadCalls = 0;
  const FakeComp = () => null;

  const mod = await loadChunkWithRetry(
    async () => {
      calls += 1;
      if (calls < 2) {
        throw new TypeError('Importing a module script failed.');
      }
      return { default: FakeComp };
    },
    {
      chunkName: 'game-arena',
      storage,
      sleep: async () => {},
      retryDelaysMs: [1, 1],
      clientBuildId: 'build-1',
      isDev: false,
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ ok: true, buildId: 'build-1' })
      }),
      canHardReload: true,
      onHardReload: () => {
        reloadCalls += 1;
      }
    }
  );

  assert.equal(calls, 2);
  assert.equal(reloadCalls, 0);
  assert.equal(mod.default, FakeComp);
  assert.equal(readChunkReloadBudget('game-arena', { storage }).count, 0);
});

test('loadChunkWithRetry immediately triggers cache-busted reload when server reports newer buildId', async () => {
  const storage = createMemStorage();
  let calls = 0;
  let reloadedArgs = null;

  const pending = loadChunkWithRetry(
    async () => {
      calls += 1;
      throw new TypeError('Importing a module script failed.');
    },
    {
      chunkName: 'game-arena',
      storage,
      sleep: async () => {},
      retryDelaysMs: [1, 1],
      clientBuildId: 'build-old',
      isDev: false,
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ ok: true, buildId: 'build-new' })
      }),
      canHardReload: true,
      onHardReload: (chunkName, buildId) => {
        reloadedArgs = { chunkName, buildId };
      },
      now: () => 1_000_000
    }
  );

  // Give microtasks time to complete version check + trigger reload
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(calls, 1, 'Should skip pointless in-place retries once newer build is confirmed');
  assert.deepEqual(reloadedArgs, { chunkName: 'game-arena', buildId: 'build-new' });
  assert.equal(readChunkReloadBudget('game-arena', { storage, nowMs: 1_000_000 }).count, 1);
  assert.ok(pending instanceof Promise);
});

test('loadChunkWithRetry enforces 90s TTL budget and renders inline recovery component instead of crashing App', async () => {
  const storage = createMemStorage();
  const t0 = 5_000_000;

  // Exhaust 2 reloads inside the 90s window
  assert.equal(consumeChunkReloadBudget('game-arena', { storage, nowMs: t0 }).allowed, true);
  assert.equal(consumeChunkReloadBudget('game-arena', { storage, nowMs: t0 + 5_000 }).allowed, true);
  assert.equal(consumeChunkReloadBudget('game-arena', { storage, nowMs: t0 + 10_000 }).allowed, false);

  let reloadCalled = false;
  const fallbackMod = await loadChunkWithRetry(
    async () => {
      throw new TypeError('Importing a module script failed.');
    },
    {
      chunkName: 'game-arena',
      storage,
      sleep: async () => {},
      retryDelaysMs: [1],
      clientBuildId: 'build-1',
      isDev: false,
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ ok: true, buildId: 'build-1' })
      }),
      canHardReload: true,
      onHardReload: () => {
        reloadCalled = true;
      },
      now: () => t0 + 15_000
    }
  );

  assert.equal(reloadCalled, false, 'Must not infinite-reload once 90s budget is exhausted');
  assert.equal(typeof fallbackMod?.default, 'function', 'Must resolve to inline recovery component instead of throwing');

  // After 90s TTL expires, budget resets automatically (never permanently stuck like v1!)
  assert.equal(readChunkReloadBudget('game-arena', { storage, nowMs: t0 + 95_000 }).count, 0);
  assert.equal(consumeChunkReloadBudget('game-arena', { storage, nowMs: t0 + 95_000 }).allowed, true);
  clearChunkReloadBudget('game-arena', { storage });
  assert.equal(readChunkReloadBudget('game-arena', { storage, nowMs: t0 + 95_000 }).count, 0);
});

test('loadChunkWithRetry still rethrows genuine non-chunk runtime errors', async () => {
  const storage = createMemStorage();
  await assert.rejects(
    () =>
      loadChunkWithRetry(
        async () => {
          throw new ReferenceError('brokenModuleVariable is not defined');
        },
        { chunkName: 'game-arena', storage, sleep: async () => {} }
      ),
    /brokenModuleVariable is not defined/
  );
});

test('server.js sets no-store on missing chunk 404s, Pragma on index.html, and skips Telegram false alarms for chunk fetch blips', async t => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-chunk-fix-'));
  const stateFile = path.join(tmpDir, 'state.json');
  const telegramEvents = [];

  process.env.DISABLE_BOOT_TELEGRAM = '1';
  const server = createProductionServer({
    port: 0,
    host: '127.0.0.1',
    persistFile: stateFile,
    notifier: {
      notifyCriticalError: async payload => {
        telegramEvents.push(payload);
        return { ok: true };
      },
      notifyServerBoot: async () => ({ ok: true })
    }
  });
  await new Promise(resolve => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  t.after(async () => {
    delete process.env.DISABLE_BOOT_TELEGRAM;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  // 1. Missing hashed asset 404 must send Cache-Control: no-store
  const missingChunk = await fetch(`${baseUrl}/assets/GameArena-NONEXISTENT.js`);
  assert.equal(missingChunk.status, 404);
  assert.ok(String(missingChunk.headers.get('cache-control') || '').includes('no-store'));

  // 2. HTML shell sends no-store + Pragma: no-cache + Expires: 0
  const home = await fetch(`${baseUrl}/`);
  if (home.status === 200) {
    assert.ok(String(home.headers.get('cache-control') || '').includes('no-store'));
    assert.equal(home.headers.get('pragma'), 'no-cache');
    assert.equal(home.headers.get('expires'), '0');
  }

  // 3. Transient Safari module import failure does NOT wake up Telegram
  const chunkCrash = await fetch(`${baseUrl}/api/client-crash`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      summary: 'TypeError: Importing a module script failed.',
      view: 'GAME_ARENA',
      bundle: 'index-S_tJdsKo.js'
    })
  });
  assert.equal(chunkCrash.status, 204);
  assert.equal(telegramEvents.length, 0);

  // 4. Real React render crash STILL alerts Telegram immediately
  const realCrash = await fetch(`${baseUrl}/api/client-crash`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      summary: "TypeError: Cannot read properties of undefined (reading 'word')",
      view: 'GAME_ARENA',
      bundle: 'index-S_tJdsKo.js'
    })
  });
  assert.equal(realCrash.status, 204);
  assert.equal(telegramEvents.length, 1);
  assert.match(telegramEvents[0].message, /Cannot read properties of undefined/);
});
