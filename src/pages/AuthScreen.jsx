import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  MessageCircle,
  Moon,
  Phone,
  Send,
  ShieldCheck,
  Sun,
  UserCheck,
  X
} from 'lucide-react';
import BrandContactFooter from '../components/common/BrandContactFooter';
import { BRAND_INFO } from '../constants/brandInfo';

export default function AuthScreen({
  authError,
  authForm,
  authLoading = false,
  authLoadingStage = '',
  darkMode,
  handleAuthSubmit,
  onGuestRegistered = null,
  onPasswordRecovered,
  onRemoveRememberedLogin,
  onSelectRememberedLogin,
  rememberPassword = false,
  rememberedLogins = [],
  setAuthError,
  setAuthForm,
  setDarkMode,
  setRememberPassword,
  setShowAuthPass,
  showAuthPass,
  showToast
}) {
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'guest' | 'forgot'
  const [guestName, setGuestName] = useState('');
  const [guestUsername, setGuestUsername] = useState('');
  const [guestPassword, setGuestPassword] = useState('');
  const [guestLoading, setGuestLoading] = useState(false);
  const [guestError, setGuestError] = useState('');
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotStep, setForgotStep] = useState('username'); // 'username' | 'otp' | 'unlinked' | 'not_found'
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPass, setForgotNewPass] = useState('');
  const [forgotConfirmPass, setForgotConfirmPass] = useState('');
  const [showForgotPass, setShowForgotPass] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotNotice, setForgotNotice] = useState('');
  const [forgotCooldown, setForgotCooldown] = useState(0);
  const [loginElapsedSec, setLoginElapsedSec] = useState(0);

  useEffect(() => {
    if (!authLoading) return undefined;
    const startedAt = Date.now();
    const t = setInterval(() => {
      setLoginElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => {
      clearInterval(t);
      setLoginElapsedSec(0);
    };
  }, [authLoading]);

  useEffect(() => {
    if (forgotCooldown <= 0) return undefined;
    const t = setInterval(() => {
      setForgotCooldown(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [forgotCooldown]);

  const handleGuestRegisterSubmit = async (e) => {
    e.preventDefault();
    if (guestLoading) return;
    setGuestError('');
    const cleanName = String(guestName || '').trim();
    const cleanUser = String(guestUsername || '').trim().replace(/^@+/, '');
    const cleanPass = String(guestPassword || '').trim();
    if (!cleanName) {
      setGuestError('Vui lòng nhập họ tên hiển thị.');
      return;
    }
    if (cleanUser.length < 3) {
      setGuestError('Tên đăng nhập phải dài ít nhất 3 ký tự (chữ không dấu hoặc số).');
      return;
    }
    if (cleanPass.length < 4) {
      setGuestError('Mật khẩu phải dài ít nhất 4 ký tự.');
      return;
    }
    setGuestLoading(true);
    try {
      const res = await fetch('/api/sync/auth/register-guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName, username: cleanUser, password: cleanPass })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.user) {
        setGuestError(data?.error || 'Không thể tạo tài khoản khách. Vui lòng thử lại.');
        return;
      }
      onGuestRegistered?.(data);
    } catch {
      setGuestError('Lỗi kết nối tới máy chủ. Vui lòng thử lại.');
    } finally {
      setGuestLoading(false);
    }
  };

  const openForgotPasswordMode = () => {
    setAuthMode('forgot');
    setForgotUsername((authForm.username || '').trim());
    setForgotStep('username');
    setForgotOtp('');
    setForgotNewPass('');
    setForgotConfirmPass('');
    setForgotError('');
    setForgotNotice('');
    setAuthError?.('');
  };

  const handleRequestForgotOtp = async (e) => {
    e?.preventDefault();
    if (forgotLoading) return;
    const clean = String(forgotUsername || '').trim().replace(/^@+/, '');
    if (!clean) {
      setForgotError('Vui lòng nhập tên tài khoản (@username).');
      return;
    }
    setForgotError('');
    setForgotNotice('');
    setForgotLoading(true);
    try {
      const res = await fetch('/api/sync/auth/forgot-password/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: clean })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setForgotError(data?.error || 'Không thể gửi yêu cầu khôi phục mật khẩu.');
        return;
      }
      setForgotStep('otp');
      setForgotCooldown(Number(data.cooldownSeconds) || 60);
      setForgotNotice(
        data.message ||
          'Nếu tài khoản tồn tại và đã xác minh email khôi phục, mã OTP 6 chữ số đã được gửi tới email của bạn.'
      );
    } catch {
      setForgotError('Lỗi kết nối tới máy chủ. Vui lòng thử lại.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleConfirmForgotReset = async (e) => {
    e.preventDefault();
    if (forgotLoading) return;
    setForgotError('');
    const cleanUser = String(forgotUsername || '').trim().replace(/^@+/, '');
    const cleanOtp = String(forgotOtp || '').trim();
    const cleanPass = String(forgotNewPass || '').trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      setForgotError('Mã OTP phải gồm đúng 6 chữ số.');
      return;
    }
    if (cleanPass.length < 4) {
      setForgotError('Mật khẩu mới phải dài ít nhất 4 ký tự.');
      return;
    }
    if (cleanPass !== forgotConfirmPass.trim()) {
      setForgotError('Mật khẩu mới và xác nhận mật khẩu không khớp.');
      return;
    }

    setForgotLoading(true);
    try {
      const res = await fetch('/api/sync/auth/forgot-password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUser, otp: cleanOtp, newPassword: cleanPass })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setForgotError(data?.error || 'Không thể đặt lại mật khẩu.');
        return;
      }
      onPasswordRecovered?.(data.username || cleanUser, cleanPass);
      setAuthForm(prev => ({ ...prev, username: data.username || cleanUser, password: cleanPass }));
      setAuthError?.('');
      setAuthMode('login');
      showToast?.('Đặt lại mật khẩu thành công! Bạn có thể bấm Đăng Nhập ngay.');
    } catch {
      setForgotError('Lỗi kết nối tới máy chủ. Vui lòng thử lại.');
    } finally {
      setForgotLoading(false);
    }
  };

  const inputBaseCls =
    'w-full px-3 py-2.5 bg-white dark:bg-[#09090B] border border-[#CBD5E1] dark:border-zinc-700 rounded-md text-sm text-[#0F172A] dark:text-[#FAFAFA] placeholder:text-[#94A3B8] dark:placeholder:text-zinc-500 focus:border-[#0369A1] dark:focus:border-[#38BDF8] focus:ring-2 focus:ring-[#0369A1]/20 dark:focus:ring-[#38BDF8]/25 focus:outline-none transition-colors';

  const primaryBtnCls =
    'w-full bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white font-semibold py-2.5 px-4 rounded-md transition-colors flex items-center justify-center gap-2 text-sm disabled:opacity-60 disabled:cursor-not-allowed';

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] flex flex-col justify-between transition-colors">
      {/* Minimal Header */}
      <header className="bg-white dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-zinc-800 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={BRAND_INFO.avatarUrl}
              alt={BRAND_INFO.shortName}
              className="w-8 h-8 rounded-full object-cover border border-[#E2E8F0] dark:border-zinc-700 bg-white shrink-0"
            />
            <span className="font-bold text-sm sm:text-base tracking-tight text-[#0F172A] dark:text-[#FAFAFA] truncate">
              {BRAND_INFO.siteName}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDarkMode(d => !d)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#F8FAFC] dark:bg-[#18181B] text-[#475569] dark:text-zinc-200 border border-[#E2E8F0] dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-[#0F172A] dark:hover:text-white transition-colors shrink-0"
            title={darkMode ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            aria-label={darkMode ? 'Chế độ sáng' : 'Chế độ tối'}
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            <span>{darkMode ? 'Sáng' : 'Tối'}</span>
          </button>
        </div>
      </header>

      {/* Centered Clean Functional Auth Card */}
      <main className="lexi-hero-surface flex-1 py-8 sm:py-12 px-4 flex items-center justify-center">
        <div className="w-full max-w-[440px] mx-auto">
          <div className="relative overflow-hidden bg-white dark:bg-[#18181B] rounded-lg border border-[#E2E8F0] dark:border-zinc-800 shadow-sm p-5 sm:p-7">
            {authLoading && (
              <div className="absolute top-0 left-0 right-0 h-1 bg-[#E0F2FE] dark:bg-sky-950/60 overflow-hidden z-30">
                <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#0369A1] via-[#0EA5E9] to-[#0369A1] dark:from-[#0284C7] dark:via-[#38BDF8] dark:to-[#0284C7] auth-loading-bar" />
              </div>
            )}

            {authLoading && authMode === 'login' && (
              <div
                role="status"
                aria-live="polite"
                aria-busy="true"
                className="absolute inset-0 z-20 bg-white/95 dark:bg-[#18181B]/95 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center"
              >
                <div className="relative mb-5">
                  <div className="w-16 h-16 rounded-full border-[3px] border-[#E0F2FE] dark:border-zinc-800 border-t-[#0369A1] dark:border-t-[#38BDF8] animate-spin motion-reduce:animate-none" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <img
                      src={BRAND_INFO.avatarUrl}
                      alt={BRAND_INFO.shortName}
                      className="w-10 h-10 rounded-full object-cover border border-[#E2E8F0] dark:border-zinc-700 bg-white"
                    />
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#0369A1] dark:bg-[#0284C7] text-white flex items-center justify-center ring-2 ring-white dark:ring-[#18181B]">
                    <ShieldCheck className="w-3 h-3" />
                  </span>
                </div>

                <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] tracking-tight">
                  {authLoadingStage === 'syncing'
                    ? 'Đang tải không gian học tập...'
                    : 'Đang xác thực đăng nhập...'}
                </h2>

                {authForm.username?.trim() && (
                  <p className="mt-1 text-xs font-mono font-medium text-[#0369A1] dark:text-[#38BDF8]">
                    @{authForm.username.trim().replace(/^@+/, '')}
                  </p>
                )}

                <p className="mt-2 text-xs text-[#475569] dark:text-zinc-400 max-w-[300px] leading-relaxed">
                  {authLoadingStage === 'syncing'
                    ? 'Đang đồng bộ danh sách đề thi, tiến độ và kết quả cá nhân...'
                    : loginElapsedSec >= 6
                    ? 'Máy chủ đang xử lý đồng bộ dữ liệu, vui lòng giữ nguyên trang...'
                    : loginElapsedSec >= 2
                    ? 'Đang kiểm tra bảo mật và chuẩn bị dữ liệu phòng thi...'
                    : 'Đang kết nối an toàn tới máy chủ hệ thống IELTS...'}
                </p>

                <div className="mt-5 w-full max-w-[290px] space-y-2 text-left">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#09090B] text-xs">
                    <span className="flex items-center gap-2 font-medium text-[#0F172A] dark:text-zinc-100">
                      {authLoadingStage === 'syncing' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <Loader2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] animate-spin shrink-0" />
                      )}
                      <span>1. Xác thực tài khoản</span>
                    </span>
                    <span className={`text-[11px] font-semibold ${authLoadingStage === 'syncing' ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#0369A1] dark:text-[#38BDF8]'}`}>
                      {authLoadingStage === 'syncing' ? 'Hoàn tất' : 'Đang xử lý'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#09090B] text-xs">
                    <span className={`flex items-center gap-2 font-medium ${authLoadingStage === 'syncing' ? 'text-[#0F172A] dark:text-zinc-100' : 'text-[#64748B] dark:text-zinc-500'}`}>
                      {authLoadingStage === 'syncing' ? (
                        <Loader2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] animate-spin shrink-0" />
                      ) : (
                        <span className="w-3.5 h-3.5 rounded-full border border-[#CBD5E1] dark:border-zinc-700 shrink-0" />
                      )}
                      <span>2. Đồng bộ đề thi &amp; kết quả</span>
                    </span>
                    <span className={`text-[11px] font-semibold ${authLoadingStage === 'syncing' ? 'text-[#0369A1] dark:text-[#38BDF8]' : 'text-[#94A3B8] dark:text-zinc-600'}`}>
                      {authLoadingStage === 'syncing' ? 'Đang tải' : 'Chờ'}
                    </span>
                  </div>
                </div>
              </div>
            )}
            {authMode === 'forgot' ? (
              <div className="space-y-4">
                <div>
                  <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                    <KeyRound className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                    <span>Quên mật khẩu</span>
                  </h1>
                  <p className="text-xs text-[#475569] dark:text-zinc-400 mt-1 leading-relaxed">
                    Nhập tên tài khoản để nhận mã OTP qua email đã liên kết, hoặc liên hệ Giáo viên để đặt lại mật khẩu.
                  </p>
                </div>

                {forgotError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-md text-xs text-[#B91C1C] dark:text-rose-300 font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{forgotError}</span>
                  </div>
                )}

                {forgotStep === 'username' && (
                  <form onSubmit={handleRequestForgotOtp} className="space-y-3.5">
                    <div>
                      <label htmlFor="forgot-username" className="block text-xs font-semibold text-[#334155] dark:text-zinc-300 mb-1.5">
                        Tên tài khoản (@username) *
                      </label>
                      <input
                        id="forgot-username"
                        type="text"
                        required
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={forgotUsername}
                        onChange={e => setForgotUsername(e.target.value)}
                        placeholder="Nhập tên tài khoản"
                        className={inputBaseCls}
                      />
                    </div>
                    <button type="submit" disabled={forgotLoading} className={primaryBtnCls}>
                      {forgotLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      <span>{forgotLoading ? 'Đang kiểm tra...' : 'Gửi Mã Xác Minh OTP'}</span>
                    </button>
                  </form>
                )}

                {forgotStep === 'otp' && (
                  <form onSubmit={handleConfirmForgotReset} className="space-y-3.5">
                    <div className="p-3 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-xs text-[#065F46] dark:text-emerald-200 space-y-1">
                      <p className="font-semibold flex items-center gap-1.5">
                        <Mail className="w-4 h-4 shrink-0" />
                        <span>Đã gửi yêu cầu khôi phục mật khẩu</span>
                      </p>
                      <p className="leading-relaxed">
                        {forgotNotice || 'Nếu tài khoản tồn tại và đã xác minh email, mã OTP 6 số đã được gửi tới hộp thư (kể cả Spam, hiệu lực 10 phút).'}
                      </p>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label htmlFor="forgot-otp" className="text-xs font-semibold text-[#334155] dark:text-zinc-300">
                          Mã OTP (6 chữ số) *
                        </label>
                        <button
                          type="button"
                          disabled={forgotLoading || forgotCooldown > 0}
                          onClick={handleRequestForgotOtp}
                          className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline disabled:opacity-50"
                        >
                          {forgotCooldown > 0 ? `Gửi lại sau ${forgotCooldown}s` : 'Gửi lại mã OTP'}
                        </button>
                      </div>
                      <input
                        id="forgot-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={forgotOtp}
                        onChange={e => setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full px-3 py-2.5 bg-white dark:bg-[#09090B] border border-[#CBD5E1] dark:border-zinc-700 rounded-md text-base font-mono font-bold tracking-[0.35em] text-center text-[#0F172A] dark:text-[#FAFAFA] focus:border-[#0369A1] dark:focus:border-[#38BDF8] focus:ring-2 focus:ring-[#0369A1]/20 dark:focus:ring-[#38BDF8]/25 focus:outline-none"
                        required
                      />
                    </div>

                    <div>
                      <label htmlFor="forgot-new-pass" className="block text-xs font-semibold text-[#334155] dark:text-zinc-300 mb-1.5">
                        Mật khẩu mới *
                      </label>
                      <div className="relative">
                        <input
                          id="forgot-new-pass"
                          type={showForgotPass ? 'text' : 'password'}
                          value={forgotNewPass}
                          onChange={e => setForgotNewPass(e.target.value)}
                          placeholder="Tối thiểu 4 ký tự"
                          className={`${inputBaseCls} pr-10`}
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowForgotPass(v => !v)}
                          tabIndex={-1}
                          aria-label={showForgotPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#475569] dark:text-zinc-400 hover:text-[#0369A1] dark:hover:text-[#38BDF8]"
                        >
                          {showForgotPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="forgot-confirm-pass" className="block text-xs font-semibold text-[#334155] dark:text-zinc-300 mb-1.5">
                        Nhập lại mật khẩu mới *
                      </label>
                      <input
                        id="forgot-confirm-pass"
                        type={showForgotPass ? 'text' : 'password'}
                        value={forgotConfirmPass}
                        onChange={e => setForgotConfirmPass(e.target.value)}
                        placeholder="Nhập lại mật khẩu mới"
                        className={inputBaseCls}
                        required
                      />
                    </div>

                    <button type="submit" disabled={forgotLoading} className={primaryBtnCls}>
                      {forgotLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      <span>{forgotLoading ? 'Đang xử lý...' : 'Xác Minh OTP & Đổi Mật Khẩu'}</span>
                    </button>
                  </form>
                )}

                {(forgotStep === 'unlinked' || forgotStep === 'not_found') && (
                  <div className="space-y-3.5">
                    <div className="p-3.5 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs text-[#92400E] dark:text-amber-200 space-y-2">
                      <p className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          {forgotStep === 'not_found'
                            ? 'Không tìm thấy tài khoản trên hệ thống'
                            : 'Chưa thể tự khôi phục qua Email OTP'}
                        </span>
                      </p>
                      <p className="leading-relaxed">
                        {forgotNotice || 'Tài khoản này chưa liên kết hoặc chưa xác minh email khôi phục.'}
                      </p>
                      <p className="font-semibold text-[#0F172A] dark:text-zinc-100">
                        Liên hệ Giáo viên ({BRAND_INFO.teacherName}) để đặt lại mật khẩu mặc định (
                        <code className="px-1.5 py-0.5 rounded bg-white dark:bg-zinc-900 border border-amber-200 dark:border-zinc-700 font-mono">123456</code>
                        ).
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <a
                        href={BRAND_INFO.phoneHref}
                        className="flex items-center justify-center gap-1.5 p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-zinc-700 text-[#0369A1] dark:text-[#38BDF8] font-semibold hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        <span>Zalo: {BRAND_INFO.phoneDisplay}</span>
                      </a>
                      <a
                        href={BRAND_INFO.facebookUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-1.5 p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 font-semibold hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                        <span>Facebook {BRAND_INFO.teacherName}</span>
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setForgotStep('username');
                        setForgotError('');
                        setForgotNotice('');
                      }}
                      className="w-full py-2 rounded-md bg-[#F1F5F9] dark:bg-zinc-800 text-[#334155] dark:text-zinc-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors"
                    >
                      Thử lại tên tài khoản khác
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setForgotError('');
                  }}
                  className="w-full py-2 rounded-md border border-[#E2E8F0] dark:border-zinc-700 text-xs font-semibold text-[#475569] dark:text-zinc-300 hover:bg-[#F8FAFC] dark:hover:bg-zinc-800 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Quay lại Đăng nhập</span>
                </button>
              </div>
            ) : authMode === 'guest' ? (
              <div className="space-y-4">
                <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                  Tài khoản Khách
                </h1>

                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-zinc-800 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className="py-2 rounded-md text-[#475569] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-zinc-100 transition-colors"
                  >
                    Đăng Nhập Học Viên
                  </button>
                  <button
                    type="button"
                    className="py-2 rounded-md bg-[#0369A1] dark:bg-[#0284C7] text-white"
                  >
                    Đăng Ký Khách
                  </button>
                </div>

                <div className="px-3 py-2.5 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-md text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  Tài khoản Khách chỉ mở <b>Đề Thực Chiến &amp; Mock Test</b> (không bao gồm Daily Zone, Đấu Trường và lớp nội bộ).
                </div>

                {guestError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-md text-xs text-[#B91C1C] dark:text-rose-300 font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{guestError}</span>
                  </div>
                )}

                <form onSubmit={handleGuestRegisterSubmit} className="space-y-3.5">
                  <div>
                    <label htmlFor="guest-name" className="block text-xs font-semibold text-[#334155] dark:text-zinc-300 mb-1.5">
                      Họ và tên *
                    </label>
                    <input
                      id="guest-name"
                      type="text"
                      required
                      value={guestName}
                      onChange={e => setGuestName(e.target.value)}
                      placeholder="VD: Nguyễn Minh Anh"
                      className={inputBaseCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="guest-username" className="block text-xs font-semibold text-[#334155] dark:text-zinc-300 mb-1.5">
                      Tên đăng nhập (không dấu) *
                    </label>
                    <input
                      id="guest-username"
                      type="text"
                      required
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={guestUsername}
                      onChange={e => setGuestUsername(e.target.value)}
                      placeholder="VD: khach_minhanh"
                      className={inputBaseCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="guest-password" className="block text-xs font-semibold text-[#334155] dark:text-zinc-300 mb-1.5">
                      Mật khẩu *
                    </label>
                    <input
                      id="guest-password"
                      type="password"
                      required
                      value={guestPassword}
                      onChange={e => setGuestPassword(e.target.value)}
                      placeholder="Tối thiểu 4 ký tự"
                      className={inputBaseCls}
                    />
                  </div>
                  <button type="submit" disabled={guestLoading} className={primaryBtnCls}>
                    {guestLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                    <span>{guestLoading ? 'Đang tạo tài khoản...' : 'Tạo Tài Khoản Khách & Xem Đề'}</span>
                  </button>
                </form>
              </div>
            ) : (
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] mb-4">
                  Đăng nhập
                </h1>

                <div className="grid grid-cols-2 gap-1 p-1 mb-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-zinc-800 text-xs font-semibold">
                  <button
                    type="button"
                    className="py-2 rounded-md bg-[#0369A1] dark:bg-[#0284C7] text-white"
                  >
                    Đăng Nhập Học Viên
                  </button>
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => {
                      setAuthMode('guest');
                      setGuestError('');
                      setAuthError?.('');
                    }}
                    className="py-2 rounded-md text-[#475569] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-zinc-100 transition-colors disabled:opacity-50"
                  >
                    Tài Khoản Khách
                  </button>
                </div>

                {authError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-md text-xs text-[#B91C1C] dark:text-rose-300 mb-4 space-y-1">
                    <div className="flex items-start gap-2 font-semibold">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{authError}</span>
                    </div>
                    <p className="text-xs text-[#991B1B] dark:text-rose-200/80 pl-6 leading-relaxed">
                      Kiểm tra lại Caps Lock, tắt gõ dấu tiếng Việt ở ô username.
                    </p>
                  </div>
                )}

                {rememberedLogins.length > 0 && (
                  <div className="mb-4 pb-3.5 border-b border-[#E2E8F0] dark:border-zinc-800 space-y-2">
                    <p className="text-xs font-semibold text-[#475569] dark:text-zinc-400 flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                      <span>Tài khoản đã lưu:</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {rememberedLogins.map(item => {
                        const isSelected = authForm.username?.trim().toLowerCase() === item.username.toLowerCase();
                        return (
                          <div
                            key={item.username}
                            className={`inline-flex items-center gap-1 rounded-md border text-xs font-medium max-w-full min-w-0 overflow-hidden ${
                              isSelected
                                ? 'bg-[#F0F9FF] dark:bg-[#0C4A6E]/35 border-[#BAE6FD] dark:border-[#0369A1]/60 text-[#0369A1] dark:text-[#38BDF8]'
                                : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onSelectRememberedLogin?.(item)}
                              className="px-2 py-1 flex items-center gap-1.5 min-w-0 max-w-full hover:opacity-80"
                            >
                              <span className="truncate max-w-[100px]">{item.name || item.username}</span>
                              <span className="font-mono text-[#475569] dark:text-zinc-400 truncate max-w-[85px]">
                                @{item.username}
                              </span>
                            </button>
                            {onRemoveRememberedLogin && (
                              <button
                                type="button"
                                onClick={() => onRemoveRememberedLogin(item.username)}
                                className="pr-1.5 pl-0.5 py-1 text-[#475569] dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors shrink-0"
                                title={`Xóa tài khoản đã lưu ${item.username}`}
                                aria-label={`Xóa tài khoản đã lưu ${item.username}`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <form onSubmit={handleAuthSubmit} autoComplete="on" className="space-y-4">
                  <div>
                    <label htmlFor="login-username" className="block text-xs font-semibold text-[#334155] dark:text-zinc-300 mb-1.5">
                      Tên đăng nhập
                    </label>
                    <input
                      id="login-username"
                      name="username"
                      type="text"
                      required
                      disabled={authLoading}
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="Nhập username"
                      value={authForm.username}
                      onChange={e => {
                        if (authError) setAuthError?.('');
                        setAuthForm({ ...authForm, username: e.target.value });
                      }}
                      className={inputBaseCls}
                    />
                  </div>

                  <div>
                    <label htmlFor="login-password" className="block text-xs font-semibold text-[#334155] dark:text-zinc-300 mb-1.5">
                      Mật khẩu
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        name="password"
                        type={showAuthPass ? 'text' : 'password'}
                        required
                        disabled={authLoading}
                        autoComplete="current-password"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder="Nhập mật khẩu"
                        value={authForm.password}
                        onChange={e => {
                          if (authError) setAuthError?.('');
                          setAuthForm({ ...authForm, password: e.target.value });
                        }}
                        className={`${inputBaseCls} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowAuthPass(v => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#475569] dark:text-zinc-400 hover:text-[#0369A1] dark:hover:text-[#38BDF8]"
                        tabIndex={-1}
                        aria-label={showAuthPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {showAuthPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    {setRememberPassword && (
                      <label className="flex items-center gap-2 text-xs font-medium text-[#334155] dark:text-zinc-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          disabled={authLoading}
                          checked={Boolean(rememberPassword)}
                          onChange={e => setRememberPassword(e.target.checked)}
                          className="w-4 h-4 rounded accent-[#0369A1] dark:accent-[#38BDF8]"
                        />
                        <span>Nhớ tài khoản &amp; mật khẩu</span>
                      </label>
                    )}
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={openForgotPasswordMode}
                      className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline ml-auto disabled:opacity-50"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>

                  <button type="submit" disabled={authLoading} className={primaryBtnCls}>
                    {authLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>
                          {authLoadingStage === 'syncing'
                            ? 'Đang đồng bộ dữ liệu...'
                            : 'Đang xác thực đăng nhập...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>Đăng Nhập Hệ Thống</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                <p className="mt-5 pt-4 border-t border-[#E2E8F0] dark:border-zinc-800 text-xs text-[#475569] dark:text-zinc-400 text-center">
                  Tài khoản Học viên và Giáo viên do trung tâm cấp.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Contact Footer */}
      <footer className="bg-white dark:bg-[#18181B] text-[#334155] dark:text-zinc-300 border-t border-[#E2E8F0] dark:border-zinc-800 px-4 sm:px-6 py-7 sm:py-8">
        <BrandContactFooter variant="full" />
      </footer>
    </div>
  );
}
