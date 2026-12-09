import { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { performHardReloadForBuild } from '../../utils/appVersionGuard';

/**
 * Mandatory client update banner / auto-reload overlay when a new production build is deployed.
 * - On idle/navigation views: shows a clean 5s countdown overlay and reloads automatically.
 * - On protected active work views (Exam, Speaking room, Builder, Grading modal, active Game):
 *   keeps user's work 100% safe with a persistent top bar, then auto-reloads as soon as they exit.
 */
export default function AppUpdateBanner({
  pendingBuildId = '',
  isProtected = false
}) {
  const [countdownSec, setCountdownSec] = useState(5);
  const [isReloading, setIsReloading] = useState(false);

  const hasUpdate = Boolean(pendingBuildId);

  useEffect(() => {
    if (!hasUpdate || isProtected) {
      return undefined;
    }
    const startAt = Date.now();
    const totalSec = 5;
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startAt) / 1000);
      const remain = Math.max(0, totalSec - elapsed);
      setCountdownSec(remain);
      if (remain <= 0) {
        clearInterval(timer);
        setIsReloading(true);
        performHardReloadForBuild(pendingBuildId);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [hasUpdate, isProtected, pendingBuildId]);

  if (!hasUpdate) return null;

  const handleReloadNow = () => {
    setIsReloading(true);
    performHardReloadForBuild(pendingBuildId, { force: true });
  };

  if (isProtected) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed top-0 left-0 right-0 z-[120] bg-[#0369A1] dark:bg-[#0284C7] text-white border-b border-sky-400/40 shadow-md px-3 sm:px-5 py-2"
      >
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 shrink-0 text-amber-300" />
            <span className="font-medium leading-snug">
              <b>Hệ thống vừa có phiên bản mới.</b> Bài đang làm của bạn vẫn an toàn — trang sẽ tự động cập nhật ngay sau khi bạn nộp/rời phòng thi.
            </span>
          </div>
          <button
            type="button"
            disabled={isReloading}
            onClick={handleReloadNow}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white text-[#0369A1] font-bold hover:bg-sky-50 transition-colors shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isReloading ? 'animate-spin' : ''}`} />
            <span>{isReloading ? 'Đang tải bản mới...' : 'Cập nhật ngay'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      aria-modal="true"
      className="fixed inset-0 z-[200] bg-slate-950/55 backdrop-blur-[3px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-2xl p-6 shadow-2xl space-y-4 text-center">
        <div className="w-12 h-12 rounded-full bg-sky-100 dark:bg-sky-500/20 text-[#0369A1] dark:text-[#38BDF8] flex items-center justify-center mx-auto">
          <RefreshCw className={`w-6 h-6 ${isReloading ? 'animate-spin' : ''}`} />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#FAFAFA]">
            Hệ thống vừa cập nhật phiên bản mới
          </h2>
          <p className="text-xs sm:text-sm text-[#475569] dark:text-zinc-400 leading-relaxed">
            Để đảm bảo tính năng mới và chấm điểm chính xác nhất, trang sẽ tự động tải lại sau{' '}
            <b className="text-[#0369A1] dark:text-[#38BDF8] tabular-nums">{countdownSec} giây</b>.
          </p>
        </div>

        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
          <div
            className="h-full bg-[#0369A1] dark:bg-[#38BDF8] transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, ((5 - countdownSec) / 5) * 100))}%` }}
          />
        </div>

        <button
          type="button"
          disabled={isReloading}
          onClick={handleReloadNow}
          className="w-full py-2.5 px-4 rounded-lg bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-65"
        >
          <RefreshCw className={`w-4 h-4 ${isReloading ? 'animate-spin' : ''}`} />
          <span>{isReloading ? 'Đang cập nhật phiên bản mới...' : 'Cập nhật ngay (F5)'}</span>
        </button>

        <p className="text-[11px] text-[#64748B] dark:text-zinc-500 flex items-center justify-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>Phiên đăng nhập của bạn vẫn được giữ nguyên.</span>
        </p>
      </div>
    </div>
  );
}
