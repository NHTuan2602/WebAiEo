import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { attachSyncMiddleware, createPersistentSyncStore, migrateStoreMediaToR2 } from './syncPlugin.js';
import { isR2Configured } from './r2Storage.js';
import { getBackupConfigStatus, scheduleDailyBackup } from './backupService.js';
import { telegramNotifier } from './telegramNotifier.js';
import { TELEGRAM_BOT_COMMANDS } from './telegramBotHandler.js';
import { createSystemTelemetry } from './systemTelemetry.js';
import { isDriveSyncConfigured, scheduleDailyFinanceDriveSync } from './financeService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(__dirname, 'dist');
const INDEX_HTML_PATH = path.join(DIST_DIR, 'index.html');
const BUILD_META_PATH = path.join(DIST_DIR, 'build-meta.json');
const MAINTENANCE_HTML_PATH = path.join(DIST_DIR, 'maintenance.html');
const PUBLIC_MAINTENANCE_HTML_PATH = path.join(__dirname, 'public', 'maintenance.html');

function resolveServerBuildMeta() {
  try {
    if (fs.existsSync(BUILD_META_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(BUILD_META_PATH, 'utf8'));
      const buildId = String(parsed?.buildId || '').trim();
      if (buildId) {
        return { buildId, builtAt: String(parsed?.builtAt || '') };
      }
    }
  } catch {}
  try {
    if (fs.existsSync(INDEX_HTML_PATH)) {
      const htmlBuf = fs.readFileSync(INDEX_HTML_PATH);
      const hash = crypto.createHash('sha256').update(htmlBuf).digest('hex').slice(0, 12);
      return { buildId: `html-${hash}`, builtAt: '' };
    }
  } catch {}
  const fallbackSha = String(process.env.RAILWAY_GIT_COMMIT_SHA || '').trim().slice(0, 12);
  return { buildId: fallbackSha, builtAt: '' };
}

const MAINTENANCE_MESSAGE = 'Máy chủ đang được bảo trì hoặc gặp sự cố tạm thời, vui lòng đợi trong giây lát';

function isMaintenanceModeEnabled() {
  const flag = String(process.env.MAINTENANCE_MODE || '').trim().toLowerCase();
  return flag === '1' || flag === 'true' || flag === 'on';
}

function sendMaintenancePage(res, statusCode = 503) {
  res.statusCode = statusCode;
  res.setHeader('Cache-Control', 'no-store');
  const htmlPath = fs.existsSync(MAINTENANCE_HTML_PATH)
    ? MAINTENANCE_HTML_PATH
    : fs.existsSync(PUBLIC_MAINTENANCE_HTML_PATH)
    ? PUBLIC_MAINTENANCE_HTML_PATH
    : '';
  if (htmlPath) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    fs.createReadStream(htmlPath).pipe(res);
    return;
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end(MAINTENANCE_MESSAGE);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.webm': 'audio/webm',
  '.pdf': 'application/pdf'
};

/** Resolve optional persistent sync state path (Railway Volume if mounted, else local .data). */
function resolvePersistPath() {
  if (process.env.SYNC_STATE_FILE) {
    return process.env.SYNC_STATE_FILE;
  }
  if (process.env.RAILWAY_VOLUME_MOUNT_PATH) {
    return path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'lexiprep-sync-state.json');
  }
  const unifiedLocalPath = path.join(__dirname, '.data', 'dev-sync-state.json');
  const legacyLocalPath = path.join(__dirname, '.data', 'sync-state.json');
  if (!fs.existsSync(unifiedLocalPath) && fs.existsSync(legacyLocalPath)) {
    return legacyLocalPath;
  }
  return unifiedLocalPath;
}

