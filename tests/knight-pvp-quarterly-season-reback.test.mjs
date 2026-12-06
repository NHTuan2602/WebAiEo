import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { getVietnamQuarterSeasonState } from '../src/constants/knightPvpData.js';
import {
  createPersistentSyncStore,
  ensureQuarterlyPvpSeasonReset,
  rebackKnightPvpLeaderboardInStore
} from '../syncPlugin.js';

test('getVietnamQuarterSeasonState computes all 4 quarters accurately in UTC+7 Vietnam time', () => {
  // 2026-01-15 10:00 VN -> Q1 (next reset 01/04/2026)
  const q1 = getVietnamQuarterSeasonState(Date.UTC(2026, 0, 15, 3, 0, 0));
  assert.equal(q1.seasonKey, '2026-Q1');
  assert.equal(q1.seasonLabel, 'Quý 1/2026');
  assert.equal(q1.seasonRangeText, 'T1 – T3');
  assert.equal(q1.nextResetDateText, '01/04/2026');

  // 2026-04-01 00:00:00 VN (= 2026-03-31 17:00:00 UTC) -> Q2 (next reset 01/07/2026)
  const q2 = getVietnamQuarterSeasonState(Date.UTC(2026, 2, 31, 17, 0, 0));
  assert.equal(q2.seasonKey, '2026-Q2');
  assert.equal(q2.nextResetDateText, '01/07/2026');

  // 2026-09-30 23:59:59 VN (= 2026-09-30 16:59:59 UTC) -> still Q3
  const q3End = getVietnamQuarterSeasonState(Date.UTC(2026, 8, 30, 16, 59, 59));
  assert.equal(q3End.seasonKey, '2026-Q3');

  // 2026-10-01 00:00:00 VN (= 2026-09-30 17:00:00 UTC) -> Q4 (next reset 01/01/2027)
  const q4Start = getVietnamQuarterSeasonState(Date.UTC(2026, 8, 30, 17, 0, 0));
  assert.equal(q4Start.seasonKey, '2026-Q4');
  assert.equal(q4Start.seasonLabel, 'Quý 4/2026');
  assert.equal(q4Start.seasonRangeText, 'T10 – T12');
  assert.equal(q4Start.nextResetDateText, '01/01/2027');
});

