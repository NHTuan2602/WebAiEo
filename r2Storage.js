/**
 * Cloudflare R2 (S3-compatible) storage client with transparent local-disk fallback.
 * Reads: R2_ACCOUNT_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL.
 */
import crypto from 'node:crypto';
import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  GetObjectCommand,
  DeleteObjectsCommand
} from '@aws-sdk/client-s3';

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

export function isR2S3Configured() {
  const cfg = readR2Env();
  return Boolean(cfg.endpoint && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucket);
}

export function isR2Configured() {
  const cfg = readR2Env();
  return Boolean(cfg.endpoint && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucket && cfg.publicUrl);
}

function encodeRfc3986(value) {
  return encodeURIComponent(String(value || '')).replace(
    /[!'()*]/g,
    ch => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function hmacSha256(key, data, encoding) {
  const h = crypto.createHmac('sha256', key).update(data, 'utf8');
  return encoding ? h.digest(encoding) : h.digest();
}

/**
 * Generate an AWS Signature Version 4 presigned GET/HEAD URL for Cloudflare R2 (path-style, region='auto').
 * Range headers are intentionally unsigned so Safari/iOS byte-range audio streaming works directly against R2.
 */
export function createR2PresignedUrl(
  key,
  { method = 'GET', expiresInSeconds = 2700, nowMs = Date.now(), responseContentType = '' } = {}
) {
  const cfg = readR2Env();
  const cleanKey = String(key || '').replace(/^\/+/, '');
  if (!cfg.endpoint || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.bucket || !cleanKey) {
    return '';
  }
  let parsedEndpoint;
  try {
    parsedEndpoint = new URL(cfg.endpoint);
  } catch {
    return '';
  }

  const httpMethod = String(method || 'GET').toUpperCase() === 'HEAD' ? 'HEAD' : 'GET';
  const clampedExpires = Math.max(60, Math.min(3600, Math.round(Number(expiresInSeconds) || 2700)));
  const d = new Date(Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now());
  const pad2 = n => String(n).padStart(2, '0');
  const dateStamp = `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;
  const amzDate = `${dateStamp}T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`;
  const region = 'auto';
  const service = 's3';
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

  const basePath = parsedEndpoint.pathname.replace(/\/+$/, '');
  const encodedBucket = encodeRfc3986(cfg.bucket);
  const encodedKeyPath = cleanKey.split('/').map(encodeRfc3986).join('/');
  const canonicalUri = `${basePath}/${encodedBucket}/${encodedKeyPath}`;
  const host = parsedEndpoint.host;

  const queryPairs = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${cfg.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(clampedExpires)],
    ['X-Amz-SignedHeaders', 'host']
  ];
  const cleanRespContentType = String(responseContentType || '').trim();
  if (cleanRespContentType) {
    queryPairs.push(['response-content-type', cleanRespContentType]);
  }
  queryPairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

  const canonicalQueryString = queryPairs
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&');

  const canonicalHeaders = `host:${host}\n`;
  const signedHeaders = 'host';
  const canonicalRequest = [
    httpMethod,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD'
  ].join('\n');

  const hashedCanonicalRequest = crypto.createHash('sha256').update(canonicalRequest, 'utf8').digest('hex');
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    hashedCanonicalRequest
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = hmacSha256(kSigning, stringToSign, 'hex');

  return `${parsedEndpoint.origin}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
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

export async function listR2Objects(prefix = '') {
  const client = getR2Client();
  const cfg = readR2Env();
  if (!client || !cfg.bucket) {
    return { ok: false, skipped: true, reason: 'R2 not configured', objects: [] };
  }
  const cleanPrefix = String(prefix || '').replace(/^\/+/, '');
  const objects = [];
  let continuationToken;
  do {
    const resp = await client.send(
      new ListObjectsV2Command({
        Bucket: cfg.bucket,
        Prefix: cleanPrefix || undefined,
        ContinuationToken: continuationToken
      })
    );
    for (const item of resp.Contents || []) {
      if (!item?.Key) continue;
      objects.push({
        key: item.Key,
        sizeBytes: Number(item.Size) || 0,
        lastModified: item.LastModified ? new Date(item.LastModified).toISOString() : null
      });
    }
    continuationToken = resp.IsTruncated ? resp.NextContinuationToken : undefined;
  } while (continuationToken);
  return { ok: true, objects };
}

export async function downloadBufferFromR2(key) {
  const client = getR2Client();
  const cfg = readR2Env();
  if (!client || !cfg.bucket) {
    return { ok: false, skipped: true, reason: 'R2 not configured' };
  }
  const cleanKey = String(key || '').replace(/^\/+/, '');
  const resp = await client.send(
    new GetObjectCommand({
      Bucket: cfg.bucket,
      Key: cleanKey
    })
  );
  const chunks = [];
  if (resp.Body) {
    for await (const chunk of resp.Body) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
  }
  const buffer = Buffer.concat(chunks);
  return {
    ok: true,
    key: cleanKey,
    buffer,
    contentType: resp.ContentType || 'application/octet-stream',
    sizeBytes: buffer.length,
    lastModified: resp.LastModified ? new Date(resp.LastModified).toISOString() : null
  };
}

export async function deleteR2Objects(keys = []) {
  const client = getR2Client();
  const cfg = readR2Env();
  const cleanKeys = (Array.isArray(keys) ? keys : [])
    .map(k => String(k || '').replace(/^\/+/, ''))
    .filter(Boolean);
  if (!client || !cfg.bucket || cleanKeys.length === 0) {
    return { ok: true, deletedCount: 0 };
  }
  let deletedCount = 0;
  for (let i = 0; i < cleanKeys.length; i += 1000) {
    const batch = cleanKeys.slice(i, i + 1000);
    const resp = await client.send(
      new DeleteObjectsCommand({
        Bucket: cfg.bucket,
        Delete: {
          Objects: batch.map(Key => ({ Key })),
          Quiet: true
        }
      })
    );
    deletedCount += batch.length - (resp.Errors?.length || 0);
  }
  return { ok: true, deletedCount };
}
