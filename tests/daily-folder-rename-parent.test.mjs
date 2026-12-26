import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createProductionServer } from '../server.js';

function makeHash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

async function startTempServer(t) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-folder-rename-'));
  const stateFile = path.join(tmpDir, 'lexiprep-sync-state.json');

  const initialState = {
    version: 1,
    catalogVersion: 1,
    liveVersion: 1,
    gameVersion: 1,
    seeded: true,
    users: {
      teacher_demo: {
        username: 'teacher_demo',
        name: 'Teacher Demo',
        role: 'teacher',
        passwordHash: makeHash('TeacherPass123'),
        tokenVersion: 1
      }
    },
    dailyCustomFolders: [
      { id: 'df_sh7', tabKey: 'listening', parentId: 'listening_shw', name: 'SH7 Old', createdAt: 1000 },
      { id: 'df_sh7_child', tabKey: 'listening', parentId: 'df_sh7', name: 'Part A', createdAt: 1001 },
      { id: 'df_displaced', tabKey: 'listening', parentId: '', name: 'SH7 Displaced', createdAt: 1002 }
    ],
    tests: [
      {
        id: 't_in_displaced',
        title: 'Listening inside displaced SH7',
        testMode: 'single_skill',
        focusSkill: 'listening',
        examCategory: 'daily_zone',
        dailySubCategory: 'listening_map',
        dailyCustomFolderId: 'df_displaced',
        examConfig: { dailySubCategory: 'listening_map', dailyCustomFolderId: 'df_displaced' }
      }
    ],
    classes: {},
    attempts: [],
    rooms: {}
  };

  fs.writeFileSync(stateFile, JSON.stringify(initialState, null, 2));

  const prevDisableBoot = process.env.DISABLE_BOOT_TELEGRAM;
  process.env.DISABLE_BOOT_TELEGRAM = '1';
  const server = createProductionServer({ port: 0, host: '127.0.0.1', persistFile: stateFile, notifier: null });
  await new Promise(resolve => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  t.after(async () => {
    process.env.DISABLE_BOOT_TELEGRAM = prevDisableBoot;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  return { baseUrl };
}

function getCookieHeader(res) {
  return (res.headers.getSetCookie?.() || []).map(c => c.split(';')[0]).join('; ');
}

test('UPSERT_DAILY_FOLDER preserves parentId on rename, moves cleanly with moveParent, and blocks cycles', async (t) => {
  const { baseUrl } = await startTempServer(t);

  const loginRes = await fetch(`${baseUrl}/api/sync/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'teacher_demo', password: 'TeacherPass123' })
  });
  assert.equal(loginRes.status, 200);
  const cookie = getCookieHeader(loginRes);

  const dispatch = async (payload) => {
    const res = await fetch(`${baseUrl}/api/sync/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ type: 'UPSERT_DAILY_FOLDER', payload })
    });
    assert.equal(res.status, 200);
    return res.json();
  };

  // 1. Rename with parentId omitted -> keeps parentId 'listening_shw'
  const r1 = await dispatch({ id: 'df_sh7', tabKey: 'listening', name: 'SH7 Renamed' });
  const f1 = r1.snapshot.dailyCustomFolders.find(f => f.id === 'df_sh7');
  assert.equal(f1?.name, 'SH7 Renamed');
  assert.equal(f1?.parentId, 'listening_shw');

  // 2. Rename with stale empty parentId (NO moveParent flag) -> still keeps 'listening_shw'
  const r2 = await dispatch({ id: 'df_sh7', tabKey: 'listening', parentId: '', name: 'SH7 Still Nested' });
  const f2 = r2.snapshot.dailyCustomFolders.find(f => f.id === 'df_sh7');
  assert.equal(f2?.name, 'SH7 Still Nested');
  assert.equal(f2?.parentId, 'listening_shw');

  // 3. Explicit move into own descendant -> rejected by cycle guard
  const r3 = await dispatch({
    id: 'df_sh7',
    tabKey: 'listening',
    name: 'SH7 Still Nested',
    parentId: 'df_sh7_child',
    moveParent: true
  });
  const f3 = r3.snapshot.dailyCustomFolders.find(f => f.id === 'df_sh7');
  assert.equal(f3?.parentId, 'listening_shw');

  // 4. Explicit move of displaced root folder into 'listening_shw' -> updates parentId AND aligns test dailySubCategory
  const r4 = await dispatch({
    id: 'df_displaced',
    tabKey: 'listening',
    name: 'SH7 Displaced',
    parentId: 'listening_shw',
    moveParent: true
  });
  const f4 = r4.snapshot.dailyCustomFolders.find(f => f.id === 'df_displaced');
  assert.equal(f4?.parentId, 'listening_shw');
  const movedTest = r4.snapshot.tests.find(x => x.id === 't_in_displaced');
  assert.equal(movedTest?.dailySubCategory, 'listening_shw');
  assert.equal(movedTest?.examConfig?.dailySubCategory, 'listening_shw');

  // 5. Explicit move back to root with moveParent: true -> allowed!
  const r5 = await dispatch({
    id: 'df_displaced',
    tabKey: 'listening',
    name: 'SH7 Displaced',
    parentId: '',
    moveParent: true
  });
  const f5 = r5.snapshot.dailyCustomFolders.find(f => f.id === 'df_displaced');
  assert.equal(f5?.parentId, '');
});
