import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  Coins,
  Hammer,
  HelpCircle,
  Lock,
  Maximize2,
  Minimize2,
  Move,
  Package,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sprout,
  Star,
  Trophy,
  Truck,
  Users,
  X,
  Zap
} from 'lucide-react';
import {
  ESSAY_TOWN_BUILDINGS,
  ESSAY_TOWN_DECORATIONS,
  ESSAY_TOWN_ENERGY_MAX,
  ESSAY_TOWN_GUIDED_TUTORIAL,
  ESSAY_TOWN_PLOT_ITEM,
  ESSAY_TOWN_PRODUCTS,
  ESSAY_TOWN_RESIDENTS,
  ESSAY_TOWN_TOWN1_ESSAY_TARGET,
  ESSAY_TOWN_ZONES,
  ZONE_MANIFESTS,
  formatBuildDuration,
  getZoneManifest
} from '../constants/essayTownData';
import EssayTownBarnModal from '../components/essaytown/EssayTownBarnModal';
import EssayTownIsoMap from '../components/essaytown/EssayTownIsoMap';
import EssayTownFishingModal from '../components/essaytown/EssayTownFishingModal';
import EssayTownLibraryModal from '../components/essaytown/EssayTownLibraryModal';
import EssayTownRoadTripCutscene from '../components/essaytown/EssayTownRoadTripCutscene';
import EssayTownShopPanel from '../components/essaytown/EssayTownShopPanel';
import { ESSAY_TOWN_SPRITES } from '../components/essaytown/essayTownSprites';
import EssayTownTranslationPanel from '../components/essaytown/EssayTownTranslationPanel';
import EssayTownTutorialOverlay from '../components/essaytown/EssayTownTutorialOverlay';
import {
  EssayTownEssayBookPanel,
  EssayTownFriendsPanel,
  EssayTownTournamentPanel
} from '../components/essaytown/EssayTownSocialAndEvents';

// ==========================================
// ESSAYTOWN v2 FULL-VIEWPORT GAME SCREEN (100dvh, ZERO PAGE SCROLL)
// - Watercolor Animal Crossing + Township single world map (Zones 1, 2, 3 playable)
// - Top floating cozy HUD pills + right floating Translation Dock (bottom-sheet on mobile)
// - Interactive forced-step NPC guided tutorial led by Mèo Hướng Dẫn Milo
// - Live station task-action bursts on every translated sentence / delivery
// - Zero polling / zero passive AFK income
// Zero em-dash policy in all strings.
// ==========================================

