/**
 * One-time CLI script to migrate existing Railway Volume media/audio files
 * and inline Base64 assets inside sync-state JSON to Cloudflare R2.
 *
 * Usage:
 *   R2_ACCOUNT_ENDPOINT=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... \
 *   R2_BUCKET_NAME=... R2_PUBLIC_URL=... node scripts/migrate-media-to-r2.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPersistentSyncStore, migrateStoreMediaToR2 } from '../syncPlugin.js';
import { isR2Configured, getR2ConfigSummary } from '../r2Storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePersistPath() {
  if (process.env.SYNC_STATE_FILE) return process.env.SYNC_STATE_FILE;
  if (process.env.RAILWAY_VOLUME_MOUNT_PATH) {
    return path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'lexiprep-sync-state.json');
  }
  return path.join(__dirname, '..', '.data', 'dev-sync-state.json');
}

async function main() {
  if (!isR2Configured()) {
    console.error('[R2 Migrate] Missing R2 environment variables:', getR2ConfigSummary());
    process.exit(1);
  }
  const persistFile = resolvePersistPath();
  console.log(`[R2 Migrate] Loading store from ${persistFile} ...`);
  const { store, flushPersist } = createPersistentSyncStore(persistFile);
  const report = await migrateStoreMediaToR2(store);
  if (report.rewrittenRefs > 0 || report.externalizedInlineCount > 0) {
    store.version = (store.version || 0) + 1;
    flushPersist();
  }
  console.log('[R2 Migrate] Completed:', JSON.stringify(report, null, 2));
}

main().catch(err => {
  console.error('[R2 Migrate] Fatal error:', err?.stack || err);
  process.exit(1);
});
