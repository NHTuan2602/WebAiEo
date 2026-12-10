import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Check, RefreshCw, Search, Send, UserPlus, Users, X } from 'lucide-react';
import UserAvatarBadge from '../common/UserAvatarBadge';

export default function HostRoomInviteModal({
  isOpen = false,
  onClose,
  room = null,
  usersDb = {},
  classesDb = {},
  onHostAddStudents,
  onHostInviteStudents
}) {
  const [onlineUsernames, setOnlineUsernames] = useState([]);
  const [loadingOnline, setLoadingOnline] = useState(false);
  const [statusFilter, setStatusFilter] = useState('online'); // 'online' | 'not_joined' | 'all'
  const [classFilter, setClassFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const [invitedMap, setInvitedMap] = useState({});

  const fetchOnlineStudents = useCallback(async () => {
    setLoadingOnline(true);
    try {
      const res = await fetch('/api/sync/game/online-students', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (Array.isArray(data?.onlineUsernames)) {
          setOnlineUsernames(data.onlineUsernames);
        }
      }
    } catch {}
    setLoadingOnline(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    fetchOnlineStudents();
    const timer = setInterval(fetchOnlineStudents, 5000);
    return () => clearInterval(timer);
  }, [isOpen, fetchOnlineStudents]);

  const onlineLowerSet = useMemo(
    () => new Set((onlineUsernames || []).map(u => String(u || '').trim().toLowerCase()).filter(Boolean)),
    [onlineUsernames]
  );

  const inLobbyLowerSet = useMemo(() => {
    const set = new Set();
    Object.values(room?.lobbyPlayers || {}).forEach(lp => {
      if (lp?.username) set.add(String(lp.username).trim().toLowerCase());
    });
    return set;
  }, [room?.lobbyPlayers]);

  const classList = useMemo(
    () =>
      Object.values(classesDb || {})
        .filter(c => c && c.id && c.name)
        .sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi')),
    [classesDb]
  );

  const studentClassMap = useMemo(() => {
    const map = new Map();
    classList.forEach(cls => {
      (Array.isArray(cls.studentUsernames) ? cls.studentUsernames : []).forEach(uname => {
        const key = String(uname || '').trim().toLowerCase();
        if (!key) return;
        const arr = map.get(key) || [];
        arr.push({ id: cls.id, name: cls.name });
        map.set(key, arr);
      });
    });
    return map;
  }, [classList]);

  const allStudents = useMemo(() => {
    return Object.values(usersDb || {})
      .filter(
        u =>
          u &&
          u.username &&
          u.role !== 'teacher' &&
          !u.isSuperAdmin &&
          !u.isGuest &&
          !u.suspended &&
          u.status !== 'pending'
      )
      .map(u => {
        const uLower = String(u.username).trim().toLowerCase();
        const classes = studentClassMap.get(uLower) || [];
        return {
          ...u,
          uLower,
          isOnline: onlineLowerSet.has(uLower),
          isInLobby: inLobbyLowerSet.has(uLower),
          classes
        };
      })
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        if (a.isInLobby !== b.isInLobby) return a.isInLobby ? 1 : -1;
        return String(a.name || a.username).localeCompare(String(b.name || b.username), 'vi');
      });
  }, [usersDb, onlineLowerSet, inLobbyLowerSet, studentClassMap]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allStudents.filter(stu => {
      if (statusFilter === 'online' && !stu.isOnline) return false;
      if (statusFilter === 'not_joined' && stu.isInLobby) return false;
      if (classFilter !== 'all' && !stu.classes.some(c => c.id === classFilter)) return false;
      if (q) {
        const hay = `${stu.name || ''} ${stu.username || ''} ${stu.classes.map(c => c.name).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allStudents, statusFilter, classFilter, searchQuery]);

  if (!isOpen || !room?.pin) return null;

  const onlineNotJoined = filteredStudents.filter(s => s.isOnline && !s.isInLobby);
  const allFilteredNotJoined = filteredStudents.filter(s => !s.isInLobby);
  const totalOnlineCount = allStudents.filter(s => s.isOnline).length;
  const totalNotJoinedCount = allStudents.filter(s => !s.isInLobby).length;

  const runAdd = async (usernames, key) => {
    if (!onHostAddStudents || !usernames.length || busyKey) return;
    setBusyKey(key);
    try {
      await onHostAddStudents(room.pin, usernames);
    } finally {
      setBusyKey('');
    }
  };

  const runInvite = async (usernames, key, extra = {}) => {
    if (!onHostInviteStudents || (!usernames.length && !(extra.classIds || []).length) || busyKey) return;
    setBusyKey(key);
    try {
      const ok = await onHostInviteStudents(room.pin, { usernames, ...extra });
      if (ok) {
        setInvitedMap(prev => {
          const next = { ...prev };
          usernames.forEach(u => {
            next[String(u).toLowerCase()] = Date.now();
          });
          return next;
        });
      }
    } finally {
      setBusyKey('');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="host-room-invite-modal"
      className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden shadow-xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
              <span className="truncate">Thêm / Mời Học Viên — Phòng #{room.pin}</span>
            </h3>
            <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
              Thêm trực tiếp học viên đã đăng nhập vào phòng hoặc gửi lời mời bấm vào là vào thẳng không cần mật khẩu.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={fetchOnlineStudents}
              disabled={loadingOnline}
              title="Làm mới trạng thái online"
              className="p-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] hover:bg-slate-100 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loadingOnline ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="p-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] hover:bg-slate-100 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filters & Bulk Actions */}
        <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] dark:bg-[#09090B] border-b border-[#E2E8F0] dark:border-[#27272A] space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setStatusFilter('online')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  statusFilter === 'online'
                    ? 'bg-emerald-600 text-white'
                    : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                }`}
              >
                Đang online ({totalOnlineCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('not_joined')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  statusFilter === 'not_joined'
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                    : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                }`}
              >
                Chưa vào ({totalNotJoinedCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  statusFilter === 'all'
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                    : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA]'
                }`}
              >
                Tất cả ({allStudents.length})
              </button>
            </div>

            {classList.length > 0 && (
              <select
                value={classFilter}
                onChange={e => setClassFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
              >
                <option value="all">Tất cả lớp</option>
                {classList.map(cls => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            )}

            <div className="relative flex-1 min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Tìm tên hoặc @username..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs text-[#0F172A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="host-add-all-online-btn"
              disabled={onlineNotJoined.length === 0 || Boolean(busyKey)}
              onClick={() => runAdd(onlineNotJoined.map(s => s.username), 'bulk_add_online')}
              className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>
                {busyKey === 'bulk_add_online'
                  ? 'Đang thêm...'
                  : `Thêm tất cả đang online (${onlineNotJoined.length})`}
              </span>
            </button>
            <button
              type="button"
              data-testid="host-invite-all-filtered-btn"
              disabled={allFilteredNotJoined.length === 0 || Boolean(busyKey)}
              onClick={() =>
                runInvite(
                  allFilteredNotJoined.map(s => s.username),
                  'bulk_invite',
                  classFilter !== 'all' ? { classIds: [classFilter] } : {}
                )
              }
              className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] disabled:opacity-45 border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Bell className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                {busyKey === 'bulk_invite'
                  ? 'Đang gửi...'
                  : `Gửi lời mời (${allFilteredNotJoined.length})`}
              </span>
            </button>
          </div>
        </div>

        {/* Student List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2">
          {filteredStudents.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Users className="w-7 h-7 text-slate-400 dark:text-zinc-600 mx-auto" />
              <p className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
                {statusFilter === 'online'
                  ? 'Hiện chưa có học viên nào khác đang online.'
                  : 'Không tìm thấy học viên phù hợp.'}
              </p>
              {statusFilter === 'online' && allStudents.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('not_joined')}
                  className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
                >
                  Xem danh sách học viên chưa vào phòng →
                </button>
              )}
            </div>
          ) : (
            filteredStudents.map(stu => {
              const wasInvited = Boolean(invitedMap[stu.uLower]);
              return (
                <div
                  key={stu.username}
                  data-testid={`host-invite-row-${stu.username}`}
                  className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC]/70 dark:bg-[#09090B]/70"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="relative shrink-0">
                      <UserAvatarBadge user={stu} sizeClass="w-9 h-9" textClass="text-xs" rounded="rounded-md" />
                      <span
                        title={stu.isOnline ? 'Đang online' : 'Chưa online'}
                        className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#09090B] ${
                          stu.isOnline ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-zinc-600'
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                          {stu.name || stu.username}
                        </span>
                        <span className="text-[11px] font-mono text-[#64748B] dark:text-[#A1A1AA]">
                          @{stu.username}
                        </span>
                        {stu.isOnline && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                            Online
                          </span>
                        )}
                      </div>
                      {stu.classes.length > 0 && (
                        <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] truncate mt-0.5">
                          {stu.classes.map(c => c.name).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {stu.isInLobby ? (
                      <span className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Đã trong phòng
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => runAdd([stu.username], `add:${stu.username}`)}
                          className="px-2.5 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>{busyKey === `add:${stu.username}` ? 'Đang thêm...' : 'Thêm vào phòng'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => runInvite([stu.username], `inv:${stu.username}`)}
                          className="px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] disabled:opacity-45 border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                        >
                          <Send className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                          <span>{wasInvited ? 'Đã mời' : 'Gửi lời mời'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