export default function EssayTown({
  currentUser = null,
  essayTownStudentAccess = false,
  onBack = null,
  onStudentAccessChanged = null,
  showToast = null
}) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [lockedForUser, setLockedForUser] = useState(false);
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [viewedZoneId, setViewedZoneId] = useState('zone_1');
  const [tutorialStep, setTutorialStep] = useState(null); // null | 0..4
  const [actionFx, setActionFx] = useState(null); // { type, buildingId, label, id }
  const [activeModal, setActiveModal] = useState(null); // null | 'barn' | 'library' | 'book' | 'shop' | 'bag' | 'wardrobe' | 'friends' | 'event' | 'zone'
  const [cutsceneMode, setCutsceneMode] = useState(null); // null | 'preview' | 'travel'
  const [energyAnchor, setEnergyAnchor] = useState(() => ({ current: ESSAY_TOWN_ENERGY_MAX, nextRegenInMs: 0, atMs: Date.now() }));
  const [shopTab, setShopTab] = useState('market');
  const [zoneModalId] = useState('zone_2');
  const [selectedEssayId, setSelectedEssayId] = useState('z1_e01_education');
  const [selectedSentenceId, setSelectedSentenceId] = useState('');
  const [lastGrade, setLastGrade] = useState(null);
  const [visitingTown, setVisitingTown] = useState(null);
  const [visitMeta, setVisitMeta] = useState(null);
  const [placingItemId, setPlacingItemId] = useState(null);
  const [moveMode, setMoveMode] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [townNameInput, setTownNameInput] = useState('');
  const [renameModalOpen, setRenameModalOpen] = useState(false);

  const actionFxTimerRef = useRef(null);
  const clockOffsetRef = useRef(0); // serverMs - clientMs (eliminates PC/phone clock skew)
  const onStudentAccessChangedRef = useRef(onStudentAccessChanged);
  const showToastRef = useRef(showToast);
  useEffect(() => { onStudentAccessChangedRef.current = onStudentAccessChanged; }, [onStudentAccessChanged]);
  useEffect(() => { showToastRef.current = showToast; }, [showToast]);
  useEffect(() => () => { if (actionFxTimerRef.current) clearTimeout(actionFxTimerRef.current); }, []);

  const triggerActionFx = useCallback((fx) => {
    setActionFx({ ...fx, id: Date.now() });
    if (actionFxTimerRef.current) clearTimeout(actionFxTimerRef.current);
    actionFxTimerRef.current = setTimeout(() => setActionFx(null), 2650);
  }, []);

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
    const serverMs = Number(data?.serverNowMs) || Date.parse(res.headers.get('date') || '');
    if (Number.isFinite(serverMs) && serverMs > 0) {
      clockOffsetRef.current = serverMs - Date.now();
    }
    return { status: res.status, ok: res.ok && Boolean(data?.ok), data };
  }, []);

  const loadState = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    const { status, ok, data } = await fetchJson('/api/sync/essaytown/state', { method: 'GET' });
    if (status === 403 && data?.code === 'ESSAYTOWN_LOCKED') {
      onStudentAccessChangedRef.current?.(false);
      setLockedForUser(true);
      setLoading(false);
      return;
    }
    if (!ok) {
      setErrorMsg(data?.error || 'Could not load EssayTown data.');
      setLoading(false);
      return;
    }
    setLockedForUser(false);
    setNowMs(Date.now() + clockOffsetRef.current);
    setState(data);
    if (data?.energyInfo) {
      setEnergyAnchor({ current: data.energyInfo.current, nextRegenInMs: data.energyInfo.nextRegenInMs, atMs: Date.now() + clockOffsetRef.current });
    }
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
    if (data?.profile?.onboardingDone && !data?.profile?.tutorialDone && Number(data?.profile?.townLevel || 1) === 1) {
      setTutorialStep(0);
    }
    setLoading(false);
  }, [fetchJson]);

  useEffect(() => {
    const t = setTimeout(() => { loadState(); }, 0);
    return () => clearTimeout(t);
  }, [loadState, currentUser?.username, essayTownStudentAccess]);

  // Prevent outer document body scrollbar while inside full-viewport game
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prevOverflow; };
  }, []);

  const essays = useMemo(() => state?.essays || [], [state]);
  const profile = state?.profile || null;
  const stats = state?.stats || { townLevel: 1, totalCoins: 0, completedEssaysCount: 0, completedZone1EssaysCount: 0, totalEssaysAll: 16, totalSeeds: 0 };
  const isStaff = Boolean(state?.viewer?.isStaff || currentUser?.role === 'teacher' || currentUser?.isSuperAdmin);
  const isSuperAdmin = Boolean(state?.viewer?.isSuperAdmin || currentUser?.isSuperAdmin);
  const studentAccess = Boolean(state?.config?.studentAccess);

  // Conditional 1s UI countdown ticker ONLY when a plot/craft/build timer is active (zero polling)
  const hasActiveTimer = useMemo(() => {
    if (!profile) return false;
    const t = nowMs;
    if (Number(energyAnchor.current ?? ESSAY_TOWN_ENERGY_MAX) < ESSAY_TOWN_ENERGY_MAX) return true;
    const plotActive = (profile.plots || []).some(p => Number(p.readyAtMs || 0) > t || Number(p.readyBuildAtMs || 0) > t);
    if (plotActive) return true;
    const nodeActive = Object.values(profile.nodeRespawnAt || {}).some(ms => Number(ms || 0) > t);
    if (nodeActive) return true;
    const jobActive = Object.values(profile.factoryJobs || {}).some(j => Number(j?.readyAtMs || 0) > t);
    if (jobActive) return true;
    const fBuildActive = Object.values(profile.factoryBuildReadyAt || {}).some(ms => Number(ms || 0) > t);
    if (fBuildActive) return true;
    return (profile.placedItems || []).some(it => Number(it.readyBuildAtMs || 0) > t);
  }, [profile, nowMs, energyAnchor]);

  const liveEnergy = useMemo(() => {
    const max = ESSAY_TOWN_ENERGY_MAX;
    const interval = 60_000;
    const base = Math.max(0, Math.min(max, Number(energyAnchor.current ?? max)));
    if (base >= max) return { current: max, max, regenLabel: '' };
    const elapsed = Math.max(0, nowMs - energyAnchor.atMs);
    const firstRemain = Math.max(0, Number(energyAnchor.nextRegenInMs || interval));
    let current = base;
    let remMs = 0;
    if (elapsed < firstRemain) {
      remMs = firstRemain - elapsed;
    } else {
      const afterFirst = elapsed - firstRemain;
      const gained = 1 + Math.floor(afterFirst / interval);
      current = Math.min(max, base + gained);
      remMs = current >= max ? 0 : interval - (afterFirst % interval);
    }
    const sec = Math.max(0, Math.ceil(remMs / 1000));
    return { current, max, regenLabel: current >= max ? '' : `+1 in 00:${String(sec % 60).padStart(2, '0')}` };
  }, [energyAnchor, nowMs]);

  const canTravelNewLand = Boolean((stats.completedZone1EssaysCount || 0) >= ESSAY_TOWN_TOWN1_ESSAY_TARGET && !visitingTown);

  const syncEnergyFromResp = useCallback((data) => {
    if (data?.energyInfo) {
      setEnergyAnchor({
        current: data.energyInfo.current,
        nextRegenInMs: data.energyInfo.nextRegenInMs,
        atMs: Date.now() + clockOffsetRef.current
      });
    }
  }, []);

  const handleGatherNode = async (nodeId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/gather', {
      method: 'POST',
      body: JSON.stringify({ nodeId })
    });
    setBusy(false);
    if (!ok) {
      if (data?.energyInfo) syncEnergyFromResp(data);
      notify(data?.error || 'Could not gather resource.', 'error');
      return;
    }
    syncEnergyFromResp(data);
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    const g = data.gathered;
    if (g) {
      triggerActionFx({ type: 'process', label: `+${g.qty} ${g.label} · -${g.energySpent}E · +${g.xpGain} XP` });
      notify(`+${g.qty} ${g.label} (-${g.energySpent} Energy, +${g.xpGain} XP)`);
    }
  };

  const handleUseEnergyItem = async (itemId, buyIfMissing = false) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/energy/use', {
      method: 'POST',
      body: JSON.stringify({ itemId, buyIfMissing })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not restore energy.', 'error');
      return;
    }
    syncEnergyFromResp(data);
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    notify(`+${data.energyAdded} Energy restored!`);
  };

  const handleFertilizePlot = async (plotId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/plots/fertilize', {
      method: 'POST',
      body: JSON.stringify({ plotId, buyIfMissing: true })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not fertilize crop.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    notify('Crop finished instantly with Speed Fertilizer!');
  };

  const handleBuildFactoryWithMaterials = async (buildingId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/factories/build', {
      method: 'POST',
      body: JSON.stringify({ buildingId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Cannot build factory yet.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats, essays: data.essays || prev.essays }));
    notify(`Factory built! +${data.xpGain || 60} XP`);
  };

  const handleFeedPasture = async (animalId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/pastures/feed', {
      method: 'POST',
      body: JSON.stringify({ animalId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Need crops in Barn to feed animals.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    triggerActionFx({ type: 'process', label: `Fed! Producing...` });
    notify(`Fed animals with ${data.fedWith}!`);
  };

  const handleCollectPasture = async (animalId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/pastures/collect', {
      method: 'POST',
      body: JSON.stringify({ animalId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Animals are still producing.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    const label = data.productId?.replace(/_/g, ' ') || 'goods';
    triggerActionFx({ type: 'process', label: `+${data.qty} ${label} · +${data.xpGain || 15} XP` });
    notify(`Collected +${data.qty} ${label} (+${data.xpGain || 15} XP)!`);
  };

  const handleTravelNewLand = async () => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/travel', {
      method: 'POST',
      body: JSON.stringify({ targetZoneId: 'zone_2' })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Finish all 15 essays in Town 1 first!', 'error');
      return;
    }
    setState(data);
    syncEnergyFromResp(data);
    setCutsceneMode('travel');
  };

  const handleAdminQaAction = async (action) => {
    if (!isStaff) return;
    if (action === 'preview_cutscene') {
      setCutsceneMode('preview');
      return;
    }
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/admin/qa', {
      method: 'POST',
      body: JSON.stringify({ action })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'QA action failed.', 'error');
      return;
    }
    setNowMs(Date.now() + clockOffsetRef.current);
    syncEnergyFromResp(data);
    setState(data);
    notify(`QA: ${action.replace(/_/g, ' ')} done.`);
  };

  useEffect(() => {
    if (!hasActiveTimer) return undefined;
    const timer = setTimeout(() => setNowMs(Date.now() + clockOffsetRef.current), 500);
    return () => clearTimeout(timer);
  }, [hasActiveTimer, nowMs]);

  const buildBagEntries = useMemo(() => {
    const bag = profile?.buildBag || {};
    const isTutorialFast = !profile?.tutorialDone;
    return Object.entries(bag)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([itemId, qty]) => {
        if (itemId === ESSAY_TOWN_PLOT_ITEM.id) {
          return { itemId, qty: Number(qty), label: ESSAY_TOWN_PLOT_ITEM.label, desc: ESSAY_TOWN_PLOT_ITEM.desc, buildSeconds: isTutorialFast ? 2 : ESSAY_TOWN_PLOT_ITEM.buildSeconds, thumb: ESSAY_TOWN_SPRITES.plot_soil_empty };
        }
        const fac = ESSAY_TOWN_BUILDINGS.find(b => b.id === itemId);
        if (fac) {
          const manifestLay = getZoneManifest(fac.zoneId || 'zone_1').factories?.[fac.id];
          const thumbKey = manifestLay?.sprite || (fac.id.startsWith('zone2_') || fac.id.startsWith('zone3_') ? fac.id : `factory_${fac.id.replace('_factory', '')}`);
          const alreadyBuilt = Number(profile?.factoryLevels?.[fac.id] || 0) >= 1;
          return {
            itemId,
            qty: Number(qty),
            label: fac.label,
            desc: alreadyBuilt ? 'Ready to re-place for free (keeps current level).' : 'Agricultural processing factory.',
            buildSeconds: alreadyBuilt ? 0 : (isTutorialFast ? 2 : (fac.buildSeconds || 45)),
            thumb: ESSAY_TOWN_SPRITES[thumbKey]
          };
        }
        const res = ESSAY_TOWN_RESIDENTS.find(r => r.id === itemId);
        if (res) {
          const resKey = `resident_${res.id.replace('res_', '')}`;
          return { itemId, qty: Number(qty), label: `${res.name}'s House`, desc: res.desc || 'Villager cottage.', buildSeconds: 0, thumb: ESSAY_TOWN_SPRITES[resKey] };
        }
        const deco = ESSAY_TOWN_DECORATIONS.find(d => d.id === itemId);
        return { itemId, qty: Number(qty), label: deco?.label || itemId, desc: deco?.desc || '', buildSeconds: isTutorialFast ? 2 : (deco?.buildSeconds || 5), thumb: ESSAY_TOWN_SPRITES[itemId] };
      });
  }, [profile]);
  const totalBagCount = useMemo(() => buildBagEntries.reduce((s, x) => s + x.qty, 0), [buildBagEntries]);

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
  const canDeliverActive = Boolean(activeEssay?.unlocked && activeProg.allDone && !activeProg.delivered);
  const activeTutStep = tutorialStep !== null && !visitingTown ? ESSAY_TOWN_GUIDED_TUTORIAL[tutorialStep] : null;
  const tutorialTarget = activeTutStep?.id === 'tut_plant' || activeTutStep?.id === 'tut_harvest'
    ? (profile?.plots?.[0]?.id || 'plot_1')
    : (activeTutStep?.id === 'tut_craft_collect' || activeTutStep?.id === 'tut_upgrade_essay')
      ? 'juice_factory'
      : null;
  const dockElevated = false;
  const shopElevated = activeTutStep?.id === 'tut_sell' || activeTutStep?.id === 'tut_buy_factory';

  const focusEssayInDock = useCallback((essayId, sentenceId = '') => {
    setSelectedEssayId(essayId);
    setLastGrade(null);
    const eObj = essays.find(e => e.id === essayId);
    if (eObj?.zoneId) setViewedZoneId(eObj.zoneId);
    if (sentenceId) {
      setSelectedSentenceId(sentenceId);
    } else {
      const nextS = (eObj?.sentences || []).find(s => Number(profile?.sentenceScores?.[s.id] || 0) === 0) || eObj?.sentences?.[0];
      if (nextS) setSelectedSentenceId(nextS.id);
    }
    setDockOpen(true);
    if (activeTutStep?.id === 'click_factory' && essayId === 'z1_e01_education') {
      setTutorialStep(1);
    }
  }, [essays, profile, activeTutStep?.id]);

  const finishGuidedTutorial = useCallback(async () => {
    setTutorialStep(null);
    const { ok, data } = await fetchJson('/api/sync/essaytown/tutorial/complete', { method: 'POST' });
    if (ok && data?.profile) {
      setState(prev => ({ ...prev, profile: data.profile }));
    }
  }, [fetchJson]);

  const handleCompleteOnboarding = async () => {
    const cleanName = townNameInput.trim() || 'Sunvale';
    if (cleanName.length < 2) {
      notify('Town name must be at least 2 characters.', 'error');
      return;
    }
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/onboarding/complete', {
      method: 'POST',
      body: JSON.stringify({ townName: cleanName })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not save town name.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile }));
    setDockOpen(false);
    setTutorialStep(0);
    notify(`Welcome to ${data.profile.townName || cleanName}!`);
  };

  const handleRenameTown = async () => {
    const cleanName = townNameInput.trim();
    if (cleanName.length < 2) {
      notify('Town name must be 2 to 28 characters.', 'error');
      return;
    }
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/profile/town-name', {
      method: 'POST',
      body: JSON.stringify({ townName: cleanName })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not rename town.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile }));
    setRenameModalOpen(false);
    notify(`Town renamed to ${data.townName}!`);
  };

  const handleUnlockChunk = async (zoneId, chunkId, useCoupon = false) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/chunks/unlock', {
      method: 'POST',
      body: JSON.stringify({ zoneId, chunkId, useCoupon })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not expand this land yet.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    triggerActionFx({ type: 'process', label: `Expanded ${data.chunk?.label || 'land'}! +${data.xpGain || 45} XP` });
    notify(`Expanded ${data.chunk?.label || 'land'}${data.usedCoupon ? ' (Deed used)' : ''}!`);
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
      notify(data?.error || 'Could not update access setting.', 'error');
      return;
    }
    setState(prev => ({ ...prev, config: { ...prev.config, studentAccess: data.config.studentAccess } }));
    onStudentAccessChangedRef.current?.(data.config.studentAccess);
    notify(data.config.studentAccess ? 'EssayTown is now OPEN for students & teachers.' : 'EssayTown is now LOCKED (Admin Only).');
  };

  const handleUnlockAllSandbox = async () => {
    if (!isSuperAdmin) return;
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/admin/sandbox', {
      method: 'POST',
      body: JSON.stringify({ action: 'unlock_all' })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not unlock Sandbox.', 'error');
      return;
    }
    setState(data);
    setVisitingTown(null);
    setTutorialStep(null);
    setLastGrade(null);
    notify('Unlocked FULL Lv.21 (16 factories, 5 villagers, 4 towns, 9,999 Coins)!');
  };

  const handleResetTestTown = async () => {
    if (!isStaff) return;
    if (!window.confirm('Reset your test town to Lv.1 (20 Coins, 2 wheat & 2 tomato seeds, 50/50 energy, 0/21 essays)?')) return;
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/admin/reset-test', { method: 'POST' });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Failed to reset test town.', 'error');
      return;
    }
    setNowMs(Date.now() + clockOffsetRef.current);
    syncEnergyFromResp(data);
    setState(data);
    setVisitingTown(null);
    setVisitMeta(null);
    setActiveModal(null);
    setPlacingItemId(null);
    setMoveMode(false);
    setCutsceneMode(null);
    setSelectedEssayId('z1_e01_education');
    setSelectedSentenceId(data.essays?.[0]?.sentences?.[0]?.id || '');
    setViewedZoneId('zone_1');
    setLastGrade(null);
    setDockOpen(false);
    setTutorialStep(0);
    notify('Test town reset to Lv.1.');
  };

  const handleStartGuidedTutorial = async () => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/tutorial/start', { method: 'POST' });
    setBusy(false);
    if (ok && data?.profile) {
      setNowMs(Date.now() + clockOffsetRef.current);
      setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    }
    setViewedZoneId('zone_1');
    setDockOpen(false);
    setActiveModal(null);
    setTutorialStep(0);
    notify('Starting 7-step tutorial (2s fast timers for plant/build/craft)!');
  };

  const handleSubmitSentence = async (sentenceId, text) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/grade-sentence', {
      method: 'POST',
      body: JSON.stringify({ sentenceId, text })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not grade sentence.', 'error');
      return null;
    }
    setState(prev => ({
      ...prev,
      profile: data.profile,
      stats: data.stats,
      essays: data.essays || prev.essays
    }));
    setLastGrade({ grade: data.grade, coinDelta: data.coinDelta || 0 });
    if (data.grade?.passed) {
      if (data.bonusSeed) {
        triggerActionFx({ type: 'plant', label: '+1 Seed!' });
        notify('Planting bonus: +1 seed!');
      } else if (data.bonusProduct) {
        triggerActionFx({ type: 'process', buildingId: activeEssay?.buildingId, label: '+1 Item!' });
        notify('Crafting bonus: +1 product added to Barn!');
      } else if (data.coinDelta > 0) {
        triggerActionFx({ type: 'process', buildingId: activeEssay?.buildingId, label: `+${data.coinDelta} Coins!` });
        notify(`+${data.coinDelta} Coins!`);
      }
      if (activeTutStep?.id === 'translate_first') {
        setTutorialStep(2);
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
      notify(data?.error || 'Could not unlock hint.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    if (data.isFreeRescue) notify('Free rescue model sentence unlocked!');
  };

  const handleDeliverOrder = async (essayId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/orders/deliver', {
      method: 'POST',
      body: JSON.stringify({ essayId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Cannot deliver order yet.', 'error');
      return;
    }
    setState(prev => ({
      ...prev,
      profile: data.profile,
      stats: data.stats,
      essays: data.essays || prev.essays
    }));
    triggerActionFx({ type: 'deliver', label: `+${data.totalAdded} Coins · Lv.${data.townLevel}!` });
    const bonusTxt = data.qualityBonus > 0 ? ` (incl. +${data.qualityBonus} Band 8+ quality bonus)` : '';
    notify(`Order delivered! +${data.totalAdded} Coins${bonusTxt} · Reached Lv.${data.townLevel}!`);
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
      notify(data?.error || 'Essay unlock requirements not met yet.', 'error');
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
    setDockOpen(true);
    notify(`Unlocked ${found?.shortTitle || 'new essay'}!`);
  };

  const handleUnlockZone = async (zoneId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/zones/unlock', {
      method: 'POST',
      body: JSON.stringify({ zoneId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Land unlock requirements not met yet.', 'error');
      return;
    }
    setState(prev => ({
      ...prev,
      profile: data.profile,
      stats: data.stats || prev.stats,
      essays: data.essays || prev.essays
    }));
    setActiveModal(null);
    if (data.autoUnlockedEssayId) {
      focusEssayInDock(data.autoUnlockedEssayId);
    }
    notify('Unlocked a new region and its opening essay!');
  };

  const handleBuyShopItem = async (itemType, itemId, qty = 1) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/shop/buy', {
      method: 'POST',
      body: JSON.stringify({ itemType, itemId, qty })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Not enough Coins to buy this item.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    if (itemType === 'factory' && itemId === 'juice_factory' && activeTutStep?.id === 'tut_buy_factory') {
      setTutorialStep(4);
      setActiveModal('bag');
      notify('Juice Factory added to Build Bag! Click "Place on Map".');
    } else if (data.addedToBag) {
      notify('Added to Build Bag! Open "Build" to place it on the map.');
    } else {
      notify('Purchase complete!');
    }
  };

  const handlePlantPlot = async (plotId, seedId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/plots/plant', {
      method: 'POST',
      body: JSON.stringify({ plotId, seedId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not plant seed.', 'error');
      return;
    }
    setNowMs(Date.now() + clockOffsetRef.current);
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    if (activeTutStep?.id === 'tut_plant') setTutorialStep(1);
    notify(`Seed planted! Ready in ${data.growSeconds || 30}s.`);
  };

  const handleHarvestPlot = async (plotId, fxX, fxY) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/plots/harvest', {
      method: 'POST',
      body: JSON.stringify({ plotId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Crop is not ready to harvest.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    const label = ESSAY_TOWN_PRODUCTS[data.harvestedProductId]?.label || data.harvestedProductId;
    triggerActionFx({ type: 'plant', x: fxX, y: fxY, label: `+${data.harvestedQty} ${label}` });
    if (activeTutStep?.id === 'tut_harvest') setTutorialStep(2);
    notify(`Harvested +${data.harvestedQty} ${label} to Barn.`);
  };

  const handleStartFactoryCraft = async (buildingId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/factories/start-craft', {
      method: 'POST',
      body: JSON.stringify({ buildingId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Cannot start crafting yet.', 'error');
      return;
    }
    setNowMs(Date.now() + clockOffsetRef.current);
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    notify(`Loaded ${data.inputQty || 1} ingredient(s)! Ready in ${data.craftSeconds || 40}s.`);
  };

  const handleCollectFactory = async (buildingId, fxX, fxY) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/factories/collect', {
      method: 'POST',
      body: JSON.stringify({ buildingId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Product is not ready to collect.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    const label = ESSAY_TOWN_PRODUCTS[data.collectedProductId]?.label || data.collectedProductId;
    triggerActionFx({ type: 'process', x: fxX, y: fxY, label: `+${data.collectedQty} ${label}` });
    if (activeTutStep?.id === 'tut_craft_collect') setTutorialStep(6);
    notify(`Collected +${data.collectedQty} ${label} to Barn! Sell at the Shop or Truck.`);
  };

  const handleUpgradeFactory = async (buildingId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/factories/upgrade', {
      method: 'POST',
      body: JSON.stringify({ buildingId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Upgrade requirements not met yet.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    notify(`Factory upgraded to Lv.${data.newLevel}!`);
  };

  const handlePlaceItem = async (itemId, zoneId, x, y, flip = false) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/layout/place', {
      method: 'POST',
      body: JSON.stringify({ itemId, zoneId, x, y, flip: Boolean(flip) })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Cannot place item here.', 'error');
      return;
    }
    setPlacingItemId(null);
    setNowMs(Date.now() + clockOffsetRef.current);
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    if (data.placedType === 'factory' && itemId === 'juice_factory' && activeTutStep?.id === 'tut_place_factory') {
      setTutorialStep(5);
    }
    notify(`Construction started (done in ${formatBuildDuration(data.buildSeconds)})!`);
  };

  const handleMoveLayout = async (kind, id, x, y) => {
    const { ok, data } = await fetchJson('/api/sync/essaytown/layout/move', {
      method: 'POST',
      body: JSON.stringify({ kind, id, x, y })
    });
    if (!ok) {
      notify(data?.error || 'Could not save new position.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile }));
  };

  const handleStoreLayout = async (kind, id) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/layout/store', {
      method: 'POST',
      body: JSON.stringify({ kind, id })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not store in Build Bag.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    notify('Stored in Build Bag!');
  };

  const handleStoreAllLayout = async (zoneId) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/layout/store-all', {
      method: 'POST',
      body: JSON.stringify({ zoneId })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not store all items.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    notify(`Stored ${data.storedCount} item(s) in Build Bag!${data.skippedBusyCount ? ` (kept ${data.skippedBusyCount} busy item(s))` : ''}`);
  };

  const handleRotateLayout = async (kind, id) => {
    const { ok, data } = await fetchJson('/api/sync/essaytown/layout/rotate', {
      method: 'POST',
      body: JSON.stringify({ kind, id })
    });
    if (!ok) {
      notify(data?.error || 'Could not flip object.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile }));
  };

  const handleSellProduct = async (productId, qty = 1) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/market/sell', {
      method: 'POST',
      body: JSON.stringify({ productId, qty })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not sell product.', 'error');
      return;
    }
    setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    if (activeTutStep?.id === 'tut_sell') {
      setTutorialStep(3);
      setShopTab('build');
    }
    notify(`Sold for +${data.earned} Coins!`);
  };

  const handleFishingCast = async () => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/fishing/cast', { method: 'POST' });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Unable to cast line right now.', 'error');
      return { ok: false, error: data?.error };
    }
    return data;
  };

  const handleFishingReel = async (castId, hitQuality) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/fishing/reel', {
      method: 'POST',
      body: JSON.stringify({ castId, hitQuality })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Fishing session interrupted.', 'error');
      return { ok: false, error: data?.error };
    }
    if (data.profile) {
      setState(prev => ({ ...prev, profile: data.profile, stats: data.stats || prev.stats }));
    }
    if (data.caught) {
      notify(`Caught +${data.caughtQty} ${data.fish?.label || 'fresh fish'} (added to Barn)!`);
    }
    return data;
  };

  const handleAddFriend = async (friendCode) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/friends/add', {
      method: 'POST',
      body: JSON.stringify({ friendCode })
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Friend code not found.', 'error');
      return false;
    }
    setState(prev => ({
      ...prev,
      profile: data.profile,
      friends: prev.friends.some(f => f.friendCode === data.friend.friendCode)
        ? prev.friends
        : [...prev.friends, data.friend]
    }));
    notify(`Added friend: ${data.friend.displayName}!`);
    return true;
  };

  const handleVisitTown = async (friendCode) => {
    setBusy(true);
    const { ok, data } = await fetchJson(`/api/sync/essaytown/visit/${encodeURIComponent(friendCode)}`);
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not visit town.', 'error');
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
      notify(data?.error || 'Could not send seed gift.', 'error');
      return;
    }
    setState(prev => ({
      ...prev,
      profile: data.profile,
      stats: data.stats || prev.stats,
      giftQuota: { ...prev.giftQuota, usedToday: data.giftSeedsUsedToday }
    }));
    setVisitMeta(prev => ({
      ...prev,
      canGiftSeedToday: false,
      alreadyGiftedToday: true,
      giftSeedsUsedToday: data.giftSeedsUsedToday
    }));
    notify('Gifted +1 seed and received +1 thank-you seed!');
  };

  const handleCopyCode = (code) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    notify(`Copied code: ${code}`);
  };

  const handleCreateTournament = async (payload) => {
    setBusy(true);
    const { ok, data } = await fetchJson('/api/sync/essaytown/tournaments', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    setBusy(false);
    if (!ok) {
      notify(data?.error || 'Could not create tournament.', 'error');
      return false;
    }
    setState(prev => ({ ...prev, tournaments: [data.tournament, ...(prev.tournaments || [])] }));
    notify('New tournament launched!');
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
      notify(data?.error || 'Tournament action failed.', 'error');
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

  const openShopHandler = (tab = 'market') => {
    setShopTab(tab);
    if (activeTutStep?.id === 'open_shop') {
      setTutorialStep(4);
    } else {
      setActiveModal('shop');
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-40 h-[100dvh] bg-[#a9d674] flex items-center justify-center p-8">
        <div className="px-6 py-4 rounded-2xl bg-[#fff9ec] border-2 border-[#4e342e] text-sm font-extrabold text-[#4e342e] shadow-[0_4px_0_#4e342e]">
          Loading EssayTown v3...
        </div>
      </div>
    );
  }

  if (lockedForUser) {
    return (
      <div className="fixed inset-0 z-40 h-[100dvh] bg-[#a9d674] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border-2 border-[#4e342e] bg-[#fff9ec] p-8 text-center space-y-4 shadow-[0_6px_0_rgba(78,52,46,0.22)]">
          <Lock className="w-10 h-10 mx-auto text-[#d97706]" />
          <h1 className="text-2xl font-extrabold text-[#4e342e]">EssayTown - Coming Soon</h1>
          <p className="text-xs sm:text-sm text-[#6d4c41]">
            EssayTown is currently in internal testing for Admins &amp; Teachers. Coming soon for students!
          </p>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0369A1] text-white text-xs font-extrabold border-2 border-[#4e342e]"
          >
            <ChevronLeft className="w-4 h-4" /> Back
          </button>
        </div>
      </div>
    );
  }

  if (errorMsg || !profile) {
    return (
      <div className="fixed inset-0 z-40 h-[100dvh] bg-[#a9d674] flex flex-col items-center justify-center p-6 gap-3">
        <div className="px-5 py-4 rounded-2xl bg-[#fff9ec] border-2 border-[#4e342e] text-center space-y-3">
          <p className="text-sm font-extrabold text-[#be123c]">{errorMsg || 'Failed to load EssayTown.'}</p>
          <button type="button" onClick={loadState} className="px-4 py-2 rounded-xl bg-[#0369A1] text-white text-xs font-extrabold border-2 border-[#4e342e]">
            Retry
          </button>
        </div>
      </div>
    );
  }

  const mapTownData = visitingTown || profile;
  const zoneModalMeta = ESSAY_TOWN_ZONES.find(z => z.id === zoneModalId) || ESSAY_TOWN_ZONES[1];
  const zoneFirstEssay = essays.find(e => e.zoneId === zoneModalMeta.id) || null;
  const isZoneUnlocked = profile.unlockedZones.includes(zoneModalMeta.id);
  const pillCls = 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fff9ec]/95 hover:bg-[#fef0ca] border-2 border-[#4e342e] text-[11px] sm:text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e] backdrop-blur-sm transition-colors';

  return (
    <div className="fixed inset-0 z-40 w-screen h-[100dvh] overflow-hidden bg-[#99c864] select-none">
      {/* FULL-SCREEN WATERCOLOR WORLD MAP (1 screen per themed zone) */}
      <div className="absolute inset-0">
        <EssayTownIsoMap
          actionFx={actionFx}
          town={mapTownData}
          essays={essays}
          activeEssayId={activeEssay?.id || ''}
          canDeliverActive={canDeliverActive}
          canTravelNewLand={canTravelNewLand}
          dockOpen={dockOpen && !visitingTown}
          isVisitMode={Boolean(visitingTown)}
          moveMode={moveMode}
          nowMs={nowMs}
          placingItemId={placingItemId}
          tutorialStepId={activeTutStep?.id || null}
          tutorialTarget={tutorialTarget}
          viewedZoneId={viewedZoneId}
          onCancelPlace={() => setPlacingItemId(null)}
          onCollectFactory={handleCollectFactory}
          onCollectPasture={handleCollectPasture}
          onFeedPasture={handleFeedPasture}
          onFertilizePlot={handleFertilizePlot}
          onGatherNode={handleGatherNode}
          onHarvestPlot={handleHarvestPlot}
          onInvalidPlacement={(msg) => notify(msg, 'error')}
          onMoveLayout={handleMoveLayout}
          onOpenFishing={() => setActiveModal('fishing')}
          onOpenLibrary={() => setActiveModal('library')}
          onPlaceItem={handlePlaceItem}
          onPlantPlot={handlePlantPlot}
          onSelectBuilding={(b) => focusEssayInDock(b.essayId)}
          onSelectResident={(r) => focusEssayInDock(r.essayId)}
          onSelectShop={(t) => openShopHandler(t || 'seeds')}
          onSelectStarterHouse={(zoneId) => {
            const target = essays.find(e => e.zoneId === zoneId && e.unlocked && !e.delivered)
              || essays.find(e => e.zoneId === zoneId)
              || essays[0];
            if (target) focusEssayInDock(target.id);
          }}
          onSelectTruck={() => {
            if (canDeliverActive) handleDeliverOrder(activeEssay.id);
            else openShopHandler('market');
          }}
          onStartFactoryCraft={handleStartFactoryCraft}
          onRotateLayout={handleRotateLayout}
          onStoreLayout={handleStoreLayout}
          onStoreAllLayout={handleStoreAllLayout}
          onToggleMoveMode={() => { setPlacingItemId(null); setMoveMode(m => !m); }}
          onTravelNewLand={handleTravelNewLand}
          onUnlockChunk={handleUnlockChunk}
          onUnlockZone={handleUnlockZone}
          onUpgradeFactory={handleUpgradeFactory}
        />
      </div>

      {/* Floating top-left zone switcher removed; towns are selected via the World/Lands modal */}

      {/* FLOATING TOP COZY HUD (100% ENGLISH + 50 ENERGY BAR) */}
      <div className={`absolute top-2.5 left-3 right-3 ${shopElevated ? 'z-40' : 'z-20'} pointer-events-none flex flex-wrap items-start justify-between gap-2`}>
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={onBack} className={pillCls}>
            <ChevronLeft className="w-3.5 h-3.5" /> Exit
          </button>
          {!visitingTown && (
            <button
              type="button"
              onClick={() => {
                setTownNameInput(profile.townName || 'Sunvale');
                setRenameModalOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fff9ec]/95 hover:bg-[#fef0ca] border-2 border-[#4e342e] text-[11px] sm:text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e] max-w-[160px]"
              title="Click to rename your town"
            >
              <span className="truncate">{profile.townName || 'Sunvale'}</span>
            </button>
          )}
          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fef0ca]/95 border-2 border-[#4e342e] text-[11px] sm:text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e] tabular-nums">
            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" /> Lv.{stats.townLevel}
            <span className="text-[10px] text-[#92400e] hidden sm:inline">({stats.xpInfo?.current ?? 0}/{stats.xpInfo?.nextLevelXp ?? 60} XP)</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fef0ca]/95 border-2 border-[#4e342e] text-[11px] sm:text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e] tabular-nums">
            <Coins className="w-3.5 h-3.5 text-amber-600" /> {stats.totalCoins}
          </span>
          <button
            type="button"
            onClick={() => openShopHandler('energy')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#e0f2fe]/95 hover:bg-sky-200 border-2 border-[#0369a1] text-[11px] sm:text-xs font-extrabold text-[#0c4a6e] shadow-[0_2px_0_#0c4a6e] tabular-nums"
            title="Open Cafe & Energy Shop"
          >
            <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
            <span>{liveEnergy.current}/{liveEnergy.max}</span>
            {liveEnergy.regenLabel && (
              <span className="text-[10px] text-[#0369a1] hidden sm:inline">({liveEnergy.regenLabel})</span>
            )}
          </button>
          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#dcfce7]/95 border-2 border-[#4e342e] text-[11px] sm:text-xs font-extrabold text-[#166534] shadow-[0_2px_0_#4e342e] tabular-nums">
            <BookOpen className="w-3.5 h-3.5" /> {stats.completedZone1EssaysCount ?? stats.completedEssaysCount}/{ESSAY_TOWN_TOWN1_ESSAY_TARGET}
          </span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setActiveModal('barn')}
            className={pillCls}
            title="Open Town Barn (Image-Only Storage)"
          >
            <Package className="w-3.5 h-3.5 text-[#b45309]" /> Barn
          </button>
          <button
            type="button"
            disabled={Boolean(activeTutStep)}
            onClick={() => setActiveModal('library')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fde047] hover:bg-yellow-300 disabled:opacity-45 border-2 border-[#4e342e] text-[11px] sm:text-xs font-extrabold text-[#4e342e] shadow-[0_2px_0_#4e342e]"
            title="Open Town Library (Essay Stats & Archive)"
          >
            <BookOpen className="w-3.5 h-3.5" /> Library
          </button>
          <button
            type="button"
            onClick={() => openShopHandler(activeTutStep?.id === 'tut_buy_factory' ? 'build' : 'seeds')}
            className={`${pillCls} ${shopElevated ? 'ring-4 ring-[#fde047] scale-105 animate-pulse bg-[#fef08a]' : ''}`}
          >
            <ShoppingBag className="w-3.5 h-3.5" /> Shop
          </button>
          <button
            type="button"
            onClick={() => setActiveModal('bag')}
            className={`${pillCls} ${activeTutStep?.id === 'tut_place_factory' ? 'ring-4 ring-[#fde047] scale-105 animate-pulse bg-[#fef08a]' : ''}`}
          >
            <Hammer className="w-3.5 h-3.5 text-[#b45309]" /> Build
            {totalBagCount > 0 && (
              <span className="px-1.5 rounded-full bg-[#f59e0b] text-white text-[10px] tabular-nums">{totalBagCount}</span>
            )}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleStartGuidedTutorial}
            className={pillCls}
            title="Replay 7-step Milo tutorial"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#0284c7]" /> Guide
          </button>
          {!visitingTown && (
            <button
              type="button"
              disabled={Boolean(activeTutStep)}
              onClick={() => {
                setPlacingItemId(null);
                setMoveMode(m => !m);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border-2 text-[11px] sm:text-xs font-extrabold shadow-[0_2px_0_#4e342e] transition-colors disabled:opacity-45 ${
                moveMode
                  ? 'bg-[#38bdf8] border-[#0c4a6e] text-white'
                  : 'bg-[#e0f2fe] hover:bg-[#bae6fd] border-[#4e342e] text-[#0c4a6e]'
              }`}
            >
              <Move className="w-3.5 h-3.5" /> {moveMode ? 'Editing' : 'Edit'}
            </button>
          )}
          <button type="button" disabled={Boolean(activeTutStep)} onClick={() => setActiveModal('friends')} className={`${pillCls} disabled:opacity-45`}>
            <Users className="w-3.5 h-3.5" /> Friends
          </button>
          <button type="button" disabled={Boolean(activeTutStep)} onClick={() => setActiveModal('event')} className={`${pillCls} disabled:opacity-45`}>
            <Trophy className="w-3.5 h-3.5 text-amber-500" /> Events
          </button>
          {canTravelNewLand && (
            <button
              type="button"
              onClick={() => {
                if (!profile.unlockedZones.includes('zone_2')) handleTravelNewLand();
                else setActiveModal('world');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] border-2 border-[#14532d] text-white text-[11px] sm:text-xs font-extrabold shadow-[0_2px_0_#14532d]"
            >
              <Sparkles className="w-3.5 h-3.5" /> {profile.unlockedZones.includes('zone_2') ? 'World Map' : 'Travel to New Land'}
            </button>
          )}
        </div>
      </div>

      {/* COMPACT ADMIN QA TOOLS BAR (STAFF ONLY - HIDDEN 100% FROM STUDENTS) */}
      {isStaff && !visitingTown && (
        <div
          data-testid="essaytown-admin-qa-bar"
          className="absolute bottom-[56px] left-3 z-20 flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-[#1e1b4b]/90 border-2 border-[#818cf8] text-[10px] sm:text-[11px] font-extrabold text-white shadow-lg max-w-[calc(100vw-24px)]"
        >
          <span className="text-[#c7d2fe] px-1">QA:</span>
          <button type="button" data-testid="essaytown-reset-lv1-btn" disabled={busy} onClick={handleResetTestTown} className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50">
            <RotateCcw className="w-3 h-3 inline mr-0.5" /> Reset Lv.1
          </button>
          <button type="button" disabled={busy} onClick={() => handleAdminQaAction('instant_harvest')} className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500">
            Instant Harvest All
          </button>
          <button type="button" disabled={busy} onClick={() => handleAdminQaAction(liveEnergy.current > 0 ? 'drain_energy' : 'refill_energy')} className="px-2 py-1 rounded-lg bg-sky-600 hover:bg-sky-500">
            {liveEnergy.current > 0 ? 'Drain Energy' : 'Refill Energy'}
          </button>
          <button type="button" onClick={() => handleAdminQaAction('preview_cutscene')} className="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#1e1b4b]">
            Preview Town 2 Cutscene
          </button>
          {isSuperAdmin && (
            <>
              <button type="button" disabled={busy} onClick={handleUnlockAllSandbox} className="px-2 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400">
                Unlock All
              </button>
              <button type="button" disabled={busy} onClick={handleToggleStudentAccess} className={`px-2 py-1 rounded-lg ${studentAccess ? 'bg-emerald-500' : 'bg-amber-600'}`}>
                <ShieldCheck className="w-3 h-3 inline mr-0.5" />
                {studentAccess ? 'Students: OPEN' : 'Students: LOCKED'}
              </button>
            </>
          )}
        </div>
      )}

      {/* FRIEND VISIT READ-ONLY BANNER */}
      {visitingTown && (
        <div
          className="absolute top-[64px] left-1/2 -translate-x-1/2 z-20 max-w-[94vw] w-[620px] flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 rounded-2xl bg-[#fff9ec] border-2 border-[#4e342e] shadow-[0_6px_24px_rgba(45,28,18,0.28)] text-xs"
          style={{ backgroundColor: 'rgba(255, 249, 236, 0.97)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#fef0ca] border-2 border-[#4e342e] flex items-center justify-center shrink-0">
              <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
            </span>
            <div className="min-w-0">
              <p className="font-extrabold text-[#075985] truncate">
                Visiting: {visitingTown.displayName} ({visitingTown.friendCode})
              </p>
              <p className="text-[11px] font-semibold text-[#6d4c41]">
                Lv.{visitingTown.townLevel} · {visitingTown.completedEssaysCount}/{ESSAY_TOWN_TOWN1_ESSAY_TARGET} essays · {(visitingTown.unlockedFactories || []).length} factories · {(visitingTown.unlockedResidents || []).length} villagers (Library hidden)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={busy || !visitMeta?.canGiftSeedToday}
              onClick={handleGiftSeedToFriend}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-45 border-2 border-[#14532d] text-white font-extrabold"
            >
              <Sprout className="w-3.5 h-3.5" />
              {visitMeta?.alreadyGiftedToday ? 'Gifted Today' : 'Gift Seeds (+1)'}
            </button>
            <button
              type="button"
              onClick={() => { setVisitingTown(null); setVisitMeta(null); }}
              className="px-2.5 py-1.5 rounded-xl bg-white border-2 border-[#4e342e]/40 text-[#4e342e] font-extrabold"
            >
              Home
            </button>
          </div>
        </div>
      )}

      {/* IN-GAME FLOATING TRANSLATION DOCK */}
      {!visitingTown && profile.onboardingDone && activeEssay && (
        dockOpen ? (
          <aside
            data-testid="essaytown-ingame-dock"
            className={`absolute md:top-[64px] md:right-3 md:bottom-3 md:left-auto md:w-[420px] max-md:left-2.5 max-md:right-2.5 max-md:bottom-2.5 max-md:max-h-[62dvh] max-w-[calc(100vw-20px)] ${dockElevated ? 'z-40 ring-4 ring-[#fde047]' : 'z-20'} flex flex-col rounded-2xl border-2 border-[#4e342e] bg-[#fff9ec] backdrop-blur-md shadow-[0_10px_32px_rgba(45,28,18,0.34)] overflow-hidden`}
            style={{ backgroundColor: 'rgba(255, 249, 236, 0.97)' }}
          >
            <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#fef0ca] border-b-2 border-[#4e342e]/25">
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold text-[#92400e] uppercase tracking-wide">
                  {activeEssay.shortTitle} · {activeProg.scoredCount}/{activeProg.total} sentences
                </p>
                <p className="text-xs font-extrabold text-[#4e342e] truncate">{activeEssay.title}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveModal('book')}
                  className="px-2 py-1 rounded-lg bg-white hover:bg-[#fff8e7] border border-[#4e342e]/35 text-[11px] font-extrabold text-[#4e342e]"
                >
                  Essays
                </button>
                <button
                  type="button"
                  onClick={() => setDockOpen(false)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-[#fff8e7] border border-[#4e342e]/35 text-[11px] font-extrabold text-[#4e342e]"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Hide</span>
                </button>
              </div>
            </div>

            {canDeliverActive && (
              <div className="shrink-0 px-3.5 py-2 bg-[#dcfce7] border-b-2 border-[#16a34a]/40 flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-[#166534]">
                  All {activeProg.total} sentences done! Deliver for +{activeEssay.deliverRewardCoins} Coins
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDeliverOrder(activeEssay.id)}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-[11px] font-extrabold border border-[#14532d]"
                >
                  <Truck className="w-3.5 h-3.5" /> Deliver
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3">
              {activeEssay.unlocked ? (
                <EssayTownTranslationPanel
                  compactInGame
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
                <div className="p-4 rounded-xl bg-[#fef3c7] border-2 border-[#4e342e]/25 space-y-2.5 text-xs text-[#4e342e]">
                  <p className="font-extrabold text-sm">{activeEssay.title}</p>
                  <p className="text-[#6d4c41]">Complete the previous essay and spend <strong>{activeEssay.unlockCost} Coins</strong> to unlock this building.</p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleUnlockEssay(activeEssay.id)}
                    className="w-full py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white font-extrabold border-2 border-[#14532d]"
                  >
                    Unlock ({activeEssay.unlockCost} Coins)
                  </button>
                </div>
              )}
            </div>
          </aside>
        ) : tutorialStep === null ? (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#fff9ec]/95 border-2 border-[#4e342e] shadow-[0_4px_0_rgba(78,52,46,0.28)]">
            <span className="text-xs font-extrabold text-[#4e342e] whitespace-nowrap">
              {activeEssay.shortTitle} · {activeProg.scoredCount}/{activeProg.total}
            </span>
            {canDeliverActive && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDeliverOrder(activeEssay.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#16a34a] text-white text-xs font-extrabold border border-[#14532d]"
              >
                <Truck className="w-3.5 h-3.5" /> Deliver
              </button>
            )}
            <button
              type="button"
              onClick={() => setDockOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[#fde047] hover:bg-yellow-300 border-2 border-[#4e342e] text-xs font-extrabold text-[#4e342e]"
            >
              <Maximize2 className="w-3.5 h-3.5" /> Open Essay
            </button>
          </div>
        ) : null
      )}

      {/* GUIDED NPC TUTORIAL (MILO - ALWAYS VISIBLE EVEN INSIDE MODALS) */}
      {tutorialStep !== null && !visitingTown && profile.onboardingDone && (
        <EssayTownTutorialOverlay
          modalOpen={Boolean(activeModal)}
          stepIndex={tutorialStep}
          onOpenShop={(t) => { setShopTab(t || 'market'); setActiveModal('shop'); }}
          onOpenBag={() => setActiveModal('bag')}
          onAdvance={() => {
            if (tutorialStep >= ESSAY_TOWN_GUIDED_TUTORIAL.length - 1) {
              finishGuidedTutorial();
              setDockOpen(true);
            } else {
              setTutorialStep(prev => (prev ?? 0) + 1);
            }
          }}
          onSkip={finishGuidedTutorial}
        />
      )}

      {/* ONBOARDING TOWN NAME MODAL */}
      {!profile.onboardingDone && !visitingTown && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl border-2 border-[#4e342e] bg-[#fff9ec] p-6 space-y-4 text-center shadow-2xl">
            <h2 className="text-xl font-extrabold text-[#4e342e]">Welcome to EssayTown!</h2>
            <p className="text-xs text-[#6d4c41]">
              <strong>Name your town</strong> to engrave on your wooden archway gate and begin building!
            </p>
            <div className="mx-auto max-w-[260px] rounded-2xl bg-[#f4e2b8] border-2 border-[#7a5030] px-4 py-2 shadow-inner">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#7a5030]">Gate Sign Preview</p>
              <p className="text-base font-extrabold tracking-wide text-[#4e342e] truncate">
                {(townNameInput.trim() || 'Sunvale').toUpperCase()}
              </p>
            </div>
            <input
              type="text"
              data-testid="essaytown-town-name-input"
              maxLength={28}
              value={townNameInput}
              onChange={e => setTownNameInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !busy) handleCompleteOnboarding(); }}
              placeholder="Sunvale"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#4e342e] text-sm font-extrabold text-[#4e342e] text-center focus:outline-none focus:ring-4 focus:ring-[#fde047]"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleCompleteOnboarding}
              className="w-full py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] border-2 border-[#14532d] text-white text-sm font-extrabold shadow-[0_3px_0_#14532d]"
            >
              Found My Town!
            </button>
          </div>
        </div>
      )}

      {/* RENAME TOWN MODAL */}
      {renameModalOpen && !visitingTown && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setRenameModalOpen(false)}
        >
          <div
            className="max-w-sm w-full rounded-2xl border-2 border-[#4e342e] bg-[#fff9ec] p-5 space-y-3 text-center shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-[#4e342e]">Rename Your Town</h3>
            <input
              type="text"
              maxLength={28}
              value={townNameInput}
              onChange={e => setTownNameInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !busy) handleRenameTown(); }}
              placeholder="Sunvale"
              className="w-full px-3 py-2 rounded-xl bg-white border-2 border-[#4e342e] text-sm font-extrabold text-[#4e342e] text-center focus:outline-none focus:ring-4 focus:ring-[#fde047]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRenameModalOpen(false)}
                className="flex-1 py-2 rounded-xl bg-white border-2 border-[#4e342e]/30 text-xs font-extrabold text-[#4e342e]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleRenameTown}
                className="flex-1 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] border-2 border-[#14532d] text-white text-xs font-extrabold"
              >
                Save Name
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOWN BARN (IMAGE-ONLY STORAGE MODAL) */}
      {activeModal === 'barn' && (
        <EssayTownBarnModal
          busy={busy}
          profile={profile}
          onClose={() => setActiveModal(null)}
          onSellProduct={handleSellProduct}
          onUseEnergyItem={handleUseEnergyItem}
        />
      )}

      {/* TOWN LIBRARY (STATS & FULL ESSAY ARCHIVE) */}
      {activeModal === 'library' && (
        <EssayTownLibraryModal
          onClose={() => setActiveModal(null)}
          onPolishSentence={(essayId, sentenceId) => {
            setActiveModal(null);
            focusEssayInDock(essayId, sentenceId);
          }}
        />
      )}

      {/* ROAD TRIP CUTSCENE TO TOWN 2: HARBOR BAY */}
      {cutsceneMode && (
        <EssayTownRoadTripCutscene
          avatar={profile.avatar}
          isPreview={cutsceneMode === 'preview'}
          onArrive={() => {
            setCutsceneMode(null);
            setViewedZoneId('zone_2');
            notify('Welcome to Town 2: Harbor Bay!');
          }}
          onClose={() => setCutsceneMode(null)}
        />
      )}

      {/* GENERIC MODAL SHELL */}
      {activeModal && activeModal !== 'barn' && activeModal !== 'library' && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[86dvh] overflow-y-auto rounded-2xl border-2 border-[#4e342e] bg-[#fff9ec] p-4 sm:p-6 space-y-4 shadow-2xl text-[#4e342e]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#4e342e]/15">
              <h2 className="text-base sm:text-lg font-extrabold text-[#4e342e]">
                {activeModal === 'book' && 'Essay Book (21 Essays · 4 Lands)'}
                {activeModal === 'shop' && 'Town Shop & Cafe'}
                {activeModal === 'bag' && `Build Bag (${totalBagCount} ready)`}
                {activeModal === 'friends' && 'Friends & Visits (Gift Seeds)'}
                {activeModal === 'event' && 'EssayTown Tournaments'}
                {activeModal === 'fishing' && 'Pier Fishing (Town 3)'}
                {activeModal === 'world' && 'World Map (4 Towns)'}
                {activeModal === 'zone' && zoneModalMeta.name}
              </h2>
              <button type="button" onClick={() => setActiveModal(null)} className="p-1.5 rounded-lg hover:bg-[#fef0ca]">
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
                  setActiveModal(null);
                  focusEssayInDock(eid, sid);
                }}
              />
            )}
            {activeModal === 'shop' && (
              <EssayTownShopPanel
                busy={busy}
                essays={essays}
                initialTab={shopTab}
                profile={profile}
                tutorialStepId={activeTutStep?.id || null}
                onBuildFactoryWithMaterials={handleBuildFactoryWithMaterials}
                onBuyItem={handleBuyShopItem}
                onOpenBag={() => setActiveModal('bag')}
                onOpenEssay={(essayId) => {
                  setActiveModal(null);
                  focusEssayInDock(essayId);
                }}
                onPlaceFromShop={(itemId) => {
                  setActiveModal(null);
                  setMoveMode(false);
                  setPlacingItemId(itemId);
                  setDockOpen(false);
                  notify('Tap a valid green spot on the map to place.');
                }}
                onSellProduct={handleSellProduct}
                onUseEnergyItem={handleUseEnergyItem}
              />
            )}
            {activeModal === 'bag' && (
              <div className="space-y-3 text-xs text-[#4e342e]">
                {buildBagEntries.length === 0 ? (
                  <div className="p-6 rounded-xl bg-white border-2 border-dashed border-[#4e342e]/30 text-center space-y-2.5">
                    <p className="font-bold text-[#6d4c41]">Your Build Bag is empty!</p>
                    <p className="text-[#795548]">Buy new Crop Plots, Ponds, or Decorations from the Shop to place them on your map.</p>
                    <button
                      type="button"
                      onClick={() => { setShopTab('build'); setActiveModal('shop'); }}
                      className="px-4 py-2 rounded-xl bg-[#fde047] border-2 border-[#4e342e] font-extrabold"
                    >
                      Open Build Shop
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {buildBagEntries.map(entry => {
                      const thumb = entry.thumb;
                      const isTutBagTarget = activeTutStep?.id === 'tut_place_factory' && entry.itemId === 'juice_factory';
                      const isTutBagBlocked = activeTutStep?.id === 'tut_place_factory' && entry.itemId !== 'juice_factory';
                      return (
                        <div
                          key={entry.itemId}
                          className={`p-3 rounded-xl border-2 flex items-center justify-between gap-2.5 transition-all ${
                            isTutBagTarget
                              ? 'bg-[#fef9c3] border-[#ca8a04] ring-4 ring-[#fde047] shadow-lg'
                              : isTutBagBlocked
                                ? 'bg-white border-[#4e342e]/15 opacity-40'
                                : 'bg-white border-[#4e342e]/25'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-[52px] h-[52px] shrink-0 rounded-xl bg-[#fef6e4] border border-[#4e342e]/20 flex items-center justify-center p-1 overflow-hidden">
                              {thumb && <img src={thumb} alt={entry.label} className="w-full h-full object-contain" />}
                            </div>
                            <div className="min-w-0">
                              <p className="font-extrabold text-sm">
                                {entry.label} <span className="text-[#0369a1]">x{entry.qty}</span>
                                {isTutBagTarget && <span className="ml-1 text-[10px] text-[#92400e]">· Place now!</span>}
                              </p>
                              <p className="text-[#6d4c41]">{entry.desc}</p>
                              <p className="text-[11px] font-bold text-[#92400e]">Build time: {formatBuildDuration(entry.buildSeconds)}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={isTutBagBlocked}
                            onClick={() => {
                              setActiveModal(null);
                              setMoveMode(false);
                              setPlacingItemId(entry.itemId);
                              setDockOpen(false);
                              notify(`Tap a valid green spot on the map to place ${entry.label}.`);
                            }}
                            className={`shrink-0 px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-40 border-2 border-[#14532d] text-white font-extrabold ${
                              isTutBagTarget ? 'ring-2 ring-[#fde047] animate-pulse' : ''
                            }`}
                          >
                            Place on Map
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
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
            {activeModal === 'fishing' && (
              <EssayTownFishingModal
                busy={busy}
                profile={profile}
                onCast={handleFishingCast}
                onReel={handleFishingReel}
                onOpenShop={() => { setShopTab('market'); setActiveModal('shop'); }}
              />
            )}
            {activeModal === 'world' && (
              <div data-testid="essaytown-zone-switcher" className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#4e342e]">
                {ZONE_MANIFESTS.map(z => {
                  const zUnlocked = (mapTownData?.unlockedZones || ['zone_1']).includes(z.id) && !z.comingSoon;
                  const active = viewedZoneId === z.id;
                  const totalEssays = z.unlockGate?.totalEssays || 0;
                  const zDone = essays.filter(e => e.zoneId === z.id && (mapTownData?.completedEssays || []).includes(e.id)).length;
                  return (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => {
                        setViewedZoneId(z.id);
                        setActiveModal(null);
                      }}
                      style={active ? {
                        backgroundColor: z.theme?.accentBg || '#dcfce7',
                        borderColor: z.theme?.accentBorder || '#166534',
                        color: z.theme?.accentText || '#14532d'
                      } : undefined}
                      className={`p-3.5 rounded-2xl border-2 text-left flex items-center justify-between gap-2 transition-colors ${
                        active ? '' : 'bg-white hover:bg-[#fef0ca] border-[#4e342e]/25 text-[#4e342e]'
                      }`}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-extrabold text-sm flex items-center gap-1.5">
                          {!zUnlocked && !z.comingSoon && <Lock className="w-3.5 h-3.5 text-[#92400e]" />}
                          <span className="truncate">{z.name || z.shortName}</span>
                        </p>
                        <p className="text-[11px] opacity-80 truncate">
                          {zUnlocked ? `${zDone}/${totalEssays} essays completed` : `Unlock cost: ${z.unlockCost || 0} Coins`}
                        </p>
                      </div>
                      <span className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-extrabold border ${
                        active
                          ? 'bg-white/80 border-current'
                          : zUnlocked
                            ? 'bg-[#dcfce7] border-[#16a34a]/40 text-[#166534]'
                            : 'bg-[#fef3c7] border-[#d97706]/40 text-[#92400e]'
                      }`}>
                        {active ? 'Current' : zUnlocked ? 'Travel' : 'Locked'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {activeModal === 'zone' && (
              <div className="space-y-3 text-xs sm:text-sm text-[#4e342e]">
                <p>{zoneModalMeta.desc}</p>
                <div className="p-3.5 rounded-xl bg-[#fef3c7] border-2 border-[#d97706]/40 space-y-1 text-xs">
                  <p>Town 1 Essay Requirement: <strong>{stats.completedZone1EssaysCount ?? stats.completedEssaysCount}/{zoneModalMeta.requiredEssays || 15} essays</strong></p>
                  <p>Unlock Cost: <strong>{zoneModalMeta.unlockCost} Coins</strong> (have {profile.coins} Coins)</p>
                </div>
                {isZoneUnlocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      if (zoneFirstEssay) focusEssayInDock(zoneFirstEssay.id);
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#0369A1] hover:bg-[#075985] border-2 border-[#4e342e] text-white text-xs font-extrabold"
                  >
                    Unlocked · Open First Essay in This Region
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleUnlockZone(zoneModalMeta.id)}
                    className="w-full py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-45 border-2 border-[#14532d] text-white text-xs font-extrabold"
                  >
                    Unlock {zoneModalMeta.name}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
