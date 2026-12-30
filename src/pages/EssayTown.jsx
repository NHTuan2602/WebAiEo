import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  Coins,
  Droplets,
  Factory,
  FileEdit,
  HelpCircle,
  Lock,
  Plus,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sprout,
  Star,
  Trash2,
  Trophy,
  Unlock,
  Users,
  X
} from 'lucide-react';
import {
  ESSAY_TOWN_CHAINS,
  ESSAY_TOWN_FACTORY_CONFIG,
  ESSAY_TOWN_HARVEST_REWARDS,
  ESSAY_TOWN_PLOT_COSTS,
  ESSAY_TOWN_REGION_ORDER,
  ESSAY_TOWN_REGIONS_META,
  ESSAY_TOWN_SEED_SHOP_COST,
  ESSAY_TOWN_TUTORIAL_STEPS,
  ESSAY_TOWN_WARDROBE,
  findChainById,
  getPlotGrowDurationMs
} from '../constants/essayTownData';
import EssayTownIsoMap, { ChibiAvatarSvg } from '../components/essaytown/EssayTownIsoMap';
import EssayTownCurriculumModal from '../components/essaytown/EssayTownCurriculumModal';
import EssayTownShopPanel from '../components/essaytown/EssayTownShopPanel';
import EssayTownTranslationPanel from '../components/essaytown/EssayTownTranslationPanel';
import {
  EssayTownEssayBookPanel,
  EssayTownFriendsPanel,
  EssayTownTournamentPanel,
  EssayTownWardrobePanel
} from '../components/essaytown/EssayTownSocialAndEvents';

const ZONE_TO_CHAIN = {
  tomato_field: 'tomato_education',
  juice_factory: 'tomato_education',
  can_factory: 'tomato_education',
  wheat_field: 'wheat_environment',
  bakery: 'wheat_environment',
  dairy_field: 'dairy_cheese',
  cheese_factory: 'dairy_cheese',
  coffee_field: 'coffee_cafe',
  cafe_roastery: 'coffee_cafe',
  carrot_field: 'carrot_garden',
  carrot_mill: 'carrot_garden',
  mushroom_field: 'mushroom_forest',
  mushroom_dryer: 'mushroom_forest',
  vineyard_field: 'vineyard_cellar',
  grape_press: 'vineyard_cellar'
};

