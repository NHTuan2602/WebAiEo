import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  Coins,
  Lock,
  RotateCcw,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sprout,
  Star,
  Trophy,
  Truck,
  Users,
  X
} from 'lucide-react';
import {
  ESSAY_TOWN_ZONES
} from '../constants/essayTownData';
import EssayTownIsoMap, { ChibiAvatarSvg } from '../components/essaytown/EssayTownIsoMap';
import EssayTownShopPanel from '../components/essaytown/EssayTownShopPanel';
import EssayTownTranslationPanel from '../components/essaytown/EssayTownTranslationPanel';
import {
  EssayTownEssayBookPanel,
  EssayTownFriendsPanel,
  EssayTownTournamentPanel,
  EssayTownWardrobePanel
} from '../components/essaytown/EssayTownSocialAndEvents';

// ==========================================
// ESSAYTOWN v2 MAIN PAGE
// Township Single-Map Gameplay + Animal Crossing Cozy Style
// - ZERO polling / ZERO passive AFK income
// - 1 Level = 1 Completed & Delivered Essay (12 essays in Zone 1)
// - Admin / Teacher full test access + Reset test town (Lv.1)
// - Super Admin toggle for studentAccess (Coming Soon lock)
// - Privacy-safe friend visiting + seed-only gifting (0 Xu)
// Zero em-dash policy in all strings.
// ==========================================