test('Boot reback restores student Knight PvP ranks wiped by old Monday reset (from profiles + .bak) and is idempotent', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webaieo-pvp-reback-'));
  const persistFile = path.join(tmpDir, 'lexiprep-sync-state.json');
  const backupFile = `${persistFile}.bak`;

  try {
    // Backup file captured right before Monday wipe: stu_c had exact rp 550 (peakRp 600)
    const bakSnapshot = {
      version: 9,
      knightPvpLeaderboard: [
        {
          id: 'kpvp_stu_c',
          username: 'stu_c',
          name: 'Học Viên C',
          rp: 550,
          peakRp: 600,
          wins: 9,
          losses: 2,
          winStreak: 3,
          bestWinStreak: 5,
          skinId: 'knight_nova',
          updatedAtMs: Date.now() - 86400000
        }
      ],
      users: {
        stu_c: {
          username: 'stu_c',
          name: 'Học Viên C',
          role: 'student',
          knightPvpProfile: {
            rp: 550,
            peakRp: 600,
            wins: 9,
            losses: 2,
            winStreak: 3,
            bestWinStreak: 5,
            matchesPlayed: 11
          }
        }
      }
    };
    fs.writeFileSync(backupFile, JSON.stringify(bakSnapshot), 'utf8');

    // Primary file AFTER old Monday reset: knightPvpLeaderboard was wiped to [] and rp was zeroed to 0
    const primarySnapshot = {
      version: 10,
      knightPvpLeaderboard: [],
      users: {
        stu_a: {
          username: 'stu_a',
          name: 'Học Viên A',
          role: 'student',
          knightRpgProfile: { equippedSkin: 'knight_arthur' },
          knightPvpProfile: {
            rp: 0,
            peakRp: 680,
            wins: 12,
            losses: 3,
            winStreak: 0,
            bestWinStreak: 6,
            matchesPlayed: 15
          }
        },
        stu_b: {
          username: 'stu_b',
          name: 'Học Viên B',
          role: 'student',
          knightRpgProfile: { equippedSkin: 'knight_shuka' },
          knightPvpProfile: {
            rp: 0,
            peakRp: 420,
            wins: 7,
            losses: 4,
            winStreak: 0,
            bestWinStreak: 3,
            matchesPlayed: 11
          }
        },
        stu_c: {
          username: 'stu_c',
          name: 'Học Viên C',
          role: 'student',
          knightRpgProfile: { equippedSkin: 'knight_nova' },
          knightPvpProfile: {
            rp: 0,
            peakRp: 600,
            wins: 9,
            losses: 2,
            winStreak: 0,
            bestWinStreak: 5,
            matchesPlayed: 11
          }
        },
        stu_new: {
          username: 'stu_new',
          name: 'Chưa Chơi PvP',
          role: 'student'
        }
      }
    };
    fs.writeFileSync(persistFile, JSON.stringify(primarySnapshot), 'utf8');

    // Boot 1: Rebacks all 3 players onto BXH immediately and persists to disk
    const boot1 = createPersistentSyncStore(persistFile);
    const lb = boot1.store.knightPvpLeaderboard;
    assert.equal(lb.length, 3);
    assert.equal(lb[0].username, 'stu_a');
    assert.equal(lb[0].rp, 680);
    assert.equal(lb[1].username, 'stu_c');
    assert.equal(lb[1].rp, 550); // Restored exact pre-Monday RP from .bak instead of inflating to 600!
    assert.equal(lb[1].winStreak, 3);
    assert.equal(lb[2].username, 'stu_b');
    assert.equal(lb[2].rp, 420);
    assert.equal(boot1.store.users.stu_a.knightPvpProfile.rp, 680);
    assert.equal(boot1.store.users.stu_c.knightPvpProfile.rp, 550);
    assert.equal(boot1.store.seededTags.knightPvpQuarterlyRebackV1, true);
    assert.match(boot1.store.knightPvpSeasonKey, /^\d{4}-Q[1-4]$/);

    // Idempotency: second call does NOT overwrite future changes
    boot1.store.users.stu_a.knightPvpProfile.rp = 640;
    const reRun = rebackKnightPvpLeaderboardInStore(boot1.store, { backupFile });
    assert.equal(reRun, false);
    assert.equal(boot1.store.users.stu_a.knightPvpProfile.rp, 640);

    // Quarterly reset: crossing into a new quarter archives old leaderboard & resets RP to 0
    boot1.store.knightPvpSeasonKey = '2026-Q3';
    const rolled = ensureQuarterlyPvpSeasonReset(boot1.store, Date.UTC(2026, 8, 30, 17, 5, 0)); // 2026-10-01 00:05 VN -> 2026-Q4
    assert.equal(rolled, true);
    assert.equal(boot1.store.knightPvpSeasonKey, '2026-Q4');
    assert.equal(boot1.store.knightPvpLeaderboard.length, 0);
    assert.equal(boot1.store.archivedKnightPvpSeasons.length, 1);
    assert.equal(boot1.store.archivedKnightPvpSeasons[0].seasonKey, '2026-Q3');
    assert.equal(boot1.store.archivedKnightPvpSeasons[0].leaderboard.length, 3);
    assert.equal(boot1.store.users.stu_a.knightPvpProfile.rp, 0);
    assert.equal(boot1.store.users.stu_a.knightPvpProfile.peakRp, 680);
    assert.equal(boot1.store.users.stu_a.knightPvpProfile.wins, 12);

    // Same quarter call does NOT reset again
    assert.equal(ensureQuarterlyPvpSeasonReset(boot1.store, Date.UTC(2026, 9, 15, 10, 0, 0)), false);

    if (boot1.store._gcTimer) clearInterval(boot1.store._gcTimer);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