/** Safely resolve a request URL inside DIST_DIR, blocking directory traversal. */
function resolveStaticAssetPath(urlPathname) {
  let cleanPathname = '/';
  try {
    cleanPathname = decodeURIComponent(urlPathname || '/');
  } catch {
    return null;
  }
  const relPath = cleanPathname.replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, relPath || 'index.html');
  if (candidate !== DIST_DIR && !candidate.startsWith(DIST_DIR + path.sep)) {
    return null;
  }
  return candidate;
}

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.xml', '.webmanifest']);
const CACHEABLE_MEDIA_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico',
  '.woff', '.woff2', '.mp3', '.wav', '.ogg', '.m4a', '.webm', '.pdf', '.webmanifest'
]);
const compressedAssetCache = new Map();
const MAX_COMPRESSED_CACHE_ENTRIES = 128;

function pickAcceptedEncoding(req) {
  const raw = String(req?.headers?.['accept-encoding'] || '').toLowerCase();
  if (!raw) return '';
  if (/\bbr\b/.test(raw)) return 'br';
  if (/\bgzip\b/.test(raw)) return 'gzip';
  return '';
}

function matchesIfNoneMatch(ifNoneMatchHeader, etag) {
  if (!ifNoneMatchHeader || !etag) return false;
  const target = String(etag).replace(/^W\//i, '').trim();
  return String(ifNoneMatchHeader)
    .split(',')
    .some(part => {
      const clean = part.trim();
      return clean === '*' || clean.replace(/^W\//i, '').trim() === target;
    });
}

function resolveStaticCacheControl(filePath, ext, isAsset) {
  if (/[\\/]assets[\\/]essaytown[\\/]/i.test(String(filePath || ''))) {
    return 'public, max-age=300, must-revalidate';
  }
  if (isAsset) return 'public, max-age=31536000, immutable';
  const baseName = path.basename(filePath).toLowerCase();
  if (baseName === 'sw-offline.js' || baseName === 'build-meta.json') return 'no-cache, no-store, must-revalidate';
  if (ext === '.html') return 'no-cache, no-store, must-revalidate';
  if (CACHEABLE_MEDIA_EXTS.has(ext)) return 'public, max-age=31536000, immutable';
  if (ext === '.js' || ext === '.mjs' || ext === '.css') return 'public, max-age=3600';
  return 'no-cache';
}

function getCompressedStaticBuffer(filePath, enc, mtimeMs) {
  const cacheKey = `${filePath}:${Math.floor(mtimeMs || 0)}:${enc}`;
  if (compressedAssetCache.has(cacheKey)) {
    return compressedAssetCache.get(cacheKey);
  }
  const rawBuf = fs.readFileSync(filePath);
  if (rawBuf.length < 512) return { encoding: '', buffer: rawBuf };
  const compressed =
    enc === 'br'
      ? zlib.brotliCompressSync(rawBuf, {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 }
        })
      : enc === 'gzip'
      ? zlib.gzipSync(rawBuf, { level: 6 })
      : rawBuf;
  const result = compressed.length < rawBuf.length ? { encoding: enc, buffer: compressed } : { encoding: '', buffer: rawBuf };
  if (compressedAssetCache.size >= MAX_COMPRESSED_CACHE_ENTRIES) {
    const oldestKey = compressedAssetCache.keys().next().value;
    if (oldestKey) compressedAssetCache.delete(oldestKey);
  }
  compressedAssetCache.set(cacheKey, result);
  return result;
}

/** Stream a static file response with Brotli/Gzip compression, ETag/304 revalidation, caching and MIME headers. */
function sendStaticFile(req, res, filePath, isAsset) {
  const ext = path.extname(filePath).toLowerCase();
  let stat = null;
  try {
    stat = fs.statSync(filePath);
  } catch {
    res.statusCode = 404;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Not Found');
    return;
  }

  const cacheControl = resolveStaticCacheControl(filePath, ext, isAsset);
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  res.setHeader('Cache-Control', cacheControl);
  if (cacheControl.includes('no-store')) {
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  res.setHeader('ETag', etag);
  if (COMPRESSIBLE_EXTS.has(ext)) {
    res.setHeader('Vary', 'Accept-Encoding');
  }

  if (matchesIfNoneMatch(req.headers?.['if-none-match'], etag)) {
    res.statusCode = 304;
    res.end();
    return;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');

  if (COMPRESSIBLE_EXTS.has(ext)) {
    const enc = pickAcceptedEncoding(req);
    try {
      const { encoding, buffer } = enc
        ? getCompressedStaticBuffer(filePath, enc, stat.mtimeMs)
        : { encoding: '', buffer: fs.readFileSync(filePath) };
      if (encoding) {
        res.setHeader('Content-Encoding', encoding);
      }
      res.setHeader('Content-Length', String(buffer.length));
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      res.end(buffer);
      return;
    } catch {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      }
      res.end('Internal asset read error');
      return;
    }
  }

  res.setHeader('Content-Length', String(stat.size));
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    }
    res.end('Internal asset read error');
  });
  stream.pipe(res);
}