export default function EssayTown({
  currentUser = null,
  onBack = null,
  onStudentAccessChanged = null,
  showToast = null
}) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [lockedForUser, setLockedForUser] = useState(false);
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // null | 'book' | 'shop' | 'wardrobe' | 'friends' | 'event' | 'zone'
  const [shopTab, setShopTab] = useState('market');
  const [zoneModalId, setZoneModalId] = useState('zone_2');
  const [selectedEssayId, setSelectedEssayId] = useState('z1_e01_education');
  const [selectedSentenceId, setSelectedSentenceId] = useState('');
  const [lastGrade, setLastGrade] = useState(null);
  const [visitingTown, setVisitingTown] = useState(null);
  const [visitMeta, setVisitMeta] = useState(null);
  const [onboardingAvatar, setOnboardingAvatar] = useState({
    gender: 'female',
    skin: 'light',
    hairStyle: 'bob',
    hairColor: 'brown',
    outfit: 'farmer',
    accessory: 'none'
  });

  const translationRef = useRef(null);
  const onStudentAccessChangedRef = useRef(onStudentAccessChanged);
  const showToastRef = useRef(showToast);
  useEffect(() => { onStudentAccessChangedRef.current = onStudentAccessChanged; }, [onStudentAccessChanged]);
  useEffect(() => { showToastRef.current = showToast; }, [showToast]);

  const notify = useCallback((msg, type = 'success') => {
    if (showToastRef.current) showToastRef.current(msg, type);
  }, []);

  const fetchJson = useCallback(async (url, opts = {}) => {
    const res = await fetch(url, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok && Boolean(data?.ok), data };
  }, []);

  const loadState = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    const { status, ok, data } = await fetchJson('/api/sync/essaytown/state', { method: 'GET' });
    if (status === 403 && data?.code === 'ESSAYTOWN_LOCKED') {
      setLockedForUser(true);
      setLoading(false);
      return;
    }
    if (!ok) {
      setErrorMsg(data?.error || 'Không thể tải dữ liệu EssayTown.');
      setLoading(false);
      return;
    }
    setLockedForUser(false);
    setState(data);
    if (typeof data?.config?.studentAccess === 'boolean') {
      onStudentAccessChangedRef.current?.(data.config.studentAccess);
    }
    const essays = data?.essays || [];
    const firstActive = essays.find(e => e.unlocked && !e.delivered) || essays[0];
    if (firstActive) {
      setSelectedEssayId(firstActive.id);
      const nextS = (firstActive.sentences || []).find(s => Number(data?.profile?.sentenceScores?.[s.id] || 0) === 0) || firstActive.sentences?.[0];
      if (nextS) setSelectedSentenceId(nextS.id);
    }
    setLoading(false);
  }, [fetchJson]);

  useEffect(() => {
    loadState();
  }, [loadState, currentUser?.username]);

  const essays = useMemo(() => state?.essays || [], [state]);
  const profile = state?.profile || null;
  const stats = state?.stats || { townLevel: 1, totalCoins: 0, completedEssaysCount: 0, totalSeeds: 0 };
  const isStaff = Boolean(state?.viewer?.isStaff || currentUser?.role === 'teacher' || currentUser?.isSuperAdmin);
  const isSuperAdmin = Boolean(state?.viewer?.isSuperAdmin || currentUser?.isSuperAdmin);
  const studentAccess = Boolean(state?.config?.studentAccess);

  const activeEssay = useMemo(
    () => essays.find(e => e.id === selectedEssayId) || essays[0] || null,
    [essays, selectedEssayId]
  );

  const activeSentence = useMemo(() => {
    if (!activeEssay) return null;
    const list = activeEssay.sentences || [];
    return list.find(s => s.id === selectedSentenceId)
      || list.find(s => Number(profile?.sentenceScores?.[s.id] || 0) === 0)
      || list[0]
      || null;
  }, [activeEssay, selectedSentenceId, profile]);

  const activeProg = activeEssay?.progress || { scoredCount: 0, total: 8, allDone: false, delivered: false };
  const canDeliverActive = activeEssay?.unlocked && activeProg.allDone && !activeProg.delivered;

  const scrollToTranslation = useCallback(() => {
    setTimeout(() => translationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
  }, []);

  const handleCompleteOnboarding = async () => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/onboarding/complete', {
      method: 'POST',
      body: JSON.stringify({ avatar: onboardingAvatar })
    });
    setBusy(false);
    if (ok) {
      setState(prev => ({ ...prev, profile: data.profile }));
      notify('Chào mừng bạn đến với Thị trấn EssayTown!');
    }
  };

  const handleToggleStudentAccess = async () => {
    if (!isSuperAdmin) return;
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/admin/config', {
      method: 'POST',
      body: JSON.stringify({ studentAccess: !studentAccess })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Không thể cập nhật quyền truy cập.', 'error');
      return;
    }
    setState(prev => ({ ...prev, config: { ...prev.config, studentAccess: data.config.studentAccess } }));
    onStudentAccessChangedRef.current?.(data.config.studentAccess);
    notify(data.config.studentAccess ? 'Đã MỞ EssayTown cho học sinh.' : 'Đã KHÓA EssayTown (Coming Soon) cho học sinh.');
  };

  const handleResetTestTown = async () => {
    if (!isStaff) return;
    if (!window.confirm('Reset thị trấn test của bạn về Lv.1 (20 Xu, 2 hạt cà chua, 0/12 bài)?')) return;
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/admin/reset-test', { method: 'POST' });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Lỗi reset thị trấn test.', 'error');
      return;
    }
    setState(data);
    setVisitingTown(null);
    setSelectedEssayId('z1_e01_education');
    setSelectedSentenceId(data.essays?.[0]?.sentences?.[0]?.id || '');
    setLastGrade(null);
    notify('Đã reset thị trấn test về Lv.1.');
  };

  const handleSubmitSentence = async (sentenceId, text) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      body: JSON.stringify({ sentenceId, text })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Lỗi chấm câu.', 'error');
      return null;
    }
    setState(prev => ({
      ...prev,
      profile: data.profile,
      stats: data.stats,
      essays: data.essays || prev.essays
    }));
    setLastGrade({ grade: data.grade, coinDelta: data.coinDelta || 0 });
    if (data.bonusSeed) notify(`Gieo hạt thành công: +1 hạt giống!`);
    else if (data.bonusProduct) notify(`Chế biến xong: +1 nông sản vào kho!`);
    else if (data.coinDelta > 0) notify(`+${data.coinDelta} Xu!`);
    return data;
  };

  const handleBuyHint = async (sentenceId, hintType) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/hints/buy', {
      method: 'POST',
      body: JSON.stringify({ sentenceId, hintType })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Không thể mở gợi ý.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    if (data.isFreeRescue) notify('Đã mở câu mẫu cứu trợ miễn phí!');
  };

  const handleDeliverOrder = async (essayId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/orders/deliver', {
      method: 'POST',
      body: JSON.stringify({ essayId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Chưa thể giao đơn hàng.', 'error');
      return;
    }
    setState(prev => ({
      ...prev,
      profile: data.profile,
      stats: data.stats,
      essays: data.essays || prev.essays
    }));
    const bonusTxt = data.qualityBonus > 0 ? ` (gồm +${data.qualityBonus} Xu thưởng chất lượng Band 8+)` : '';
    notify(`Giao hàng thành công! +${data.totalAdded} Xu${bonusTxt} · Lên Lv.${data.townLevel}!`);
    setActiveModal(null);
  };

  const handleUnlockEssay = async (essayId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/essays/unlock', {
      method: 'POST',
      body: JSON.stringify({ essayId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Chưa đủ điều kiện mở khóa bài luận.', 'error');
      return;
    }
    setState(prev => ({
      ...prev,
      profile: data.profile,
      stats: data.stats || prev.stats,
      essays: data.essays || prev.essays
    }));
    setSelectedEssayId(essayId);
    const found = (data.essays || []).find(e => e.id === essayId);
    if (found?.sentences?.[0]) setSelectedSentenceId(found.sentences[0].id);
    setActiveModal(null);
    scrollToTranslation();
    notify(`Đã mở khóa ${found?.shortTitle || 'bài luận mới'}!`);
  };

  const handleUnlockZone = async (zoneId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/zones/unlock', {
      method: 'POST',
      body: JSON.stringify({ zoneId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Chưa đủ điều kiện mở vùng.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    setActiveModal(null);
    notify('Chúc mừng! Bạn đã mở khóa vùng đất mở rộng mới!');
  };

  const handleBuyShopItem = async (itemType, itemId, qty = 1) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/shop/buy', {
      method: 'POST',
      body: JSON.stringify({ itemType, itemId, qty })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Chưa đủ Xu mua vật phẩm.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    notify('Mua thành công!');
  };

  const handleSellProduct = async (productId, qty = 1) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/market/sell', {
      method: 'POST',
      body: JSON.stringify({ productId, qty })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Không thể bán nông sản.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    notify(`Đã bán hàng: +${data.earned} Xu!`);
  };

  const handleSaveAvatar = async (avatar) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/profile/avatar', {
      method: 'POST',
      body: JSON.stringify({ avatar })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Không thể lưu tạo hình.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile }));
    notify('Đã lưu nhân vật mới!');
  };

  const handleAddFriend = async (friendCode) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/friends/add', {
      method: 'POST',
      body: JSON.stringify({ friendCode })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Không tìm thấy mã kết bạn.', 'error');
      return false;
    }
    setState(prev => ({
      ...prev,
      profile: data.profile,
      friends: prev.friends.some(f => f.friendCode === data.friend.friendCode)
        ? prev.friends
        : [...prev.friends, data.friend]
    }));
    notify(`Đã kết bạn với ${data.friend.displayName}!`);
    return true;
  };

  const handleVisitTown = async (friendCode) => {
    setBusy(true);
    const { ok, data } = await fetchJson(`/api/sync/essaytown/visit/${encodeURIComponent(friendCode)}`);
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Không thể ghé thăm thị trấn.', 'error');
      return;
    }
    setVisitingTown(data.town);
    setVisitMeta({
      canGiftSeedToday: data.canGiftSeedToday,
      alreadyGiftedToday: data.alreadyGiftedToday,
      giftSeedsUsedToday: data.giftSeedsUsedToday,
      maxGiftSeedsPerDay: data.maxGiftSeedsPerDay
    });
    setActiveModal(null);
  };

  const handleGiftSeedToFriend = async () => {
    if (!visitingTown?.friendCode) return;
    setBusy(true);
    const { ok, data } = await fetchJson(
      `/api/sync/essaytown/visit/${encodeURIComponent(visitingTown.friendCode)}/gift-seed`,
      { method: 'POST' }
    );
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Không thể gửi tặng hạt giống.', 'error');
      return;
    }
    setState(prev => ({
      ...prev,
      profile: data.profile,
      stats: data.stats || prev.stats,
      giftQuota: {
        ...prev.giftQuota,
        usedToday: data.giftSeedsUsedToday
      }
    }));
    setVisitMeta(prev => ({
      ...prev,
      canGiftSeedToday: false,
      alreadyGiftedToday: true,
      giftSeedsUsedToday: data.giftSeedsUsedToday
    }));
    notify('Đã tặng +1 Hạt giống cho bạn và nhận +1 Hạt giống cảm ơn (0 Xu)!');
  };

  const handleCopyCode = (code) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    notify(`Đã sao chép mã: ${code}`);
  };

  const handleCreateTournament = async (payload) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/tournaments', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Không tạo được giải đấu.', 'error');
      return false;
    }
    setState(prev => ({ ...prev, tournaments: [data.tournament, ...(prev.tournaments || [])] }));
    notify('Đã phát động giải đấu mới!');
    return true;
  };

  const handleTournamentAction = async (url, body = null) => {
    setBusy(true);
    const { ok, data } = await fetchJson(url, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Thao tác giải đấu thất bại.', 'error');
      return null;
    }
    if (data.tournament) {
      setState(prev => ({
        ...prev,
        tournaments: (prev.tournaments || []).map(t => (t.id === data.tournament.id ? data.tournament : t))
      }));
    }
    return data;
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-bold text-[#4e342e] dark:text-[#A1A1AA]">
        Đang tải Thị trấn EssayTown v2...
      </div>
    );
  }

  if (lockedForUser) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="rounded-2xl border-2 border-[#4e342e]/25 bg-[#fff8e7] dark:bg-[#18181B] p-8 text-center space-y-4">
          <Lock className="w-10 h-10 mx-auto text-amber-600" />
          <h1 className="text-2xl font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">EssayTown - Coming Soon</h1>
          <p className="text-xs sm:text-sm text-[#6d4c41] dark:text-[#A1A1AA]">
            Thị trấn đang được Admin &amp; Giáo viên kiểm thử nội bộ trước khi mở cho học sinh.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0369A1] text-white text-xs font-bold"
          >
            <ChevronLeft className="w-4 h-4" /> Quay lại
          </button>
        </div>
      </div>
    );
  }

  if (errorMsg || !profile) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-3">
        <p className="text-sm font-bold text-rose-600">{errorMsg || 'Lỗi tải EssayTown.'}</p>
        <button type="button" onClick={loadState} className="px-4 py-2 rounded-xl bg-[#0369A1] text-white text-xs font-bold">
          Thử lại
        </button>
      </div>
    );
  }

  const mapTownData = visitingTown || profile;
  const zoneModalMeta = ESSAY_TOWN_ZONES.find(z => z.id === zoneModalId) || ESSAY_TOWN_ZONES[1];

  return (
    <div className="max-w-[1440px] mx-auto px-2 sm:px-4 py-3 sm:py-4 space-y-3">
      {/* Warm Cozy Top HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-[#fff8e7] dark:bg-[#18181B] border-2 border-[#4e342e]/30 shadow-[0_3px_0_rgba(78,52,46,0.12)]">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#09090B] border-2 border-[#4e342e]/30 text-xs font-extrabold text-[#4e342e] dark:text-[#FAFAFA]"
          >
            <ChevronLeft className="w-4 h-4" /> Thoát
          </button>
          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fef0ca] border-2 border-[#4e342e]/35 text-xs font-extrabold text-[#4e342e] tabular-nums">
            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" /> Lv.{stats.townLevel}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fef0ca] border-2 border-[#4e342e]/35 text-xs font-extrabold text-[#4e342e] tabular-nums">
            <Coins className="w-3.5 h-3.5 text-amber-600" /> {stats.totalCoins} Xu
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-100 border-2 border-emerald-700/30 text-xs font-extrabold text-emerald-900 tabular-nums">
            <Sprout className="w-3.5 h-3.5" /> {stats.totalSeeds} hạt
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-100 border-2 border-sky-700/30 text-xs font-extrabold text-sky-900 tabular-nums">
            <BookOpen className="w-3.5 h-3.5" /> {stats.completedEssaysCount}/12 bài
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => setActiveModal('book')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fde047] hover:bg-yellow-300 border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e]">
            <BookOpen className="w-3.5 h-3.5" /> Sổ Bài Luận
          </button>
          <button type="button" onClick={() => { setShopTab('market'); setActiveModal('shop'); }} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#09090B] border-2 border-[#4e342e]/30 text-xs font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">
            <ShoppingBag className="w-3.5 h-3.5" /> Cửa Hàng
          </button>
          <button type="button" onClick={() => setActiveModal('wardrobe')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#09090B] border-2 border-[#4e342e]/30 text-xs font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">
            <Shirt className="w-3.5 h-3.5" /> Tủ Đồ
          </button>
          <button type="button" onClick={() => setActiveModal('friends')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#09090B] border-2 border-[#4e342e]/30 text-xs font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">
            <Users className="w-3.5 h-3.5" /> Bạn Bè
          </button>
          <button type="button" onClick={() => setActiveModal('event')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#09090B] border-2 border-[#4e342e]/30 text-xs font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">
            <Trophy className="w-3.5 h-3.5 text-amber-500" /> Đấu Giải
          </button>
          {isStaff && (
            <button
              type="button"
              disabled={busy}
              onClick={handleResetTestTown}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border-2 border-rose-400 text-xs font-extrabold text-rose-800"
              title="Reset thị trấn test của bạn về Lv.1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset thị trấn test (về Lv.1)
            </button>
          )}
          {isSuperAdmin && (
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleStudentAccess}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border-2 text-xs font-extrabold ${
                studentAccess
                  ? 'bg-emerald-100 border-emerald-600 text-emerald-900'
                  : 'bg-amber-100 border-amber-600 text-amber-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {studentAccess ? 'Học sinh: Đang MỞ' : 'Học sinh: Đang KHÓA'}
            </button>
          )}
        </div>
      </div>

      {/* Friend Visit Read-only Banner */}
      {visitingTown && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-sky-50 dark:bg-sky-950/35 border-2 border-sky-400 text-xs">
          <div className="flex items-center gap-3">
            <ChibiAvatarSvg avatar={visitingTown.avatar} size={42} />
            <div>
              <p className="font-extrabold text-[#0369A1] dark:text-[#38BDF8]">
                Đang thăm: {visitingTown.displayName} ({visitingTown.friendCode})
              </p>
              <p className="text-[#475569] dark:text-[#A1A1AA]">
                Lv.{visitingTown.townLevel} · {visitingTown.completedEssaysCount}/12 bài · {(visitingTown.unlockedFactories || []).length} xưởng · {(visitingTown.unlockedResidents || []).length} cư dân · Chế độ chỉ xem (ẩn toàn bộ bài viết bạn bè)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy || !visitMeta?.canGiftSeedToday}
              onClick={handleGiftSeedToFriend}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-45 text-white font-extrabold"
            >
              <Sprout className="w-4 h-4" />
              {visitMeta?.alreadyGiftedToday ? 'Đã tặng hôm nay' : 'Gửi tặng Hạt giống (+1 cho cả hai)'}
            </button>
            <button
              type="button"
              onClick={() => { setVisitingTown(null); setVisitMeta(null); }}
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#18181B] border border-slate-300 font-bold"
            >
              Về thị trấn của tôi
            </button>
          </div>
        </div>
      )}

      {/* Single Big Township World Map */}
      <EssayTownIsoMap
        town={mapTownData}
        essays={essays}
        activeEssayId={activeEssay?.id || ''}
        isVisitMode={Boolean(visitingTown)}
        onSelectBuilding={(b) => {
          setSelectedEssayId(b.essayId);
          const eObj = essays.find(e => e.id === b.essayId);
          if (eObj && !eObj.unlocked) setActiveModal('book');
          else scrollToTranslation();
        }}
        onSelectResident={(r) => {
          setSelectedEssayId(r.essayId);
          const eObj = essays.find(e => e.id === r.essayId);
          if (eObj && !eObj.unlocked) setActiveModal('book');
          else scrollToTranslation();
        }}
        onSelectShop={(t) => { setShopTab(t || 'seeds'); setActiveModal('shop'); }}
        onSelectTruck={() => {
          if (canDeliverActive) handleDeliverOrder(activeEssay.id);
          else { setShopTab('market'); setActiveModal('shop'); }
        }}
        onSelectZoneLock={(zId) => { setZoneModalId(zId); setActiveModal('zone'); }}
      />

      {/* Order Delivery Banner + Active Essay Translation Panel */}
      {!visitingTown && activeEssay && (
        <div ref={translationRef} className="space-y-3">
          {canDeliverActive && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border-2 border-emerald-500 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <p className="font-extrabold text-sm text-emerald-900 dark:text-emerald-200">
                  Sẵn sàng giao đơn hàng: {activeEssay.title}!
                </p>
                <p className="text-emerald-800 dark:text-emerald-300">
                  Đã hoàn tất {activeProg.scoredCount}/{activeProg.total} câu (TB {activeProg.avgScore}/10). Giao ngay để khánh thành công trình &amp; nhận +{activeEssay.deliverRewardCoins} Xu!
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDeliverOrder(activeEssay.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-extrabold shadow-sm"
              >
                <Truck className="w-4 h-4" /> Giao Đơn Hàng &amp; Khánh Thành
              </button>
            </div>
          )}

          {activeEssay.unlocked ? (
            <EssayTownTranslationPanel
              activeSentence={activeSentence}
              chain={activeEssay}
              coins={profile.coins}
              failCount={Number(profile.failCounts?.[activeSentence?.id] || 0)}
              isGrading={busy}
              lastGrade={lastGrade}
              onBuyHint={handleBuyHint}
              onSelectSentence={sid => { setSelectedSentenceId(sid); setLastGrade(null); }}
              onSubmitSentence={handleSubmitSentence}
              sentenceScores={profile.sentenceScores}
              sentenceTexts={profile.sentenceTexts}
              unlockedHints={profile.hintsUnlocked?.[activeSentence?.id] || []}
            />
          ) : (
            <div className="p-5 rounded-2xl bg-[#fff8e7] border-2 border-[#4e342e]/25 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-extrabold text-sm text-[#4e342e]">{activeEssay.title} (Chưa mở khóa)</p>
                <p className="text-[#6d4c41]">Cần hoàn thành bài trước đó và trả {activeEssay.unlockCost} Xu để mở.</p>
              </div>
              <button
                type="button"
                onClick={() => handleUnlockEssay(activeEssay.id)}
                className="px-4 py-2 rounded-xl bg-[#0F766E] text-white font-extrabold"
              >
                Mở khóa ({activeEssay.unlockCost} Xu)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Onboarding Avatar Creation Modal */}
      {!profile.onboardingDone && !visitingTown && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl border-2 border-[#4e342e] bg-[#fff8e7] p-6 space-y-4 text-center shadow-xl">
            <h2 className="text-xl font-extrabold text-[#4e342e]">Chào mừng đến EssayTown v2!</h2>
            <p className="text-xs text-[#6d4c41]">
              Không còn treo máy tự sinh tiền! <strong>1 Level = 1 Bài luận IELTS</strong>. Chọn nhân vật của bạn để bắt đầu từ Vùng 1 (12 bài luận, 7 nhà máy &amp; 5 cư dân Animal Crossing).
            </p>
            <div className="flex justify-center">
              <ChibiAvatarSvg avatar={onboardingAvatar} size={108} />
            </div>
            <div className="flex justify-center gap-2">
              {['female', 'male'].map(g => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setOnboardingAvatar(prev => ({ ...prev, gender: g }))}
                  className={`px-4 py-1.5 rounded-xl border-2 text-xs font-extrabold ${
                    onboardingAvatar.gender === g
                      ? 'bg-[#fde047] border-[#4e342e] text-[#4e342e]'
                      : 'bg-white border-[#4e342e]/25 text-[#6d4c41]'
                  }`}
                >
                  {g === 'female' ? 'Nhân vật Nữ' : 'Nhân vật Nam'}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleCompleteOnboarding}
              className="w-full py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-extrabold"
            >
              Bắt đầu xây dựng thị trấn!
            </button>
          </div>
        </div>
      )}

      {/* Generic Modal Shell */}
      {activeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[86vh] overflow-y-auto rounded-2xl border-2 border-[#4e342e] bg-white dark:bg-[#18181B] p-4 sm:p-6 space-y-4 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#4e342e]/20">
              <h2 className="text-base sm:text-lg font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">
                {activeModal === 'book' && 'Sổ Bài Luận Vùng 1 (12/12 Bài)'}
                {activeModal === 'shop' && 'Cửa Hàng Nông Trại'}
                {activeModal === 'wardrobe' && 'Tủ Đồ Nhân Vật'}
                {activeModal === 'friends' && 'Bạn Bè & Đi Thăm (Tặng Hạt Giống)'}
                {activeModal === 'event' && 'Đấu Giải Thị Trấn EssayTown'}
                {activeModal === 'zone' && zoneModalMeta.name}
              </h2>
              <button type="button" onClick={() => setActiveModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#27272A]">
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeModal === 'book' && (
              <EssayTownEssayBookPanel
                busy={busy}
                chains={essays}
                profile={profile}
                onDeliverOrder={handleDeliverOrder}
                onUnlockEssay={handleUnlockEssay}
                onRewriteSentence={(eid, sid) => {
                  setSelectedEssayId(eid);
                  setSelectedSentenceId(sid);
                  setLastGrade(null);
                  setActiveModal(null);
                  scrollToTranslation();
                }}
              />
            )}
            {activeModal === 'shop' && (
              <EssayTownShopPanel
                busy={busy}
                initialTab={shopTab}
                profile={profile}
                onBuyItem={handleBuyShopItem}
                onSellProduct={handleSellProduct}
              />
            )}
            {activeModal === 'wardrobe' && (
              <EssayTownWardrobePanel busy={busy} profile={profile} onSaveAvatar={handleSaveAvatar} />
            )}
            {activeModal === 'friends' && (
              <EssayTownFriendsPanel
                busy={busy}
                friends={state?.friends || []}
                giftQuota={state?.giftQuota}
                profile={profile}
                onAddFriend={handleAddFriend}
                onCopyCode={handleCopyCode}
                onVisitTown={handleVisitTown}
              />
            )}
            {activeModal === 'event' && (
              <EssayTownTournamentPanel
                busy={busy}
                chains={essays}
                isStaff={isStaff}
                tournaments={state?.tournaments || []}
                onCreateTournament={handleCreateTournament}
                onSetStatus={(id, status) => handleTournamentAction(`/api/sync/essaytown/tournaments/${id}/status`, { status })}
                onStartTournament={id => handleTournamentAction(`/api/sync/essaytown/tournaments/${id}/start`)}
                onSubmitTournamentSentence={(id, sid, text) => handleTournamentAction(`/api/sync/essaytown/tournaments/${id}/submit-sentence`, { sentenceId: sid, text })}
                onFinalizeTournament={id => handleTournamentAction(`/api/sync/essaytown/tournaments/${id}/finalize`)}
              />
            )}
            {activeModal === 'zone' && (
              <div className="space-y-3 text-xs sm:text-sm text-[#4e342e] dark:text-[#FAFAFA]">
                <p>{zoneModalMeta.desc}</p>
                <div className="p-3.5 rounded-xl bg-[#fff8e7] border border-amber-300 space-y-1 text-xs">
                  <p>Điều kiện bài luận: <strong>{stats.completedEssaysCount}/{zoneModalMeta.requiredEssays || 12} bài Vùng 1</strong></p>
                  <p>Chi phí mở rộng: <strong>{zoneModalMeta.unlockCost} Xu</strong> (hiện có {profile.coins} Xu)</p>
                </div>
                <button
                  type="button"
                  disabled={busy || profile.unlockedZones.includes(zoneModalMeta.id)}
                  onClick={() => handleUnlockZone(zoneModalMeta.id)}
                  className="w-full py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-45 text-white text-xs font-extrabold"
                >
                  {profile.unlockedZones.includes(zoneModalMeta.id) ? 'Đã mở khóa vùng này' : `Mở khóa ${zoneModalMeta.name}`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
