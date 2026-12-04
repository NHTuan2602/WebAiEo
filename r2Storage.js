/**
 * Cloudflare R2 (S3-compatible) storage client with transparent local-disk fallback.
 * Reads: R2_ACCOUNT_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL.
 */
import { S3Client, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';

let cachedClient = null;
let cachedConfigSig = '';

function readR2Env() {
  const endpoint = String(process.env.R2_ACCOUNT_ENDPOINT || '').trim().replace(/\/+$/, '');
  const accessKeyId = String(process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = String(process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucket = String(process.env.R2_BUCKET_NAME || '').trim();
  const publicUrl = String(process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  return { endpoint, accessKeyId, secretAccessKey, bucket, publicUrl };
}

export function isR2Configured() {
  const cfg = readR2Env();
  return Boolean(cfg.endpoint && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucket && cfg.publicUrl);
}

export function getR2ConfigSummary() {
  const cfg = readR2Env();
  return {
    configured: isR2Configured(),
    bucket: cfg.bucket || '',
    publicUrl: cfg.publicUrl || '',
    endpointConfigured: Boolean(cfg.endpoint)
  };
}

export function buildR2PublicUrl(key) {
  const cfg = readR2Env();
  const cleanKey = String(key || '').replace(/^\/+/, '');
  if (!cfg.publicUrl || !cleanKey) return '';
  return `${cfg.publicUrl}/${cleanKey}`;
}

function getR2Client() {
  const cfg = readR2Env();
  if (!cfg.endpoint || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.bucket) {
    return null;
  }
  const sig = `${cfg.endpoint}|${cfg.accessKeyId}|${cfg.bucket}`;
  if (cachedClient && cachedConfigSig === sig) {
    return cachedClient;
  }
  cachedClient = new S3Client({
    region: 'auto',
    endpoint: cfg.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey
    }
  });
  cachedConfigSig = sig;
  return cachedClient;
}

export async function r2ObjectExists(key) {
  const client = getR2Client();
  const cfg = readR2Env();
  if (!client || !cfg.bucket) return false;
  const cleanKey = String(key || '').replace(/^\/+/, '');
  try {
    await client.send(
      new HeadObjectCommand({
        Bucket: cfg.bucket,
        Key: cleanKey
      })
    );
    return true;
  } catch {
    return false;
  }
}

export async function uploadBufferToR2({
  key,
  buffer,
  contentType = 'application/octet-stream',
  cacheControl = 'public, max-age=31536000, immutable'
}) {
  const client = getR2Client();
  const cfg = readR2Env();
  if (!client || !cfg.bucket || !cfg.publicUrl) {
    return { ok: false, skipped: true, reason: 'R2 not configured' };
  }
  const cleanKey = String(key || '').replace(/^\/+/, '');
  const bodyBuf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: cleanKey,
      Body: bodyBuf,
      ContentType: contentType || 'application/octet-stream',
      CacheControl: cacheControl
    })
  );
  return {
    ok: true,
    key: cleanKey,
    url: buildR2PublicUrl(cleanKey),
    sizeBytes: bodyBuf.length
  };
}