function formatDuration(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}s`;
  return `${m}p ${String(s).padStart(2, '0')}s`;
}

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
  const [activeTab, setActiveTab] = useState('play'); // 'play' | 'book'
  const [activeModal, setActiveModal] = useState(null); // null | 'guide' | 'shop' | 'wardrobe' | 'friends' | 'event'
  const [editingGuide, setEditingGuide] = useState(false);
  const [draftGuideSteps, setDraftGuideSteps] = useState([]);
  const [previewGuideTarget, setPreviewGuideTarget] = useState(null);
  const [truckDeliveryFx, setTruckDeliveryFx] = useState(null);
  const [truckCoinPops, setTruckCoinPops] = useState([]);
  const [visualBonusCoins, setVisualBonusCoins] = useState(0);
  const [coinPulseTs, setCoinPulseTs] = useState(0);
  const [shortagePrompt, setShortagePrompt] = useState(null); // null | { title, message, type: 'seeds' | 'coins' | 'raw', regionId }
  const [shortageAnswer, setShortageAnswer] = useState('');
  const [shortageResult, setShortageResult] = useState(null);
  const [selectedChainId, setSelectedChainId] = useState('tomato_education');
  const [viewedRegionId, setViewedRegionId] = useState('tomato_education');
  const [selectedSentenceId, setSelectedSentenceId] = useState('');
  const [lastGrade, setLastGrade] = useState(null);
  const [heroFx, setHeroFx] = useState(null);
  const [pendingHeroTask, setPendingHeroTask] = useState(null);
  const [autoUnlockedBanner, setAutoUnlockedBanner] = useState(null);
  const [afkReport, setAfkReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [visitingTown, setVisitingTown] = useState(null);
  const [visitMeta, setVisitMeta] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [onboardingAvatar, setOnboardingAvatar] = useState({
    gender: 'female',
    skin: 'light',
    hairStyle: 'bob',
    hairColor: 'brown',
    outfit: 'farmer',
    accessory: 'none'
  });
  const translationBoxRef = useRef(null);
  const fxTimerRef = useRef(null);
  const afkDismissTimerRef = useRef(null);
  const pendingTaskRef = useRef(null);
  const taskIdSeqRef = useRef(1);
  const autoDeliverInFlightRef = useRef(false);
  const helperTickInFlightRef = useRef(false);
  const popSeqRef = useRef(1);
  const coinPulseTimerRef = useRef(null);
  const hasLoadedOnceRef = useRef(false);
  const loadedUserRef = useRef('');
  const onStudentAccessChangedRef = useRef(onStudentAccessChanged);
  const showToastRef = useRef(showToast);
  const profileRef = useRef(null);
  const visualStreamedRef = useRef({});

  useEffect(() => { onStudentAccessChangedRef.current = onStudentAccessChanged; }, [onStudentAccessChanged]);
  useEffect(() => { showToastRef.current = showToast; }, [showToast]);

  const pushTruckCoinPop = useCallback((regionId, deltaCoins) => {
    const amount = Math.floor(Number(deltaCoins) || 0);
    if (amount < 1) return;
    const id = popSeqRef.current++;
    const ts = Date.now();
    const offsetX = ((id % 3) - 1) * 20;
    setTruckCoinPops(prev => [...prev.filter(p => ts - p.ts < 2200).slice(-7), { id, regionId, deltaCoins: amount, ts, offsetX }]);
    setCoinPulseTs(ts);
    if (coinPulseTimerRef.current) clearTimeout(coinPulseTimerRef.current);
    coinPulseTimerRef.current = setTimeout(() => {
      setTruckCoinPops(prev => prev.filter(p => Date.now() - p.ts < 2200));
    }, 2350);
  }, []);

  const openShortageModal = useCallback((promptObj) => {
    setShortageAnswer('');
    setShortageResult(null);
    setShortagePrompt(promptObj);
  }, []);

  const pushAfkReport = useCallback((summary, isOffline = false) => {
    if (afkDismissTimerRef.current) {
      clearTimeout(afkDismissTimerRef.current);
      afkDismissTimerRef.current = null;
    }
    if (!summary) {
      setAfkReport(null);
      return;
    }
    setAfkReport({ ...summary, isOffline });
    if (!isOffline) {
      afkDismissTimerRef.current = setTimeout(() => {
        setAfkReport(null);
        afkDismissTimerRef.current = null;
      }, 5500);
    }
  }, []);

  useEffect(() => () => {
    if (afkDismissTimerRef.current) clearTimeout(afkDismissTimerRef.current);
  }, []);

  useEffect(() => {
    if (!activeModal && !shortagePrompt) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (shortagePrompt) setShortagePrompt(null);
        else setActiveModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, shortagePrompt]);

  const showHeroFx = useCallback((text) => {
    const ts = Date.now();
    setNowMs(ts);
    setHeroFx({ text, ts });
    if (fxTimerRef.current) clearTimeout(fxTimerRef.current);
    fxTimerRef.current = setTimeout(() => {
      setNowMs(Date.now());
    }, 2600);
  }, []);

  const clearPendingTask = useCallback(() => {
    pendingTaskRef.current = null;
    setPendingHeroTask(null);
  }, []);

  const queueHeroTask = useCallback((task) => {
    const cur = pendingTaskRef.current;
    // Anti-spam guard: ignore duplicate clicks on the exact same plot/factory while hero is already walking there
    if (
      cur &&
      cur.regionId === task.regionId &&
      cur.targetType === task.targetType &&
      cur.plotIndex === task.plotIndex &&
      cur.factoryId === task.factoryId
    ) {
      return false;
    }
    const next = { ...task, id: taskIdSeqRef.current++ };
    pendingTaskRef.current = next;
    setPendingHeroTask(next);
    return true;
  }, []);

  useEffect(() => () => {
    if (fxTimerRef.current) clearTimeout(fxTimerRef.current);
    if (coinPulseTimerRef.current) clearTimeout(coinPulseTimerRef.current);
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

  const loadState = useCallback(async (opts = {}) => {
    if (!hasLoadedOnceRef.current && !opts.silent) {
      setLoading(true);
    }
    setErrorMsg('');
    const { status, ok, data } = await fetchJson('/api/sync/essaytown/state', { method: 'GET' });
    if (status === 403 && data?.code === 'ESSAYTOWN_LOCKED') {
      setLockedForUser(true);
      setLoading(false);
      return;
    }
    if (!ok) {
      if (!hasLoadedOnceRef.current) setErrorMsg(data?.error || 'Không thể tải dữ liệu EssayTown.');
      setLoading(false);
      return;
    }
    hasLoadedOnceRef.current = true;
    setLockedForUser(false);
    setState(data);
    if (data.afkReport) pushAfkReport(data.afkReport, true);
    onStudentAccessChangedRef.current?.(Boolean(data.studentAccess));
    setLoading(false);
  }, [fetchJson, pushAfkReport]);

  const currentUsername = currentUser?.username || '';
  useEffect(() => {
    if (!currentUsername) return;
    if (loadedUserRef.current === currentUsername && hasLoadedOnceRef.current) return;
    loadedUserRef.current = currentUsername;
    loadState();
  }, [currentUsername, loadState]);

  const profile = state?.profile || null;
  useEffect(() => { profileRef.current = profile; }, [profile]);
  const tutorialSteps = Array.isArray(state?.tutorialSteps) && state.tutorialSteps.length > 0
    ? state.tutorialSteps
    : ESSAY_TOWN_TUTORIAL_STEPS;

  // Live 1-second timer tick ONLY when a plot is growing or a factory is processing
  const hasActiveTimers = useMemo(() => {
    if (!profile) return false;
    const plotsArr = Object.values(profile.plots || {}).flat();
    const facsArr = Object.values(profile.factories || {});
    return (
      plotsArr.some(p => p?.state === 'growing') ||
      facsArr.some(f => f?.state === 'processing')
    );
  }, [profile]);

  useEffect(() => {
    if (!hasActiveTimers) return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasActiveTimers]);

  // Zero-Poll Deterministic Visual Coin Streaming (0 Railway HTTP requests & 0 disk writes mid-batch!)
  // Server settles exact elapsed coins on demand whenever player spends Xu, refreshes, or batch finishes.
  const hasProcessingFinalFactory = useMemo(() => {
    if (visitingTown || !profile) return false;
    return Object.entries(profile.factories || {}).some(
      ([fid, f]) => fid !== 'juice_factory' && f && f.state === 'processing' && (f.readyAtMs || 0) > nowMs
    );
  }, [nowMs, profile, visitingTown]);

  useEffect(() => {
    if (!hasProcessingFinalFactory) {
      visualStreamedRef.current = {};
      setVisualBonusCoins(0);
      return undefined;
    }
    const computePreview = (emitPop) => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const prof = profileRef.current;
      if (!prof) return;
      const now = Date.now();
      const unlocked = new Set(prof.unlockedChains || []);
      let totalExtra = 0;
      const nextMap = {};
      for (const [fid, cfg] of Object.entries(ESSAY_TOWN_FACTORY_CONFIG)) {
        if (fid === 'juice_factory' || !cfg || !unlocked.has(cfg.regionId)) continue;
        const fac = prof.factories?.[fid];
        if (!fac || fac.state !== 'processing' || (fac.readyAtMs || 0) <= now) continue;
        const lvlCfg = cfg.levels.find(l => l.level === fac.level) || cfg.levels[0];
        const batchTotal = Math.max(0, Number(fac.totalBatchCoins) || Math.round(lvlCfg.bonusCoins * (ESSAY_TOWN_REGIONS_META[cfg.regionId]?.factoryCoinMult || 1)));
        if (batchTotal <= 0) continue;
        const duration = Math.max(1000, Number(fac.durationMs) || 15000);
        const elapsed = Math.max(0, now - (Number(fac.startedAtMs) || 0));
        const frac = Math.min(0.94, elapsed / duration);
        const targetCredited = Math.min(Math.max(0, batchTotal - 1), Math.floor(batchTotal * frac));
        const alreadyServer = Math.max(0, Math.floor(Number(fac.creditedCoins) || 0));
        const extra = Math.max(0, targetCredited - alreadyServer);
        totalExtra += extra;
        const prev = visualStreamedRef.current[fid];
        const prevShown = prev && prev.startedAtMs === fac.startedAtMs ? prev.shownTarget : alreadyServer;
        if (emitPop && targetCredited > prevShown) {
          pushTruckCoinPop(cfg.regionId, targetCredited - prevShown);
        }
        nextMap[fid] = { startedAtMs: fac.startedAtMs, shownTarget: Math.max(prevShown, targetCredited) };
      }
      visualStreamedRef.current = nextMap;
      setVisualBonusCoins(totalExtra);
    };
    computePreview(false);
    const id = setInterval(() => computePreview(true), 2400);
    return () => clearInterval(id);
  }, [hasProcessingFinalFactory, pushTruckCoinPop]);

  // Automatic Truck Delivery: 1 single server call ONLY when a factory actually finishes processing!
  useEffect(() => {
    if (visitingTown || !profile || autoDeliverInFlightRef.current) return;
    const hasReadyFactory = Object.values(profile.factories || {}).some(
      f => f && f.state === 'processing' && (f.readyAtMs || 0) <= nowMs
    );
    if (!hasReadyFactory) return;
    autoDeliverInFlightRef.current = true;
    (async () => {
      try {
        const { ok, data } = await fetchJson('/api/sync/essaytown/factory/auto-deliver', {
          method: 'POST',
          body: JSON.stringify({})
        });
        if (ok && data?.delivered) {
          visualStreamedRef.current = {};
          setVisualBonusCoins(0);
          setState(prev => (prev ? { ...prev, profile: data.profile, stats: data.stats || prev.stats } : prev));
          const ts = Date.now();
          setNowMs(ts);
          const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
          for (const d of deliveries) {
            if (d.soldAtTruck && d.totalCoins > 0) {
              pushTruckCoinPop(d.regionId, d.totalCoins);
            }
          }
          const pick = deliveries.find(d => d.regionId === viewedRegionId && d.soldAtTruck)
            || deliveries.find(d => d.soldAtTruck)
            || deliveries[0];
          if (pick) {
            if (pick.soldAtTruck) {
              setTruckDeliveryFx({
                ts,
                regionId: pick.regionId,
                totalCoins: pick.totalCoins,
                fullBatchCoins: pick.fullBatchCoins || pick.totalCoins,
                alreadyStreamed: Boolean(pick.alreadyStreamedCoins > 0),
                label: pick.productLabel
              });
              const msg = pick.alreadyStreamedCoins > 0
                ? `Hoàn tất lô ${pick.qty} ${pick.productLabel}: tổng +${pick.fullBatchCoins} Xu (đã cộng trực tiếp)!`
                : `Xe tải tự giao ${pick.qty} ${pick.productLabel}: +${data.totalCoinsEarned} Xu vào ví!`;
              showToastRef.current?.(msg, 'success');
            } else {
              showToastRef.current?.(`Xong ${pick.qty} ${pick.productLabel} (+${pick.bonusCoins} Xu) & tự chuyển sang xưởng kế tiếp!`, 'success');
            }
          }
          setTimeout(() => setNowMs(Date.now()), 3100);
        }
      } finally {
        autoDeliverInFlightRef.current = false;
      }
    })();
  }, [fetchJson, nowMs, profile, pushTruckCoinPop, viewedRegionId, visitingTown]);

  const isStaff = Boolean(state?.isStaff || currentUser?.role === 'teacher' || currentUser?.isSuperAdmin);
  const isSuperAdmin = Boolean(state?.isSuperAdmin || currentUser?.isSuperAdmin || currentUser?.username === 'tuanpro123s');
  const chains = useMemo(
    () => (Array.isArray(state?.chains) && state.chains.length > 0 ? state.chains : ESSAY_TOWN_CHAINS),
    [state?.chains]
  );
  const activeChain = useMemo(
    () => chains.find(c => c.id === selectedChainId) || chains[0] || ESSAY_TOWN_CHAINS[0],
    [chains, selectedChainId]
  );

  const activeSentence = useMemo(() => {
    if (!activeChain) return null;
    if (selectedSentenceId) {
      const found = activeChain.sentences.find(s => s.id === selectedSentenceId);
      if (found) return found;
    }
    const nextUnfinished = activeChain.sentences.find(s => !(profile?.sentenceScores?.[s.id] >= 1));
    return nextUnfinished || activeChain.sentences[0];
  }, [activeChain, selectedSentenceId, profile]);

  const applyProfileUpdate = (data) => {
    setState(prev => (prev ? { ...prev, profile: data.profile, stats: data.stats || prev.stats } : prev));
    setNowMs(Date.now());
  };

  // Smart 15s live AFK Helper tick (paused in background tabs, uses profileRef so timer never resets!)
  const hasAnyHelperEnabled = useMemo(() => {
    if (visitingTown || !profile) return false;
    const h = profile.helpers || {};
    return ['auto_planter', 'auto_harvester', 'auto_chef', 'auto_seller'].some(
      k => (h[k]?.level || 0) >= 1 && Boolean(h[k]?.enabled)
    );
  }, [profile, visitingTown]);

  useEffect(() => {
    if (!hasAnyHelperEnabled) return undefined;
    const hasPendingHelperWork = (prof) => {
      if (!prof) return false;
      const h = prof.helpers || {};
      const planterOn = (h.auto_planter?.level || 0) >= 1 && Boolean(h.auto_planter?.enabled);
      const harvesterOn = (h.auto_harvester?.level || 0) >= 1 && Boolean(h.auto_harvester?.enabled);
      const chefOn = (h.auto_chef?.level || 0) >= 1 && Boolean(h.auto_chef?.enabled);
      const sellerOn = (h.auto_seller?.level || 0) >= 1 && Boolean(h.auto_seller?.enabled);
      const now = Date.now();
      for (const regionId of prof.unlockedChains || []) {
        const meta = ESSAY_TOWN_REGIONS_META[regionId];
        if (!meta) continue;
        const seedKey = meta.seedKey;
        const plots = prof.plots?.[regionId] || [];
        if (planterOn && plots.some(p => p?.unlocked && (p.state === 'planted' || (p.state === 'empty' && (prof.seeds?.[seedKey] || 0) >= 1)))) {
          return true;
        }
        if (harvesterOn && plots.some(p => p?.unlocked && p.state === 'growing' && (p.readyAtMs || 0) <= now)) {
          return true;
        }
        if (chefOn) {
          for (const fid of meta.factoryIds || []) {
            const fCfg = ESSAY_TOWN_FACTORY_CONFIG[fid];
            const fac = prof.factories?.[fid];
            if (!fCfg || !fac) continue;
            if (fac.state === 'processing' && (fac.readyAtMs || 0) <= now) return true;
            if (fac.state === 'idle' && (prof.inventory?.[fCfg.inputId] || 0) >= 1) return true;
          }
        }
      }
      if (sellerOn) {
        for (const pid of ['tomato_can', 'tomato_juice', 'bread', 'cheese', 'pumpkin_latte', 'carrot_juice', 'dried_mushroom', 'grape_juice']) {
          if ((prof.inventory?.[pid] || 0) > 2) return true;
        }
      }
      return false;
    };

    const timer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (helperTickInFlightRef.current || !hasPendingHelperWork(profileRef.current)) return;
      helperTickInFlightRef.current = true;
      try {
        const { ok, data } = await fetchJson('/api/sync/essaytown/helpers/tick', { method: 'POST' });
        if (ok && data?.acted) {
          setState(prev => (prev ? { ...prev, profile: data.profile, stats: data.stats || prev.stats } : prev));
          setNowMs(Date.now());
          if (data.summary) pushAfkReport(data.summary, false);
          showToastRef.current?.('NPC Trợ Lý vừa tự động chăm sóc nông trại!', 'success');
        }
      } finally {
        helperTickInFlightRef.current = false;
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [fetchJson, hasAnyHelperEnabled, pushAfkReport]);

  const handleAdminSandbox = async (action) => {
    if (!isSuperAdmin || busy) return;
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/admin/sandbox', {
      method: 'POST',
      body: JSON.stringify({ action })
    });
    setBusy(false);
    if (!ok) {
      showToast?.(data?.error || 'Không chạy được Sandbox.', 'error');
      return;
    }
    applyProfileUpdate(data);
    if (action === 'reset_profile') {
      clearPendingTask();
      setViewedRegionId('tomato_education');
      setSelectedChainId('tomato_education');
      setSelectedSentenceId('');
      pushAfkReport(null);
      setAutoUnlockedBanner(null);
      setActiveModal(null);
      setShortagePrompt(null);
      showToast?.('Đã reset nông trại về Tân thủ (0 NPC, 1 hạt Cà chua).', 'info');
    } else if (action === 'grant_all') {
      showToast?.('Đã cấp 999,999 Xu, 99 hạt giống & 50 vật phẩm mỗi loại!', 'success');
    } else if (action === 'unlock_all_regions') {
      showToast?.('Đã mở khóa toàn bộ 7 vùng, 4/4 ruộng & nhà máy Lv.3!', 'success');
    } else if (action === 'hire_all_helpers') {
      showToast?.('Đã thuê tối đa cấp độ cho cả 4 NPC Trợ Lý!', 'success');
    } else if (action === 'instant_finish') {
      showToast?.('Toàn bộ cây & nhà máy đã hoàn thành ngay 100%!', 'success');
    }
  };

  const handleToggleStudentAccess = async () => {
    if (!isSuperAdmin || busy) return;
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

  const handleScrollToTranslation = useCallback(() => {
    setActiveTab('play');
    translationBoxRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleCompleteOnboarding = async () => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/onboarding/complete', {
      method: 'POST',
      body: JSON.stringify({ avatar: onboardingAvatar })
    });
    setBusy(false);
    if (ok) {
      applyProfileUpdate(data);
      showToast?.('Đã tạo nhân vật! Tặng bạn 1 hạt giống Cà chua khởi đầu.', 'success');
    } else {
      showToast?.(data?.error || 'Không lưu được nhân vật.', 'error');
    }
  };

  const handleSaveChain = async (chainId, sentences) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/admin/chains', {
      method: 'POST',
      body: JSON.stringify({ chainId, sentences })
    });
    setBusy(false);
    if (ok) {
      setState(prev => (prev ? { ...prev, chains: data.chains, customChainIds: data.customChainIds } : prev));
      setSelectedSentenceId('');
      showToast?.('Đã lưu bộ đề mới cho vùng này!', 'success');
      return true;
    }
    showToast?.(data?.error || 'Không lưu được bộ đề.', 'error');
    return false;
  };

  const handleBulkImportChain = async (chainId, bulkLines, mode) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/admin/chains', {
      method: 'POST',
      body: JSON.stringify({ chainId, bulkLines, mode })
    });
    setBusy(false);
    if (ok) {
      setState(prev => (prev ? { ...prev, chains: data.chains, customChainIds: data.customChainIds } : prev));
      setSelectedSentenceId('');
      showToast?.(mode === 'append' ? 'Đã thêm các câu mới vào vùng!' : 'Đã thay toàn bộ câu của vùng!', 'success');
      return true;
    }
    showToast?.(data?.error || 'Không nhập được bộ đề.', 'error');
    return false;
  };

  const handleResetChain = async (chainId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/admin/chains', {
      method: 'POST',
      body: JSON.stringify({ chainId, reset: true })
    });
    setBusy(false);
    if (ok) {
      setState(prev => (prev ? { ...prev, chains: data.chains, customChainIds: data.customChainIds } : prev));
      setSelectedSentenceId('');
      showToast?.('Đã khôi phục bộ đề gốc của vùng!', 'info');
      return true;
    }
    showToast?.(data?.error || 'Không khôi phục được bộ đề.', 'error');
    return false;
  };

  const handleTestGrade = async (payload) => {
    const { ok, data } = await fetchJson('/api/sync/essaytown/admin/test-grade', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (!ok) {
      showToast?.(data?.error || 'Không chạy được test chấm câu.', 'error');
      return null;
    }
    return data;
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
    applyProfileUpdate(data);
    if (data.grade?.passed) {
      const seedNote = data.seedsAwarded > 0 ? ` · +${data.seedsAwarded} hạt giống` : '';
      const spdNote = data.speedupAppliedMs > 0 ? ` · Tăng tốc -${Math.round(data.speedupAppliedMs / 1000)}s!` : '';
      showToast?.(`+${data.coinDelta} Xu (${data.grade.score}/10)${seedNote}${spdNote}`, 'success');
      showHeroFx(data.coinDelta > 0 ? `+${data.coinDelta} Xu!` : 'Đã lưu!');
      if (data.prevBest === 0) {
        const nextPending = activeChain.sentences.find(s => s.id !== sentenceId && !(data.profile?.sentenceScores?.[s.id] >= 1));
        if (nextPending) setSelectedSentenceId(nextPending.id);
      }
    }
    return data;
  };

  const executePlotAction = useCallback(async (task) => {
    const { regionId, plotIndex, endpoint } = task;
    const rMeta = ESSAY_TOWN_REGIONS_META[regionId] || ESSAY_TOWN_REGIONS_META.tomato_education;
    setBusy(true);
    const { ok, data } = await fetchJson(endpoint, {
      method: 'POST',
      body: JSON.stringify({ regionId, plotIndex })
    });
    setBusy(false);
    if (!ok) {
      if (data?.code === 'NO_SEEDS') {
        openShortageModal({
          type: 'seeds',
          regionId,
          title: `Hết hạt giống ${rMeta.shortLabel}!`,
          message: data?.error || 'Bạn đã hết hạt giống. Mua thêm ở Cửa Hàng hoặc dịch câu IELTS bên dưới để nhận ngay +2 hạt!'
        });
        return;
      }
      if (data?.code === 'NOT_ENOUGH_COINS') {
        openShortageModal({
          type: 'coins',
          regionId,
          title: 'Chưa đủ Xu mở rộng ruộng',
          message: data?.error || 'Hãy dịch thêm câu IELTS để kiếm Xu nhanh!'
        });
        return;
      }
      showToastRef.current?.(data?.error || 'Không thao tác được ô ruộng.', 'error');
      return;
    }
    applyProfileUpdate(data);
    const isDairy = regionId === 'dairy_cheese';
    if (data.autoUnlockedRegion) {
      setAutoUnlockedBanner(data.autoUnlockedRegion);
      showHeroFx('Lv.Up!');
      showToastRef.current?.(`Chúc mừng! Đã tự động mở khóa ${data.autoUnlockedRegion.title} (+${data.autoUnlockedRegion.rewardCoins} Xu)!`, 'success');
    } else if (endpoint.endsWith('/buy')) {
      showHeroFx(isDairy ? 'Mở chuồng!' : 'Mở ruộng!');
      showToastRef.current?.(isDairy ? `Đã mở Chuồng bò #${plotIndex + 1} (-${data.spentCoins} Xu)!` : `Đã mua Ô ruộng #${plotIndex + 1} (-${data.spentCoins} Xu)!`, 'success');
    } else if (endpoint.endsWith('/plant')) {
      showHeroFx(isDairy ? 'Cho ăn!' : 'Gieo hạt!');
      showToastRef.current?.(isDairy ? `Đã cho bò ăn cỏ ở Chuồng #${plotIndex + 1}! Bấm Cho uống nước để bò tạo sữa.` : `Đã gieo hạt vào Ô #${plotIndex + 1}! Bấm Tưới nước để cây lớn.`, 'success');
    } else if (endpoint.endsWith('/water')) {
      showHeroFx(isDairy ? 'Cho uống!' : 'Tưới!');
      showToastRef.current?.(isDairy ? `Đã cho bò uống nước! Chờ ${formatDuration(data.durationMs)} để vắt sữa.` : `Đã tưới nước! Chờ ${formatDuration(data.durationMs)} để thu hoạch.`, 'success');
    } else if (endpoint.endsWith('/harvest')) {
      showHeroFx(`+${data.harvested.bonusCoins} Xu!`);
      showToastRef.current?.(isDairy ? `Đã vắt +${data.harvested.qty} Sữa tươi & +${data.harvested.bonusCoins} Xu!` : `Thu hoạch +${data.harvested.qty} nông sản & +${data.harvested.bonusCoins} Xu!`, 'success');
    }
  }, [fetchJson, openShortageModal, showHeroFx]);

  const handlePlotAction = async (regionId, plotIndex) => {
    if (busy || visitingTown || !profile) return;
    if (!profile.unlockedChains.includes(regionId)) {
      handleUnlockChain(regionId);
      return;
    }
    const plot = profile.plots?.[regionId]?.[plotIndex];
    if (!plot) return;

    const rMeta = ESSAY_TOWN_REGIONS_META[regionId] || ESSAY_TOWN_REGIONS_META.tomato_education;
    const sKey = rMeta.seedKey;
    const availSeeds = Number(profile.seeds?.[sKey] || 0);
    const plotCost = ESSAY_TOWN_PLOT_COSTS[plotIndex] || 85;

    const isDairy = regionId === 'dairy_cheese';
    let endpoint = '';
    let actionType = 'planting';
    if (!plot.unlocked) {
      if (Number(profile.coins || 0) < plotCost) {
        openShortageModal({
          type: 'coins',
          regionId,
          title: isDairy ? `Chưa đủ Xu mở Chuồng #${plotIndex + 1}` : `Chưa đủ Xu mua Ô ruộng #${plotIndex + 1}`,
          message: `Bạn cần ${plotCost} Xu để mở ${isDairy ? 'chuồng bò' : 'ô đất'} này (hiện có ${Number(profile.coins || 0)} Xu). Dịch 1 câu IELTS bên dưới để nhận thêm Xu ngay!`
        });
        return;
      }
      endpoint = '/api/sync/essaytown/plots/buy';
      actionType = 'planting';
    } else if (plot.state === 'empty') {
      if (availSeeds < 1) {
        openShortageModal({
          type: 'seeds',
          regionId,
          title: isDairy ? 'Hết bó cỏ nuôi bò!' : `Hết hạt giống ${rMeta.shortLabel}!`,
          message: isDairy
            ? `Bạn cần ít nhất 1 bó cỏ để cho bò ăn ở Chuồng #${plotIndex + 1}. Hãy mua thêm ở Cửa Hàng hoặc trả lời câu IELTS bên dưới để nhận miễn phí +2 bó cỏ & Xu ngay!`
            : `Bạn cần ít nhất 1 hạt giống ${rMeta.shortLabel} để gieo vào Ô #${plotIndex + 1}. Hãy mua thêm ở Cửa Hàng hoặc trả lời câu IELTS bên dưới để nhận miễn phí +2 hạt & Xu ngay!`
        });
        return;
      }
      endpoint = '/api/sync/essaytown/plots/plant';
      actionType = 'planting';
    } else if (plot.state === 'planted') {
      endpoint = '/api/sync/essaytown/plots/water';
      actionType = 'watering';
    } else if (plot.state === 'growing') {
      if (nowMs < (plot.readyAtMs || 0)) {
        const remain = formatDuration((plot.readyAtMs || 0) - nowMs);
        showToast?.(isDairy ? `Bò đang tạo sữa, còn ${remain}. Dịch câu đạt 8-10 Xu để giảm -30s!` : `Cây đang lớn, còn ${remain}. Dịch câu đạt 8-10 Xu để giảm -30s!`, 'info');
        return;
      }
      endpoint = '/api/sync/essaytown/plots/harvest';
      actionType = 'harvesting';
    }
    if (!endpoint) return;

    if (regionId !== viewedRegionId) {
      executePlotAction({ regionId, plotIndex, endpoint, actionType });
      return;
    }
    queueHeroTask({ regionId, targetType: 'plot', plotIndex, endpoint, actionType });
  };

  const handleBuySeed = async (seedType) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/seeds/buy', {
      method: 'POST',
      body: JSON.stringify({ seedType, qty: 1 })
    });
    setBusy(false);
    if (ok) {
      applyProfileUpdate(data);
      showToast?.(`Đã mua 1 hạt giống (-${data.spentCoins} Xu)!`, 'success');
    } else {
      showToast?.(data?.error || 'Không mua được hạt giống.', 'error');
    }
  };

  const executeFactoryAction = useCallback(async (task) => {
    const { factoryId, action } = task;
    const fCfg = ESSAY_TOWN_FACTORY_CONFIG[factoryId];
    const fRegion = fCfg?.regionId || 'tomato_education';
    setBusy(true);
    const { ok, data } = await fetchJson(`/api/sync/essaytown/factory/${action}`, {
      method: 'POST',
      body: JSON.stringify({ factoryId })
    });
    setBusy(false);
    if (!ok) {
      if (data?.code === 'NO_RAW_MATERIAL') {
        openShortageModal({
          type: 'raw',
          regionId: fRegion,
          title: `Thiếu nguyên liệu cho ${fCfg?.name || 'nhà máy'}`,
          message: data?.error || 'Xưởng cần có nguyên liệu thật trong kho mới chạy được băng chuyền.'
        });
        return;
      }
      if (data?.code === 'NOT_ENOUGH_COINS') {
        openShortageModal({
          type: 'coins',
          regionId: fRegion,
          title: 'Chưa đủ Xu nâng cấp nhà máy',
          message: data?.error || 'Hãy dịch thêm câu IELTS để nhận Xu nhanh!'
        });
        return;
      }
      showToastRef.current?.(data?.error || 'Thao tác nhà máy thất bại.', 'error');
      return;
    }
    applyProfileUpdate(data);
    if (data.autoUnlockedRegion) {
      setAutoUnlockedBanner(data.autoUnlockedRegion);
      showHeroFx('Lv.Up!');
      showToastRef.current?.(`Chúc mừng! Đã tự động mở khóa ${data.autoUnlockedRegion.title} (+${data.autoUnlockedRegion.rewardCoins} Xu)!`, 'success');
    } else if (action === 'upgrade') {
      showHeroFx(`Lv.${data.factory.level}!`);
      showToastRef.current?.(`Nâng cấp thành công lên Lv.${data.factory.level}!`, 'success');
    } else if (action === 'process') {
      showHeroFx('Bắt đầu!');
      showToastRef.current?.('Nhà máy bắt đầu chế biến mẻ mới!', 'success');
    } else if (action === 'collect') {
      showHeroFx(`+${data.collected.bonusCoins} Xu!`);
      showToastRef.current?.(`Thu +${data.collected.qty} thành phẩm & +${data.collected.bonusCoins} Xu!`, 'success');
    }
  }, [fetchJson, openShortageModal, showHeroFx]);

  const handleFactoryAction = async (factoryId, action) => {
    const fCfg = ESSAY_TOWN_FACTORY_CONFIG[factoryId];
    const fRegion = fCfg?.regionId || 'tomato_education';
    const facState = profile?.factories?.[factoryId] || { level: 1, state: 'idle' };
    if (action === 'process') {
      if (facState.state === 'processing') {
        const remainMs = Math.max(0, (facState.readyAtMs || 0) - nowMs);
        showToast?.(`Nhà máy đang chế biến, còn ${formatDuration(remainMs)}!`, 'info');
        return;
      }
      if (fCfg && Number(profile?.inventory?.[fCfg.inputId] || 0) < 1) {
        openShortageModal({
          type: 'raw',
          regionId: fRegion,
          title: `Thiếu nguyên liệu cho ${fCfg.name}`,
          message: 'Xưởng cần nguyên liệu thật từ thu hoạch để chạy băng chuyền! Hãy thu hoạch ruộng hoặc dịch câu IELTS bên dưới để nhận hạt giống & tăng tốc cây chín (-30s).'
        });
        return;
      }
    }
    if (action === 'collect') {
      if (facState.state !== 'processing' || (facState.readyAtMs || 0) > nowMs) {
        const remainMs = Math.max(0, (facState.readyAtMs || 0) - nowMs);
        showToast?.(remainMs > 0 ? `Mẻ chế biến chưa xong, còn ${formatDuration(remainMs)}!` : 'Chưa có thành phẩm để thu.', 'info');
        return;
      }
    }
    if (action === 'upgrade') {
      if (fCfg) {
        const nextCfg = fCfg.levels.find(l => l.level === facState.level + 1);
        if (nextCfg && Number(profile?.coins || 0) < nextCfg.upgradeCost) {
          openShortageModal({
            type: 'coins',
            regionId: fRegion,
            title: `Chưa đủ Xu nâng cấp ${fCfg.name}`,
            message: `Cần ${nextCfg.upgradeCost} Xu để nâng lên Lv.${nextCfg.level} (hiện có ${Number(profile?.coins || 0)} Xu). Dịch câu IELTS bên dưới để kiếm thêm Xu ngay!`
          });
          return;
        }
      }
      executeFactoryAction({ regionId: fRegion, factoryId, action, actionType: 'idle_work' });
      return;
    }

    if (fRegion !== viewedRegionId) {
      executeFactoryAction({ regionId: fRegion, factoryId, action, actionType: action === 'process' ? 'station_work' : 'harvesting' });
      return;
    }
    queueHeroTask({
      regionId: fRegion,
      targetType: 'factory',
      factoryId,
      action,
      actionType: action === 'process' ? 'station_work' : 'harvesting'
    });
  };

  const handleHeroArrive = useCallback((task) => {
    if (pendingTaskRef.current?.id === task.id) {
      pendingTaskRef.current = null;
      setPendingHeroTask(null);
    }
    if (task.targetType === 'plot') {
      executePlotAction(task);
    } else if (task.targetType === 'factory') {
      executeFactoryAction(task);
    }
  }, [executePlotAction, executeFactoryAction]);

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
    applyProfileUpdate(data);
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
      applyProfileUpdate(data);
      showHeroFx(`+${data.earned} Xu!`);
      showToast?.(`Đã bán hàng: +${data.earned} Xu!`, 'success');
    } else {
      showToast?.(data?.error || 'Không bán được.', 'error');
    }
  };

  const handleHireHelper = async (helperId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/helpers/hire', {
      method: 'POST',
      body: JSON.stringify({ helperId })
    });
    setBusy(false);
    if (ok) {
      applyProfileUpdate(data);
      if (data.afkReport) pushAfkReport(data.afkReport, false);
      showHeroFx('Thuê NPC!');
      showToast?.(`Đã thuê/nâng cấp NPC Trợ Lý Lv.${data.level} (-${data.spentCoins} Xu)!`, 'success');
    } else {
      showToast?.(data?.error || 'Không thuê được NPC.', 'error');
    }
  };

  const handleToggleHelper = async (helperId, enabled) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/helpers/toggle', {
      method: 'POST',
      body: JSON.stringify({ helperId, enabled })
    });
    setBusy(false);
    if (ok) {
      applyProfileUpdate(data);
      showToast?.(enabled ? 'Đã bật NPC tự động!' : 'Đã tạm cho NPC nghỉ.', 'info');
    } else {
      showToast?.(data?.error || 'Không đổi được trạng thái NPC.', 'error');
    }
  };

  const handleBuyShopItem = async (itemId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/shop/buy', {
      method: 'POST',
      body: JSON.stringify({ itemId })
    });
    setBusy(false);
    if (!ok) {
      showToast?.(data?.error || 'Không mua được vật phẩm.', 'error');
      return;
    }
    applyProfileUpdate(data);
    if (itemId === 'rain_cloud') {
      showHeroFx('Mưa mát!');
      showToast?.('Mây Mưa Thần Kỳ đã tưới & giảm 2 phút chờ!', 'success');
    } else if (itemId === 'golden_fertilizer') {
      showHeroFx('Chín rồi!');
      showToast?.('Phân Bón Siêu Tốc đã làm chín ngay 100%!', 'success');
    } else {
      showHeroFx(`+${data.effect?.qty || 1} hạt!`);
      showToast?.(`Đã mua ${data.effect?.qty || 1} hạt giống (-${data.spentCoins} Xu)!`, 'success');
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
      clearPendingTask();
      applyProfileUpdate(data);
      setSelectedChainId(chainId);
      setViewedRegionId(chainId);
      setSelectedSentenceId('');
      setActiveTab('play');
      const unlockedMeta = ESSAY_TOWN_REGIONS_META[chainId];
      showToast?.(
        data.leveledUp && unlockedMeta
          ? `Thăng cấp sang ${unlockedMeta.shortLabel}! Nhận +${data.rewardCoins} Xu & +2 ${unlockedMeta.seedLabel}!`
          : 'Đã mở khóa vùng đất mới!',
        'success'
      );
    } else {
      showToast?.(data?.error || 'Chưa đủ điều kiện mở khóa.', 'error');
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
      applyProfileUpdate(data);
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
    if (!ok || !data?.town) {
      showToast?.(data?.error || 'Không mở được nông trại bạn.', 'error');
      return;
    }
    setVisitingTown(data.town);
    setVisitMeta({
      alreadyRewardedToday: data.alreadyRewardedToday,
      rewardsUsedToday: data.rewardsUsedToday,
      maxRewardsPerDay: data.maxRewardsPerDay
    });
    setActiveModal(null);
    clearPendingTask();
    setViewedRegionId('tomato_education');
    setNowMs(Date.now());
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  };

  const handleClaimVisitReward = async () => {
    if (!visitingTown || busy) return;
    setBusy(true);
    const { ok, data } = await fetchJson(`/api/sync/essaytown/visit/${encodeURIComponent(visitingTown.friendCode)}/reward`, {
      method: 'POST'
    });
    setBusy(false);
    if (ok) {
      applyProfileUpdate(data);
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
            Chế độ thị trấn nông trại dịch bài luận IELTS đang được Admin &amp; Giáo viên thử nghiệm nội bộ và sẽ sớm mở cho toàn bộ học viên.
          </p>
          <button type="button" onClick={onBack} className="px-4 py-2 rounded-md bg-[#0369A1] text-white text-xs font-bold">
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
    plots: profile.plots,
    factories: profile.factories,
    helpers: profile.helpers,
    regionMastery: state.stats?.regionMastery,
    sentenceScores: profile.sentenceScores,
    unlockedChains: profile.unlockedChains,
    inventory: profile.inventory,
    townLevel: state.stats?.townLevel || 1,
    totalCoins: profile.coins,
    friendCode: profile.friendCode,
    avgScore: state.stats?.avgScore || 0
  };

  const activeFarmRegion = ESSAY_TOWN_REGION_ORDER.includes(viewedRegionId) ? viewedRegionId : 'tomato_education';
  const activeRegionMeta = ESSAY_TOWN_REGIONS_META[activeFarmRegion] || ESSAY_TOWN_REGIONS_META.tomato_education;
  const regionPlots = profile.plots?.[activeFarmRegion] || [];
  const seedKey = activeRegionMeta.seedKey;
  const regionSeedCount = Number(profile.seeds?.[seedKey] || 0);
  const totalPlantedCount = Number(profile.totalPlanted ?? profile.totalHarvests ?? 0);
  const nextGrowMs = getPlotGrowDurationMs(totalPlantedCount, activeFarmRegion);
  const regionFactoryIds = activeRegionMeta.factoryIds || ['juice_factory', 'can_factory'];
  const activeRegionMastery = state.stats?.regionMastery?.[activeFarmRegion] || null;
  const nextRegionIdx = ESSAY_TOWN_REGION_ORDER.indexOf(activeFarmRegion) + 1;
  const nextRegionId = nextRegionIdx < ESSAY_TOWN_REGION_ORDER.length ? ESSAY_TOWN_REGION_ORDER[nextRegionIdx] : null;
  const nextRegionMeta = nextRegionId ? ESSAY_TOWN_REGIONS_META[nextRegionId] : null;

  const floatingHud = (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto" data-et-interactive="true">
        <button
          type="button"
          onClick={() => {
            if (visitingTown) {
              setVisitingTown(null);
              setVisitMeta(null);
              setViewedRegionId(selectedChainId || 'tomato_education');
            } else {
              onBack?.();
            }
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fff8e7]/95 hover:bg-[#fef3d6] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">{visitingTown ? 'Về nhà' : 'Thoát'}</span>
        </button>

        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fff8e7]/95 border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]">
          <span className="w-5 h-5 rounded-full bg-[#fde047] border border-[#4e342e] flex items-center justify-center shrink-0">
            <Star className="w-3 h-3 fill-[#f59e0b] text-[#4e342e]" />
          </span>
          <span>Lv.{mapSource.townLevel || 1}</span>
        </div>

        <div
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fff8e7]/95 border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] tabular-nums shadow-[0_2px_0_#4e342e] transition-transform duration-200 ${
            nowMs - coinPulseTs < 650 ? 'scale-105 ring-2 ring-[#facc15]' : ''
          }`}
        >
          <span className="w-5 h-5 rounded-full bg-[#facc15] border border-[#4e342e] flex items-center justify-center shrink-0">
            <Coins className="w-3 h-3 text-[#4e342e]" />
          </span>
          <span>{(mapSource.totalCoins ?? 0) + (visitingTown ? 0 : visualBonusCoins)} Xu</span>
        </div>

        {!visitingTown && (
          <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#dcfce7]/95 border-2 border-[#4e342e] text-xs font-extrabold text-[#14532d] shadow-[0_2px_0_#4e342e]">
            <Sprout className="w-3.5 h-3.5" />
            <span>{regionSeedCount} {activeFarmRegion === 'dairy_cheese' ? 'bó cỏ' : 'hạt'}</span>
          </div>
        )}

        <div className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fef3d6]/95 border-2 border-[#4e342e] text-xs font-bold text-[#4e342e] shadow-[0_2px_0_#4e342e]">
          <span className="font-mono font-extrabold">{mapSource.friendCode}</span>
          <span className="opacity-60">·</span>
          <span>TB {mapSource.avgScore || 0}/10</span>
        </div>

        {isSuperAdmin && !visitingTown && (
          <button
            type="button"
            data-testid="essaytown-toggle-student-access"
            disabled={busy}
            onClick={handleToggleStudentAccess}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-extrabold border-2 border-[#4e342e] shadow-[0_2px_0_#4e342e] ${
              state.studentAccess ? 'bg-[#86efac] text-[#14532d]' : 'bg-[#fde68a] text-[#4e342e]'
            }`}
          >
            {state.studentAccess ? <Unlock className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            <span>{state.studentAccess ? 'Học sinh: Đang MỞ' : 'Học sinh: Đang KHÓA'}</span>
          </button>
        )}
      </div>

      {!visitingTown && (
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto" data-et-interactive="true">
          {isStaff && (
            <button
              type="button"
              data-testid="hud-open-curriculum"
              onClick={() => setActiveModal('curriculum')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#e0f2fe]/95 hover:bg-[#bae6fd] border-2 border-[#4e342e] text-xs font-extrabold text-[#075985] shadow-[0_2px_0_#4e342e]"
            >
              <FileEdit className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Quản lý Đề</span>
            </button>
          )}
          <button
            type="button"
            data-testid="hud-open-guide"
            onClick={() => {
              setEditingGuide(false);
              setActiveModal('guide');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fef08a]/95 hover:bg-[#fde047] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#b45309]" />
            <span className="hidden sm:inline">Hướng dẫn</span>
          </button>
          <button type="button" data-testid="hud-open-shop" onClick={() => setActiveModal('shop')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#bbf7d0]/95 hover:bg-[#86efac] border-2 border-[#4e342e] text-xs font-extrabold text-[#14532d] shadow-[0_2px_0_#4e342e]">
            <ShoppingBag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Cửa hàng</span>
          </button>
          <button type="button" data-testid="hud-open-wardrobe" onClick={() => setActiveModal('wardrobe')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fff8e7]/95 hover:bg-[#fef3d6] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]">
            <Shirt className="w-3.5 h-3.5 text-[#d96b52]" />
            <span className="hidden sm:inline">Tủ đồ</span>
          </button>
          <button type="button" data-testid="hud-open-friends" onClick={() => setActiveModal('friends')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fff8e7]/95 hover:bg-[#fef3d6] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]">
            <Users className="w-3.5 h-3.5 text-[#0284c7]" />
            <span className="hidden sm:inline">Bạn bè</span>
          </button>
          <button type="button" data-testid="hud-open-event" onClick={() => setActiveModal('event')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#fde047]/95 hover:bg-[#facc15] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]">
            <Trophy className="w-3.5 h-3.5 text-[#b45309]" />
            <span className="hidden sm:inline">Đấu giải</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 py-4 space-y-4">
      {/* NEW-ACCOUNT CHARACTER CREATOR MODAL */}
      {!profile.onboardingDone && !visitingTown && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-[#fff8e7] border-4 border-[#4e342e] shadow-[0_8px_0_#4e342e] p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="text-center space-y-1">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#4e342e]">
                Chào mừng tới EssayTown!
              </h2>
              <p className="text-xs sm:text-sm text-[#6d4c41]">
                Bước 0: Tạo nhân vật bean-chibi của bạn để nhận ngay <strong>1 hạt giống Cà chua</strong> khởi đầu!
              </p>
              <p className="text-[11px] font-semibold text-[#15803d]">
                Nhân vật của bạn sẽ xuất hiện trực tiếp trên bản đồ, đi thăm bạn bè và hiển thị trên Bảng Xếp Hạng Đấu Giải!
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-5 bg-[#fef3d6] border-2 border-[#4e342e]/30 rounded-xl p-4">
              <div className="flex flex-col items-center gap-2 shrink-0">
                <ChibiAvatarSvg avatar={onboardingAvatar} size={112} animated />
                <div className="flex gap-1.5">
                  {['female', 'male'].map(g => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setOnboardingAvatar(p => ({ ...p, gender: g }))}
                      className={`px-3 py-1 rounded-full text-xs font-extrabold border-2 border-[#4e342e] ${
                        onboardingAvatar.gender === g ? 'bg-[#fde047] text-[#4e342e]' : 'bg-white text-[#6d4c41]'
                      }`}
                    >
                      {g === 'female' ? 'Nữ' : 'Nam'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 text-xs flex-1">
                <div>
                  <p className="font-extrabold text-[#4e342e] mb-1">Tông da</p>
                  <div className="flex flex-wrap gap-1.5">
                    {ESSAY_TOWN_WARDROBE.skins.map(s => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setOnboardingAvatar(p => ({ ...p, skin: s.id }))}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border-2 font-bold ${
                          onboardingAvatar.skin === s.id ? 'border-[#4e342e] bg-[#fde047]' : 'border-[#4e342e]/30 bg-white'
                        }`}
                      >
                        <span className="w-3 h-3 rounded-full border border-[#4e342e]" style={{ backgroundColor: s.hex }} />
                        <span>{s.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="font-extrabold text-[#4e342e] mb-1">Kiểu tóc (Miễn phí)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {ESSAY_TOWN_WARDROBE.hairStyles.filter(h => !h.cost).map(h => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => setOnboardingAvatar(p => ({ ...p, hairStyle: h.id }))}
                        className={`px-2.5 py-1 rounded-full border-2 font-bold ${
                          onboardingAvatar.hairStyle === h.id ? 'border-[#4e342e] bg-[#fde047]' : 'border-[#4e342e]/30 bg-white'
                        }`}
                      >
                        {h.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="font-extrabold text-[#4e342e] mb-1">Màu tóc (Miễn phí)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {ESSAY_TOWN_WARDROBE.hairColors.filter(h => !h.cost).map(h => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => setOnboardingAvatar(p => ({ ...p, hairColor: h.id }))}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border-2 font-bold ${
                          onboardingAvatar.hairColor === h.id ? 'border-[#4e342e] bg-[#fde047]' : 'border-[#4e342e]/30 bg-white'
                        }`}
                      >
                        <span className="w-3 h-3 rounded-full border border-[#4e342e]" style={{ backgroundColor: h.hex }} />
                        <span>{h.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleCompleteOnboarding}
              className="w-full py-3 rounded-xl bg-[#fde047] hover:bg-[#facc15] border-2 border-[#4e342e] shadow-[0_3px_0_#4e342e] text-sm font-extrabold text-[#4e342e]"
            >
              Tạo nhân vật &amp; Bắt đầu Nông trại!
            </button>
          </div>
        </div>
      )}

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
              onClick={() => { setVisitingTown(null); setVisitMeta(null); setViewedRegionId(selectedChainId || 'tomato_education'); }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fff8e7] hover:bg-[#f4e2b8] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Về thị trấn của tôi
            </button>
          </div>
        </div>
      )}

      {/* Auto-Unlock Celebratory Level-Up Banner */}
      {autoUnlockedBanner && !visitingTown && (
        <div
          data-testid="region-auto-unlock-banner"
          className="rounded-2xl bg-gradient-to-r from-[#fef08a] via-[#fde047] to-[#facc15] border-2 border-[#4e342e] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-[0_4px_0_#4e342e]"
        >
          <div className="space-y-0.5 text-[#4e342e]">
            <p className="text-sm sm:text-base font-extrabold">
              Chúc mừng thăng cấp! Đã tự động mở khóa {autoUnlockedBanner.title}
            </p>
            <p className="text-xs font-bold opacity-90">
              Phần thưởng: +{autoUnlockedBanner.rewardCoins} Xu · +{autoUnlockedBanner.bonusSeeds} {ESSAY_TOWN_REGIONS_META[autoUnlockedBanner.id]?.seedLabel || 'hạt giống'} · +1 Level thị trấn!
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setViewedRegionId(autoUnlockedBanner.id);
                setSelectedChainId(autoUnlockedBanner.id);
                setSelectedSentenceId('');
                setActiveTab('play');
                setAutoUnlockedBanner(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#4e342e] hover:bg-[#3a2621] text-[#fff8e7] text-xs font-extrabold"
            >
              <span>Sang Vùng {ESSAY_TOWN_REGIONS_META[autoUnlockedBanner.id]?.order || 2} ngay</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setAutoUnlockedBanner(null)}
              className="px-2.5 py-2 rounded-full bg-[#fff8e7]/90 border border-[#4e342e] text-[#4e342e] text-xs font-bold"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* Admin Unlimited Sandbox Toolbar (isSuperAdmin ONLY) */}
      {isSuperAdmin && !visitingTown && (
        <div
          data-testid="admin-sandbox-bar"
          className="rounded-xl bg-slate-900 text-amber-100 border-2 border-amber-400/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm"
        >
          <span className="font-extrabold tracking-wide text-amber-300 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> ADMIN SANDBOX (Test Vô Hạn)
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" disabled={busy} onClick={() => handleAdminSandbox('grant_all')} className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold">∞ Xu &amp; Kho</button>
            <button type="button" disabled={busy} onClick={() => handleAdminSandbox('unlock_all_regions')} className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold">Mở hết 7 Vùng</button>
            <button type="button" disabled={busy} onClick={() => handleAdminSandbox('hire_all_helpers')} className="px-2.5 py-1 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold">Thuê Max 4 NPC</button>
            <button type="button" disabled={busy} onClick={() => handleAdminSandbox('instant_finish')} className="px-2.5 py-1 rounded-lg bg-violet-400 hover:bg-violet-300 text-slate-950 font-extrabold">Chín ngay</button>
            <button type="button" disabled={busy} onClick={() => handleAdminSandbox('reset_profile')} className="px-2.5 py-1 rounded-lg bg-rose-500/90 hover:bg-rose-500 text-white font-bold">Reset Tân Thủ</button>
          </div>
        </div>
      )}

      {/* Full-Bleed Static Multi-Region Diorama (NO ZOOM) */}
      <EssayTownIsoMap
        activeRegionId={viewedRegionId}
        activeZone={activeSentence?.buildingZone || 'tomato_field'}
        avatar={mapSource.avatar}
        buildingsBuilt={mapSource.buildingsBuilt}
        chains={chains}
        factories={mapSource.factories}
        floatingNotice={afkReport && !visitingTown ? (
          <div
            data-testid="afk-helper-banner"
            className="rounded-xl bg-[#dcfce7]/95 border-2 border-[#166534] px-3 py-2 text-[11px] text-[#14532d] shadow-[0_3px_0_rgba(22,101,52,0.25)] flex items-start justify-between gap-2"
          >
            <div className="space-y-0.5 min-w-0">
              <p className="font-extrabold leading-tight">
                {afkReport.isOffline ? 'Báo cáo NPC (khi vắng mặt)' : 'NPC vừa tự chăm nông trại'}
              </p>
              <p className="font-semibold leading-snug">
                {[
                  afkReport.harvested > 0 ? `Thu ${afkReport.harvested}` : null,
                  afkReport.planted > 0 ? `Gieo ${afkReport.planted}` : null,
                  afkReport.watered > 0 ? `Tưới ${afkReport.watered}` : null,
                  afkReport.factoryCollected > 0 ? `Gom ${afkReport.factoryCollected} mẻ` : null,
                  afkReport.factoryStarted > 0 ? `Ép ${afkReport.factoryStarted} mẻ` : null,
                  afkReport.soldQty > 0 ? `Bán ${afkReport.soldQty}` : null,
                  afkReport.coinsEarned > 0 ? `+${afkReport.coinsEarned} Xu` : null
                ].filter(Boolean).join(' · ') || 'Đã kiểm tra nông trại.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => pushAfkReport(null)}
              aria-label="Đóng thông báo NPC"
              className="p-0.5 rounded-full hover:bg-[#bbf7d0] text-[#166534] shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}
        helpers={mapSource.helpers || {}}
        heroFx={heroFx}
        inventory={mapSource.inventory || {}}
        isStaff={isStaff}
        isVisitMode={Boolean(visitingTown)}
        lastGradeScore={lastGrade?.grade?.score ?? null}
        nowMs={nowMs}
        onClickLockedZone={chainId => {
          if (visitingTown) return;
          handleUnlockChain(chainId);
        }}
        onHeroArrive={handleHeroArrive}
        onPlotClick={(regionId, plotIndex) => handlePlotAction(regionId, plotIndex)}
        onSelectRegion={regionId => {
          clearPendingTask();
          setViewedRegionId(regionId);
          if (!visitingTown && ESSAY_TOWN_REGION_ORDER.includes(regionId) && profile.unlockedChains.includes(regionId)) {
            setSelectedChainId(regionId);
            setSelectedSentenceId('');
            setLastGrade(null);
          }
        }}
        onSelectZone={zone => {
          if (visitingTown) return;
          if (zone === 'delivery_truck') {
            setActiveModal('shop');
            return;
          }
          const cid = ZONE_TO_CHAIN[zone];
          if (cid && profile.unlockedChains.includes(cid)) {
            setSelectedChainId(cid);
            setViewedRegionId(cid);
            setActiveTab('play');
            const ch = chains.find(c => c.id === cid) || findChainById(cid);
            const match = ch?.sentences.find(s => s.buildingZone === zone && !(profile.sentenceScores?.[s.id] >= 1))
              || ch?.sentences.find(s => s.buildingZone === zone);
            if (match) setSelectedSentenceId(match.id);
          }
          if (ESSAY_TOWN_FACTORY_CONFIG[zone]) {
            const fac = profile.factories?.[zone] || { level: 1, state: 'idle' };
            if (fac.state === 'processing' && (fac.readyAtMs || 0) <= nowMs) {
              handleFactoryAction(zone, 'collect');
            } else if (fac.state === 'idle') {
              handleFactoryAction(zone, 'process');
            } else {
              // Running factory: toast ONLY, do NOT move hero!
              showToast?.(`Nhà máy đang chế biến, còn ${formatDuration((fac.readyAtMs || 0) - nowMs)}! Dịch câu 8-10 Xu giảm -30s.`, 'info');
            }
          }
        }}
        pendingHeroTask={pendingHeroTask}
        plots={mapSource.plots}
        regionMastery={mapSource.regionMastery}
        sentenceScores={mapSource.sentenceScores}
        topHud={floatingHud}
        truckCoinPops={truckCoinPops}
        truckDeliveryFx={truckDeliveryFx}
        tutorialTarget={
          previewGuideTarget ||
          (!visitingTown && profile.onboardingDone && [2, 3, 4].includes(profile.tutorialStep) ? 'plot0' : null)
        }
        unlockedChains={mapSource.unlockedChains}
      />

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
          {/* Guided 4-Step Tutorial Strip for New Players */}
          {profile.onboardingDone && profile.tutorialStep < 5 && (
            <div className="rounded-2xl bg-[#fff8e7] border-2 border-[#4e342e] p-3.5 shadow-[0_3px_0_rgba(78,52,46,0.18)] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[#4e342e]">
                  Hướng dẫn tân thủ (Dragon-Farm Loop): Dịch câu nhận hạt → Gieo → Tưới → Thu hoạch → Nhà máy tự giao Xu!
                </p>
                <button
                  type="button"
                  onClick={() => { setEditingGuide(false); setActiveModal('guide'); }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fde047] hover:bg-[#facc15] border border-[#4e342e] text-[11px] font-extrabold text-[#4e342e] shrink-0"
                >
                  <HelpCircle className="w-3 h-3" />
                  <span>Xem hướng dẫn chi tiết</span>
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                {[
                  { step: 1, title: '1. Dịch 1 câu nhận hạt', action: handleScrollToTranslation },
                  { step: 2, title: '2. Gieo hạt ô #1', action: () => handlePlotAction('tomato_education', 0) },
                  { step: 3, title: '3. Tưới nước cho cây', action: () => handlePlotAction('tomato_education', 0) },
                  { step: 4, title: '4. Chờ 15s & Thu hoạch', action: () => handlePlotAction('tomato_education', 0) }
                ].map(item => {
                  const done = profile.tutorialStep > item.step;
                  const active = profile.tutorialStep === item.step;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      disabled={busy || done}
                      onClick={item.action}
                      className={`p-2 rounded-xl border-2 text-left font-bold flex items-center gap-1.5 transition-colors ${
                        done
                          ? 'bg-[#dcfce7] border-[#166534] text-[#166534]'
                          : active
                            ? 'bg-[#fde047] border-[#4e342e] text-[#4e342e]'
                            : 'bg-white border-[#4e342e]/25 text-[#6d4c41]'
                      }`}
                    >
                      {done && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                      <span className="truncate">{item.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Navigation Tabs (Overlays open centered modals over the game!) */}
          <div className="flex flex-wrap gap-1.5 bg-[#fef3d6] dark:bg-[#18181B] p-1.5 rounded-2xl border-2 border-[#4e342e]/30 dark:border-[#27272A]">
            {[
              { id: 'play', label: 'Ruộng, Nhà máy & Dịch câu', icon: Factory, isModal: false },
              { id: 'book', label: 'Sổ Bài Luận', icon: BookOpen, isModal: false },
              { id: 'shop', label: 'Cửa Hàng & Thuê NPC', icon: ShoppingBag, isModal: true },
              { id: 'wardrobe', label: 'Nhân Vật & Tủ Đồ', icon: Shirt, isModal: true },
              { id: 'friends', label: 'Bạn Bè & Đi Thăm', icon: Users, isModal: true },
              { id: 'event', label: 'Event Đấu Giải', icon: Trophy, isModal: true }
            ].map(tab => {
              const Icon = tab.icon;
              const isSelected = tab.isModal ? activeModal === tab.id : activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => (tab.isModal ? setActiveModal(tab.id) : setActiveTab(tab.id))}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold transition-all ${
                    isSelected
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
            <div className="space-y-4">
              {/* DYNAMIC REGION MASTERY PROGRESS BAR */}
              {nextRegionId && nextRegionMeta && !profile.unlockedChains.includes(nextRegionId) && activeRegionMastery && profile.unlockedChains.includes(activeFarmRegion) && (
                <div className="rounded-xl bg-[#fff8e7] border-2 border-[#4e342e]/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="text-[#4e342e] font-bold">
                    Max {activeRegionMeta.shortLabel} sẽ <strong>tự động mở {nextRegionMeta.shortLabel} (+30 Xu &amp; +2 hạt)</strong>:{' '}
                    <span>Ruộng {activeRegionMastery.plotsUnlocked}/4</span>
                    {(activeRegionMastery.factories || []).map(f => (
                      <span key={f.id}> · {f.name.replace(/^(Xưởng|Lò|Quán|Hầm)\s+/i, '')} Lv.{f.level}/3</span>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={busy || !activeRegionMastery.isMastered}
                    onClick={() => handleUnlockChain(nextRegionId)}
                    className={`inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-full border-2 border-[#4e342e] font-extrabold shrink-0 ${
                      activeRegionMastery.isMastered
                        ? 'bg-[#fde047] hover:bg-[#facc15] text-[#4e342e]'
                        : 'bg-[#E2E8F0] text-[#64748B] border-[#CBD5E1] cursor-not-allowed'
                    }`}
                  >
                    <span>{activeRegionMastery.isMastered ? `Mở ${nextRegionMeta.shortLabel}` : `Chưa max V${activeRegionMeta.order}`}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* FARM PLOTS & FACTORY UPGRADE PANELS */}
              {profile.unlockedChains.includes(activeFarmRegion) && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* 4 Real-Time Farm Plots */}
                  <div className="lg:col-span-7 bg-[#fff8e7] dark:bg-[#18181B] border-2 border-[#4e342e]/25 dark:border-[#27272A] rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">
                          {activeFarmRegion === 'dairy_cheese'
                            ? `4 Chuồng Bò Sữa - ${activeRegionMeta.shortLabel}`
                            : `4 Ô Ruộng - ${activeRegionMeta.shortLabel}`}
                        </h3>
                        <p className="text-xs text-[#6d4c41] dark:text-[#A1A1AA]">
                          {activeFarmRegion === 'dairy_cheese' ? (
                            <>Cỏ nuôi bò: <strong>{regionSeedCount}</strong> · Lần cho ăn tiếp theo (#{totalPlantedCount + 1}): <strong>{formatDuration(nextGrowMs)}</strong> (dịch câu 8-10 Xu giảm -30s)</>
                          ) : (
                            <>Hạt giống: <strong>{regionSeedCount}</strong> · Lần trồng tiếp theo (#{totalPlantedCount + 1}): <strong>{formatDuration(nextGrowMs)}</strong> (tăng dần mỗi lần · dịch câu 8-10 Xu giảm -30s)</>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy || profile.coins < ESSAY_TOWN_SEED_SHOP_COST}
                        onClick={() => handleBuySeed(seedKey)}
                        className="px-2.5 py-1 rounded-full bg-[#dcfce7] hover:bg-[#bbf7d0] disabled:opacity-50 border border-[#166534] text-[#166534] text-xs font-bold"
                      >
                        {activeFarmRegion === 'dairy_cheese' ? `+1 Bó cỏ (${ESSAY_TOWN_SEED_SHOP_COST} Xu)` : `+1 Hạt (${ESSAY_TOWN_SEED_SHOP_COST} Xu)`}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {regionPlots.map((plot, idx) => {
                        const remainMs = plot.state === 'growing' ? Math.max(0, (plot.readyAtMs || 0) - nowMs) : 0;
                        const isReady = plot.state === 'growing' && remainMs === 0;
                        const rew = ESSAY_TOWN_HARVEST_REWARDS[activeFarmRegion];
                        const isDairyView = activeFarmRegion === 'dairy_cheese';
                        return (
                          <div key={idx} className="p-2.5 rounded-xl bg-white dark:bg-[#09090B] border-2 border-[#4e342e]/25 dark:border-[#27272A] flex flex-col justify-between gap-2 text-xs">
                            <div className="font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">{isDairyView ? `Chuồng #${idx + 1}` : `Ô #${idx + 1}`}</div>
                            {!plot.unlocked ? (
                              <button
                                type="button"
                                onClick={() => handlePlotAction(activeFarmRegion, idx)}
                                className={`w-full py-1.5 px-2 rounded-lg text-white font-bold ${
                                  profile.coins < (ESSAY_TOWN_PLOT_COSTS[idx] || 85)
                                    ? 'bg-[#b87d4b]/75 hover:bg-[#9c6b43]'
                                    : 'bg-[#b87d4b] hover:bg-[#9c6b43]'
                                }`}
                              >
                                Mua ({ESSAY_TOWN_PLOT_COSTS[idx]} Xu)
                              </button>
                            ) : plot.state === 'empty' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handlePlotAction(activeFarmRegion, idx)}
                                className={`w-full py-1.5 px-2 rounded-lg text-white font-bold inline-flex items-center justify-center gap-1 ${
                                  regionSeedCount < 1
                                    ? 'bg-emerald-600/70 hover:bg-emerald-600'
                                    : 'bg-[#22c55e] hover:bg-[#16a34a]'
                                }`}
                              >
                                <Sprout className="w-3.5 h-3.5" /> {isDairyView ? (regionSeedCount < 1 ? 'Cần cỏ' : 'Cho ăn') : (regionSeedCount < 1 ? 'Cần hạt' : 'Gieo')}
                              </button>
                            ) : plot.state === 'planted' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handlePlotAction(activeFarmRegion, idx)}
                                className="w-full py-1.5 px-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold inline-flex items-center justify-center gap-1"
                              >
                                <Droplets className="w-3.5 h-3.5" /> {isDairyView ? 'Cho uống' : 'Tưới'}
                              </button>
                            ) : isReady ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handlePlotAction(activeFarmRegion, idx)}
                                className="w-full py-1.5 px-2 rounded-lg bg-[#facc15] hover:bg-[#eab308] border border-[#4e342e] text-[#4e342e] font-extrabold"
                              >
                                {isDairyView ? `Vắt sữa (+${rew.bonusCoins} Xu)` : `Thu (+${rew.bonusCoins} Xu)`}
                              </button>
                            ) : (
                              <div className="w-full py-1.5 px-2 rounded-lg bg-[#14532d] text-[#dcfce7] font-mono font-bold text-center">
                                {formatDuration(remainMs)}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Factory Upgrade & Processing Cards */}
                  <div className="lg:col-span-5 bg-[#fff8e7] dark:bg-[#18181B] border-2 border-[#4e342e]/25 dark:border-[#27272A] rounded-2xl p-4 space-y-2.5">
                    <h3 className="text-sm font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">
                      Nhà máy chế biến &amp; Nâng cấp
                    </h3>
                    {regionFactoryIds.map(fid => {
                      const cfg = ESSAY_TOWN_FACTORY_CONFIG[fid];
                      const fac = profile.factories?.[fid] || { level: 1, state: 'idle' };
                      const lvlCfg = cfg.levels.find(l => l.level === fac.level) || cfg.levels[0];
                      const nextCfg = cfg.levels.find(l => l.level === fac.level + 1);
                      const remainMs = fac.state === 'processing' ? Math.max(0, (fac.readyAtMs || 0) - nowMs) : 0;
                      const isReady = fac.state === 'processing' && remainMs === 0;
                      const inputQty = Number(profile.inventory?.[cfg.inputId] || 0);
                      return (
                        <div key={fid} className="p-2.5 rounded-xl bg-white dark:bg-[#09090B] border-2 border-[#4e342e]/25 dark:border-[#27272A] space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">
                              {cfg.name} · <span className="text-[#d96b52]">Lv.{fac.level}/3</span>
                            </span>
                            <span className="text-[#6d4c41] dark:text-[#A1A1AA]">
                              x{lvlCfg.outputQty} · {formatDuration(lvlCfg.durationMs)}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {fac.state === 'idle' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleFactoryAction(fid, 'process')}
                                className={`flex-1 py-1.5 px-2.5 rounded-lg text-white font-bold ${
                                  inputQty < 1
                                    ? 'bg-slate-500 hover:bg-slate-600'
                                    : 'bg-[#0369A1] hover:bg-[#075985]'
                                }`}
                              >
                                {inputQty < 1 ? 'Thiếu NL (0)' : `Chế biến (có ${inputQty} NL)`}
                              </button>
                            ) : isReady ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleFactoryAction(fid, 'collect')}
                                className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#facc15] border border-[#4e342e] text-[#4e342e] font-extrabold"
                              >
                                Thu +{fac.pendingOutputQty} (+{lvlCfg.bonusCoins} Xu)
                              </button>
                            ) : (
                              <div className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#14532d] text-[#dcfce7] font-mono font-bold text-center">
                                Đang ép: {formatDuration(remainMs)}
                              </div>
                            )}

                            {nextCfg ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleFactoryAction(fid, 'upgrade')}
                                className={`inline-flex items-center gap-1 py-1.5 px-2.5 rounded-lg text-white font-bold shrink-0 ${
                                  profile.coins < nextCfg.upgradeCost
                                    ? 'bg-[#d96b52]/75 hover:bg-[#b8513b]'
                                    : 'bg-[#d96b52] hover:bg-[#b8513b]'
                                }`}
                              >
                                <ArrowUpCircle className="w-3.5 h-3.5" /> Lv.{nextCfg.level} ({nextCfg.upgradeCost} Xu)
                              </button>
                            ) : (
                              <span className="py-1.5 px-2.5 rounded-lg bg-[#fde047] text-[#4e342e] font-extrabold shrink-0">MAX</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Chain Switcher & Translation Panel */}
              <div ref={translationBoxRef} className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {chains.filter(c => profile.unlockedChains.includes(c.id)).map(ch => (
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
            </div>
          )}

          {activeTab === 'book' && (
            <EssayTownEssayBookPanel
              chains={chains}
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
        </>
      )}

      {/* CENTERED OVERLAY MODALS (Shop / Wardrobe / Friends / Tournament) */}
      {activeModal && !visitingTown && (
        <div
          data-testid={`essaytown-modal-${activeModal}`}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModal(null);
          }}
        >
          <div className="w-full max-w-5xl max-h-[88vh] rounded-2xl bg-[#fff8e7] dark:bg-[#09090B] border-4 border-[#4e342e] dark:border-[#3f3f46] shadow-[0_10px_0_rgba(78,52,46,0.45)] flex flex-col overflow-hidden">
            <div className="sticky top-0 z-10 px-4 py-3 bg-[#fef3d6] dark:bg-[#18181B] border-b-2 border-[#4e342e]/30 dark:border-[#27272A] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-[#4e342e] dark:text-[#FAFAFA] truncate">
                  {activeModal === 'guide' && 'Hướng Dẫn Chơi EssayTown'}
                  {activeModal === 'curriculum' && 'Quản Lý Bộ Đề IELTS & Kiểm Tra Chấm Câu'}
                  {activeModal === 'shop' && 'Cửa Hàng, Thuê NPC & Xe Tải Bán Hàng'}
                  {activeModal === 'wardrobe' && 'Nhân Vật & Tủ Đồ Phụ Kiện'}
                  {activeModal === 'friends' && 'Bạn Bè & Đi Thăm Nông Trại'}
                  {activeModal === 'event' && 'Event Đấu Giải Nông Trại'}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fff8e7] border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e] tabular-nums">
                  <Coins className="w-3.5 h-3.5 text-[#b45309]" />
                  <span>{Number(profile.coins || 0).toLocaleString('vi-VN')} Xu</span>
                </span>
                <button
                  type="button"
                  data-testid="essaytown-modal-close"
                  onClick={() => setActiveModal(null)}
                  aria-label="Đóng cửa sổ"
                  className="p-1.5 rounded-full bg-white hover:bg-[#fde68a] border-2 border-[#4e342e] text-[#4e342e]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-y-auto flex-1">
              {activeModal === 'guide' && (
                <div className="space-y-4 text-xs text-[#4e342e] dark:text-[#FAFAFA]">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#fef3d6] dark:bg-[#18181B] border-2 border-[#4e342e]/25 dark:border-[#27272A] rounded-xl p-3">
                    <p className="font-semibold leading-relaxed">
                      Thành phẩm chạy ra khỏi nhà máy tới <strong>Xe Tải Giao Hàng</strong> sẽ <strong>tự động bán &amp; cộng Xu thẳng vào ví</strong>.
                      {isStaff && ' (Admin / Giáo viên có thể sửa hoặc thêm bước hướng dẫn trực tiếp ngay tại đây.)'}
                    </p>
                    {isStaff && !editingGuide && (
                      <button
                        type="button"
                        data-testid="guide-edit-toggle"
                        onClick={() => {
                          setDraftGuideSteps(tutorialSteps.map(s => ({ ...s })));
                          setEditingGuide(true);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#fde047] hover:bg-[#facc15] border-2 border-[#4e342e] text-[#4e342e] font-extrabold shrink-0"
                      >
                        Chỉnh sửa / Thêm hướng dẫn
                      </button>
                    )}
                  </div>

                  {!editingGuide ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {tutorialSteps.map((step, idx) => (
                        <div
                          key={step.id || idx}
                          className="rounded-xl bg-white dark:bg-[#18181B] border-2 border-[#4e342e]/25 dark:border-[#27272A] p-3.5 flex flex-col justify-between gap-2.5"
                        >
                          <div className="space-y-1.5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#fde047] border border-[#4e342e] text-[11px] font-extrabold text-[#4e342e]">
                              {step.badge || `Bước ${idx + 1}`}
                            </span>
                            <h3 className="text-sm font-extrabold text-[#4e342e] dark:text-[#FAFAFA]">
                              {step.title}
                            </h3>
                            <p className="text-xs text-[#6d4c41] dark:text-[#A1A1AA] leading-relaxed">
                              {step.desc}
                            </p>
                          </div>
                          {step.targetZone && step.targetZone !== 'none' && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveModal(null);
                                if (step.targetZone === 'shop') {
                                  setActiveModal('shop');
                                } else if (step.targetZone === 'translation') {
                                  setActiveTab('play');
                                  setTimeout(() => translationBoxRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
                                } else {
                                  setActiveTab('play');
                                  setPreviewGuideTarget(step.targetZone);
                                  setTimeout(() => setPreviewGuideTarget(null), 5000);
                                }
                              }}
                              className="self-start inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#dcfce7] hover:bg-[#bbf7d0] border border-[#166534] text-[#14532d] font-bold"
                            >
                              <span>Đi tới mục này</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-3" data-testid="guide-editor-panel">
                      {draftGuideSteps.map((step, idx) => (
                        <div key={step.id || idx} className="rounded-xl bg-white dark:bg-[#18181B] border-2 border-[#4e342e]/30 p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-extrabold text-[#15803d]">Mục #{idx + 1}</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => setDraftGuideSteps(prev => {
                                  const arr = [...prev];
                                  [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                                  return arr;
                                })}
                                className="p-1 rounded bg-[#fef3d6] border border-[#4e342e]/40 disabled:opacity-35"
                                title="Di chuyển lên"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === draftGuideSteps.length - 1}
                                onClick={() => setDraftGuideSteps(prev => {
                                  const arr = [...prev];
                                  [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                                  return arr;
                                })}
                                className="p-1 rounded bg-[#fef3d6] border border-[#4e342e]/40 disabled:opacity-35"
                                title="Di chuyển xuống"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={draftGuideSteps.length <= 1}
                                onClick={() => setDraftGuideSteps(prev => prev.filter((_, i) => i !== idx))}
                                className="p-1 rounded bg-rose-100 text-rose-700 border border-rose-300 disabled:opacity-35"
                                title="Xóa bước này"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <input
                              type="text"
                              value={step.badge || ''}
                              onChange={e => setDraftGuideSteps(prev => prev.map((s, i) => (i === idx ? { ...s, badge: e.target.value } : s)))}
                              placeholder="Nhãn (vd: Bước 1)"
                              className="sm:col-span-3 rounded-lg border-2 border-[#4e342e]/25 px-2.5 py-1.5 text-xs bg-[#fffdf7] text-[#0F172A]"
                            />
                            <input
                              type="text"
                              value={step.title || ''}
                              onChange={e => setDraftGuideSteps(prev => prev.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)))}
                              placeholder="Tiêu đề hướng dẫn"
                              className="sm:col-span-6 rounded-lg border-2 border-[#4e342e]/25 px-2.5 py-1.5 text-xs font-bold bg-[#fffdf7] text-[#0F172A]"
                            />
                            <select
                              value={step.targetZone || 'none'}
                              onChange={e => setDraftGuideSteps(prev => prev.map((s, i) => (i === idx ? { ...s, targetZone: e.target.value } : s)))}
                              className="sm:col-span-3 rounded-lg border-2 border-[#4e342e]/25 px-2 py-1.5 text-xs bg-[#fffdf7] text-[#0F172A]"
                            >
                              <option value="none">Không chỉ vị trí</option>
                              <option value="translation">Khung dịch câu</option>
                              <option value="plot0">Ô ruộng #1</option>
                              <option value="factory">Nhà máy trung tâm</option>
                              <option value="truck">Xe tải giao hàng</option>
                              <option value="shop">Cửa hàng &amp; NPC</option>
                            </select>
                          </div>
                          <textarea
                            rows={2}
                            value={step.desc || ''}
                            onChange={e => setDraftGuideSteps(prev => prev.map((s, i) => (i === idx ? { ...s, desc: e.target.value } : s)))}
                            placeholder="Nội dung giải thích chi tiết cho học sinh..."
                            className="w-full rounded-lg border-2 border-[#4e342e]/25 px-2.5 py-1.5 text-xs bg-[#fffdf7] text-[#0F172A]"
                          />
                        </div>
                      ))}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={draftGuideSteps.length >= 10}
                            onClick={() => setDraftGuideSteps(prev => [
                              ...prev,
                              {
                                id: `custom_${Date.now()}`,
                                badge: `Bước ${prev.length + 1}`,
                                title: '',
                                desc: '',
                                targetZone: 'none'
                              }
                            ])}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#bbf7d0] hover:bg-[#86efac] border-2 border-[#4e342e] text-[#14532d] font-extrabold disabled:opacity-45"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Thêm bước mới</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              const { ok, data } = await fetchJson('/api/sync/essaytown/admin/config', {
                                method: 'POST',
                                body: JSON.stringify({ resetTutorialSteps: true })
                              });
                              setBusy(false);
                              if (ok) {
                                setState(prev => (prev ? { ...prev, tutorialSteps: data.tutorialSteps } : prev));
                                setEditingGuide(false);
                                showToast?.('Đã khôi phục hướng dẫn mặc định.', 'info');
                              }
                            }}
                            className="px-3 py-2 rounded-xl bg-white hover:bg-[#fef3d6] border-2 border-[#4e342e]/40 text-[#6d4c41] font-bold"
                          >
                            Khôi phục mặc định
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingGuide(false)}
                            className="px-3 py-2 rounded-xl bg-white border-2 border-[#4e342e]/40 font-bold text-[#6d4c41]"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            data-testid="guide-save-btn"
                            onClick={async () => {
                              setBusy(true);
                              const { ok, data } = await fetchJson('/api/sync/essaytown/admin/config', {
                                method: 'POST',
                                body: JSON.stringify({ tutorialSteps: draftGuideSteps })
                              });
                              setBusy(false);
                              if (ok) {
                                setState(prev => (prev ? { ...prev, tutorialSteps: data.tutorialSteps } : prev));
                                setEditingGuide(false);
                                showToast?.('Đã lưu hướng dẫn chơi EssayTown!', 'success');
                              } else {
                                showToast?.(data?.error || 'Không lưu được hướng dẫn.', 'error');
                              }
                            }}
                            className="px-4 py-2 rounded-xl bg-[#fde047] hover:bg-[#facc15] border-2 border-[#4e342e] text-[#4e342e] font-extrabold shadow-[0_2px_0_#4e342e]"
                          >
                            Lưu hướng dẫn
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {activeModal === 'curriculum' && isStaff && (
                <EssayTownCurriculumModal
                  busy={busy}
                  chains={chains}
                  customChainIds={state.customChainIds || []}
                  graderMode={state.graderMode || 'deterministic'}
                  onBulkImportChain={handleBulkImportChain}
                  onResetChain={handleResetChain}
                  onSaveChain={handleSaveChain}
                  onTestGrade={handleTestGrade}
                />
              )}
              {activeModal === 'shop' && (
                <EssayTownShopPanel
                  busy={busy}
                  onBuyShopItem={handleBuyShopItem}
                  onHireHelper={handleHireHelper}
                  onOpenWardrobe={() => setActiveModal('wardrobe')}
                  onSellProduct={handleSellProduct}
                  onToggleHelper={handleToggleHelper}
                  profile={profile}
                />
              )}
              {activeModal === 'wardrobe' && (
                <EssayTownWardrobePanel
                  busy={busy}
                  onSaveAvatar={handleSaveAvatar}
                  profile={profile}
                />
              )}
              {activeModal === 'friends' && (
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
              {activeModal === 'event' && (
                <EssayTownTournamentPanel
                  busy={busy}
                  chains={chains}
                  isStaff={isStaff}
                  onCreateTournament={handleCreateTournament}
                  onFinalizeTournament={handleFinalizeTournament}
                  onSetStatus={handleSetTournamentStatus}
                  onStartTournament={handleStartTournament}
                  onSubmitTournamentSentence={handleSubmitTournamentSentence}
                  tournaments={state.tournaments || []}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* IN-GAME SHORTAGE + QUICK IELTS QUESTION MODAL */}
      {shortagePrompt && !visitingTown && (() => {
        const sChain = chains.find(c => c.id === shortagePrompt.regionId) || activeChain;
        const quickSentence =
          sChain?.sentences.find(s => !(profile.sentenceScores?.[s.id] >= 1)) ||
          sChain?.sentences.find(s => (profile.sentenceScores?.[s.id] || 0) < 10) ||
          null;
        return (
          <div
            data-testid="shortage-ielts-modal"
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShortagePrompt(null);
            }}
          >
            <div className="w-full max-w-xl max-h-[88vh] rounded-2xl bg-[#fff8e7] border-4 border-[#4e342e] shadow-[0_10px_0_rgba(78,52,46,0.45)] overflow-hidden flex flex-col">
              <div className="px-4 py-3 bg-[#fde68a] border-b-2 border-[#4e342e]/40 flex items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-[#4e342e]">
                  {shortagePrompt.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setShortagePrompt(null)}
                  aria-label="Đóng thông báo"
                  className="p-1 rounded-full bg-white hover:bg-[#fef3d6] border-2 border-[#4e342e] text-[#4e342e]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3 overflow-y-auto text-xs text-[#4e342e]">
                <p className="font-semibold leading-relaxed bg-[#fef3d6] border border-[#4e342e]/25 rounded-xl p-3">
                  {shortagePrompt.message}
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShortagePrompt(null);
                      setActiveModal('shop');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#86efac] hover:bg-[#4ade80] border-2 border-[#4e342e] font-extrabold text-[#14532d]"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Mở Cửa Hàng ngay</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShortagePrompt(null)}
                    className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#fef3d6] border-2 border-[#4e342e]/40 font-bold text-[#6d4c41]"
                  >
                    Để sau
                  </button>
                </div>

                {quickSentence ? (
                  <div className="rounded-xl bg-white border-2 border-[#4e342e]/30 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-[#15803d]">
                        Câu IELTS nhanh ({sChain.shortTitle} · #{quickSentence.order})
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#fef3c7] border border-[#d97706] text-[11px] font-bold text-[#92400e]">
                        +2 hạt &amp; tối đa 10 Xu
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#0F172A] leading-relaxed">
                      {quickSentence.vi}
                    </p>
                    <textarea
                      rows={3}
                      value={shortageAnswer}
                      onChange={e => setShortageAnswer(e.target.value)}
                      placeholder="Nhập câu dịch tiếng Anh của bạn tại đây..."
                      className="w-full rounded-xl border-2 border-[#4e342e]/30 focus:border-[#0369A1] focus:outline-none p-2.5 text-xs text-[#0F172A] bg-[#fffdf7]"
                    />
                    {shortageResult && (
                      <div className={`rounded-xl p-2.5 border text-[11px] space-y-1 ${
                        shortageResult.grade?.passed
                          ? 'bg-[#dcfce7] border-[#166534] text-[#14532d]'
                          : 'bg-[#fee2e2] border-[#b91c1c] text-[#7f1d1d]'
                      }`}>
                        <p className="font-extrabold">
                          Điểm: {shortageResult.grade?.score ?? 0}/10 · +{shortageResult.coinDelta || 0} Xu
                          {shortageResult.seedsAwarded > 0 ? ` · +${shortageResult.seedsAwarded} hạt giống` : ''}
                          {shortageResult.speedupAppliedMs > 0 ? ' · Tăng tốc cây chín!' : ''}
                        </p>
                        {(shortageResult.grade?.errors || []).length > 0 && (
                          <ul className="list-disc pl-4 space-y-0.5">
                            {shortageResult.grade.errors.map((err, i) => <li key={i}>{err}</li>)}
                          </ul>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={busy || !shortageAnswer.trim()}
                      onClick={async () => {
                        const res = await handleSubmitSentence(quickSentence.id, shortageAnswer.trim());
                        if (res && res.ok !== false) {
                          setShortageResult(res);
                          if (res.grade?.passed) setShortageAnswer('');
                        }
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#fde047] hover:bg-[#facc15] disabled:opacity-45 border-2 border-[#4e342e] text-[#4e342e] font-extrabold shadow-[0_2px_0_#4e342e]"
                    >
                      {busy ? 'Đang chấm câu...' : 'Nộp câu nhận +2 hạt & Xu ngay!'}
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#dcfce7] border-2 border-[#166534] p-3 text-xs font-bold text-[#14532d]">
                    Toàn bộ câu trong vùng {sChain?.shortTitle} đã đạt tối đa 10/10 Xu! Hãy mở Cửa Hàng hoặc chuyển sang vùng tiếp theo.
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
