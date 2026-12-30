import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  Coins,
  Factory,
  Lock,
  ShieldCheck,
  Shirt,
  Star,
  Store,
  Trophy,
  Unlock,
  Users
} from 'lucide-react';
import { ESSAY_TOWN_CHAINS, findChainById } from '../constants/essayTownData';
import EssayTownIsoMap from '../components/essaytown/EssayTownIsoMap';
import EssayTownTranslationPanel from '../components/essaytown/EssayTownTranslationPanel';
import {
  EssayTownEssayBookPanel,
  EssayTownFriendsPanel,
  EssayTownMarketPanel,
  EssayTownTournamentPanel,
  EssayTownWardrobePanel
} from '../components/essaytown/EssayTownSocialAndEvents';

const ZONE_TO_CHAIN = {
  tomato_field: 'tomato_education',
  juice_factory: 'tomato_education',
  can_factory: 'tomato_education',
  delivery_truck: 'tomato_education',
  wheat_field: 'wheat_environment',
  bakery: 'wheat_environment'
};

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
  const [activeTab, setActiveTab] = useState('play'); // 'play' | 'book' | 'market' | 'wardrobe' | 'friends' | 'event'
  const [selectedChainId, setSelectedChainId] = useState('tomato_education');
  const [viewedRegionId, setViewedRegionId] = useState('tomato_education');
  const [selectedSentenceId, setSelectedSentenceId] = useState('');
  const [lastGrade, setLastGrade] = useState(null);
  const [busy, setBusy] = useState(false);
  const [visitingTown, setVisitingTown] = useState(null);
  const [visitMeta, setVisitMeta] = useState(null);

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
    onStudentAccessChanged?.(Boolean(data.studentAccess));
    setLoading(false);
  }, [fetchJson, onStudentAccessChanged]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const profile = state?.profile || null;
  const isStaff = Boolean(state?.isStaff || currentUser?.role === 'teacher' || currentUser?.isSuperAdmin);
  const activeChain = useMemo(() => findChainById(selectedChainId) || ESSAY_TOWN_CHAINS[0], [selectedChainId]);

  const activeSentence = useMemo(() => {
    if (!activeChain) return null;
    if (selectedSentenceId) {
      const found = activeChain.sentences.find(s => s.id === selectedSentenceId);
      if (found) return found;
    }
    const nextUnfinished = activeChain.sentences.find(s => !(profile?.sentenceScores?.[s.id] >= 1));
    return nextUnfinished || activeChain.sentences[0];
  }, [activeChain, selectedSentenceId, profile]);

  const handleToggleStudentAccess = async () => {
    if (!isStaff || busy) return;
    setBusy(true);
    const next = !state?.studentAccess;
    const { ok, data } = await fetchJson('/api/sync/essaytown/admin/config', {
      method: 'POST',
      body: JSON.stringify({ studentAccess: next })
    });
    setBusy(false);
    if (ok) {
      setState(prev => (prev ? { ...prev, studentAccess: Boolean(data.studentAccess) } : prev));
      onStudentAccessChanged?.(Boolean(data.studentAccess));
      showToast?.(data.studentAccess ? 'Đã MỞ EssayTown cho học sinh!' : 'Đã KHÓA EssayTown (chỉ Admin/GV)!', 'success');
    } else {
      showToast?.(data?.error || 'Không đổi được trạng thái.', 'error');
    }
  };

  const handleSubmitSentence = async (sentenceId, text) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      body: JSON.stringify({ sentenceId, text })
    });
    setBusy(false);
    if (!ok) {
      showToast?.(data?.error || 'Không chấm được câu.', 'error');
      return { ok: false };
    }
    setLastGrade(data);
    setState(prev => (prev ? { ...prev, profile: data.profile, stats: data.stats } : prev));
    if (data.grade?.passed) {
      showToast?.(`+${data.coinDelta} Xu (${data.grade.score}/10)!`, 'success');
      if (data.prevBest === 0) {
        const nextPending = activeChain.sentences.find(s => s.id !== sentenceId && !(data.profile?.sentenceScores?.[s.id] >= 1));
        if (nextPending) setSelectedSentenceId(nextPending.id);
      }
    }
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
      showToast?.(data?.error || 'Không mở được gợi ý.', 'error');
      return;
    }
    setState(prev => (prev ? { ...prev, profile: data.profile } : prev));
    showToast?.(data.freeRescue ? 'Đã mở Câu mẫu cứu trợ MIỄN PHÍ!' : 'Đã mở gợi ý!', 'success');
  };

  const handleSellProduct = async (productId, qty) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/market/sell', {
      method: 'POST',
      body: JSON.stringify({ productId, qty })
    });
    setBusy(false);
    if (ok) {
      setState(prev => (prev ? { ...prev, profile: data.profile } : prev));
      showToast?.(`Đã bán hàng: +${data.earned} Xu!`, 'success');
    } else {
      showToast?.(data?.error || 'Không bán được.', 'error');
    }
  };

  const handleUnlockChain = async (chainId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/chains/unlock', {
      method: 'POST',
      body: JSON.stringify({ chainId })
    });
    setBusy(false);
    if (ok) {
      setState(prev => (prev ? { ...prev, profile: data.profile, stats: data.stats || prev.stats } : prev));
      setSelectedChainId(chainId);
      setViewedRegionId(chainId);
      setSelectedSentenceId('');
      setActiveTab('play');
      showToast?.('Đã mở khóa vùng đất mới!', 'success');
    } else {
      showToast?.(data?.error || 'Chưa đủ Xu.', 'error');
    }
  };

  const handleSaveAvatar = async (avatar) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/profile/avatar', {
      method: 'POST',
      body: JSON.stringify({ avatar })
    });
    setBusy(false);
    if (ok) {
      setState(prev => (prev ? { ...prev, profile: data.profile } : prev));
      showToast?.(data.spentCoins > 0 ? `Đã mua & lưu tạo hình (-${data.spentCoins} Xu)!` : 'Đã lưu tạo hình nhân vật!', 'success');
    } else {
      showToast?.(data?.error || 'Không lưu được tạo hình.', 'error');
    }
  };

  const handleAddFriend = async (friendCode) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/friends/add', {
      method: 'POST',
      body: JSON.stringify({ friendCode })
    });
    setBusy(false);
    if (ok) {
      setState(prev => (prev ? { ...prev, friends: data.friends, profile: data.profile } : prev));
      showToast?.(`Đã kết bạn với ${friendCode}!`, 'success');
      return true;
    }
    showToast?.(data?.error || 'Không tìm thấy mã kết bạn.', 'error');
    return false;
  };

  const handleVisitTown = async (friendCode) => {
    setBusy(true);
    const { ok, data } = await fetchJson(`/api/sync/essaytown/visit/${encodeURIComponent(friendCode)}`, { method: 'GET' });
    setBusy(false);
    if (!ok) {
      showToast?.(data?.error || 'Không mở được nông trại bạn.', 'error');
      return;
    }
    setVisitingTown(data.town);
    setVisitMeta({
      alreadyRewardedToday: data.alreadyRewardedToday,
      rewardsUsedToday: data.rewardsUsedToday,
      maxRewardsPerDay: data.maxRewardsPerDay
    });
  };

  const handleClaimVisitReward = async () => {
    if (!visitingTown || busy) return;
    setBusy(true);
    const { ok, data } = await fetchJson(`/api/sync/essaytown/visit/${encodeURIComponent(visitingTown.friendCode)}/reward`, {
      method: 'POST'
    });
    setBusy(false);
    if (ok) {
      setState(prev => (prev ? { ...prev, profile: data.profile } : prev));
      setVisitMeta(prev => (prev ? { ...prev, alreadyRewardedToday: true, rewardsUsedToday: data.rewardsUsedToday } : prev));
      showToast?.(`Tặng sao thành công: +${data.rewardCoins} Xu!`, 'success');
    } else {
      showToast?.(data?.error || 'Không nhận được thưởng.', 'error');
    }
  };

  const handleCreateTournament = async (payload) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/tournaments/create', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    setBusy(false);
    if (ok) {
      await loadState();
      showToast?.('Đã phát động giải đấu mới!', 'success');
      return true;
    }
    showToast?.(data?.error || 'Không tạo được giải đấu.', 'error');
    return false;
  };

  const handleSetTournamentStatus = async (tid, status) => {
    setBusy(true);
    const { ok } = await fetchJson(`/api/sync/essaytown/tournaments/${tid}/status`, {
      method: 'POST',
      body: JSON.stringify({ status })
    });
    setBusy(false);
    if (ok) await loadState();
  };

  const handleStartTournament = async (tid) => {
    setBusy(true);
    const { ok, data } = await fetchJson(`/api/sync/essaytown/tournaments/${tid}/start`, { method: 'POST' });
    setBusy(false);
    if (ok) {
      await loadState();
      showToast?.('Đã bắt đầu tính giờ đấu giải!', 'success');
    } else {
      showToast?.(data?.error || 'Không vào được giải.', 'error');
    }
  };

  const handleSubmitTournamentSentence = async (tid, sentenceId, text) => {
    setBusy(true);
    const { ok, data } = await fetchJson(`/api/sync/essaytown/tournaments/${tid}/submit-sentence`, {
      method: 'POST',
      body: JSON.stringify({ sentenceId, text })
    });
    setBusy(false);
    if (!ok) {
      showToast?.(data?.error || 'Không nộp được câu.', 'error');
      return null;
    }
    setState(prev => (prev
      ? { ...prev, tournaments: prev.tournaments.map(t => (t.id === tid ? data.tournament : t)) }
      : prev));
    return data;
  };

  const handleFinalizeTournament = async (tid) => {
    setBusy(true);
    const { ok, data } = await fetchJson(`/api/sync/essaytown/tournaments/${tid}/finalize`, { method: 'POST' });
    setBusy(false);
    if (ok) {
      await loadState();
      showToast?.(`Đã tổng kết & phát thưởng cho ${data.paidCount} thí sinh!`, 'success');
    } else {
      showToast?.(data?.error || 'Không tổng kết được.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">
        Đang tải thị trấn EssayTown...
      </div>
    );
  }

  if (lockedForUser) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-6 text-center space-y-3">
          <Lock className="w-8 h-8 text-amber-500 mx-auto" />
          <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA]">EssayTown - Coming Soon</h1>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
            Chế độ thị trấn nông trại dịch bài luận IELTS 2.5D đang được Admin &amp; Giáo viên thử nghiệm nội bộ và sẽ sớm mở cho toàn bộ học viên.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-md bg-[#0369A1] text-white text-xs font-bold"
          >
            Quay lại
          </button>
        </div>
      </div>
    );
  }

  if (errorMsg || !profile) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-3">
        <p className="text-sm font-semibold text-rose-600">{errorMsg || 'Chưa tải được hồ sơ EssayTown.'}</p>
        <button type="button" onClick={loadState} className="px-4 py-2 rounded-md bg-[#0369A1] text-white text-xs font-bold">
          Thử lại
        </button>
      </div>
    );
  }

  const mapSource = visitingTown || {
    avatar: profile.avatar,
    buildingsBuilt: state.stats?.buildingsBuilt || ['tomato_field'],
    sentenceScores: profile.sentenceScores,
    unlockedChains: profile.unlockedChains
  };

  const floatingHud = (
    <div className="flex flex-wrap items-start justify-between gap-2">
      {/* Top-Left Warm Pill Badges */}
      <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto" data-et-interactive="true">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fff8e7]/95 hover:bg-[#fef3d6] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e] transition-transform active:translate-y-0.5"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Thoát</span>
        </button>

        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fff8e7]/95 border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]">
          <span className="w-5 h-5 rounded-full bg-[#fde047] border border-[#4e342e] flex items-center justify-center shrink-0">
            <Star className="w-3 h-3 fill-[#f59e0b] text-[#4e342e]" />
          </span>
          <span>Lv.{state.stats?.townLevel || 1}</span>
        </div>

        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fff8e7]/95 border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] tabular-nums shadow-[0_2px_0_#4e342e]">
          <span className="w-5 h-5 rounded-full bg-[#facc15] border border-[#4e342e] flex items-center justify-center shrink-0">
            <Coins className="w-3 h-3 text-[#4e342e]" />
          </span>
          <span>{profile.coins} Xu</span>
        </div>

        <div className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fef3d6]/95 border-2 border-[#4e342e] text-xs font-bold text-[#4e342e] shadow-[0_2px_0_#4e342e]">
          <span className="font-mono font-extrabold">{profile.friendCode}</span>
          <span className="opacity-60">·</span>
          <span>TB {state.stats?.avgScore || 0}/10</span>
        </div>

        {isStaff && (
          <button
            type="button"
            data-testid="essaytown-toggle-student-access"
            disabled={busy}
            onClick={handleToggleStudentAccess}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-extrabold border-2 border-[#4e342e] shadow-[0_2px_0_#4e342e] transition-transform active:translate-y-0.5 ${
              state.studentAccess
                ? 'bg-[#86efac] text-[#14532d]'
                : 'bg-[#fde68a] text-[#4e342e]'
            }`}
          >
            {state.studentAccess ? <Unlock className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            <span>{state.studentAccess ? 'Học sinh: Đang MỞ' : 'Học sinh: Đang KHÓA'}</span>
          </button>
        )}
      </div>

      {/* Top-Right Quick Game Action Pills */}
      {!visitingTown && (
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto" data-et-interactive="true">
          <button
            type="button"
            onClick={() => setActiveTab('wardrobe')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fff8e7]/95 hover:bg-[#fef3d6] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]"
            title="Nhân vật & Tủ đồ"
          >
            <Shirt className="w-3.5 h-3.5 text-[#d96b52]" />
            <span className="hidden sm:inline">Tủ đồ</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('friends')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fff8e7]/95 hover:bg-[#fef3d6] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]"
            title="Bạn bè & Đi thăm"
          >
            <Users className="w-3.5 h-3.5 text-[#0284c7]" />
            <span className="hidden sm:inline">Bạn bè</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('event')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fde047]/95 hover:bg-[#facc15] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]"
            title="Event Đấu giải"
          >
            <Trophy className="w-3.5 h-3.5 text-[#b45309]" />
            <span className="hidden sm:inline">Đấu giải</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 py-4 space-y-4">
      {/* Visit Mode Banner */}
      {visitingTown && (
        <div className="rounded-2xl bg-[#fff8e7] border-2 border-[#4e342e] p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-[0_3px_0_rgba(78,52,46,0.2)]">
          <div className="text-xs space-y-0.5 text-[#4e342e]">
            <p className="font-extrabold text-sm">
              Đang thăm thị trấn: {visitingTown.displayName} ({visitingTown.friendCode})
            </p>
            <p className="opacity-85">
              Lv.{visitingTown.townLevel} · {visitingTown.factoriesCount} nhà máy · TB {visitingTown.avgScore}/10 · {visitingTown.completedEssays} bài luận xong
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || visitMeta?.alreadyRewardedToday}
              onClick={handleClaimVisitReward}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#facc15] hover:bg-[#eab308] disabled:opacity-50 border-2 border-[#4e342e] text-[#4e342e] text-xs font-extrabold shadow-[0_2px_0_#4e342e]"
            >
              <Star className="w-3.5 h-3.5" />
              <span>{visitMeta?.alreadyRewardedToday ? 'Đã nhận thưởng hôm nay' : 'Tặng sao (+5 Xu)'}</span>
            </button>
            <button
              type="button"
              onClick={() => { setVisitingTown(null); setVisitMeta(null); }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fff8e7] hover:bg-[#f4e2b8] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Về thị trấn của tôi
            </button>
          </div>
        </div>
      )}

      {/* Full-Bleed Multi-Region Cozy Diorama Map with Floating Game HUD */}
      <EssayTownIsoMap
        activeRegionId={visitingTown
          ? (visitingTown.unlockedChains?.includes('wheat_environment') && viewedRegionId === 'wheat_environment' ? 'wheat_environment' : 'tomato_education')
          : viewedRegionId}
        activeZone={activeSentence?.buildingZone || 'tomato_field'}
        avatar={mapSource.avatar}
        buildingsBuilt={mapSource.buildingsBuilt}
        inventory={visitingTown ? {} : (profile.inventory || {})}
        isVisitMode={Boolean(visitingTown)}
        lastGradeScore={lastGrade?.grade?.score ?? null}
        onClickLockedZone={chainId => {
          if (visitingTown) return;
          setActiveTab('market');
          handleUnlockChain(chainId);
        }}
        onSelectRegion={regionId => {
          setViewedRegionId(regionId);
          if (!visitingTown && (regionId === 'tomato_education' || regionId === 'wheat_environment') && profile.unlockedChains.includes(regionId)) {
            setSelectedChainId(regionId);
            setSelectedSentenceId('');
            setLastGrade(null);
          }
        }}
        onSelectZone={zone => {
          if (visitingTown) return;
          if (zone === 'delivery_truck') {
            setActiveTab('market');
            return;
          }
          const cid = ZONE_TO_CHAIN[zone];
          if (cid && profile.unlockedChains.includes(cid)) {
            setSelectedChainId(cid);
            setViewedRegionId(cid);
            setActiveTab('play');
            const ch = findChainById(cid);
            const match = ch?.sentences.find(s => s.buildingZone === zone && !(profile.sentenceScores?.[s.id] >= 1))
              || ch?.sentences.find(s => s.buildingZone === zone);
            if (match) setSelectedSentenceId(match.id);
          }
        }}
        sentenceScores={mapSource.sentenceScores}
        topHud={floatingHud}
        unlockedChains={mapSource.unlockedChains}
      />

      {/* If visiting a friend/NPC town, show their completed essays preview */}
      {visitingTown ? (
        <div className="bg-white dark:bg-[#18181B] rounded-xl border border-[#E2E8F0] dark:border-[#27272A] p-4 space-y-2.5 text-xs">
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]">
            Bài luận trong thị trấn {visitingTown.displayName}
          </h2>
          {Object.keys(visitingTown.sentenceTexts || {}).length === 0 ? (
            <p className="text-[#475569] dark:text-[#A1A1AA] italic">Nông trại này chưa có câu dịch nào.</p>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {Object.entries(visitingTown.sentenceTexts || {}).map(([sid, txt]) => (
                <div key={sid} className="p-2 rounded bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex justify-between gap-2">
                  <span>{txt}</span>
                  <span className="font-bold text-[#0369A1] dark:text-[#38BDF8] shrink-0">{visitingTown.sentenceScores?.[sid] || 0}/10</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-1.5 bg-[#fef3d6] dark:bg-[#18181B] p-1.5 rounded-2xl border-2 border-[#4e342e]/30 dark:border-[#27272A]">
            {[
              { id: 'play', label: 'Dịch & Vận hành', icon: Factory },
              { id: 'book', label: 'Sổ Bài Luận', icon: BookOpen },
              { id: 'market', label: 'Xe Tải & Mở Xưởng', icon: Store },
              { id: 'wardrobe', label: 'Nhân Vật & Tủ Đồ', icon: Shirt },
              { id: 'friends', label: 'Bạn Bè & Đi Thăm', icon: Users },
              { id: 'event', label: 'Event Đấu Giải', icon: Trophy }
            ].map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold transition-all ${
                    activeTab === tab.id
                      ? 'bg-[#fff8e7] dark:bg-[#27272A] text-[#4e342e] dark:text-[#fde68a] border-2 border-[#4e342e] shadow-[0_2px_0_#4e342e]'
                      : 'text-[#6d4c41] dark:text-[#A1A1AA] border-2 border-transparent hover:bg-[#fff8e7]/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab === 'play' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {ESSAY_TOWN_CHAINS.filter(c => profile.unlockedChains.includes(c.id)).map(ch => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => { setSelectedChainId(ch.id); setViewedRegionId(ch.id); setSelectedSentenceId(''); setLastGrade(null); }}
                    className={`px-3 py-1.5 rounded-md border text-xs font-bold ${
                      activeChain.id === ch.id
                        ? 'bg-[#0369A1] text-white border-[#0369A1]'
                        : 'bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
                    }`}
                  >
                    {ch.shortTitle}
                  </button>
                ))}
              </div>
              <EssayTownTranslationPanel
                activeSentence={activeSentence}
                chain={activeChain}
                coins={profile.coins}
                failCount={profile.sentenceFails?.[activeSentence?.id] || 0}
                isGrading={busy}
                lastGrade={lastGrade}
                onBuyHint={handleBuyHint}
                onSelectSentence={sid => { setSelectedSentenceId(sid); setLastGrade(null); }}
                onSubmitSentence={handleSubmitSentence}
                sentenceScores={profile.sentenceScores}
                sentenceTexts={profile.sentenceTexts}
                unlockedHints={profile.unlockedHints?.[activeSentence?.id] || []}
              />
            </div>
          )}

          {activeTab === 'book' && (
            <EssayTownEssayBookPanel
              profile={profile}
              onRewriteSentence={(cid, sid) => {
                setSelectedChainId(cid);
                setViewedRegionId(cid);
                setSelectedSentenceId(sid);
                setLastGrade(null);
                setActiveTab('play');
              }}
            />
          )}

          {activeTab === 'market' && (
            <EssayTownMarketPanel
              busy={busy}
              onSellProduct={handleSellProduct}
              onUnlockChain={handleUnlockChain}
              profile={profile}
            />
          )}

          {activeTab === 'wardrobe' && (
            <EssayTownWardrobePanel
              busy={busy}
              onSaveAvatar={handleSaveAvatar}
              profile={profile}
            />
          )}

          {activeTab === 'friends' && (
            <EssayTownFriendsPanel
              busy={busy}
              friends={state.friends || []}
              onAddFriend={handleAddFriend}
              onCopyCode={code => {
                navigator.clipboard?.writeText(code).catch(() => {});
                showToast?.(`Đã sao chép mã ${code}!`, 'success');
              }}
              onVisitTown={handleVisitTown}
              profile={profile}
            />
          )}

          {activeTab === 'event' && (
            <EssayTownTournamentPanel
              busy={busy}
              isStaff={isStaff}
              onCreateTournament={handleCreateTournament}
              onFinalizeTournament={handleFinalizeTournament}
              onSetStatus={handleSetTournamentStatus}
              onStartTournament={handleStartTournament}
              onSubmitTournamentSentence={handleSubmitTournamentSentence}
              tournaments={state.tournaments || []}
            />
          )}
        </>
      )}
    </div>
  );
}
