import { useState, useEffect, useRef } from 'react';
import {
  Bell,
  BookOpen,
  Camera,
  CheckCheck,
  Gamepad2,
  Key,
  LogOut,
  Megaphone,
  Mic,
  Moon,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  Sprout,
  Sun,
  Ticket,
  Trash2,
  UserCheck,
  X
} from 'lucide-react';
import { BRAND_INFO } from '../../constants/brandInfo';
import { getRealExamCredits } from '../../constants/profileCustomization';
import AppleSegmentedControl from './AppleSegmentedControl';
import UserAvatarBadge from './UserAvatarBadge';
import VipMemberName from './VipMemberName';

export default function Navbar({
  currentUser,
  dailySpeakingPendingCount = 0,
  darkMode,
  essayTownStudentAccess = false,
  handleLogout,
  notifications = [],
  onDismissNotifications = null,
  onMarkNotificationsRead,
  onOpenAccountSecurity,
  onOpenNotificationTarget,
  onOpenRealExamPricing = null,
  onOpenSpeakingDaily,
  openMemberProfile,
  openStudentGamePortal,
  onOpenEssayTown = null,
  onOpenCaseClosed = null,
  onOpenWorldHub = null,
  setDarkMode,
  setSelectedProfileStudent,
  setShowAvatarModal,
  setView,
  view
}) {
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const notifBoxRef = useRef(null);

  useEffect(() => {
    if (!showNotifMenu) return undefined;
    const handleClickOutside = (e) => {
      if (notifBoxRef.current && !notifBoxRef.current.contains(e.target)) {
        setShowNotifMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showNotifMenu]);

  if (view === 'AUTH') return null;
  const isTeacher = currentUser?.role === 'teacher';
  const isSuperAdmin = Boolean(currentUser?.isSuperAdmin || currentUser?.username === 'tuanpro123s');
  const myRealExamCredits = getRealExamCredits(currentUser);
  const notifList = Array.isArray(notifications) ? notifications : [];
  const unreadNotifCount = notifList.filter(n => !n?.isRead).length;
  const readNotifCount = notifList.filter(n => Boolean(n?.isRead)).length;
  const goToOwnProfile = () => {
    if (openMemberProfile) {
      openMemberProfile(currentUser?.username);
    } else {
      setSelectedProfileStudent(currentUser?.username);
      setView('STUDENT_PROFILE');
    }
  };

  const mobileTabCls = isActive =>
    `px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 border ${
      isActive
        ? 'bg-[#F0F9FF] dark:bg-[#0C4A6E]/35 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-[#0369A1]/60 font-bold'
        : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-zinc-300 border-[#E2E8F0] dark:border-zinc-800 hover:text-[#0F172A] dark:hover:text-zinc-100'
    }`;

  const activeNavId =
    view === 'SKILL_HUB' || view === 'SPEAKING_MODE'
      ? 'SKILL_HUB'
      : view === 'ESSAY_TOWN' || view === 'IELTS_WORLD_HUB'
      ? 'ESSAY_TOWN'
      : view === 'CASE_CLOSED'
      ? 'CASE_CLOSED'
      : view === 'TEACHER_DASHBOARD' || view === 'EXAM_BUILDER'
      ? 'TEACHER_DASHBOARD'
      : view;

  const isGuest = Boolean(currentUser?.isGuest && !isTeacher);

  const desktopNavItems = [
    {
      id: 'HOME',
      label: isGuest ? 'Đề Thực Chiến & Mock' : 'Đề Thi',
      icon: <BookOpen className="w-3.5 h-3.5 shrink-0" />,
      onClick: () => setView('HOME')
    },
    ...(!isGuest
      ? [
          {
            id: 'SKILL_HUB',
            label: 'Daily Zone',
            icon: <Mic className="w-3.5 h-3.5 shrink-0" />,
            onClick: () => setView('SKILL_HUB'),
            badge:
              !isTeacher && dailySpeakingPendingCount > 0 ? (
                <span
                  onClick={e => {
                    if (onOpenSpeakingDaily) {
                      e.stopPropagation();
                      onOpenSpeakingDaily();
                    }
                  }}
                  className="px-2 py-0.5 rounded-full bg-[#FEF3C7] dark:bg-amber-500/20 text-[#92400E] dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-xs font-bold"
                  title={`${dailySpeakingPendingCount} bài Speaking Daily chưa hoàn thành`}
                >
                  {dailySpeakingPendingCount} Daily
                </span>
              ) : null
          },
          {
            id: 'GAME_ARENA',
            label: 'Đấu Trường',
            icon: <Gamepad2 className="w-3.5 h-3.5 shrink-0" />,
            onClick: openStudentGamePortal
          },
          ...((Boolean(currentUser?.isSuperAdmin) || Boolean(essayTownStudentAccess))
            ? [
                {
                  id: 'ESSAY_TOWN',
                  label: 'EssayTown',
                  icon: <Sprout className="w-3.5 h-3.5 shrink-0" />,
                  onClick: () => (onOpenEssayTown ? onOpenEssayTown() : (onOpenWorldHub ? onOpenWorldHub() : setView('ESSAY_TOWN')))
                }
              ]
            : []),
          {
            id: 'CASE_CLOSED',
            label: 'Case Closed 9.0',
            title: 'Case Closed: Detective 9.0',
            icon: <Search className="w-3.5 h-3.5 shrink-0" />,
            onClick: () => (onOpenCaseClosed ? onOpenCaseClosed() : setView('CASE_CLOSED'))
          }
        ]
      : []),
    {
      id: 'STUDENT_PROFILE',
      label: isGuest ? 'Tài Khoản Khách' : 'Hồ Sơ Lớp',
      icon: <UserCheck className="w-3.5 h-3.5 shrink-0" />,
      onClick: goToOwnProfile
    },
    ...(isTeacher
      ? [
          {
            id: 'TEACHER_DASHBOARD',
            label: 'Quản Trị GV',
            icon: <ShieldAlert className="w-3.5 h-3.5 shrink-0" />,
            onClick: () => setView('TEACHER_DASHBOARD')
          }
        ]
      : [])
  ];

  return (
    <header className="apple-glass-nav bg-white/95 dark:bg-[#09090B]/95 backdrop-blur-xl border-b border-[#E2E8F0] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-100 sticky top-0 z-40 transition-colors">
      <div className="max-w-7xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-3">
        {/* Brand Lockup */}
        <div
          className="flex items-center gap-2.5 cursor-pointer shrink-0"
          onClick={() => setView(isTeacher ? 'TEACHER_DASHBOARD' : 'HOME')}
        >
          <img
            src={BRAND_INFO.avatarUrl}
            alt={BRAND_INFO.shortName}
            className="w-9 h-9 rounded-full object-cover border border-[#E2E8F0] dark:border-zinc-700 shrink-0 bg-white"
          />
          <div className="min-w-0">
            <span className="block font-bold text-sm sm:text-base tracking-tight text-[#0F172A] dark:text-[#FAFAFA] whitespace-nowrap leading-tight">
              {BRAND_INFO.shortName}
            </span>
          </div>
        </div>

        {/* Center Navigation */}
        <nav className="hidden lg:flex shrink-0" aria-label="Điều hướng chính">
          <AppleSegmentedControl
            items={desktopNavItems}
            activeId={activeNavId}
            tone="accent"
            ariaLabel="Điều hướng chính"
            containerClassName="gap-1 bg-[#F8FAFC] dark:bg-[#18181B] p-1 rounded-lg border border-[#E2E8F0] dark:border-zinc-800 text-xs font-semibold"
            buttonClassName="px-2.5 py-1.5"
          />
        </nav>

        {/* Right Utility Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href={BRAND_INFO.phoneHref}
            title={`Liên hệ: ${BRAND_INFO.phoneDisplay}`}
            className="hidden sm:inline-flex items-center gap-1.5 p-2 2xl:px-2.5 rounded-md text-xs font-semibold bg-[#F8FAFC] dark:bg-[#18181B] text-[#475569] dark:text-zinc-300 border border-[#E2E8F0] dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-[#0F172A] dark:hover:text-zinc-100 transition-colors shrink-0"
          >
            <Phone className="w-4 h-4 shrink-0" />
            <span className="hidden 2xl:inline whitespace-nowrap tabular-nums">{BRAND_INFO.phoneDisplay}</span>
          </a>
          <button
            type="button"
            onClick={() => setDarkMode(d => !d)}
            className="p-2 rounded-md text-xs font-semibold bg-[#F8FAFC] dark:bg-[#18181B] text-[#475569] dark:text-zinc-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors border border-[#E2E8F0] dark:border-zinc-800 shrink-0"
            title={darkMode ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            aria-label={darkMode ? 'Chế độ sáng' : 'Chế độ tối'}
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={goToOwnProfile}
              className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors border border-transparent hover:border-[#E2E8F0] dark:hover:border-zinc-700 text-left"
              title="Hồ sơ cá nhân"
            >
              <UserAvatarBadge user={currentUser} sizeClass="w-8 h-8" textClass="text-xs" rounded="rounded-md" />
              <div className="text-left text-xs hidden sm:block min-w-0">
                <p className="font-bold text-[#0F172A] dark:text-zinc-100 leading-tight truncate max-w-[140px] xl:max-w-[175px]">
                  <VipMemberName user={currentUser} badgeSize="xs" />
                </p>
                <p className={`text-xs leading-tight ${
                  isSuperAdmin
                    ? 'font-bold text-[#334155] dark:text-zinc-300 tracking-wide'
                    : 'font-medium text-[#475569] dark:text-zinc-400'
                }`}>
                  {isSuperAdmin ? 'ADMIN' : isTeacher ? 'Giáo viên' : isGuest ? 'Tài khoản khách' : 'Học viên'}
                </p>
              </div>
            </button>
            {!isTeacher && currentUser && (
              <div
                data-exam-credits-pill="true"
                className="inline-flex items-center rounded-md bg-[#F8FAFC] dark:bg-[#18181B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden shrink-0"
                title={`Số lượt mở đề: ${myRealExamCredits} lượt`}
              >
                <button
                  type="button"
                  onClick={() => onOpenRealExamPricing?.()}
                  className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
                  aria-label={`Số lượt làm đề có phí: ${myRealExamCredits} lượt. Mở bảng giá và combo`}
                >
                  <Ticket className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                  <span className="tabular-nums">{myRealExamCredits}</span>
                  <span className="hidden sm:inline font-medium text-[#475569] dark:text-zinc-400">lượt</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenRealExamPricing?.()}
                  aria-label="Mở bảng giá và mua thêm lượt Combo Thực Chiến"
                  title="Mua thêm lượt"
                  className="inline-flex items-center justify-center px-2 py-1.5 bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white border-l border-[#0369A1] dark:border-[#0284C7] transition-colors self-stretch"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowAvatarModal(true)}
              className="hidden sm:inline-flex p-2 rounded-md text-[#475569] dark:text-zinc-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#18181B]"
              title="Đổi ảnh đại diện"
            >
              <Camera className="w-4 h-4" />
            </button>
            {onOpenAccountSecurity && (
              <button
                type="button"
                onClick={() => onOpenAccountSecurity('password')}
                className="inline-flex p-2 rounded-md text-[#475569] dark:text-zinc-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors border border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#18181B]"
                title="Bảo mật tài khoản"
                aria-label="Đổi mật khẩu & Email OTP"
              >
                <Key className="w-4 h-4" />
              </button>
            )}
          </div>

          {(!isTeacher || isSuperAdmin || notifList.length > 0) && !isGuest && (
            <div className="relative shrink-0" ref={notifBoxRef}>
              <button
                type="button"
                onClick={() => setShowNotifMenu(v => !v)}
                className={`relative p-2 rounded-md transition-colors border shrink-0 ${
                  showNotifMenu || unreadNotifCount > 0
                    ? 'bg-[#F8FAFC] dark:bg-[#18181B] text-[#0F172A] dark:text-zinc-100 border-[#E2E8F0] dark:border-zinc-700'
                    : 'text-[#475569] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 border-transparent'
                }`}
                title="Thông báo"
                aria-label="Thông báo"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-rose-600 text-white text-xs font-bold flex items-center justify-center tabular-nums">
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </span>
                )}
              </button>

              {showNotifMenu && (
                <div className="apple-popover-origin fixed sm:absolute right-2 sm:right-0 top-16 sm:top-full sm:mt-2 w-[calc(100vw-1rem)] sm:w-96 bg-white dark:bg-[#18181B] rounded-lg shadow-md border border-[#E2E8F0] dark:border-zinc-800 z-50 overflow-hidden">
                  <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-zinc-900 border-b border-[#E2E8F0] dark:border-zinc-800 flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-[#0F172A] dark:text-zinc-100 flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-300" />
                        {isSuperAdmin ? `Thông báo hệ thống (${notifList.length})` : `Thông báo (${notifList.length})`}
                      </h4>
                      {unreadNotifCount > 0 && (
                        <p className="text-xs text-[#475569] dark:text-zinc-400">
                          {unreadNotifCount} chưa đọc
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {unreadNotifCount > 0 && onMarkNotificationsRead && (
                        <button
                          type="button"
                          onClick={() => onMarkNotificationsRead('all')}
                          className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline flex items-center gap-1 shrink-0"
                        >
                          <CheckCheck className="w-3.5 h-3.5" /> Đọc tất cả
                        </button>
                      )}
                      {notifList.length > 0 && onDismissNotifications && (
                        <button
                          type="button"
                          onClick={() => onDismissNotifications(readNotifCount > 0 ? 'read' : 'all')}
                          title={readNotifCount > 0 ? 'Xóa tin đã đọc' : 'Xóa tất cả'}
                          className="px-2 py-1 rounded-md bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-800 text-xs font-semibold inline-flex items-center gap-1 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                          {readNotifCount > 0 ? `Xóa tin cũ (${readNotifCount})` : 'Xóa hết'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-96 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-zinc-800">
                    {notifList.length === 0 ? (
                      <div className="py-8 px-4 text-center space-y-1.5">
                        <Bell className="w-6 h-6 text-slate-400 dark:text-zinc-600 mx-auto" />
                        <p className="text-xs font-medium text-[#475569] dark:text-zinc-400">Chưa có thông báo.</p>
                      </div>
                    ) : (
                      notifList.map(notif => {
                        const NIcon =
                          notif.type === 'exam' || notif.type === 'exercise'
                            ? BookOpen
                            : notif.type === 'game'
                            ? Gamepad2
                            : Megaphone;
                        const hasTarget = Boolean(
                          (notif.testId || notif.roomPin || notif.type === 'feedback' || notif.feedbackId) &&
                          onOpenNotificationTarget
                        );

                        return (
                          <div
                            key={notif.id}
                            onClick={() => {
                              if (!hasTarget) return;
                              setShowNotifMenu(false);
                              onOpenNotificationTarget(notif);
                            }}
                            className={`p-3.5 transition-colors ${hasTarget ? 'cursor-pointer hover:bg-[#F8FAFC] dark:hover:bg-zinc-800/60' : ''} ${
                              notif.isRead
                                ? 'bg-white dark:bg-[#18181B]'
                                : 'bg-[#F8FAFC] dark:bg-zinc-800/40'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="w-8 h-8 rounded-md bg-slate-100 dark:bg-zinc-800 text-[#475569] dark:text-zinc-300 border border-[#E2E8F0] dark:border-zinc-700 flex items-center justify-center shrink-0 mt-0.5">
                                <NIcon className="w-4 h-4" />
                              </span>
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-xs font-bold text-[#0F172A] dark:text-zinc-100 leading-snug">
                                    {!notif.isRead && (
                                      <span className="inline-block w-2 h-2 rounded-full bg-rose-600 mr-1.5 align-middle" />
                                    )}
                                    {notif.title}
                                  </p>
                                  {onDismissNotifications && (
                                    <button
                                      type="button"
                                      onClick={e => {
                                        e.stopPropagation();
                                        onDismissNotifications(notif.id);
                                      }}
                                      aria-label={`Xóa thông báo ${notif.title}`}
                                      title="Xóa"
                                      className="p-1 -mt-0.5 -mr-1 rounded-md text-[#475569] dark:text-zinc-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                                <p className="text-xs text-[#334155] dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                                  {notif.message}
                                </p>
                                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                                  <span className="text-xs text-[#475569] dark:text-zinc-400">
                                    {notif.createdByName || 'Giáo viên'} • {notif.createdAt}
                                  </span>
                                  <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                                    {!notif.isRead && onMarkNotificationsRead && (
                                      <button
                                        type="button"
                                        onClick={() => onMarkNotificationsRead(notif.id)}
                                        className="text-xs font-semibold text-[#475569] hover:text-[#0F172A] dark:text-zinc-300 dark:hover:text-white"
                                      >
                                        Đã đọc
                                      </button>
                                    )}
                                    {hasTarget && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setShowNotifMenu(false);
                                          onOpenNotificationTarget(notif);
                                        }}
                                        className="px-2.5 py-1 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors"
                                      >
                                        {notif.roomPin
                                          ? 'Vào phòng ngay'
                                          : notif.type === 'feedback' || notif.feedbackId
                                          ? 'Xem góp ý'
                                          : notif.type === 'exercise'
                                          ? 'Mở bài tập'
                                          : 'Mở đề thi'}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-md text-[#475569] dark:text-zinc-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-[#B91C1C] dark:hover:text-rose-400 transition-colors border border-transparent hover:border-rose-200 dark:hover:border-rose-800 shrink-0"
            title="Đăng xuất"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Quick Nav Strip */}
      <div className="lg:hidden bg-[#F8FAFC] dark:bg-[#09090B] border-t border-[#E2E8F0] dark:border-zinc-800 px-3 py-2 flex items-center gap-1.5 overflow-x-auto text-xs font-semibold">
        <button
          type="button"
          onClick={() => setView('HOME')}
          className={mobileTabCls(view === 'HOME')}
        >
          <BookOpen className="w-3.5 h-3.5" /> {isGuest ? 'Đề Thực Chiến & Mock' : 'Đề Thi'}
        </button>
        {!isGuest && (
          <button
            type="button"
            onClick={() => setView('SKILL_HUB')}
            className={mobileTabCls(view === 'SKILL_HUB' || view === 'SPEAKING_MODE')}
          >
            <Mic className="w-3.5 h-3.5" /> Daily Zone
          </button>
        )}
        {!isGuest && (
          <button
            type="button"
            onClick={openStudentGamePortal}
            className={mobileTabCls(view === 'GAME_ARENA')}
          >
            <Gamepad2 className="w-3.5 h-3.5" /> Đấu Trường
          </button>
        )}
        {!isGuest && (Boolean(currentUser?.isSuperAdmin) || Boolean(essayTownStudentAccess)) && (
          <button
            type="button"
            onClick={() => (onOpenEssayTown ? onOpenEssayTown() : (onOpenWorldHub ? onOpenWorldHub() : setView('ESSAY_TOWN')))}
            className={mobileTabCls(view === 'ESSAY_TOWN' || view === 'IELTS_WORLD_HUB')}
          >
            <Sprout className="w-3.5 h-3.5" /> EssayTown
          </button>
        )}
        {!isGuest && (
          <button
            type="button"
            onClick={() => (onOpenCaseClosed ? onOpenCaseClosed() : setView('CASE_CLOSED'))}
            className={mobileTabCls(view === 'CASE_CLOSED')}
          >
            <Search className="w-3.5 h-3.5" /> Case Closed: Detective 9.0
          </button>
        )}
        <button
          type="button"
          onClick={goToOwnProfile}
          className={mobileTabCls(view === 'STUDENT_PROFILE')}
        >
          <UserCheck className="w-3.5 h-3.5" /> {isGuest ? 'Tài Khoản Khách' : 'Hồ Sơ Lớp'}
        </button>
        {isTeacher && (
          <button
            type="button"
            onClick={() => setView('TEACHER_DASHBOARD')}
            className={mobileTabCls(view === 'TEACHER_DASHBOARD' || view === 'EXAM_BUILDER')}
          >
            <ShieldAlert className="w-3.5 h-3.5" /> Quản Trị GV
          </button>
        )}
      </div>
    </header>
  );
}
