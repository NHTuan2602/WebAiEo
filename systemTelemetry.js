/**
 * Lightweight in-memory server telemetry, online user presence, RAM watchdog,
 * repeated-5xx spike detector, and Vietnam-time even-hour (00:00, 02:00, ...) Telegram digest scheduler.
 */
import { formatVietnamReadableTime } from './backupService.js';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const ACTIVE_USER_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const FIVE_XX_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const FIVE_XX_ALERT_THRESHOLD = 3;
const DEFAULT_RAM_ALERT_MB = 2048;

export function getVietnamDateKeyFromMs(ms = Date.now()) {
  const d = new Date(ms + VN_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/**
 * Compute ms until next even hour in Vietnam time (00:00, 02:00, 04:00, ..., 22:00 UTC+7).
 */
export function computeMsUntilNextVietnamEvenHour(nowMs = Date.now()) {
  const vnNow = new Date(nowMs + VN_OFFSET_MS);
  const currentHour = vnNow.getUTCHours();
  const nextEvenHour = currentHour % 2 === 0 ? currentHour + 2 : currentHour + 1;
  const targetUtcMs =
    Date.UTC(
      vnNow.getUTCFullYear(),
      vnNow.getUTCMonth(),
      vnNow.getUTCDate(),
      nextEvenHour,
      0,
      0,
      0
    ) - VN_OFFSET_MS;
  const delayMs = Math.max(1000, targetUtcMs - nowMs);
  return {
    delayMs,
    nextDigestAt: new Date(targetUtcMs).toISOString(),
    nextDigestVn: formatVietnamReadableTime(targetUtcMs)
  };
}

export function createSystemTelemetry({
  ramThresholdMb = Number(process.env.RAM_ALERT_MB) || DEFAULT_RAM_ALERT_MB,
  nowFn = () => Date.now()
} = {}) {
  let currentDayKey = getVietnamDateKeyFromMs(nowFn());
  const activeUsers = new Map(); // username -> { username, name, role, isSuperAdmin, lastSeenAt }
  let getSsePresence = () => ({ sseConnections: 0, sseUsers: [] });

  let peakOnline2h = 0;
  let peakOnlineToday = 0;

  let requests2h = 0;
  let submissions2h = 0;
  let aiCalls2h = 0;
  let errors5xx2h = 0;

  let requestsToday = 0;
  let submissionsToday = 0;
  let aiCallsToday = 0;
  let errors5xxToday = 0;

  const recent5xxTimestamps = [];
  let onRepeated5xxCallback = null;

  let digestTimer = null;
  let ramTimer = null;
  let nextDigestAt = null;
  let nextDigestVn = null;

  const ensureDayRollover = () => {
    const todayKey = getVietnamDateKeyFromMs(nowFn());
    if (todayKey !== currentDayKey) {
      currentDayKey = todayKey;
      peakOnlineToday = 0;
      requestsToday = 0;
      submissionsToday = 0;
      aiCallsToday = 0;
      errors5xxToday = 0;
    }
  };

  const pruneActiveUsers = (now) => {
    for (const [uname, entry] of activeUsers.entries()) {
      if (now - entry.lastSeenAt > ACTIVE_USER_WINDOW_MS) {
        activeUsers.delete(uname);
      }
    }
  };

  const computeOnlinePresence = () => {
    ensureDayRollover();
    const now = nowFn();
    pruneActiveUsers(now);

    const sseInfo = getSsePresence() || { sseConnections: 0, sseUsers: [] };
    const sseConnections = Math.max(0, Number(sseInfo.sseConnections) || 0);
    const sseUserSet = new Set();

    const mergedMap = new Map();
    for (const [uname, info] of activeUsers.entries()) {
      mergedMap.set(uname, {
        username: info.username,
        name: info.name || info.username,
        role: info.role || 'student',
        isSuperAdmin: Boolean(info.isSuperAdmin),
        viaSse: false,
        lastSeenAt: new Date(info.lastSeenAt).toISOString()
      });
    }

    for (const u of sseInfo.sseUsers || []) {
      if (!u?.username) continue;
      sseUserSet.add(u.username);
      const existing = mergedMap.get(u.username);
      if (existing) {
        existing.viaSse = true;
      } else {
        mergedMap.set(u.username, {
          username: u.username,
          name: u.name || u.username,
          role: u.role || 'student',
          isSuperAdmin: Boolean(u.isSuperAdmin),
          viaSse: true,
          lastSeenAt: new Date(now).toISOString()
        });
      }
    }

    const users = Array.from(mergedMap.values()).sort((a, b) => {
      if (a.isSuperAdmin !== b.isSuperAdmin) return a.isSuperAdmin ? -1 : 1;
      if (a.role !== b.role) return a.role === 'teacher' ? -1 : 1;
      if (a.viaSse !== b.viaSse) return a.viaSse ? -1 : 1;
      return b.lastSeenAt.localeCompare(a.lastSeenAt);
    });

    const activeUsers5m = activeUsers.size;
    const onlineCount = Math.max(sseConnections, users.length);

    if (onlineCount > peakOnline2h) peakOnline2h = onlineCount;
    if (onlineCount > peakOnlineToday) peakOnlineToday = onlineCount;

    return {
      count: onlineCount,
      sseConnections,
      sseAuthenticatedCount: sseUserSet.size,
      activeUsers5m,
      users
    };
  };

  const setSsePresenceProvider = (fn) => {
    if (typeof fn === 'function') {
      getSsePresence = fn;
    }
  };

  const setRepeated5xxHandler = (fn) => {
    onRepeated5xxCallback = typeof fn === 'function' ? fn : null;
  };

  const recordActiveUser = (user) => {
    if (!user?.username) return;
    ensureDayRollover();
    const now = nowFn();
    activeUsers.set(user.username, {
      username: user.username,
      name: user.name || user.username,
      role: user.role || 'student',
      isSuperAdmin: Boolean(user.isSuperAdmin),
      lastSeenAt: now
    });
    computeOnlinePresence();
  };

  const recordSseConnected = (user = null) => {
    if (user?.username) {
      recordActiveUser(user);
    } else {
      computeOnlinePresence();
    }
  };

  const recordRequest = () => {
    ensureDayRollover();
    requests2h += 1;
    requestsToday += 1;
  };

  const recordSubmission = () => {
    ensureDayRollover();
    submissions2h += 1;
    submissionsToday += 1;
  };

  const recordAiCall = () => {
    ensureDayRollover();
    aiCalls2h += 1;
    aiCallsToday += 1;
  };

  const recordError5xx = ({ statusCode = 500, pathname = '', message = '' } = {}) => {
    ensureDayRollover();
    const now = nowFn();
    errors5xx2h += 1;
    errors5xxToday += 1;
    recent5xxTimestamps.push(now);
    while (recent5xxTimestamps.length > 0 && now - recent5xxTimestamps[0] > FIVE_XX_WINDOW_MS) {
      recent5xxTimestamps.shift();
    }
    if (recent5xxTimestamps.length >= FIVE_XX_ALERT_THRESHOLD && onRepeated5xxCallback) {
      onRepeated5xxCallback({
        countIn5m: recent5xxTimestamps.length,
        statusCode,
        pathname,
        message
      });
    }
  };

  const getMemoryStats = () => {
    const mem = process.memoryUsage();
    const toMb = (bytes) => Number((bytes / (1024 * 1024)).toFixed(1));
    return {
      ramRssMb: toMb(mem.rss),
      ramHeapUsedMb: toMb(mem.heapUsed),
      ramHeapTotalMb: toMb(mem.heapTotal),
      ramThresholdMb
    };
  };

  const getSnapshot = ({ telegram = null, backup = null } = {}) => {
    const now = nowFn();
    const online = computeOnlinePresence();
    const mem = getMemoryStats();
    return {
      online,
      peaks: {
        last2h: peakOnline2h,
        today: peakOnlineToday,
        dayKey: currentDayKey
      },
      traffic: {
        last2h: {
          requests: requests2h,
          submissions: submissions2h,
          aiCalls: aiCalls2h,
          errors5xx: errors5xx2h
        },
        today: {
          requests: requestsToday,
          submissions: submissionsToday,
          aiCalls: aiCallsToday,
          errors5xx: errors5xxToday
        }
      },
      system: {
        uptimeSec: Math.round(process.uptime()),
        ...mem,
        nodeVersion: process.version,
        serverTime: new Date(now).toISOString(),
        vnTime: formatVietnamReadableTime(now),
        nextDigestAt,
        nextDigestVn
      },
      ...(telegram ? { telegram } : {}),
      ...(backup ? { backup } : {})
    };
  };

  const resetTwoHourWindow = () => {
    const online = computeOnlinePresence();
    peakOnline2h = online.count;
    requests2h = 0;
    submissions2h = 0;
    aiCalls2h = 0;
    errors5xx2h = 0;
  };

  const startSchedulers = ({ notifier, onDigestError = null } = {}) => {
    stopSchedulers();

    // 1. RAM watchdog (every 60s)
    ramTimer = setInterval(() => {
      try {
        const mem = getMemoryStats();
        if (mem.ramRssMb > ramThresholdMb && notifier?.notifyRamWarning) {
          notifier.notifyRamWarning({
            rssMb: mem.ramRssMb,
            heapUsedMb: mem.ramHeapUsedMb,
            thresholdMb: ramThresholdMb,
            uptimeSec: Math.round(process.uptime())
          });
        }
      } catch {}
    }, 60_000);
    ramTimer.unref?.();

    // 2. Repeated 5xx alert hook
    if (notifier?.notifyCriticalError) {
      setRepeated5xxHandler(({ countIn5m, statusCode, pathname, message }) => {
        notifier.notifyCriticalError({
          source: `Lỗi HTTP ${statusCode} lặp lại (${countIn5m} lần / 5 phút)`,
          message: message || `Endpoint ${pathname || 'unknown'} trả về ${statusCode}`,
          details: pathname ? `Path: ${pathname}` : '',
          dedupKey: 'http_5xx_repeated'
        });
      });
    }

    // 3. 2-hour even Vietnam hour Telegram digest
    const armNextDigest = () => {
      const next = computeMsUntilNextVietnamEvenHour(nowFn());
      nextDigestAt = next.nextDigestAt;
      nextDigestVn = next.nextDigestVn;
      digestTimer = setTimeout(async () => {
        try {
          const snap = getSnapshot();
          if (notifier?.sendTwoHourDigest) {
            await notifier.sendTwoHourDigest(snap);
          }
          resetTwoHourWindow();
        } catch (err) {
          onDigestError?.(err);
        } finally {
          armNextDigest();
        }
      }, next.delayMs);
      digestTimer.unref?.();
    };

    armNextDigest();
  };

  const stopSchedulers = () => {
    if (digestTimer) {
      clearTimeout(digestTimer);
      digestTimer = null;
    }
    if (ramTimer) {
      clearInterval(ramTimer);
      ramTimer = null;
    }
  };

  return {
    setSsePresenceProvider,
    setRepeated5xxHandler,
    recordActiveUser,
    recordSseConnected,
    recordRequest,
    recordSubmission,
    recordAiCall,
    recordError5xx,
    getSnapshot,
    resetTwoHourWindow,
    startSchedulers,
    stopSchedulers
  };
}
