/**
 * Encrypted Cloudflare R2 daily backup service for /data/lexiprep-sync-state.json.
 *
 * Security model:
 * - Compresses raw JSON state with zlib.gzipSync
 * - Encrypts with AES-256-GCM using scrypt-derived 32-byte key from process.env.BACKUP_SECRET
 *   Envelope format: [MAGIC "LPBK1" (5B) | SALT (16B) | IV (12B) | AUTH_TAG (16B) | CIPHERTEXT (...)]
 * - NEVER uploads unencrypted state if BACKUP_SECRET or R2 env vars are missing.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {
  isR2Configured,
  uploadBufferToR2,
  listR2Objects,
  downloadBufferFromR2,
  deleteR2Objects
} from './r2Storage.js';

export const BACKUP_PREFIX = 'backups/';
export const BACKUP_MAGIC = Buffer.from('LPBK1', 'ascii');
export const DEFAULT_RETENTION_COUNT = 14;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const HEADER_BYTES = BACKUP_MAGIC.length + SALT_BYTES + IV_BYTES + AUTH_TAG_BYTES; // 49 bytes
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

let lastBackupResult = null;
let backupInProgress = null;

function readBackupSecret(overrideSecret) {
  const raw = overrideSecret !== undefined ? overrideSecret : process.env.BACKUP_SECRET;
  return String(raw || '').trim();
}

export function isBackupSecretConfigured(overrideSecret) {
  return readBackupSecret(overrideSecret).length > 0;
}

export function getBackupConfigStatus() {
  const r2Configured = isR2Configured();
  const secretConfigured = isBackupSecretConfigured();
  return {
    configured: r2Configured && secretConfigured,
    r2Configured,
    secretConfigured,
    retentionCount: DEFAULT_RETENTION_COUNT,
    scheduleLabel: '03:00 hàng ngày (giờ VN UTC+7)',
    lastBackupResult
  };
}

/**
 * Format timestamp as YYYY-MM-DD-HHmmss in Vietnam time (UTC+7).
 */
