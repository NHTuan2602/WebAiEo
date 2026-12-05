/**
 * CLI script to download, decrypt (AES-256-GCM), decompress, validate, and optionally restore
 * an encrypted sync-state backup from Cloudflare R2.
 *
 * Dry-run by default (verifies decryption & JSON integrity without touching local files).
 * Pass --apply to atomically overwrite the target state file (with a .pre-restore.*.bak copy).
 *
 * Usage:
 *   BACKUP_SECRET=... R2_ACCOUNT_ENDPOINT=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... \
 *   R2_BUCKET_NAME=... R2_PUBLIC_URL=... \
 *   node scripts/restore-backup-from-r2.mjs --latest [--out /data/lexiprep-sync-state.json] [--apply]
 *
 *   node scripts/restore-backup-from-r2.mjs --key backups/state-2026-12-05-030000.json.gz.enc --apply
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listR2Backups, downloadAndDecryptR2Backup } from '../backupService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveDefaultPersistPath() {
  if (process.env.SYNC_STATE_FILE) return process.env.SYNC_STATE_FILE;
  if (process.env.RAILWAY_VOLUME_MOUNT_PATH) {
    return path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'lexiprep-sync-state.json');
  }
  return path.join(__dirname, '..', '.data', 'dev-sync-state.json');
}

function parseCliArgs(argv) {
  const args = {
    key: '',
    latest: false,
    apply: false,
    out: ''
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--apply') {
      args.apply = true;
    } else if (token === '--latest') {
      args.latest = true;
    } else if (token === '--key' && argv[i + 1]) {
      args.key = argv[++i];
    } else if (token === '--out' && argv[i + 1]) {
      args.out = argv[++i];
    } else if (!token.startsWith('-') && !args.key) {
      args.key = token;
    }
  }
  return args;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const secret = String(process.env.BACKUP_SECRET || '').trim();
  if (!secret) {
    console.error('[Restore] Missing BACKUP_SECRET environment variable.');
    process.exit(1);
  }

  let targetKey = args.key;
  if (!targetKey || args.latest) {
    const listed = await listR2Backups();
    if (!listed.ok || listed.backups.length === 0) {
      console.error('[Restore] No encrypted backups found on Cloudflare R2.', listed.reason || '');
      process.exit(1);
    }
    if (args.latest) {
      targetKey = listed.backups[0].key;
      console.log(`[Restore] Selected latest backup: ${targetKey}`);
    } else {
      console.log('[Restore] Available backups on R2:');
      listed.backups.forEach((b, idx) => {
        console.log(`  ${idx + 1}. ${b.key}  (${(b.sizeBytes / 1024).toFixed(1)} KB, ${b.lastModified || 'unknown'})`);
      });
      console.log('\nRe-run with --key <backup-key> or --latest (and add --apply to write to disk).');
      return;
    }
  }

  console.log(`[Restore] Downloading & decrypting ${targetKey} ...`);
  const restored = await downloadAndDecryptR2Backup(targetKey, secret);
  const data = restored.parsed;
  const userCount = data.users && typeof data.users === 'object' ? Object.keys(data.users).length : 0;
  const testCount = Array.isArray(data.tests) ? data.tests.length : 0;
  const attemptCount = Array.isArray(data.attempts) ? data.attempts.length : 0;

  console.log('[Restore] Decryption & JSON integrity check PASSED:');
  console.log(`  - Key: ${restored.key}`);
  console.log(`  - Encrypted size: ${(restored.encryptedSizeBytes / 1024).toFixed(1)} KB`);
  console.log(`  - Restored JSON size: ${(restored.rawSizeBytes / 1024).toFixed(1)} KB`);
  console.log(`  - Store version: ${data.version ?? 'n/a'}`);
  console.log(`  - Users: ${userCount}, Tests: ${testCount}, Attempts: ${attemptCount}`);

  const outPath = path.resolve(args.out || resolveDefaultPersistPath());
  if (!args.apply) {
    console.log(`\n[Restore] DRY-RUN complete. Target file NOT modified: ${outPath}`);
    console.log('[Restore] Pass --apply to overwrite the target file atomically.');
    return;
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  if (fs.existsSync(outPath)) {
    const preBackupPath = `${outPath}.pre-restore.${Date.now()}.bak`;
    fs.copyFileSync(outPath, preBackupPath);
    console.log(`[Restore] Saved safety copy of previous state at: ${preBackupPath}`);
  }
  const tmpPath = `${outPath}.restore.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, restored.jsonText, 'utf8');
  fs.renameSync(tmpPath, outPath);
  console.log(`[Restore] SUCCESS: Restored state atomically to ${outPath}`);
}

main().catch(err => {
  console.error('[Restore] Failed:', err?.message || err);
  process.exit(1);
});