/** Start the standalone production HTTP + SSE sync server. */
export function createProductionServer({ port = Number(process.env.PORT) || 4173, host = process.env.HOST || '0.0.0.0', persistFile = resolvePersistPath(), notifier = telegramNotifier } = {}) {
  const telemetry = createSystemTelemetry();
  const { store, schedulePersist, flushPersist, syncFromDiskIfNewer } = createPersistentSyncStore(persistFile, {
    onPersistError: (err, targetFile) => {
      notifier?.notifyCriticalError?.({
        source: 'Lỗi ghi file dữ liệu (Persist)',
        message: err?.message || String(err),
        details: targetFile || persistFile || '',
        dedupKey: 'persist_write_error'
      });
    }
  });
  const buildMeta = resolveServerBuildMeta();
  store._buildId = buildMeta.buildId;
  const sseClients = new Set();
  const middlewares = [];

  const backupScheduler = scheduleDailyBackup({
    persistFile,
    flushPersist,
    onError: (err) => {
      notifier?.notifyCriticalError?.({
        source: 'Lỗi Backup tự động lên R2',
        message: err?.message || String(err),
        dedupKey: 'backup_r2_scheduled_error'
      });
    }
  });

  const financeScheduler = scheduleDailyFinanceDriveSync({
    store,
    onError: (err) => {
      notifier?.notifyCriticalError?.({
        source: 'Lỗi đồng bộ Excel Thu-Chi lên Google Drive',
        message: err?.message || String(err),
        dedupKey: 'finance_drive_sync_error'
      });
    }
  });

  const syncHandles = attachSyncMiddleware(
    { use: (route, fn) => middlewares.push({ route, fn }) },
    store,
    sseClients,
    schedulePersist,
    {
      syncFromDiskIfNewer,
      onFlush: flushPersist,
      telemetry,
      notifier,
      backupScheduler,
      financeScheduler
    }
  );

  const clientCrashIpBuckets = new Map();
  let clientCrashTelegramWindowStart = 0;
  let clientCrashTelegramCount = 0;
  const CLIENT_CRASH_WINDOW_MS = 5 * 60 * 1000;
  const CLIENT_CRASH_MAX_PER_IP = 20;
  const CLIENT_CRASH_MAX_TELEGRAM_GLOBAL = 3;

  const server = http.createServer((req, res) => {
    // Harden HTTP responses with standard defensive security headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    const forwardedProto = String(req.headers?.['x-forwarded-proto'] || '').toLowerCase();
    if (req.socket?.encrypted || forwardedProto.split(',').some(p => p.trim() === 'https')) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const rawUrl = req.url || '/';
    const pathname = rawUrl.split('?')[0];

    if (pathname !== '/health') {
      telemetry.recordRequest();
      res.on('finish', () => {
        if (res.statusCode >= 500) {
          telemetry.recordError5xx({ statusCode: res.statusCode, pathname });
        }
      });
    }

    if (pathname === '/api/client-crash' && req.method === 'POST') {
      const contentLen = Number(req.headers?.['content-length'] || 0);
      if (Number.isFinite(contentLen) && contentLen > 4096) {
        res.statusCode = 413;
        res.end();
        return;
      }
      const nowMs = Date.now();
      const xff = String(req.headers?.['x-forwarded-for'] || '');
      const crashIp = (xff.split(',').map(s => s.trim()).filter(Boolean).pop() || req.socket?.remoteAddress || 'unknown').slice(0, 64);
      if (clientCrashIpBuckets.size > 500) {
        for (const [k, rec] of clientCrashIpBuckets.entries()) {
          if (nowMs - rec.start > CLIENT_CRASH_WINDOW_MS) clientCrashIpBuckets.delete(k);
        }
      }
      const ipRec = clientCrashIpBuckets.get(crashIp);
      let ipAllowed = true;
      if (!ipRec || nowMs - ipRec.start > CLIENT_CRASH_WINDOW_MS) {
        clientCrashIpBuckets.set(crashIp, { count: 1, start: nowMs });
      } else {
        ipRec.count += 1;
        if (ipRec.count > CLIENT_CRASH_MAX_PER_IP) ipAllowed = false;
      }

      let rawBody = '';
      let aborted = false;
      req.on('data', chunk => {
        if (aborted) return;
        rawBody += String(chunk || '');
        if (rawBody.length > 4096) {
          aborted = true;
          res.statusCode = 413;
          res.end();
        }
      });
      req.on('end', () => {
        if (aborted) return;
        if (!ipAllowed) {
          res.statusCode = 429;
          res.end();
          return;
        }
        try {
          const info = JSON.parse(rawBody || '{}');
          if (!info || typeof info !== 'object' || Array.isArray(info)) {
            res.statusCode = 204;
            res.end();
            return;
          }
          const summary = String(info?.summary || '').trim().slice(0, 280);
          const componentHint = String(info?.componentHint || '').trim().slice(0, 220);
          const viewName = String(info?.view || '').trim().slice(0, 60);
          const bundle = String(info?.bundle || '').trim().slice(0, 60);
          const stack = String(info?.stack || '').trim().slice(0, 420);
          const isTransientChunkFetchError =
            Boolean(info?.isChunkError) ||
            /Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Loading chunk [\w-]+ failed|Unable to preload CSS for|Failed to load module script/i.test(
              summary
            );
          if (summary) {
            console.error(
              `[ClientCrash${isTransientChunkFetchError ? ':ChunkFetch' : ''}] ${summary} | view=${viewName || '-'} | bundle=${bundle || '-'} | comp=${componentHint || '-'}\n${stack}`
            );
            // Global Telegram alert throttle: at most 3 real client-crash Telegram notifications per 5 minutes.
            // Skip paging Telegram for transient browser dynamic-import network blips (already logged above & auto-recovered client-side).
            if (!isTransientChunkFetchError) {
              if (nowMs - clientCrashTelegramWindowStart > CLIENT_CRASH_WINDOW_MS) {
                clientCrashTelegramWindowStart = nowMs;
                clientCrashTelegramCount = 0;
              }
              if (clientCrashTelegramCount < CLIENT_CRASH_MAX_TELEGRAM_GLOBAL) {
                clientCrashTelegramCount += 1;
                notifier
                  ?.notifyCriticalError?.({
                    source: `Client React Crash (${bundle || 'web'})`,
                    message: summary,
                    details: [viewName ? `View: ${viewName}` : '', componentHint ? `Comp: ${componentHint}` : '', stack]
                      .filter(Boolean)
                      .join('\n')
                      .slice(0, 400),
                    dedupKey: `clientCrash:${bundle}:${summary.slice(0, 90)}`
                  })
                  ?.catch?.(() => {});
              }
            }
          }
        } catch {
          // Ignore malformed crash telemetry payloads (never 5xx)
        }
        res.statusCode = 204;
        res.end();
      });
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/robots.txt') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end('User-agent: *\nDisallow: /api/\nDisallow: /assets/\n');
      }
      return;
    }

    if (pathname === '/api/version') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.end(
        JSON.stringify({
          ok: true,
          buildId: store._buildId || '',
          builtAt: buildMeta.builtAt || ''
        })
      );
      return;
    }

    if (pathname === '/health') {
      const inMaintenance = isMaintenanceModeEnabled();
      res.statusCode = inMaintenance ? 503 : 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(
        JSON.stringify(
          inMaintenance
            ? { ok: false, maintenance: true, version: store.version, buildId: store._buildId || '', uptime: Math.round(process.uptime()) }
            : { ok: true, version: store.version, buildId: store._buildId || '', uptime: Math.round(process.uptime()) }
        )
      );
      return;
    }

    if (isMaintenanceModeEnabled()) {
      const isMaintenanceAsset =
        pathname === '/server-maintenance.jpg' ||
        pathname === '/maintenance.html' ||
        pathname === '/sw-offline.js' ||
        (pathname.startsWith('/memes/') && !pathname.includes('..'));
      if (isMaintenanceAsset) {
        const assetPath = resolveStaticAssetPath(pathname);
        if (assetPath && fs.existsSync(assetPath) && fs.statSync(assetPath).isFile()) {
          sendStaticFile(req, res, assetPath, false);
          return;
        }
      }
      if (pathname.startsWith('/api/')) {
        res.statusCode = 503;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ ok: false, maintenance: true, error: MAINTENANCE_MESSAGE }));
        return;
      }
      sendMaintenancePage(res, 503);
      return;
    }

    const syncHandler = middlewares.find(m => pathname === m.route || pathname.startsWith(m.route + '/'));
    if (syncHandler) {
      req.originalUrl = rawUrl;
      req.url = rawUrl.slice(syncHandler.route.length) || '/';
      const handleSyncMiddlewareError = (_err) => {
        notifier?.notifyCriticalError?.({
          source: 'HTTP 500 Sync Middleware',
          message: _err?.message || String(_err),
          details: pathname,
          dedupKey: `http500:${pathname}`
        });
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: MAINTENANCE_MESSAGE }));
        }
      };
      try {
        const maybePromise = syncHandler.fn(req, res, () => {
          res.statusCode = 404;
          res.end(JSON.stringify({ ok: false, error: 'Not found' }));
        });
        if (maybePromise && typeof maybePromise.catch === 'function') {
          maybePromise.catch(handleSyncMiddlewareError);
        }
      } catch (_err) {
        handleSyncMiddlewareError(_err);
      }
      return;
    }

    const targetPath = resolveStaticAssetPath(pathname);
    if (targetPath && fs.existsSync(targetPath) && fs.statSync(targetPath).isFile()) {
      sendStaticFile(req, res, targetPath, pathname.startsWith('/assets/'));
      return;
    }

    if (!path.extname(pathname) && fs.existsSync(INDEX_HTML_PATH)) {
      sendStaticFile(req, res, INDEX_HTML_PATH, false);
      return;
    }

    res.statusCode = 404;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Not Found — Run `npm run build` first.');
  });

  server.listen(port, host, () => {
    console.log(`[Luyện Thi IELTS Nha Trang] Production server listening at http://${host}:${port}`);
    console.log(`[Luyện Thi IELTS Nha Trang] Persistent storage: ${persistFile || 'in-memory'}`);

    const backupStatus = getBackupConfigStatus();
    const nextBackup = backupScheduler.getNextRun();
    if (backupStatus.configured) {
      console.log(`[Backup] Scheduled encrypted daily R2 backup at 03:00 VN (next: ${nextBackup.nextRunVn})`);
    } else {
      console.warn(
        `[Backup] Encrypted R2 daily backup inactive (r2Configured=${backupStatus.r2Configured}, secretConfigured=${backupStatus.secretConfigured})`
      );
    }

    const nextDrive = financeScheduler.getNextRun();
    if (isDriveSyncConfigured()) {
      console.log(`[Finance Drive Sync] Scheduled daily Excel upload at 23:55 VN (next: ${nextDrive.nextRunVn})`);
    } else {
      console.warn('[Finance Drive Sync] Inactive (missing GDRIVE_SYNC_WEBHOOK_URL or GDRIVE_SYNC_SECRET)');
    }

    telemetry.startSchedulers({ notifier });

    if (process.env.DISABLE_BOOT_TELEGRAM !== '1') {
      const hostLabel = process.env.RAILWAY_PUBLIC_DOMAIN || 'luyenthiieltsnhatrang.up.railway.app';
      notifier
        ?.notifyServerBoot?.({
          r2Configured: isR2Configured(),
          backupConfigured: backupStatus.configured,
          nextBackupVn: nextBackup.nextRunVn,
          version: store.version,
          hostLabel
        })
        ?.catch?.(() => {});
      if (notifier?.isConfigured?.() && hostLabel && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(hostLabel)) {
        const webhookUrl = `https://${hostLabel.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}/api/sync/telegram/webhook`;
        notifier
          ?.setWebhook?.({
            webhookUrl,
            secretToken: notifier.getWebhookSecret?.()
          })
          ?.then(r => {
            if (r?.ok) console.log(`[Telegram] Webhook registered at ${webhookUrl}`);
          })
          ?.catch?.(() => {});
        notifier
          ?.setMyCommands?.(TELEGRAM_BOT_COMMANDS)
          ?.catch?.(() => {});
      }
    }

    const autoMigrateFlag = String(process.env.R2_AUTO_MIGRATE_ON_BOOT || '').trim().toLowerCase();
    if ((autoMigrateFlag === '1' || autoMigrateFlag === 'true') && isR2Configured()) {
      const migrateTimer = setTimeout(async () => {
        try {
          console.log('[R2 Auto-Migrate] Starting background Volume -> Cloudflare R2 migration...');
          const report = await migrateStoreMediaToR2(store);
          if (report?.rewrittenRefs > 0 || report?.externalizedInlineCount > 0) {
            store.version = (store.version || 0) + 1;
            store.catalogVersion = (Number(store.catalogVersion) || 1) + 1;
            flushPersist?.();
          }
          console.log('[R2 Auto-Migrate] Completed:', JSON.stringify(report));
        } catch (err) {
          console.error('[R2 Auto-Migrate] Failed:', err?.message || err);
        }
      }, 1500);
      migrateTimer.unref?.();
    }
  });

  server.on('close', () => {
    syncHandles?.stop?.();
    backupScheduler.stop();
    financeScheduler.stop();
    telemetry.stopSchedulers();
  });

  let shuttingDown = false;
  server.gracefulShutdown = (signal = 'SIGTERM') => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Luyện Thi IELTS Nha Trang] Graceful shutdown requested (${signal})...`);
    syncHandles?.stop?.();
    backupScheduler.stop();
    financeScheduler.stop();
    telemetry.stopSchedulers();
    try {
      flushPersist?.();
    } catch {}
    for (const clientRes of sseClients) {
      try {
        clientRes.end();
      } catch {}
    }
    sseClients.clear();
    const forceTimer = setTimeout(() => process.exit(0), 2500);
    forceTimer.unref?.();
    server.close(() => {
      clearTimeout(forceTimer);
      process.exit(0);
    });
  };

  return server;
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMainModule) {
  const activeServer = createProductionServer();
  process.on('SIGTERM', () => activeServer.gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => activeServer.gracefulShutdown('SIGINT'));
  process.on('unhandledRejection', err => {
    console.error('[Luyện Thi IELTS Nha Trang] Unhandled rejection:', err);
    telegramNotifier
      .notifyCriticalError({
        source: 'unhandledRejection',
        message: err?.message || String(err),
        details: String(err?.stack || '').slice(0, 400),
        dedupKey: `unhandledRejection:${String(err?.message || err).slice(0, 80)}`
      })
      .catch(() => {});
  });
  process.on('uncaughtException', err => {
    console.error('[Luyện Thi IELTS Nha Trang] Uncaught exception:', err);
    telegramNotifier
      .notifyCriticalError({
        source: 'uncaughtException',
        message: err?.message || String(err),
        details: String(err?.stack || '').slice(0, 400),
        dedupKey: `uncaughtException:${String(err?.message || err).slice(0, 80)}`
      })
      .catch(() => {});
  });
}