export function formatVietnamBackupStamp(ms = Date.now()) {
  const d = new Date(ms + VN_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  const mm = pad(d.getUTCMonth() + 1);
  const dd = pad(d.getUTCDate());
  const hh = pad(d.getUTCHours());
  const mi = pad(d.getUTCMinutes());
  const ss = pad(d.getUTCSeconds());
  return `${yyyy}-${mm}-${dd}-${hh}${mi}${ss}`;
}

/**
 * Format timestamp as readable Vietnam datetime string.
 */
export function formatVietnamReadableTime(ms = Date.now()) {
  const d = new Date(ms + VN_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} (UTC+7)`;
}

/**
 * Compute milliseconds until next occurrence of targetHour:targetMinute in Vietnam time (UTC+7).
 */
export function computeMsUntilNextVietnamTime(targetHour = 3, targetMinute = 0, nowMs = Date.now()) {
  const vnNow = new Date(nowMs + VN_OFFSET_MS);
  const targetUtcMs =
    Date.UTC(
      vnNow.getUTCFullYear(),
      vnNow.getUTCMonth(),
      vnNow.getUTCDate(),
      targetHour,
      targetMinute,
      0,
      0
    ) - VN_OFFSET_MS;
  const nextRunMs = targetUtcMs > nowMs + 1000 ? targetUtcMs : targetUtcMs + 24 * 60 * 60 * 1000;
  return {
    delayMs: Math.max(1000, nextRunMs - nowMs),
    nextRunAt: new Date(nextRunMs).toISOString(),
    nextRunVn: formatVietnamReadableTime(nextRunMs)
  };
}

/**
 * Compress (gzip) and encrypt (AES-256-GCM) a JSON payload buffer/string.
 */
export function encryptBackupPayload(rawJsonInput, secret) {
  const cleanSecret = readBackupSecret(secret);
  if (!cleanSecret) {
    throw new Error('BACKUP_SECRET is required to encrypt backup payloads.');
  }
  const rawBuf = Buffer.isBuffer(rawJsonInput) ? rawJsonInput : Buffer.from(String(rawJsonInput), 'utf8');
  const compressed = zlib.gzipSync(rawBuf, { level: 6 });

  const salt = crypto.randomBytes(SALT_BYTES);
  const iv = crypto.randomBytes(IV_BYTES);
  const key = crypto.scryptSync(cleanSecret, salt, 32);

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return Buffer.concat([BACKUP_MAGIC, salt, iv, authTag, ciphertext]);
}

/**
 * Decrypt (AES-256-GCM) and decompress (gunzip) an encrypted backup buffer back to UTF-8 JSON string.
 */
export function decryptBackupPayload(encryptedBuf, secret) {
  const cleanSecret = readBackupSecret(secret);
  if (!cleanSecret) {
    throw new Error('BACKUP_SECRET is required to decrypt backup payloads.');
  }
  const buf = Buffer.isBuffer(encryptedBuf) ? encryptedBuf : Buffer.from(encryptedBuf);
  if (buf.length < HEADER_BYTES) {
    throw new Error('Invalid encrypted backup: file too short.');
  }
  const magic = buf.subarray(0, BACKUP_MAGIC.length);
  if (!magic.equals(BACKUP_MAGIC)) {
    throw new Error('Invalid encrypted backup: unrecognized header magic.');
  }

  let offset = BACKUP_MAGIC.length;
  const salt = buf.subarray(offset, offset + SALT_BYTES);
  offset += SALT_BYTES;
  const iv = buf.subarray(offset, offset + IV_BYTES);
  offset += IV_BYTES;
  const authTag = buf.subarray(offset, offset + AUTH_TAG_BYTES);
  offset += AUTH_TAG_BYTES;
  const ciphertext = buf.subarray(offset);

  const key = crypto.scryptSync(cleanSecret, salt, 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  let compressed;
  try {
    compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    throw new Error('Decryption failed: invalid BACKUP_SECRET or corrupted backup file.');
  }

  try {
    return zlib.gunzipSync(compressed).toString('utf8');
  } catch (err) {
    throw new Error(`Decompression failed after decryption: ${err?.message || err}`);
  }
}

/**
 * List encrypted backups currently stored on Cloudflare R2 under backups/.
 */
export async function listR2Backups() {
  if (!isR2Configured()) {
    return { ok: false, skipped: true, reason: 'R2 not configured', backups: [] };
  }
  const res = await listR2Objects(BACKUP_PREFIX);
  if (!res.ok) {
    return { ok: false, skipped: Boolean(res.skipped), reason: res.reason || 'Failed to list R2 backups', backups: [] };
  }
  const backups = (res.objects || [])
    .filter(item => item.key.startsWith(BACKUP_PREFIX) && item.key.endsWith('.json.gz.enc'))
    .map(item => ({
      key: item.key,
      fileName: item.key.slice(BACKUP_PREFIX.length),
      sizeBytes: item.sizeBytes,
      lastModified: item.lastModified
    }))
    .sort((a, b) => {
      const ta = a.lastModified ? Date.parse(a.lastModified) : 0;
      const tb = b.lastModified ? Date.parse(b.lastModified) : 0;
      if (tb !== ta) return tb - ta;
      return b.key.localeCompare(a.key);
    });
  return { ok: true, backups };
}

/**
 * Download and decrypt a specific backup object from Cloudflare R2.
 */
export async function downloadAndDecryptR2Backup(key, secret) {
  const cleanSecret = readBackupSecret(secret);
  if (!cleanSecret) {
    throw new Error('Missing BACKUP_SECRET.');
  }
  if (!isR2Configured()) {
    throw new Error('Cloudflare R2 is not configured.');
  }
  const cleanKey = String(key || '').replace(/^\/+/, '');
  if (!cleanKey) {
    throw new Error('Backup key is required.');
  }
  const downloaded = await downloadBufferFromR2(cleanKey);
  if (!downloaded.ok || !downloaded.buffer) {
    throw new Error(downloaded.reason || `Failed to download ${cleanKey}`);
  }
  const jsonText = decryptBackupPayload(downloaded.buffer, cleanSecret);
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Decrypted backup JSON root is not an object.');
  }
  return {
    key: cleanKey,
    encryptedSizeBytes: downloaded.sizeBytes,
    rawSizeBytes: Buffer.byteLength(jsonText, 'utf8'),
    jsonText,
    parsed
  };
}

/**
 * Run a single encrypted backup of persistFile -> Cloudflare R2 and prune older backups beyond retentionCount.
 * Strictly blocks any upload if BACKUP_SECRET or R2 credentials are missing.
 */
export async function runEncryptedBackupToR2({
  persistFile,
  flushPersist = null,
  secret,
  retentionCount = DEFAULT_RETENTION_COUNT,
  reason = 'scheduled'
} = {}) {
  const cleanSecret = readBackupSecret(secret);
  if (!cleanSecret) {
    const msg = '[Backup] Skipped: BACKUP_SECRET is missing — refusing to upload unencrypted data to R2.';
    console.warn(msg);
    const result = {
      ok: false,
      skipped: true,
      error: 'Chưa cấu hình biến môi trường BACKUP_SECRET (chặn tải bản chưa mã hóa lên R2).',
      createdAt: new Date().toISOString()
    };
    lastBackupResult = result;
    return result;
  }

  if (!isR2Configured()) {
    const msg = '[Backup] Skipped: Cloudflare R2 environment variables are not configured.';
    console.warn(msg);
    const result = {
      ok: false,
      skipped: true,
      error: 'Chưa cấu hình Cloudflare R2 trên máy chủ.',
      createdAt: new Date().toISOString()
    };
    lastBackupResult = result;
    return result;
  }

  if (!persistFile) {
    const result = {
      ok: false,
      skipped: true,
      error: 'Không tìm thấy đường dẫn file dữ liệu persistent (SYNC_STATE_FILE).',
      createdAt: new Date().toISOString()
    };
    lastBackupResult = result;
    return result;
  }

  if (backupInProgress) {
    return backupInProgress;
  }

  backupInProgress = (async () => {
    const startedAt = Date.now();
    try {
      if (typeof flushPersist === 'function') {
        flushPersist();
      }
      if (!fs.existsSync(persistFile)) {
        throw new Error(`State file not found: ${persistFile}`);
      }
      const rawBuf = fs.readFileSync(persistFile);
      if (rawBuf.length < 2) {
        throw new Error(`State file is empty: ${persistFile}`);
      }
      // Validate JSON integrity before backing up
      JSON.parse(rawBuf.toString('utf8'));

      const encryptedBuf = encryptBackupPayload(rawBuf, cleanSecret);
      const stamp = formatVietnamBackupStamp(Date.now());
      const fileName = `state-${stamp}.json.gz.enc`;
      const key = `${BACKUP_PREFIX}${fileName}`;

      const uploadRes = await uploadBufferToR2({
        key,
        buffer: encryptedBuf,
        contentType: 'application/octet-stream',
        cacheControl: 'no-store'
      });

      if (!uploadRes?.ok) {
        throw new Error(uploadRes?.reason || 'Upload to R2 failed');
      }

      // Enforce retention (keep N most recent backups)
      let deletedOldCount = 0;
      const keepN = Math.max(1, Number(retentionCount) || DEFAULT_RETENTION_COUNT);
      try {
        const listed = await listR2Backups();
        if (listed.ok && listed.backups.length > keepN) {
          const toDelete = listed.backups.slice(keepN).map(b => b.key);
          const delRes = await deleteR2Objects(toDelete);
          deletedOldCount = delRes.deletedCount || 0;
        }
      } catch (pruneErr) {
        console.warn('[Backup] Retention cleanup warning:', pruneErr?.message || pruneErr);
      }

      const finishedAt = Date.now();
      const result = {
        ok: true,
        reason,
        key,
        fileName,
        sizeBytes: encryptedBuf.length,
        rawSizeBytes: rawBuf.length,
        durationMs: finishedAt - startedAt,
        createdAt: new Date(finishedAt).toISOString(),
        createdAtVn: formatVietnamReadableTime(finishedAt),
        deletedOldCount,
        retentionCount: keepN
      };
      lastBackupResult = result;
      console.log(
        `[Backup] Encrypted R2 backup succeeded: ${key} (${(encryptedBuf.length / 1024).toFixed(1)} KB enc from ${(rawBuf.length / 1024).toFixed(1)} KB JSON, pruned ${deletedOldCount})`
      );
      return result;
    } catch (err) {
      const result = {
        ok: false,
        reason,
        error: err?.message || String(err),
        createdAt: new Date().toISOString(),
        createdAtVn: formatVietnamReadableTime(Date.now())
      };
      lastBackupResult = result;
      console.error('[Backup] Encrypted R2 backup failed:', result.error);
      throw err;
    } finally {
      backupInProgress = null;
    }
  })();

  return backupInProgress;
}

/**
 * Schedule automatic encrypted backup daily at 03:00 Vietnam time (UTC+7).
 * Non-blocking: timer is unref()'d so it never prevents clean shutdown.
 */
export function scheduleDailyBackup({
  persistFile,
  flushPersist = null,
  retentionCount = DEFAULT_RETENTION_COUNT,
  targetHourVn = 3,
  targetMinuteVn = 0,
  onSuccess = null,
  onError = null
} = {}) {
  let timer = null;
  let stopped = false;
  let nextRunAt = null;
  let nextRunVn = null;

  const armNext = () => {
    if (stopped) return;
    const next = computeMsUntilNextVietnamTime(targetHourVn, targetMinuteVn, Date.now());
    nextRunAt = next.nextRunAt;
    nextRunVn = next.nextRunVn;
    timer = setTimeout(async () => {
      if (stopped) return;
      try {
        const res = await runEncryptedBackupToR2({
          persistFile,
          flushPersist,
          retentionCount,
          reason: 'daily_0300_vn'
        });
        if (res?.ok) {
          onSuccess?.(res);
        }
      } catch (err) {
        onError?.(err);
      } finally {
        armNext();
      }
    }, next.delayMs);
    timer.unref?.();
  };

  armNext();

  return {
    getNextRun: () => ({ nextRunAt, nextRunVn }),
    stop: () => {
      stopped = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    }
  };
}
