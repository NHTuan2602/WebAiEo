import { Suspense, useEffect, useRef, useState } from 'react';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Camera,
  Check,
  CheckCircle,
  CheckSquare,
  ChevronLeft,
  Clock,
  Copy,
  Crown,
  DoorOpen,
  Edit,
  Gamepad2,
  Gift,
  Heart,
  Keyboard,
  Lightbulb,
  Lock,
  MessageSquare,
  Moon,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Send,
  Share2,
  ShieldCheck,
  Shuffle,
  Snowflake,
  Square,
  Sun,
  Swords,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
  Zap
} from 'lucide-react';
import {
  ANIMAL_ACCESSORIES,
  ANIMAL_CHARACTERS,
  CREWMATE_COLORS,
  DEFAULT_VOCAB_TEXT,
  VOCAB_PRESETS
} from '../constants/seedData';
import {
  GAME_TEAM_META,
  LOBBY_CHAT_RESET_MS,
  buildSpaceShooterLeaderboardRows,
  computeRoomTeamStandings,
  getActiveTeamIds,
  getSpeedAdjustedTimeLimit,
  matchRound4TypingAnswer,
  normalizeRoomObject,
  parseRawVocabText
} from '../utils/examHelpers';
import { getStableRound1Choices } from '../utils/canvasCompat';
import { speakWord } from '../utils/mediaHelpers';
import AnimalPilotAvatar from '../components/common/AnimalPilotAvatar';
import UserAvatarBadge from '../components/common/UserAvatarBadge';
import VipMemberName from '../components/common/VipMemberName';
import VerticalPodiumLeaderboard from '../components/common/VerticalPodiumLeaderboard';
import HostRoomInviteModal from '../components/game/HostRoomInviteModal';

const KnightDragonGame = lazyWithRetry(() => import('../components/game/KnightDragonGame'), 'knight-dragon-game');
import { STARTER_FIRST_GAME_FREE_WISHES, getVietnamMondayWeekState } from '../constants/knightRpgData';
import {
  AIEO_VIP_PRICE_VND,
  FRIEND_ROOM_TICKET_PRICE_VND,
  canCreateFriendRoomNow,
  formatVndCurrency,
  getFriendRoomTicketCredits,
  hasGamePracticeAccess,
  hasVipFriendRoomAccess,
  isAnimatedDataUrl,
  normalizePaymentConfig,
  resolveEffectiveUserAvatarUrl,
  resolveUserVipNameVisual,
  resolveVisibleTitleBadge
} from '../constants/profileCustomization';

export default function GameArena({
  activeQuestion,
  advanceNextGameRound,
  attempts = [],
  autoNextTimerRef,
  canvasRef,
  chatScrollRef,
  classesDb = {},
  copiedRoomPin,
  currentRoomPin,
  currentUser,
  customTitles = [],
  customVocabTopics = [],
  hiddenPresetVocabKeys = [],
  dailyRankTitles = null,
  darkMode = false,
  freezeCharges,
  gameCombo,
  gameLives,
  gameMuted,
  gameOutcome,
  gamePaused,
  gamePracticeLeaderboard = [],
  knightPvpLeaderboard = [],
  knightPvpRealtime = null,
  dispatchSyncAction = null,
  knightGachaConfig = null,
  onAdminGrantGachaWishes = null,
  onAdminSetGachaBannerConfig = null,
  essayTownStudentAccess = false,
  onOpenEssayTown = null,
  gameQueues,
  gameReviewLog,
  gameRound,
  gameRuntimeRef,
  gameScore,
  gameSubState,
  gameTimeLeft,
  gameTimeLimit,
  arenaEntryNonce = 0,
  arenaInitialMode = 'hub',
  gameToast,
  gameTypedProgress,
  gameRound4Input = '',
  gameWordIdx,
  handleChangeAccessory,
  handleChangeAnimal,
  handleChangeCrewColor,
  handleClearLobbyChatNow,
  handleCopyInviteLink,
  handleDeleteRoom,
  handleFinishRoomMatch,
  handleGameChoiceSelect,
  handleGameHint,
  handleGameTypingInput,
  handleRound4InputChange,
  handleSubmitRound4Answer,
  handleHostAddStudentsToRoom = null,
  handleHostInviteStudentsToRoom = null,
  handleKickLobbyPlayer,
  handleLeaveGameLobby,
  handleSaveHostRoomSettings,
  handleSendLobbyChat,
  handleSetPlayerTeam,
  handleShuffleRoomTeams,
  handleStudentJoinRoom,
  handleTeacherApproveLobbyPlayer,
  handleTeacherOpenLobby,
  handleTeacherResetLobby,
  handleTeacherStartLobbyGame,
  handleToggleGameMute,
  handleToggleGamePause,
  handleToggleLobbyReady,
  handleUseFreezePowerup,
  hostRoomDraft,
  initGameCampaign,
  initPracticeGameCampaign,
  isFrozenBoost,
  isPracticeGameSession = false,
  isSandboxRound,
  practiceTopicMeta = null,
  joinedRoomPin,
  jumpToGameSandboxRound,
  liveRankDeltas,
  lobbyChatInput,
  lobbyCountdown,
  lobbyCountdownTimerRef,
  lobbyNowTick,
  myAccessoryId = 'crown',
  myAnimalId = 'cat',
  myCrewColor,
  onOpenCheckoutModal = null,
  onSyncKnightResult = null,
  openMemberProfile,
  paymentConfig = null,
  previousView = '',
  roomJoinError,
  roomJoinForm,
  roomsDb,
  serverSyncConnected,
  setCopiedRoomPin,
  setCustomVocabInput,
  setDarkMode,
  setGameSubState,
  setHostRoomDraft,
  setLobbyChatInput,
  setLobbyCountdown,
  setMyAccessoryId,
  setMyAnimalId,
  setMyCrewColor,
  setRoomJoinError,
  setRoomJoinForm,
  setShowAvatarModal,
  setShowCreateRoomModal,
  setShowMobileKeyboard,
  setShowVocabModal,
  setView,
  showMobileKeyboard,
  showToast,
  spaceStarterGiftUnlocked = false,
  transitionCountdown,
  usersDb,
  wordTimerRef
}) {
  const [inspectedLobbyUsername, setInspectedLobbyUsername] = useState(null);
  const [showPilotDrawer, setShowPilotDrawer] = useState(false);
  const [showHostInviteModal, setShowHostInviteModal] = useState(false);
  const [autoOpenKnightShopOnEnter, setAutoOpenKnightShopOnEnter] = useState(
    () => arenaInitialMode === 'knight_rpg_gacha'
  );
  const [arenaGameMode, setArenaGameMode] = useState(() => {
    if (arenaInitialMode === 'knight_rpg_gacha') return 'knight_rpg';
    return arenaInitialMode || (gameSubState === 'JOIN' || gameSubState === 'LOBBY' ? 'hub' : 'space_shooter');
  }); // 'hub' | 'space_shooter' | 'knight_rpg'

  const gameSubStateRef = useRef(gameSubState);
  gameSubStateRef.current = gameSubState;

  useEffect(() => {
    const curSub = gameSubStateRef.current;
    if (
      curSub === 'PLAYING' ||
      curSub === 'COUNTDOWN' ||
      curSub === 'TRANSITION' ||
      curSub === 'HOST_SPECTATE' ||
      curSub === 'GAMEOVER'
    ) {
      return;
    }
    if (arenaInitialMode === 'knight_rpg_gacha') {
      setArenaGameMode('knight_rpg');
      setAutoOpenKnightShopOnEnter(true);
      return;
    }
    setArenaGameMode(arenaInitialMode || 'hub');
  }, [arenaEntryNonce, arenaInitialMode]);

  useEffect(() => {
    if (
      gameSubState === 'COUNTDOWN' ||
      gameSubState === 'PLAYING' ||
      gameSubState === 'TRANSITION' ||
      gameSubState === 'HOST_SPECTATE'
    ) {
      setArenaGameMode('space_shooter');
    }
  }, [gameSubState]);
  const [entryZone, setEntryZone] = useState('live'); // 'live' | 'practice'
  const [practiceTopicId, setPracticeTopicId] = useState('core');
  const [practiceSpeed, setPracticeSpeed] = useState('normal');
  const [practiceRoundSize, setPracticeRoundSize] = useState(0); // 0 = tất cả từ trong kho
  const [practiceSelectedWords, setPracticeSelectedWords] = useState([]);
  const [showPracticeWordPicker, setShowPracticeWordPicker] = useState(false);
  const [showLobbyWordPicker, setShowLobbyWordPicker] = useState(false);
  const isTeacher = currentUser?.role === 'teacher';
  const canAccessPracticeGame = isTeacher || hasGamePracticeAccess(currentUser);
  const activePin = joinedRoomPin || currentRoomPin;
  const room = normalizeRoomObject(roomsDb[activePin], activePin, lobbyNowTick);
  const isFriendVipRoom = room.roomMode === 'friend_vip';
  const isFriendVipHost = Boolean(isFriendVipRoom && currentUser?.username && room.hostUsername === currentUser.username);
  const isRoomHost = isTeacher || isFriendVipHost;
  const hasFullVipRoomAccess = isTeacher || hasVipFriendRoomAccess(currentUser);
  const roomTicketCredits = getFriendRoomTicketCredits(currentUser);
  const canCreateFriendVipRoom = isTeacher || canCreateFriendRoomNow(currentUser);
  const normalizedPayCfg = normalizePaymentConfig(paymentConfig || {});
  const aieoVipPriceLabel = formatVndCurrency(normalizedPayCfg.aieoVipPrice ?? AIEO_VIP_PRICE_VND);
  const roomTicketPriceLabel = formatVndCurrency(normalizedPayCfg.friendRoomTicketPrice ?? FRIEND_ROOM_TICKET_PRICE_VND);
  const allRoomsList = Object.values(roomsDb || {}).map(r => normalizeRoomObject(r, r.pin, lobbyNowTick));
  const roomChatMessages = Array.isArray(room.chatMessages) ? room.chatMessages : [];
  const chatRemainingMs =
    roomChatMessages.length > 0 && room.chatCycleStartedAt
      ? Math.max(0, LOBBY_CHAT_RESET_MS - Math.max(0, lobbyNowTick - room.chatCycleStartedAt))
      : LOBBY_CHAT_RESET_MS;
  const chatRemMin = Math.floor(chatRemainingMs / 60000);
  const chatRemSec = Math.floor((chatRemainingMs % 60000) / 1000);
  const chatResetCountdownStr = `${String(chatRemMin).padStart(2, '0')}:${String(chatRemSec).padStart(2, '0')}`;
  const leaderboardPlayers = Object.values(room.players || {}).sort((a, b) => b.score - a.score);
  const lobbyPlayersList = Object.values(room.lobbyPlayers || {}).sort((a, b) => {
    if (a.role === 'teacher' && b.role !== 'teacher') return -1;
    if (b.role === 'teacher' && a.role !== 'teacher') return 1;
    return (a.joinedAt || 0) - (b.joinedAt || 0);
  });
  const myUsernameLower = String(currentUser?.username || '').trim().toLowerCase();
  const myLobbyEntry = currentUser?.username
    ? (room.lobbyPlayers?.[currentUser.username] ||
        Object.values(room.lobbyPlayers || {}).find(p => String(p?.username || '').trim().toLowerCase() === myUsernameLower) ||
        null)
    : null;
  const myLiveMatchEntry = currentUser?.username
    ? (room.liveMatch?.[currentUser.username] ||
        Object.values(room.liveMatch || {}).find(p => String(p?.username || '').trim().toLowerCase() === myUsernameLower) ||
        null)
    : null;
  const roomVocabCount = parseRawVocabText(room.rawVocab || DEFAULT_VOCAB_TEXT).length;
  const readyCount = lobbyPlayersList.filter(p => p.ready || p.role === 'teacher').length;
  const studentLobbyPlayers = lobbyPlayersList.filter(p => p.role !== 'teacher');
  const hasStudentsInLobby = studentLobbyPlayers.length > 0;
  const activeTeamIds = getActiveTeamIds(room.teamCount || 0);
  const isTeamRoom = activeTeamIds.length >= 2;
  const roomMaxPlayers = Math.max(2, Math.min(30, Number(room.maxPlayers || 30)));
  const activeCrewColorId = myLobbyEntry?.colorId || myCrewColor;
  const activeAnimalId = myLobbyEntry?.animalId || myAnimalId;
  const activeAccessoryId = myLobbyEntry?.accessoryId || myAccessoryId;
  const activeAnimalObj = ANIMAL_CHARACTERS.find(a => a.id === activeAnimalId) || ANIMAL_CHARACTERS[0];
  const activeAccessoryObj = ANIMAL_ACCESSORIES.find(a => a.id === activeAccessoryId) || ANIMAL_ACCESSORIES[0];
  const resolveSafePlayerAvatar = (username, fallbackAvatarUrl = '') => {
    const userObj = username && usersDb?.[username] ? usersDb[username] : null;
    if (userObj) return resolveEffectiveUserAvatarUrl(userObj);
    return fallbackAvatarUrl && !isAnimatedDataUrl(fallbackAvatarUrl) ? fallbackAvatarUrl : '';
  };
  const myAvatarUrl = resolveEffectiveUserAvatarUrl(currentUser);
  const liveSelfUser = (currentUser?.username && usersDb?.[currentUser.username]) || currentUser;
  const isStarterGiftAvailable = Boolean(
    currentUser &&
      !currentUser.isGuest &&
      !currentUser.starterFirstGameGiftClaimed &&
      !liveSelfUser?.starterFirstGameGiftClaimed &&
      !currentUser?.knightRpgProfile?.firstGameGiftClaimed &&
      !liveSelfUser?.knightRpgProfile?.firstGameGiftClaimed
  );
  const timePct = Math.max(0, Math.min(100, (gameTimeLeft / Math.max(1, gameTimeLimit)) * 100));
  const isLowTime = gameTimeLeft <= 5;
  const isMidTime = gameTimeLeft <= 10 && gameTimeLeft > 5;

  const exitGame = () => {
    clearTimeout(autoNextTimerRef.current);
    clearInterval(wordTimerRef.current);
    clearInterval(lobbyCountdownTimerRef.current);
    setLobbyCountdown(null);
    const targetBack = ['TEACHER_DASHBOARD', 'SKILL_HUB', 'HOME', 'STUDENT_PROFILE'].includes(previousView)
      ? previousView
      : (isTeacher ? 'TEACHER_DASHBOARD' : 'HOME');
    setView(targetBack);
  };

  if (arenaGameMode === 'knight_rpg') {
    return (
      <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569] dark:text-[#A1A1AA]">Đang tải Chế Độ Hiệp Sĩ...</div>}>
      <KnightDragonGame
        attempts={attempts}
        canAccessKnightGame={canAccessPracticeGame}
        currentUser={currentUser}
        customTitles={customTitles}
        customVocabTopics={customVocabTopics}
        dailyRankTitles={dailyRankTitles}
        hiddenPresetVocabKeys={hiddenPresetVocabKeys}
        darkMode={darkMode}
        gamePracticeLeaderboard={gamePracticeLeaderboard}
        knightPvpLeaderboard={knightPvpLeaderboard}
        knightPvpRealtime={knightPvpRealtime}
        dispatchSyncAction={dispatchSyncAction}
        initialRawVocab={room.rawVocab || DEFAULT_VOCAB_TEXT}
        initialTopicId={practiceTopicId}
        initialOpenShop={autoOpenKnightShopOnEnter}
        onConsumedInitialOpenShop={() => setAutoOpenKnightShopOnEnter(false)}
        onBackToGameHub={() => setArenaGameMode('hub')}
        onBackToSpaceMode={() => setArenaGameMode('space_shooter')}
        onExitArena={exitGame}
        onOpenCheckoutModal={onOpenCheckoutModal}
        onOpenVocabManager={
          isTeacher
            ? (selectedRawVocab) => {
                setCustomVocabInput(selectedRawVocab || room.rawVocab || DEFAULT_VOCAB_TEXT);
                setShowVocabModal(true);
              }
            : null
        }
        onSyncKnightResult={onSyncKnightResult}
        knightGachaConfig={knightGachaConfig}
        onAdminGrantGachaWishes={onAdminGrantGachaWishes}
        onAdminSetGachaBannerConfig={onAdminSetGachaBannerConfig}
        paymentConfig={paymentConfig}
        roomPin={activePin}
        roomRawVocab={room.rawVocab || DEFAULT_VOCAB_TEXT}
        roomsDb={roomsDb}
        setDarkMode={setDarkMode}
        showToast={showToast}
        usersDb={usersDb}
      />
      </Suspense>
    );
  }

  // Dedicated Space Shooter Score Leaderboard (resets every Monday 00:00 Vietnam time)
  const spaceShooterLeaderboardRows = (() => {
    const { weekStartMs } = getVietnamMondayWeekState(Date.now());
    return buildSpaceShooterLeaderboardRows({
      gamePracticeLeaderboard,
      roomsDb,
      usersDb,
      weekStartMs,
      currentUser,
      limit: 0
    });
  })();

  const renderSpaceShooterLeaderboardCard = (testId = 'space-lobby-leaderboard', compact = false) => (
    <div
      data-testid={testId}
      className={`bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg ${
        compact ? 'p-3.5 space-y-2' : 'p-4 space-y-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
          <Trophy className="w-4 h-4 shrink-0" />
          <span>BXH Phi Thuyền Vũ Trụ</span>
        </h3>
        <span className="text-[11px] text-[#475569] dark:text-[#A1A1AA] font-medium">
          Reset 00:00 Thứ 2
        </span>
      </div>
      {spaceShooterLeaderboardRows.length === 0 ? (
        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] text-center py-3">
          Chưa có kỷ lục điểm trong tuần này.
        </p>
      ) : (
        <VerticalPodiumLeaderboard
          compact={compact}
          maxHeightClass={compact ? 'max-h-[380px] overflow-y-auto pr-1' : ''}
          items={spaceShooterLeaderboardRows.map(row => ({
            key: row.username,
            rank: row.rank,
            userObj: row.userObj,
            name: row.name || row.username,
            isMe:
              String(row.username || '').toLowerCase() ===
              String(currentUser?.username || '').toLowerCase(),
            extraBadges: row.isTeacher ? (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700/60 shrink-0">
                <Crown className="w-2.5 h-2.5" /> GV
              </span>
            ) : null,
            subtitle: `${row.topicLabel} • ${row.accuracyPct ?? 100}% đúng`,
            scoreText: `${Number(row.score || 0).toLocaleString('vi-VN')}đ`
          }))}
        />
      )}
    </div>
  );

  const themeToggleButton = setDarkMode ? (
    <button
      type="button"
      data-testid="arena-theme-toggle-btn"
      onClick={() => setDarkMode(d => !d)}
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors"
      title={darkMode ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
    >
      {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-[#0369A1]" />}
      <span>{darkMode ? 'Sáng' : 'Tối'}</span>
    </button>
  ) : null;

  const renderPilotCustomizer = (compact = false) => {
    const swatchSize = compact ? 'w-5 h-5' : 'w-6 h-6';
    const applyColor = (colorId) => {
      if (gameSubState === 'JOIN') {
        setMyCrewColor(colorId);
      } else {
        handleChangeCrewColor(colorId);
      }
    };
    const applyAnimal = (animalId) => {
      if (gameSubState === 'JOIN') {
        setMyAnimalId?.(animalId);
      } else {
        handleChangeAnimal?.(animalId);
      }
    };
    const applyAccessory = (accessoryId) => {
      if (gameSubState === 'JOIN') {
        setMyAccessoryId?.(accessoryId);
      } else {
        handleChangeAccessory?.(accessoryId);
      }
    };

    return (
      <div className="space-y-3">
        {/* 1. Animal Species Picker */}
        <div>
          <p className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] uppercase tracking-wider mb-1.5 flex items-center justify-between gap-2">
            <span>1. Nhân vật</span>
            <span className="text-[#0369A1] dark:text-[#38BDF8] font-bold normal-case">{activeAnimalObj.label}</span>
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {ANIMAL_CHARACTERS.map(sp => {
              const selected = activeAnimalId === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => applyAnimal(sp.id)}
                  className={`px-2 py-1.5 rounded-md border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors min-w-0 ${
                    selected
                      ? 'bg-[#F0F9FF] dark:bg-sky-950/40 border-[#0369A1] dark:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8]'
                      : 'bg-white dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] hover:border-[#0369A1]/60 dark:hover:border-[#38BDF8]/60'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#CBD5E1] dark:border-[#27272A]"
                    style={{ backgroundColor: sp.body }}
                  />
                  <span className="truncate">{sp.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Accessories Picker */}
        <div>
          <p className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] uppercase tracking-wider mb-1.5 flex items-center justify-between gap-2">
            <span>2. Phụ kiện</span>
            <span className="text-amber-700 dark:text-amber-400 font-bold normal-case">{activeAccessoryObj.icon} {activeAccessoryObj.label}</span>
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {ANIMAL_ACCESSORIES.map(acc => {
              const selected = activeAccessoryId === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => applyAccessory(acc.id)}
                  className={`px-2 py-1.5 rounded-md border text-xs font-semibold flex items-center justify-center gap-1 transition-colors min-w-0 ${
                    selected
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 dark:border-amber-500/70 text-amber-800 dark:text-amber-300'
                      : 'bg-white dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] hover:border-amber-400/70 dark:hover:border-amber-600/60'
                  }`}
                >
                  <span>{acc.icon}</span>
                  <span className="truncate">{acc.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Spaceship Paint Color & Avatar */}
        <div>
          <p className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] uppercase tracking-wider mb-1.5">
            3. Màu phi thuyền &amp; Avatar
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            {CREWMATE_COLORS.map(c => (
              <button
                key={c.id}
                type="button"
                onClick={() => applyColor(c.id)}
                className={`${swatchSize} rounded-full border-2 transition ${
                  activeCrewColorId === c.id ? 'border-[#0F172A] dark:border-white scale-110' : 'border-[#CBD5E1] dark:border-[#27272A] opacity-85 hover:opacity-100'
                }`}
                style={{ backgroundColor: c.fill }}
                title={`Màu tàu ${c.label}`}
              />
            ))}
            {myAvatarUrl ? (
              <div className="flex items-center gap-1.5 pl-1.5 border-l border-[#E2E8F0] dark:border-[#27272A]">
                <button
                  type="button"
                  onClick={() => applyColor('avatar')}
                  className={`${compact ? 'w-6 h-6' : 'w-7 h-7'} rounded-full overflow-hidden border-2 transition bg-white dark:bg-[#18181B] ${
                    activeCrewColorId === 'avatar'
                      ? 'border-[#0369A1] dark:border-[#38BDF8] ring-2 ring-[#0369A1]/30 dark:ring-[#38BDF8]/40 scale-110'
                      : 'border-[#E2E8F0] dark:border-[#27272A] opacity-85 hover:opacity-100'
                  }`}
                  title="Dùng Ảnh Avatar làm mặt phi công"
                >
                  <img src={myAvatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowAvatarModal(true)}
                  className="px-2 py-1 rounded-md bg-white hover:bg-slate-50 dark:bg-[#09090B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] transition-colors flex items-center gap-1"
                  title="Đổi ảnh Avatar khuôn mặt"
                >
                  <Camera className="w-3 h-3" /> Đổi ảnh
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowAvatarModal(true)}
                className="ml-1 px-2.5 py-1 rounded-md border border-dashed border-[#0369A1]/60 dark:border-[#38BDF8]/50 bg-[#F0F9FF] dark:bg-sky-950/30 hover:bg-sky-100/70 dark:hover:bg-sky-950/50 text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] transition-colors flex items-center gap-1"
                title="Tải ảnh khuôn mặt để gắn lên phi công"
              >
                <Camera className="w-3 h-3" /> + Avatar
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderLobbyChatPanel = (heightClass = 'h-[270px] lg:h-[360px]', titleLabel = 'Chat Phòng Chờ') => (
    <div className={`lg:col-span-5 xl:col-span-4 min-w-0 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-3.5 flex flex-col ${heightClass}`}>
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E2E8F0] dark:border-[#27272A] mb-2.5 shrink-0 flex-wrap">
        <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
          <MessageSquare className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> {titleLabel}
        </span>
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border ${
              roomChatMessages.length > 0 && room.chatCycleStartedAt
                ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-700/60 font-mono'
                : 'bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A]'
            }`}
            title="Khung chat tự động làm mới xóa trắng sau mỗi 10 phút"
          >
            <Clock className="w-3 h-3 shrink-0" />
            {roomChatMessages.length > 0 && room.chatCycleStartedAt
              ? `Xóa sau ${chatResetCountdownStr}`
              : 'Reset 10p'}
          </span>
          <span className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA] tabular-nums">
            {roomChatMessages.length} tin
          </span>
          {isTeacher && roomChatMessages.length > 0 && handleClearLobbyChatNow && (
            <button
              type="button"
              onClick={() => handleClearLobbyChatNow(activePin)}
              className="p-1 rounded-md bg-white dark:bg-[#09090B] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[#475569] dark:text-[#A1A1AA] hover:text-rose-600 dark:hover:text-rose-400 border border-[#E2E8F0] dark:border-[#27272A] transition-colors"
              title="Xóa trắng khung chat ngay"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      <div ref={chatScrollRef} className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1">
        {roomChatMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-[#475569] dark:text-[#A1A1AA] text-xs px-3 gap-1">
            <MessageSquare className="w-6 h-6 mb-1 opacity-40" />
            <p>Chưa có tin nhắn. Khung chat tự xóa sau mỗi 10 phút.</p>
          </div>
        ) : (
          roomChatMessages.map(msg => {
            const isMine = msg.username === currentUser?.username;
            const swatch = CREWMATE_COLORS.find(c => c.id === msg.colorId)?.fill || '#0369A1';
            const msgAvatar = resolveSafePlayerAvatar(msg.username, msg.avatarUrl);
            return (
              <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                <div className="flex items-center gap-1.5 mb-0.5 text-xs text-[#475569] dark:text-[#A1A1AA]">
                  {msgAvatar ? (
                    <img src={msgAvatar} alt="" className="w-4 h-4 rounded-full object-cover border border-[#E2E8F0] dark:border-[#27272A] shrink-0" />
                  ) : (
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: swatch }} />
                  )}
                  <span className="font-semibold text-[#0F172A] dark:text-[#FAFAFA]">{msg.name}</span>
                  {msg.role === 'teacher' && <Crown className="w-3 h-3 text-amber-500 dark:text-amber-400" />}
                  <span>• {msg.timeStr}</span>
                </div>
                <div className={`px-3 py-1.5 rounded-lg text-xs max-w-[88%] break-words ${
                  isMine
                    ? 'bg-[#F0F9FF] dark:bg-sky-950/40 border border-[#BAE6FD] dark:border-sky-800/70 text-[#0F172A] dark:text-[#FAFAFA]'
                    : 'bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]'
                }`}>
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="pt-2.5 mt-2 border-t border-[#E2E8F0] dark:border-[#27272A] space-y-2 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          {['Sẵn sàng!', 'Bắt đầu thôi!', 'Cố lên cả lớp!'].map(q => (
            <button
              key={q}
              type="button"
              onClick={() => handleSendLobbyChat(q)}
              className="px-2 py-1 rounded-md bg-[#F8FAFC] hover:bg-slate-100 dark:bg-[#09090B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] transition-colors"
            >
              {q}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!lobbyChatInput.trim()) return;
            handleSendLobbyChat(lobbyChatInput);
            setLobbyChatInput('');
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={lobbyChatInput}
            onChange={e => setLobbyChatInput(e.target.value)}
            placeholder="Nhập tin nhắn chat..."
            maxLength={140}
            className="flex-1 min-w-0 px-3 py-2 bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs text-[#0F172A] dark:text-[#FAFAFA] placeholder:text-[#94A3B8] dark:placeholder:text-[#71717A] focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8] focus:outline-none"
          />
          <button
            type="submit"
            className="px-3 py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors flex items-center gap-1 shrink-0"
          >
            <Send className="w-3.5 h-3.5" /> Gửi
          </button>
        </form>
      </div>
    </div>
  );

  // 0. DEDICATED GAME SELECTION HUB SCREEN (Choose between Space Shooter vs Knight & Dragon RPG before entering room)
  if (arenaGameMode === 'hub' && (gameSubState === 'JOIN' || gameSubState === 'LOBBY')) {
    const openLobbyRoomsCount = allRoomsList.filter(r => r.status === 'LOBBY').length;
    return (
      <div
        data-testid="arena-game-selection-hub"
        className="min-h-screen bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] flex flex-col justify-between p-4 sm:p-6 transition-colors duration-200"
      >
        {/* Hub Header */}
        <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={exitGame}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors"
          >
            <ChevronLeft className="w-4 h-4" /> Quay lại Trang Chủ
          </button>

          <div className="flex items-center gap-2 text-xs flex-wrap">
            {isTeacher && (
              <>
                <button
                  type="button"
                  data-testid="hub-open-vocab-manager-btn"
                  onClick={() => {
                    setCustomVocabInput(room.rawVocab || DEFAULT_VOCAB_TEXT);
                    setShowVocabModal(true);
                  }}
                  className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Edit className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Quản Lý Bộ Câu Hỏi (GV)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setArenaGameMode('space_shooter');
                    setShowCreateRoomModal(true);
                  }}
                  className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Tạo Phòng Mới
                </button>
              </>
            )}
            {themeToggleButton}
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-medium border ${
                serverSyncConnected
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
              }`}
            >
              <Wifi className="w-3.5 h-3.5" />
              {serverSyncConnected ? 'Đã đồng bộ Live' : 'Local Mode'}
            </span>
          </div>
        </div>

        {/* Center 2-Game Showcase */}
        <div className="max-w-5xl w-full mx-auto my-auto py-6 space-y-5">
          <div className="text-center space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-[#FAFAFA] tracking-tight">
              Đấu Trường Từ Vựng IELTS
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] max-w-xl mx-auto">
              14 kho từ vựng IELTS · Đấu phòng PIN hoặc tự luyện · BXH theo ngày.
            </p>
            {isStarterGiftAvailable && (
              <div
                data-testid="hub-starter-gift-callout"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-xs font-semibold"
              >
                <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  Quà tân thủ: Hoàn thành ván đầu nhận{' '}
                  <b className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                    +{STARTER_FIRST_GAME_FREE_WISHES} lượt quay Gacha miễn phí
                  </b>
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* GAME CARD 1: SPACE SHOOTER ARENA */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] border-t-2 border-t-[#0369A1] dark:border-t-[#38BDF8] bg-white dark:bg-[#18181B] p-5 flex flex-col justify-between gap-4 transition-colors hover:border-slate-300 dark:hover:border-zinc-600">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8] text-xs font-semibold inline-flex items-center gap-1">
                    <Rocket className="w-3.5 h-3.5" /> Game 1 · Multiplayer &amp; Tự luyện
                  </span>
                  {openLobbyRoomsCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-300 text-xs font-semibold tabular-nums">
                      {openLobbyRoomsCount} phòng PIN đang mở
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-3.5">
                  <AnimalPilotAvatar
                    animalId={myAnimalId}
                    accessoryId={myAccessoryId}
                    colorId={myCrewColor}
                    avatarUrl={myAvatarUrl}
                    size={64}
                    onShip={true}
                  />
                  <div className="space-y-0.5 min-w-0">
                    <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] leading-snug">
                      Đấu Trường Phi Thuyền Vũ Trụ
                    </h2>
                    <p className="text-xs text-[#0369A1] dark:text-[#38BDF8] font-medium">
                      Space Shooter Arena · Phòng PIN Live &amp; Chia Đội
                    </p>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                  Tùy chọn phi công &amp; tàu, đấu phòng PIN cùng lớp hoặc tự luyện 4 vòng: Bắn nghĩa → Gõ từ → Đồng/Trái nghĩa → Gõ câu.
                </p>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8] font-medium inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                    <span>Phòng đấu PIN Live</span>
                  </div>
                  <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8] font-medium inline-flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                    <span>12 phi công &amp; phụ kiện</span>
                  </div>
                </div>
              </div>

              <div className={isTeacher ? 'grid grid-cols-1 sm:grid-cols-2 gap-2' : ''}>
                <button
                  type="button"
                  data-testid="select-space-shooter-game-btn"
                  onClick={() => {
                    if (isTeacher) {
                      setEntryZone('live');
                      setGameSubState('LOBBY');
                      if (gameRuntimeRef?.current) gameRuntimeRef.current.subState = 'LOBBY';
                    }
                    setArenaGameMode('space_shooter');
                  }}
                  className="w-full py-2.5 px-4 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Rocket className="w-4 h-4" />
                  <span>{isTeacher ? 'Quản Lý Phòng Live' : 'Vào Đấu Trường Phi Thuyền →'}</span>
                </button>
                {isTeacher && (
                  <button
                    type="button"
                    data-testid="hub-teacher-space-practice-btn"
                    onClick={() => {
                      setEntryZone('practice');
                      setGameSubState('JOIN');
                      if (gameRuntimeRef?.current) gameRuntimeRef.current.subState = 'JOIN';
                      setArenaGameMode('space_shooter');
                    }}
                    className="w-full py-2.5 px-4 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <Trophy className="w-4 h-4" />
                    <span>Tự Luyện →</span>
                  </button>
                )}
              </div>
            </div>

            {/* GAME CARD 2: KNIGHT & DRAGON RPG QUEST */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] border-t-2 border-t-amber-600 dark:border-t-amber-500 bg-white dark:bg-[#18181B] p-5 flex flex-col justify-between gap-4 transition-colors hover:border-slate-300 dark:hover:border-zinc-600">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1">
                    <Swords className="w-3.5 h-3.5" /> Game 2 · Nhập Vai Diệt Rồng
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA] text-xs font-medium inline-flex items-center gap-1">
                    {canAccessPracticeGame ? (
                      'Boss Rồng & Đối kháng 1v1'
                    ) : (
                      <>
                        <Lock className="w-3 h-3" /> Thẻ Tháng {aieoVipPriceLabel}
                      </>
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-4 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-3.5">
                  <div className="w-20 h-16 rounded-md bg-[#09090B] border border-[#27272A] flex items-center justify-center relative overflow-hidden shrink-0">
                    <img
                      src="/assets/knight-rpg/knight_arthur.svg"
                      alt="Chiến Thần Ngỗng Ngậm Kiếm"
                      className="w-11 h-11 object-contain -mr-2 z-10"
                    />
                    <img
                      src="/assets/knight-rpg/ancient_dragon.png"
                      alt="Rồng Hắc Ám"
                      className="w-12 h-12 object-contain -ml-1"
                    />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] leading-snug">
                      Hiệp Sĩ Diệt Rồng — RPG Quest
                    </h2>
                    <p className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                      Slime → Goblin → Orc → Boss Rồng Hắc Ám
                    </p>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                  Vượt 4 ải hạ quái vật và Boss Rồng để tích Vàng quay Gacha mở khóa nhân vật &amp; vũ khí.
                </p>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8] font-medium inline-flex items-center gap-1.5">
                    <Swords className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Vượt 4 ải &amp; Boss Rồng</span>
                  </div>
                  <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8] font-medium inline-flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Gacha Nhân vật &amp; Vũ khí</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid="switch-to-knight-game-btn"
                onClick={() => setArenaGameMode('knight_rpg')}
                className="w-full py-2.5 px-4 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Swords className="w-4 h-4" />
                <span>Vào Hiệp Sĩ Diệt Rồng →</span>
              </button>
            </div>

            {/* Card 3: EssayTown (2.5D Isometric IELTS Translation Town) */}
            {(() => {
              const isStaffViewer = currentUser?.role === 'teacher' || Boolean(currentUser?.isSuperAdmin);
              const unlockedForMe = isStaffViewer || Boolean(essayTownStudentAccess);
              return (
                <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-5 flex flex-col justify-between gap-4 hover:border-[#0F766E] dark:hover:border-emerald-500 transition-colors">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                        Nông trại dịch IELTS
                      </span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border ${
                        unlockedForMe
                          ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8]'
                          : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
                      }`}>
                        {unlockedForMe ? (isStaffViewer && !essayTownStudentAccess ? 'Bản thử nghiệm GV/Admin' : 'Đã mở') : <><Lock className="w-3 h-3" /> Coming Soon</>}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA] leading-snug">
                        EssayTown - Thị Trấn Băng Chuyền
                      </h2>
                      <p className="text-xs text-[#0F766E] dark:text-emerald-400 font-medium">
                        Cà chua → Nước ép → Lon · Lúa mì → Tiệm Bánh mì
                      </p>
                    </div>
                    <p className="text-xs sm:text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                      Dịch câu Việt sang Anh thành bài luận hoàn chỉnh để vận hành băng chuyền 2.5D, kiếm Xu 1-10/câu, đi thăm nông trại bạn và đua Event.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="open-essaytown-btn"
                    disabled={!unlockedForMe}
                    onClick={() => unlockedForMe && onOpenEssayTown?.()}
                    className={`w-full py-2.5 px-4 rounded-md font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
                      unlockedForMe
                        ? 'bg-[#0F766E] hover:bg-[#115E59] text-white'
                        : 'bg-[#E2E8F0] dark:bg-[#27272A] text-[#64748B] dark:text-[#A1A1AA] cursor-not-allowed'
                    }`}
                  >
                    {unlockedForMe ? <span>Vào EssayTown →</span> : <><Lock className="w-4 h-4" /><span>EssayTown - Coming Soon</span></>}
                  </button>
                </div>
              );
            })()}
          </div>
        </div>

        <div className="text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
          Có thể chuyển đổi giữa các chế độ game bất kỳ lúc nào trong phòng chờ.
        </div>
      </div>
    );
  }

  // 1. JOIN / SELF-PRACTICE SCREEN (Students enter Room PIN or Self-Practice; Teachers enter Self-Practice to race BXH)
  if (gameSubState === 'JOIN' && (!isTeacher || entryZone === 'practice')) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] flex flex-col justify-between p-4 sm:p-6 transition-colors duration-200">
        <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={exitGame}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" /> Quay lại
            </button>
            <button
              type="button"
              data-testid="back-to-game-hub-btn"
              onClick={() => setArenaGameMode('hub')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-sky-50 hover:bg-sky-100/70 dark:bg-sky-950/50 dark:hover:bg-sky-950/70 border border-sky-200 dark:border-sky-800/60 text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] transition-colors"
            >
              <Gamepad2 className="w-3.5 h-3.5" /> Chọn Game Khác (2 Game)
            </button>
          </div>
          <div className="flex items-center gap-2 text-xs flex-wrap">
            {themeToggleButton}
            <button
              type="button"
              data-testid="lobby-switch-to-knight-game-btn"
              onClick={() => setArenaGameMode('knight_rpg')}
              className="px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 font-semibold transition-colors inline-flex items-center gap-1.5"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Hiệp Sĩ Diệt Rồng</span>
            </button>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-medium border ${
              serverSyncConnected
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
            }`}>
              <Wifi className="w-3.5 h-3.5" />
              {serverSyncConnected ? 'Đã đồng bộ Live' : 'Local Mode'}
            </span>
          </div>
        </div>

        <div className="max-w-3xl w-full mx-auto my-auto py-4 space-y-4">
          {/* Quick Switch Banner to Knight & Dragon RPG */}
          <div className="p-3.5 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] border-l-2 border-l-amber-600 dark:border-l-amber-500 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                <Swords className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Hiệp Sĩ Diệt Rồng (Slime → Goblin → Boss Rồng)</span>
              </p>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                Vượt 4 ải hạ quái &amp; Boss Rồng, tích Vàng mở khóa nhân vật &amp; vũ khí.
              </p>
            </div>
            <button
              type="button"
              data-testid="switch-to-knight-game-btn"
              onClick={() => setArenaGameMode('knight_rpg')}
              className="px-3.5 py-2 rounded-md bg-white hover:bg-slate-50 dark:bg-[#09090B] dark:hover:bg-[#27272A] border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-semibold shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Chơi Hiệp Sĩ Diệt Rồng →</span>
            </button>
          </div>

          {/* 2-Zone Selector: Live Room vs Open Self-Practice + BXH (works for both Students and Teachers!) */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A]">
            <button
              type="button"
              onClick={() => {
                setEntryZone('live');
                if (isTeacher) {
                  setGameSubState('LOBBY');
                  if (gameRuntimeRef?.current) gameRuntimeRef.current.subState = 'LOBBY';
                }
              }}
              className={`px-3.5 py-2.5 rounded-md text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                entryZone === 'live'
                  ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                  : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{isTeacher ? 'Phòng Live' : 'Phòng Đấu Live'}</span>
            </button>
            <button
              type="button"
              onClick={() => setEntryZone('practice')}
              className={`px-3.5 py-2.5 rounded-md text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                entryZone === 'practice'
                  ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                  : 'text-[#475569] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FAFAFA] hover:bg-[#F8FAFC] dark:hover:bg-[#27272A]'
              }`}
            >
              <Rocket className="w-4 h-4 shrink-0" />
              <span>Tự Luyện</span>
            </button>
          </div>

          {entryZone === 'practice' ? (
            !canAccessPracticeGame ? (
              <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-5 sm:p-6 space-y-5 text-center">
                <div className="space-y-1.5 max-w-lg mx-auto">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    <Lock className="w-3.5 h-3.5" /> Cần Gói Tháng ({aieoVipPriceLabel}/tháng)
                  </div>
                  <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                    Khu Tự Luyện Tập Game Từ Vựng (14 Kho + Collocation)
                  </h1>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left text-xs pt-2">
                    <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] font-medium text-[#334155] dark:text-[#D4D4D8] flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                      <span>14 kho từ vựng + Collocation &amp; chọn từ luyện trực tiếp</span>
                    </div>
                    <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] font-medium text-[#334155] dark:text-[#D4D4D8] flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                      <span>Tạo phòng luyện tập từ vựng theo chủ đề</span>
                    </div>
                    <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] font-medium text-[#334155] dark:text-[#D4D4D8] flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                      <span>Tùy chỉnh màu tên &amp; khung viền Avatar</span>
                    </div>
                    <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] font-medium text-[#334155] dark:text-[#D4D4D8] flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                      <span>Thêm &amp; đổi ảnh bìa hồ sơ cá nhân</span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCheckoutModal?.({
                        itemType: 'aieo_vip',
                        itemId: '',
                        itemLabel: 'Gói Tháng Game & Hồ Sơ (1 Tháng)',
                        itemPrice: normalizedPayCfg.aieoVipPrice ?? AIEO_VIP_PRICE_VND
                      })
                    }
                    className="px-5 py-2.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <Crown className="w-4 h-4 text-amber-300" />
                    <span>Mở Khóa Gói Tháng ({aieoVipPriceLabel}/tháng)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryZone('live')}
                    className="px-4 py-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#27272A] transition-colors"
                  >
                    Quay lại Phòng Đấu Live
                  </button>
                </div>
                <div className="pt-2 text-left">
                  {renderSpaceShooterLeaderboardCard('space-lobby-leaderboard', false)}
                </div>
              </div>
            ) : (
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-5 sm:p-6 space-y-4">
              <div className="text-center space-y-1">
                <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                  Tự Luyện Phi Thuyền
                </h1>
                <p className="text-xs text-[#475569] dark:text-[#A1A1AA] max-w-lg mx-auto">
                  Chọn kho từ, số lượng từ hoặc chọn trực tiếp các câu muốn luyện.
                </p>
              </div>

              {isTeacher && (
                <div className="bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-3.5">
                  {renderPilotCustomizer(true)}
                </div>
              )}

              {(() => {
                const isCustomTopic = String(practiceTopicId).startsWith('custom:');
                const customTopicObj = isCustomTopic
                  ? (customVocabTopics || []).find(t => `custom:${t.id}` === practiceTopicId)
                  : null;
                const selectedPreset = VOCAB_PRESETS?.[practiceTopicId];
                const chosenTopicLabel =
                  practiceTopicId === 'room_custom'
                    ? `Phòng #${activePin}`
                    : customTopicObj
                    ? customTopicObj.label
                    : selectedPreset?.label || 'IELTS Core Academic';
                const chosenRawVocab =
                  practiceTopicId === 'room_custom'
                    ? (room.rawVocab || DEFAULT_VOCAB_TEXT)
                    : customTopicObj
                    ? customTopicObj.text
                    : selectedPreset?.text || DEFAULT_VOCAB_TEXT;
                const bankItems = parseRawVocabText(chosenRawVocab);
                const validSelectedWords = practiceSelectedWords.filter(w =>
                  bankItems.some(it => it.word === w)
                );
                const effectiveRoundSize =
                  validSelectedWords.length > 0
                    ? validSelectedWords.length
                    : practiceRoundSize > 0
                    ? Math.min(bankItems.length, practiceRoundSize)
                    : bankItems.length;

                const toggleWordSelection = (word) => {
                  setPracticeSelectedWords(prev =>
                    prev.includes(word) ? prev.filter(w => w !== word) : [...prev, word]
                  );
                };

                return (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F8FAFC] dark:bg-[#09090B] p-4 rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
                      <div className="sm:col-span-1">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label className="block text-xs font-semibold text-[#334155] dark:text-[#D4D4D8]">
                            Chọn Kho Từ (14 Kho + Tự Tạo)
                          </label>
                          {isTeacher && (
                            <button
                              type="button"
                              onClick={() => {
                                setCustomVocabInput(chosenRawVocab);
                                setShowVocabModal(true);
                              }}
                              className="text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline inline-flex items-center gap-1"
                            >
                              <Edit className="w-3 h-3" /> Soạn / Sửa Kho
                            </button>
                          )}
                        </div>
                        <select
                          value={practiceTopicId}
                          onChange={e => {
                            setPracticeTopicId(e.target.value);
                            setPracticeSelectedWords([]);
                          }}
                          className="w-full px-3 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                        >
                          <option value="core">IELTS Core Academic (Mặc định)</option>
                          {Object.entries(VOCAB_PRESETS || {})
                            .filter(([key]) => !(hiddenPresetVocabKeys || []).includes(key))
                            .map(([key, preset]) => (
                              <option key={key} value={key}>
                                {preset.label}
                              </option>
                            ))}
                          {(customVocabTopics || []).map(t => (
                            <option key={t.id} value={`custom:${t.id}`}>
                              [Tự tạo] {t.label}
                            </option>
                          ))}
                          {roomVocabCount > 0 && (
                            <option value="room_custom">Bộ từ Phòng #{activePin} ({roomVocabCount} từ)</option>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] mb-1.5">
                          Số Từ Mỗi Vòng ({bankItems.length} từ)
                        </label>
                        <select
                          value={practiceRoundSize}
                          onChange={e => setPracticeRoundSize(Number(e.target.value) || 0)}
                          disabled={validSelectedWords.length > 0}
                          className="w-full px-3 py-2 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] disabled:opacity-60"
                        >
                          <option value={0}>Tất cả ({bankItems.length} từ)</option>
                          {[4, 8, 12, 16, 20, 30, 50, 100].map(n => (
                            <option key={n} value={n}>{n} từ / vòng</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] mb-1.5">
                          Tốc Độ Luyện Tập
                        </label>
                        <div className="grid grid-cols-3 gap-1">
                          {[
                            { id: 'relaxed', label: 'Chậm' },
                            { id: 'normal', label: 'Chuẩn' },
                            { id: 'turbo', label: 'Nhanh' }
                          ].map(sp => (
                            <button
                              key={sp.id}
                              type="button"
                              onClick={() => setPracticeSpeed(sp.id)}
                              className={`px-2 py-2 rounded-md text-xs font-semibold border transition-colors ${
                                practiceSpeed === sp.id
                                  ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                                  : 'bg-white dark:bg-[#18181B] text-[#475569] dark:text-[#A1A1AA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                              }`}
                            >
                              {sp.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Interactive Word Picker: Chọn từ làm luôn */}
                    <div className="rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setShowPracticeWordPicker(v => !v)}
                          className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1.5 hover:underline"
                        >
                          <CheckSquare className="w-4 h-4" />
                          <span>
                            {showPracticeWordPicker ? 'Ẩn danh sách chọn từ' : 'Chọn từ làm luôn'} (
                            {validSelectedWords.length > 0
                              ? `Đã chọn ${validSelectedWords.length}/${bankItems.length} từ`
                              : `Sẽ chơi ${effectiveRoundSize}/${bankItems.length} từ`}
                            )
                          </span>
                        </button>
                        {showPracticeWordPicker && (
                          <div className="flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => setPracticeSelectedWords(bankItems.map(i => i.word))}
                              className="font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
                            >
                              Chọn hết ({bankItems.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setPracticeSelectedWords([])}
                              className="font-semibold text-[#475569] dark:text-[#A1A1AA] hover:underline"
                            >
                              Bỏ chọn
                            </button>
                          </div>
                        )}
                      </div>

                      {showPracticeWordPicker && (
                        <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pt-1">
                          {bankItems.map(item => {
                            const checked = validSelectedWords.includes(item.word);
                            const isColloc = item.word.includes(' ');
                            return (
                              <button
                                key={item.word}
                                type="button"
                                onClick={() => toggleWordSelection(item.word)}
                                className={`px-2.5 py-1.5 rounded-md text-xs font-medium border inline-flex items-center gap-1.5 transition-colors ${
                                  checked
                                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                                    : isColloc
                                    ? 'bg-sky-50/70 dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-sky-200 dark:border-sky-800/60 hover:border-[#0369A1]'
                                    : 'bg-white dark:bg-[#18181B] text-[#334155] dark:text-[#D4D4D8] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                                }`}
                                title={item.prompt}
                              >
                                {checked ? <CheckSquare className="w-3.5 h-3.5 shrink-0" /> : <Square className="w-3.5 h-3.5 shrink-0 opacity-60" />}
                                <span>{item.word}</span>
                                <span className={`text-[10px] truncate max-w-[110px] ${checked ? 'text-sky-100' : 'text-[#64748B] dark:text-[#A1A1AA]'}`}>
                                  · {item.prompt}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() =>
                          initPracticeGameCampaign?.({
                            topicId: practiceTopicId,
                            topicLabel: chosenTopicLabel,
                            rawVocab: chosenRawVocab,
                            roundSize: effectiveRoundSize,
                            selectedWords: validSelectedWords,
                            speedMode: practiceSpeed,
                            startRound: 1,
                            singleRoundOnly: false
                          })
                        }
                        className="w-full py-2.5 px-4 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                      >
                        <Play className="w-4 h-4 fill-current" /> Bắt đầu tự luyện đủ 4 vòng ({effectiveRoundSize} từ/vòng)
                      </button>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                          { r: 1, title: 'V1: Bắn Nghĩa', desc: 'Từ ↔ Nghĩa' },
                          { r: 2, title: 'V2: Gõ Từ Full', desc: 'Chính tả đầy đủ' },
                          { r: 3, title: 'V3: Đồng / Trái Nghĩa', desc: 'Đồng · Trái nghĩa · MCQ' },
                          { r: 4, title: 'V4: Đọc Câu & Gõ', desc: 'Đọc câu → Gõ đáp án' }
                        ].map(item =>
                          isTeacher ? (
                            <button
                              key={item.r}
                              type="button"
                              onClick={() =>
                                initPracticeGameCampaign?.({
                                  topicId: practiceTopicId,
                                  topicLabel: chosenTopicLabel,
                                  rawVocab: chosenRawVocab,
                                  roundSize: effectiveRoundSize,
                                  selectedWords: validSelectedWords,
                                  speedMode: practiceSpeed,
                                  startRound: item.r,
                                  singleRoundOnly: true
                                })
                              }
                              className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] text-left transition-colors"
                            >
                              <span className="block text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8]">
                                {item.title}
                              </span>
                              <span className="block text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                                {item.desc}
                              </span>
                            </button>
                          ) : (
                            <div
                              key={item.r}
                              title="Chỉ Giáo viên mới chọn luyện riêng từng màn. Học viên chơi lần lượt từ Vòng 1."
                              className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-left opacity-80 select-none"
                            >
                              <span className="flex items-center justify-between gap-1 text-xs font-semibold text-[#334155] dark:text-[#D4D4D8]">
                                <span>{item.title}</span>
                                <Lock className="w-3 h-3 text-[#64748B] shrink-0" />
                              </span>
                              <span className="block text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                                {item.desc}
                              </span>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  </>
                );
              })()}

              {/* Practice Leaderboard (BXH Ranking) */}
              {renderSpaceShooterLeaderboardCard('space-lobby-leaderboard', false)}
            </div>
            )
          ) : (
          <div className="space-y-4">
          <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-5 sm:p-6">
            <div className="flex flex-col items-center text-center mb-5">
              <div className="flex items-center justify-center gap-5 mb-3.5 bg-[#F8FAFC] dark:bg-[#09090B] px-6 py-3 rounded-lg border border-[#E2E8F0] dark:border-[#27272A]">
                <div className="flex flex-col items-center">
                  <AnimalPilotAvatar
                    animalId={myAnimalId}
                    accessoryId={myAccessoryId}
                    colorId={myCrewColor}
                    avatarUrl={myAvatarUrl}
                    size={58}
                    onShip={false}
                  />
                  <span className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA] mt-1">Trong Sảnh</span>
                </div>
                <div className="h-10 w-px bg-[#E2E8F0] dark:bg-[#27272A]" />
                <div className="flex flex-col items-center">
                  <AnimalPilotAvatar
                    animalId={myAnimalId}
                    accessoryId={myAccessoryId}
                    colorId={myCrewColor}
                    avatarUrl={myAvatarUrl}
                    size={62}
                    onShip={true}
                  />
                  <span className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] mt-1">Phi Thuyền 4 Vòng</span>
                </div>
              </div>
              <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA]">Tham Gia Phòng Đấu Từ Vựng</h1>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-1 max-w-md">
                Chọn phi công, nhập mã PIN và mật khẩu phòng để vào sảnh chờ giáo viên duyệt.
              </p>
            </div>

            {/* Pick Animal + Accessory + Ship Color before entering */}
            <div className="mb-4 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4">
              {renderPilotCustomizer(false)}
            </div>

            {/* VIP / Pay-Per-Room Friend Room Creation Banner */}
            <div className="mb-5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] p-4 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 text-left">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5 flex-wrap">
                    <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>Phòng Đấu Riêng Cùng Bạn Bè ({roomTicketPriceLabel}/lần hoặc IELTS VIP)</span>
                    {!hasFullVipRoomAccess && roomTicketCredits > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 text-[11px] font-semibold">
                        Còn {roomTicketCredits} lượt tạo
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                    {hasFullVipRoomAccess
                      ? 'Đã mở quyền tạo phòng không giới hạn, chia Team và mời bạn bè vào miễn phí.'
                      : roomTicketCredits > 0
                      ? `Bạn đang có ${roomTicketCredits} vé tạo phòng lẻ (${roomTicketPriceLabel}/lần).`
                      : `Mua vé lẻ ${roomTicketPriceLabel}/lần hoặc nâng cấp IELTS VIP (${aieoVipPriceLabel}/tháng) để tạo phòng không giới hạn. Bạn bè vào phòng miễn phí.`}
                  </p>
                </div>
                {canCreateFriendVipRoom && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowCreateRoomModal(true)}
                      className="px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-600 text-[#09090B] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {!hasFullVipRoomAccess && roomTicketCredits > 0
                          ? `Tạo Phòng Bạn Bè (Dùng 1 vé · còn ${roomTicketCredits})`
                          : 'Tạo Phòng Bạn Bè'}
                      </span>
                    </button>
                    {!hasFullVipRoomAccess && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCheckoutModal?.({
                            itemType: 'aieo_vip',
                            itemId: '',
                            itemLabel: 'Gói IELTS VIP Full Quyền (1 Tháng)',
                            itemPrice: normalizedPayCfg.aieoVipPrice ?? AIEO_VIP_PRICE_VND
                          })
                        }
                        className="px-3 py-2 rounded-md bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold transition-colors"
                      >
                        Mở VIP Vô Hạn
                      </button>
                    )}
                  </div>
                )}
              </div>

              {!canCreateFriendVipRoom && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCheckoutModal?.({
                        itemType: 'room_ticket',
                        itemId: '',
                        itemLabel: 'Vé Tạo 1 Phòng Đấu Riêng (5k/lần)',
                        itemPrice: normalizedPayCfg.friendRoomTicketPrice ?? FRIEND_ROOM_TICKET_PRICE_VND
                      })
                    }
                    className="px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-600 text-[#09090B] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Zap className="w-3.5 h-3.5" /> Mua 1 Lượt Tạo Phòng ({roomTicketPriceLabel}/lần)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCheckoutModal?.({
                        itemType: 'aieo_vip',
                        itemId: '',
                        itemLabel: 'Gói IELTS VIP Full Quyền (1 Tháng)',
                        itemPrice: normalizedPayCfg.aieoVipPrice ?? AIEO_VIP_PRICE_VND
                      })
                    }
                    className="px-3.5 py-2 rounded-md bg-white dark:bg-[#18181B] hover:border-[#0369A1] dark:hover:border-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Crown className="w-3.5 h-3.5 text-amber-500" /> Mở IELTS VIP ({aieoVipPriceLabel}/tháng)
                  </button>
                </div>
              )}
            </div>

            {roomJoinError && (
              <div className="mb-4 p-3 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2 font-medium">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{roomJoinError}</span>
              </div>
            )}

            <form onSubmit={handleStudentJoinRoom} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] mb-1.5">Mã Phòng (PIN)</label>
                <input
                  type="text"
                  placeholder="VD: 686868"
                  value={roomJoinForm.pin}
                  onChange={e => {
                    setRoomJoinForm({ ...roomJoinForm, pin: e.target.value });
                    if (roomJoinError) setRoomJoinError('');
                  }}
                  className="w-full px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-center font-mono text-lg font-bold tracking-widest text-[#0369A1] dark:text-[#38BDF8] placeholder:text-[#94A3B8] dark:placeholder:text-zinc-600 focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#D4D4D8] mb-1.5">Mật Khẩu Phòng</label>
                <input
                  type="password"
                  placeholder="Nhập mật khẩu phòng..."
                  value={roomJoinForm.pass}
                  onChange={e => {
                    setRoomJoinForm({ ...roomJoinForm, pass: e.target.value });
                    if (roomJoinError) setRoomJoinError('');
                  }}
                  className="w-full px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-center text-sm font-medium text-[#0F172A] dark:text-[#FAFAFA] placeholder:text-[#94A3B8] dark:placeholder:text-zinc-600 focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <DoorOpen className="w-4 h-4" /> Vào Sảnh Chờ Ngay
              </button>
            </form>

            {allRoomsList.filter(r => r.status === 'LOBBY').length > 0 && (
              <div className="mt-5 pt-4 border-t border-[#E2E8F0] dark:border-[#27272A]">
                <p className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA] mb-2 text-center">
                  Phòng đang mở sảnh chờ (bấm để chọn nhanh mã PIN):
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {allRoomsList.filter(r => r.status === 'LOBBY').map(r => (
                    <button
                      key={r.pin}
                      type="button"
                      onClick={() => {
                        setRoomJoinForm(prev => ({ ...prev, pin: r.pin }));
                        setRoomJoinError('');
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors flex items-center gap-1.5 ${
                        roomJoinForm.pin === r.pin
                          ? 'bg-sky-50 dark:bg-sky-950/50 border-[#0369A1] dark:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8]'
                          : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] text-[#334155] dark:text-[#D4D4D8] hover:border-[#0369A1] dark:hover:border-[#38BDF8]'
                      }`}
                    >
                      <span className="font-mono text-amber-700 dark:text-amber-400">#{r.pin}</span>
                      <span className="truncate max-w-[140px]">{r.name}</span>
                      {r.roomMode === 'friend_vip' && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 text-[10px] font-semibold">
                          VIP
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          {renderSpaceShooterLeaderboardCard('space-lobby-leaderboard', false)}
          </div>
          )}
        </div>

        <div className="text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
          Danh sách người chơi đồng bộ trực tiếp khi giáo viên mở phòng.
        </div>
      </div>
    );
  }

  // 2. AMONG US DROPSHIP WAITING LOBBY + LAUNCH COUNTDOWN
  if (gameSubState === 'LOBBY' || gameSubState === 'COUNTDOWN') {
    const canHostLaunch = isRoomHost && gameSubState === 'LOBBY' && (isFriendVipRoom ? lobbyPlayersList.length >= 1 : hasStudentsInLobby);
    const isRoomAlreadyPlayingWithoutLaunch = !isRoomHost && room.status === 'PLAYING' && gameSubState === 'LOBBY';
    const manageableRooms = isTeacher
      ? allRoomsList
      : allRoomsList.filter(r => r.hostUsername && r.hostUsername === currentUser?.username);

    return (
      <div className="h-viewport-full w-full overflow-hidden bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] flex flex-col select-none relative transition-colors duration-200">
        {/* Top Lobby Header */}
        <header className="shrink-0 bg-white dark:bg-[#18181B] border-b border-[#E2E8F0] dark:border-[#27272A] px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 flex-wrap z-30">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <button
              onClick={handleLeaveGameLobby}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" /> Rời Sảnh
            </button>
            <div className="flex items-center gap-2 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] px-3 py-1.5 rounded-md min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#0369A1] dark:bg-[#38BDF8] shrink-0" />
              <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] max-w-[180px] truncate">{room.name}</span>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]">
              <Wifi className={`w-3 h-3 ${serverSyncConnected ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'}`} /> {serverSyncConnected ? 'Live' : 'Local'}
            </span>
            {isRoomHost && (
              <div className="flex items-center gap-2 bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] px-3 py-1.5 rounded-md text-xs flex-wrap">
                <span className="text-[#475569] dark:text-[#A1A1AA]">PIN: <b className="font-mono text-[#0F172A] dark:text-[#FAFAFA]">{room.pin}</b></span>
                <span className="text-[#CBD5E1] dark:text-[#3F3F46]">•</span>
                <span className="text-[#475569] dark:text-[#A1A1AA]">Pass: <b className="font-mono text-[#0369A1] dark:text-[#38BDF8]">{room.pass}</b></span>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(`Mã phòng Game Từ Vựng: ${room.pin} | Mật khẩu: ${room.pass}`);
                    setCopiedRoomPin(true);
                    setTimeout(() => setCopiedRoomPin(false), 1800);
                    showToast(`Đã sao chép PIN ${room.pin} & Pass "${room.pass}"!`);
                  }}
                  className="ml-0.5 text-[#475569] hover:text-[#0369A1] dark:text-[#A1A1AA] dark:hover:text-[#38BDF8] transition-colors"
                  title="Sao chép mã PIN & Mật khẩu"
                >
                  {copiedRoomPin ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyInviteLink(room.pin)}
                  className="text-[#475569] hover:text-[#0369A1] dark:text-[#A1A1AA] dark:hover:text-[#38BDF8] pl-1.5 border-l border-[#E2E8F0] dark:border-[#27272A] transition-colors"
                  title="Sao chép Link mời tự điền PIN (?pin=...)"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              data-testid="open-arena-game-hub-btn"
              onClick={() => setArenaGameMode('hub')}
              className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
              <span>Chọn Game (2 Game)</span>
            </button>
            <button
              type="button"
              data-testid="lobby-switch-to-knight-game-btn"
              onClick={() => setArenaGameMode('knight_rpg')}
              className="px-3 py-1.5 rounded-md bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Game Hiệp Sĩ Diệt Rồng</span>
            </button>
            {themeToggleButton}
            <span className="bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
              <Users className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> {lobbyPlayersList.length}/{room.maxPlayers}
            </span>
            {isRoomHost && (
              <>
                <button
                  onClick={() => setShowCreateRoomModal(true)}
                  className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Tạo Phòng
                </button>
                <button
                  onClick={() => {
                    setCustomVocabInput(room.rawVocab || DEFAULT_VOCAB_TEXT);
                    setShowVocabModal(true);
                  }}
                  data-testid="lobby-edit-vocab-btn"
                  className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                >
                  <Edit className="w-3.5 h-3.5" /> Soạn / Sửa Bộ Câu Hỏi ({roomVocabCount})
                </button>
                {isTeacher && (
                  <>
                    {!isFriendVipRoom && (
                      <button
                        type="button"
                        data-testid="lobby-open-host-invite-btn"
                        onClick={() => setShowHostInviteModal(true)}
                        className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                        title="Thêm học viên đã đăng nhập vào phòng hoặc gửi lời mời vào thẳng không cần mật khẩu"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Thêm / Mời HV
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="teacher-open-space-practice-btn"
                      onClick={() => {
                        setEntryZone('practice');
                        setGameSubState('JOIN');
                        if (gameRuntimeRef?.current) gameRuntimeRef.current.subState = 'JOIN';
                      }}
                      className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                      title="Vào khu tự luyện"
                    >
                      <Rocket className="w-3.5 h-3.5" /> Tự Luyện
                    </button>
                    {!hasStudentsInLobby ? (
                      <button
                        onClick={() => jumpToGameSandboxRound(1)}
                        className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors hidden sm:inline-flex items-center gap-1"
                        title="Chỉ khả dụng khi phòng chưa có học sinh"
                      >
                        Chơi Thử
                      </button>
                    ) : room.status === 'PLAYING' ? (
                      <button
                        onClick={() => setGameSubState('HOST_SPECTATE')}
                        className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors inline-flex items-center gap-1"
                      >
                        <Trophy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> Bảng Xếp Hạng
                      </button>
                    ) : null}
                  </>
                )}
              </>
            )}
          </div>
        </header>

        {/* Main Lobby Content Area */}
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-3 p-3 sm:p-5 overflow-y-auto overflow-x-hidden bg-[#F8FAFC] dark:bg-[#09090B]">
          <div className="max-w-6xl w-full mx-auto space-y-3">
            {/* HOST INLINE ROOM NAME / PIN / PASSWORD EDITOR */}
            {isRoomHost && (
              <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-3.5 space-y-3">
                {manageableRooms.length > 1 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">Chuyển phòng:</span>
                    {manageableRooms.map(r => (
                      <div key={r.pin} className="inline-flex items-center rounded-md overflow-hidden border border-[#E2E8F0] dark:border-[#27272A]">
                        <button
                          type="button"
                          onClick={() => handleTeacherOpenLobby(r.pin)}
                          className={`px-2.5 py-1 text-xs font-semibold transition-colors ${
                            r.pin === activePin
                              ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                              : 'bg-white dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] hover:bg-slate-50 dark:hover:bg-[#27272A]'
                          }`}
                        >
                          #{r.pin} • {r.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRoom(r.pin)}
                          className="px-1.5 py-1 bg-white dark:bg-[#09090B] hover:bg-rose-600 text-[#475569] dark:text-[#A1A1AA] hover:text-white text-xs transition-colors border-l border-[#E2E8F0] dark:border-[#27272A]"
                          title={`Xóa phòng #${r.pin}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSaveHostRoomSettings} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-4 min-w-0">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] mb-1">
                      Tên phòng
                    </label>
                    <input
                      type="text"
                      value={hostRoomDraft.name}
                      onChange={e => setHostRoomDraft(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="Nhập tên phòng..."
                      className="w-full px-3 py-2 bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] placeholder:text-[#94A3B8] dark:placeholder:text-[#71717A] focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2 min-w-0">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] mb-1">
                      Mã PIN
                    </label>
                    <input
                      type="text"
                      value={hostRoomDraft.pin}
                      onChange={e => setHostRoomDraft(prev => ({ ...prev, pin: e.target.value }))}
                      placeholder="686868"
                      className="w-full px-3 py-2 bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-mono font-bold text-[#0F172A] dark:text-[#FAFAFA] focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2 min-w-0">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] mb-1">
                      Mật khẩu
                    </label>
                    <input
                      type="text"
                      value={hostRoomDraft.pass}
                      onChange={e => setHostRoomDraft(prev => ({ ...prev, pass: e.target.value }))}
                      placeholder="Mật khẩu..."
                      className="w-full px-3 py-2 bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-mono font-bold text-[#0F172A] dark:text-[#FAFAFA] focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-1 min-w-0">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] mb-1">
                      Từ/vòng
                    </label>
                    <select
                      value={hostRoomDraft.roundSize || 4}
                      onChange={e => setHostRoomDraft(prev => ({ ...prev, roundSize: Number(e.target.value) }))}
                      className="w-full px-2 py-2 bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8] focus:outline-none"
                    >
                      {[2, 4, 6, 8, 10, 12, 16, 20, 30, 50, 100, 200].map(num => (
                        <option key={num} value={num}>{num === 200 ? 'Tất cả' : num}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-1 min-w-0">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] mb-1">
                      Tốc độ
                    </label>
                    <select
                      value={hostRoomDraft.speedMode || 'normal'}
                      onChange={e => setHostRoomDraft(prev => ({ ...prev, speedMode: e.target.value }))}
                      className="w-full px-1.5 py-2 bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] focus:ring-2 focus:ring-[#0369A1] dark:focus:ring-[#38BDF8] focus:outline-none"
                    >
                      <option value="relaxed">Chậm</option>
                      <option value="normal">Chuẩn</option>
                      <option value="turbo">Nhanh</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full py-2 px-3 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" /> Lưu Phòng
                    </button>
                  </div>
                  <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[#E2E8F0] dark:border-[#27272A]">
                    {(() => {
                      const roomVocabList = parseRawVocabText(room.rawVocab || DEFAULT_VOCAB_TEXT);
                      const draftSelected = Array.isArray(hostRoomDraft.selectedWords)
                        ? hostRoomDraft.selectedWords
                        : (room.selectedWords || []);
                      const toggleDraftWord = (word) => {
                        setHostRoomDraft(prev => {
                          const cur = Array.isArray(prev.selectedWords) ? prev.selectedWords : (room.selectedWords || []);
                          const next = cur.includes(word) ? cur.filter(w => w !== word) : [...cur, word];
                          return { ...prev, selectedWords: next };
                        });
                      };
                      return (
                        <div className="w-full mb-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setShowLobbyWordPicker(v => !v)}
                              className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1.5 hover:underline"
                            >
                              <CheckSquare className="w-3.5 h-3.5" />
                              <span>
                                {showLobbyWordPicker ? 'Ẩn chọn từ phòng đấu' : 'Chọn từ cho phòng'} (
                                {draftSelected.length > 0 ? `Đã chọn ${draftSelected.length}/${roomVocabList.length} từ` : `Ngẫu nhiên ${hostRoomDraft.roundSize || 4} từ/vòng`})
                              </span>
                            </button>
                            {showLobbyWordPicker && (
                              <div className="flex items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  onClick={() => setHostRoomDraft(prev => ({ ...prev, selectedWords: roomVocabList.map(i => i.word) }))}
                                  className="font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
                                >
                                  Chọn hết ({roomVocabList.length})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setHostRoomDraft(prev => ({ ...prev, selectedWords: [] }))}
                                  className="font-medium text-[#475569] dark:text-[#A1A1AA] hover:underline"
                                >
                                  Dùng theo số lượng
                                </button>
                              </div>
                            )}
                          </div>
                          {showLobbyWordPicker && (
                            <div className="mt-2 flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
                              {roomVocabList.map(item => {
                                const checked = draftSelected.includes(item.word);
                                return (
                                  <button
                                    key={item.word}
                                    type="button"
                                    onClick={() => toggleDraftWord(item.word)}
                                    className={`px-2 py-1 rounded-md text-[11px] font-semibold border inline-flex items-center gap-1 transition-colors ${
                                      checked
                                        ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                                        : 'bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1]'
                                    }`}
                                    title={item.prompt}
                                  >
                                    {checked ? <CheckSquare className="w-3 h-3 shrink-0" /> : <Square className="w-3 h-3 shrink-0 opacity-60" />}
                                    <span>{item.word}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">
                        <span>Tối đa:</span>
                        <select
                          value={Math.max(2, Math.min(30, Number(hostRoomDraft.maxPlayers || 30)))}
                          onChange={e => {
                            const nextMax = Number(e.target.value) || 30;
                            setHostRoomDraft(prev => {
                              const prevTeam = Number(prev.teamCount || 0);
                              return {
                                ...prev,
                                maxPlayers: nextMax,
                                teamCount: prevTeam > nextMax ? (nextMax >= 2 ? 2 : 0) : prevTeam
                              };
                            });
                          }}
                          className="px-2 py-1 bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                        >
                          {[2, 4, 6, 8, 10, 12, 16, 20, 30].map(n => (
                            <option key={n} value={n}>{n} người</option>
                          ))}
                        </select>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">
                        <span>Chia Team:</span>
                        <select
                          value={Number(hostRoomDraft.teamCount || 0)}
                          onChange={e => setHostRoomDraft(prev => ({ ...prev, teamCount: Number(e.target.value) || 0 }))}
                          className="px-2 py-1 bg-white dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
                        >
                          <option value={0}>Đấu Đơn (Solo)</option>
                          <option value={2} disabled={Number(hostRoomDraft.maxPlayers || 30) < 2}>2 Team (A vs B)</option>
                          <option value={3} disabled={Number(hostRoomDraft.maxPlayers || 30) < 3}>3 Team (A·B·C)</option>
                          <option value={4} disabled={Number(hostRoomDraft.maxPlayers || 30) < 4}>4 Team (A·B·C·D)</option>
                        </select>
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0F172A] dark:text-[#FAFAFA] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(hostRoomDraft.shufflePerPlayer)}
                          onChange={e => setHostRoomDraft(prev => ({ ...prev, shufflePerPlayer: e.target.checked }))}
                          className="w-4 h-4 rounded accent-[#0369A1]"
                        />
                        <span>Đảo thứ tự từ riêng từng HS</span>
                      </label>
                    </div>
                    <span className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">
                      {hostRoomDraft.shufflePerPlayer ? 'Đảo thứ tự câu riêng' : 'Đua tốc độ cùng bộ câu'}
                    </span>
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* 2-Column Stage: Integrated Dropship Crewmates Grid + Persistent Lobby Chat */}
          <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 my-auto py-1">
            {/* Left: Crewmates Deck (with Integrated Header, Large PIN Board & Empty Slots) */}
            <div className="lg:col-span-7 xl:col-span-8 min-w-0 relative rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4 sm:p-5 min-h-[300px] flex flex-col justify-between gap-4">
              {/* Integrated Dropship Lobby Header & Flat Specs */}
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-md bg-[#F0F9FF] dark:bg-sky-950/40 border border-[#BAE6FD] dark:border-sky-800/60 flex items-center justify-center text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5">
                    <Rocket className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-bold text-sm sm:text-base text-[#0F172A] dark:text-[#FAFAFA] leading-tight">
                      Sảnh Chờ Phi Thuyền
                    </h2>
                    <p className="text-xs text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                      {isTeacher
                        ? 'Chia sẻ Mã PIN, thêm hoặc mời học viên vào phòng rồi bấm Bắt Đầu.'
                        : isFriendVipHost
                        ? 'Chia sẻ Mã PIN & Mật khẩu cho bạn bè rồi bấm Bắt Đầu.'
                        : isRoomAlreadyPlayingWithoutLaunch
                        ? 'Ván trước đang chạy — chờ Chủ phòng mở lại sảnh.'
                        : 'Bấm Sẵn Sàng và chờ Chủ phòng khởi hành.'}
                    </p>
                  </div>
                </div>
                <div className="text-left sm:text-right shrink-0 space-y-0.5">
                  <p className="text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] tabular-nums">
                    {roomVocabCount} từ • {room.roundSize || 4}/vòng • {room.speedMode === 'relaxed' ? 'Chậm' : room.speedMode === 'turbo' ? 'Nhanh' : 'Chuẩn'} • {studentLobbyPlayers.length}/{roomMaxPlayers} người
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                    {readyCount}/{lobbyPlayersList.length} Sẵn sàng • {room.shufflePerPlayer ? 'Đảo từ riêng HS' : 'Thi tốc độ'}
                    {isTeamRoom ? ` • ${room.teamCount} Team` : ''}
                  </p>
                </div>
              </div>

              {isTeamRoom && (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeTeamIds.map(tid => {
                      const tMeta = GAME_TEAM_META[tid];
                      const teamMembers = studentLobbyPlayers.filter(
                        p => (activeTeamIds.includes(p.teamId) ? p.teamId : '') === tid || (isFriendVipRoom && p.username === room.hostUsername && p.teamId === tid)
                      );
                      const isMyTeam = myLobbyEntry?.teamId === tid;
                      const canSwitchToTeam = Boolean(
                        myLobbyEntry && (isFriendVipRoom || myLobbyEntry.role !== 'teacher')
                      );
                      return (
                        <button
                          key={tid}
                          type="button"
                          disabled={!canSwitchToTeam}
                          onClick={() => canSwitchToTeam && handleSetPlayerTeam?.(activePin, currentUser.username, tid)}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition flex items-center gap-1.5 ${
                            isMyTeam
                              ? `${tMeta.badgeCls} ring-2 ring-[#0369A1]/50 dark:ring-[#38BDF8]/50`
                              : tMeta.pillCls
                          } ${canSwitchToTeam ? 'cursor-pointer hover:opacity-90' : 'cursor-default'}`}
                          title={canSwitchToTeam ? `Bấm để đổi sang ${tMeta.name}` : tMeta.name}
                        >
                          <span>{tMeta.dot}</span>
                          <span>{tMeta.short}: {teamMembers.length}</span>
                        </button>
                      );
                    })}
                  </div>
                  {isRoomHost && (
                    <button
                      type="button"
                      onClick={() => handleShuffleRoomTeams?.(activePin)}
                      className="px-2.5 py-1 rounded-md bg-white dark:bg-[#09090B] hover:bg-slate-50 dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1 transition-colors"
                    >
                      <Shuffle className="w-3 h-3 text-[#0369A1] dark:text-[#38BDF8]" /> Chia Team Cân Bằng
                    </button>
                  )}
                </div>
              )}

              {/* Central Large PIN & Password Invitation Board when room has 0-4 players */}
              {lobbyPlayersList.length <= 4 && (
                <div className="rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#3F3F46] bg-[#F8FAFC] dark:bg-[#09090B] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                        Mã PIN Vào Phòng
                      </p>
                      <p className="text-2xl sm:text-3xl font-mono font-bold tracking-[0.18em] text-[#0F172A] dark:text-[#FAFAFA] leading-tight">
                        {room.pin}
                      </p>
                    </div>
                    {isRoomHost && (
                      <div className="pl-4 border-l border-[#E2E8F0] dark:border-[#27272A]">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                          Mật Khẩu Phòng
                        </p>
                        <p className="text-lg sm:text-2xl font-mono font-bold text-[#0369A1] dark:text-[#38BDF8] leading-tight">
                          {room.pass || 'Không cần'}
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {isTeacher && !isFriendVipRoom && (
                      <button
                        type="button"
                        onClick={() => setShowHostInviteModal(true)}
                        className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Thêm / Mời HV
                      </button>
                    )}
                    {isRoomHost && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(`Mã phòng Game Từ Vựng: ${room.pin} | Mật khẩu: ${room.pass}`);
                          setCopiedRoomPin(true);
                          setTimeout(() => setCopiedRoomPin(false), 1800);
                          showToast(`Đã sao chép PIN ${room.pin} & Pass "${room.pass}"!`);
                        }}
                        className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors inline-flex items-center gap-1.5"
                      >
                        {copiedRoomPin ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>Chép PIN &amp; Pass</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyInviteLink(room.pin)}
                      className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors inline-flex items-center gap-1.5"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Chép Link Mời
                    </button>
                  </div>
                </div>
              )}

              {/* Crewmates Stage: Kahoot-Style Player Wall for Solo vs 2 / 3 / 4 Team Columns */}
              {(() => {
                const renderLobbyPlayerUnit = (player, idx, compactKahoot = false) => {
                  const isHost = player.role === 'teacher' || (isFriendVipRoom && player.username === room.hostUsername);
                  const isSelf = player.username === currentUser?.username;
                  const showBubble = Boolean(player.chat && player.chatAt && Math.abs(lobbyNowTick - player.chatAt) < 5500);
                  const participatesInTeam = isTeamRoom && (isFriendVipRoom || player.role !== 'teacher');
                  const playerTeamId = participatesInTeam
                    ? activeTeamIds.includes(player.teamId)
                      ? player.teamId
                      : activeTeamIds[idx % activeTeamIds.length]
                    : '';
                  const playerTeamMeta = playerTeamId ? GAME_TEAM_META[playerTeamId] : null;
                  const nextTeamId = playerTeamId
                    ? activeTeamIds[(activeTeamIds.indexOf(playerTeamId) + 1) % activeTeamIds.length]
                    : '';
                  const canCycleTeam = Boolean(participatesInTeam && (isRoomHost || isSelf));
                  const pTitle = resolveVisibleTitleBadge(usersDb[player.username] || player, attempts, roomsDb, customTitles, paymentConfig, { gamePracticeLeaderboard, dailyRankTitles, usersDb });

                  if (compactKahoot) {
                    return (
                      <div
                        key={player.username}
                        className={`relative group flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-colors max-w-full ${
                          isSelf
                            ? 'bg-[#F0F9FF] dark:bg-sky-950/35 border-[#0369A1] dark:border-[#38BDF8]'
                            : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#0369A1]/60 dark:hover:border-[#38BDF8]/60'
                        }`}
                      >
                        {showBubble && (
                          <div className="absolute -top-9 left-1/2 -translate-x-1/2 z-20 bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold px-2.5 py-1 rounded-md shadow-sm max-w-[170px] truncate border border-[#E2E8F0] dark:border-[#27272A]">
                            {player.chat}
                          </div>
                        )}

                        {isRoomHost && !isHost && (
                          <button
                            type="button"
                            onClick={() => handleKickLobbyPlayer(activePin, player.username, player.name)}
                            className="absolute -top-2 -right-2 z-20 w-6 h-6 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition"
                            title={`Mời ${player.name} rời sảnh`}
                          >
                            <UserMinus className="w-3 h-3" />
                          </button>
                        )}

                        <AnimalPilotAvatar
                          animalId={player.animalId || 'cat'}
                          accessoryId={player.accessoryId || 'none'}
                          colorId={player.colorId || 'cyan'}
                          avatarUrl={resolveSafePlayerAvatar(player.username, player.avatarUrl)}
                          size={46}
                          flip={idx % 2 === 1}
                          animate={true}
                          onShip={false}
                        />

                        <div className="min-w-0 text-left space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setInspectedLobbyUsername(player.username)}
                              className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] hover:text-[#0369A1] dark:hover:text-[#38BDF8] flex items-center gap-1.5 cursor-pointer"
                              title={`Xem nhanh hồ sơ ${player.name}`}
                            >
                              <span className={`w-2 h-2 rounded-full shrink-0 ${player.ready || isHost ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                              <span className="truncate max-w-[140px]">
                                <VipMemberName user={usersDb[player.username] || player} fallbackName={player.name} badgeSize="xs" />
                              </span>
                            </button>
                            {isHost ? (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 text-xs font-semibold inline-flex items-center gap-1">
                                <Crown className="w-3 h-3" /> {isFriendVipRoom ? 'Chủ Phòng VIP' : 'Chủ Phòng'}
                              </span>
                            ) : (
                              <span className={`text-xs font-semibold ${player.approved || player.ready || isFriendVipRoom ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                                {isFriendVipRoom
                                  ? (player.ready ? '✓ Sẵn sàng' : '✓ Đã vào')
                                  : (player.approved ? '✓ GV Đã Duyệt' : player.ready ? 'Chờ GV duyệt' : 'Chờ duyệt')}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            {pTitle && (
                              <span className={`text-xs font-bold px-2 py-0.5 rounded-md border ${pTitle.gameBadgeClass}`}>
                                {pTitle.icon} {pTitle.label}
                              </span>
                            )}
                            {!isHost && isTeacher && !isFriendVipRoom && (
                              <button
                                type="button"
                                onClick={() => handleTeacherApproveLobbyPlayer?.(activePin, player.username, false)}
                                className={`px-2 py-0.5 rounded-md text-xs font-semibold border transition-colors ${
                                  player.approved
                                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                                    : 'bg-white dark:bg-[#18181B] hover:bg-[#0369A1] text-[#0F172A] dark:text-[#FAFAFA] hover:text-white border-[#E2E8F0] dark:border-[#27272A]'
                                }`}
                              >
                                {player.approved ? '✓ Đã duyệt' : '+ Duyệt vào thi'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={player.username} className="flex flex-col items-center relative group">
                      {showBubble && (
                        <div className="absolute -top-10 z-20 bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold px-2.5 py-1 rounded-md shadow-sm max-w-[150px] truncate border border-[#E2E8F0] dark:border-[#27272A]">
                          {player.chat}
                        </div>
                      )}

                      {isRoomHost && !isHost && (
                        <button
                          type="button"
                          onClick={() => handleKickLobbyPlayer(activePin, player.username, player.name)}
                          className="absolute -top-2 -right-2 z-20 w-6 h-6 rounded-full bg-rose-600/90 hover:bg-rose-500 text-white flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition"
                          title={`Mời ${player.name} rời sảnh`}
                        >
                          <UserMinus className="w-3 h-3" />
                        </button>
                      )}

                      {isHost ? (
                        <div className="mb-0.5 text-amber-600 dark:text-amber-400 flex items-center gap-1 text-xs font-bold uppercase tracking-wider">
                          <Crown className="w-3.5 h-3.5" /> {isFriendVipRoom ? 'Chủ Phòng VIP' : 'Chủ Phòng'}
                        </div>
                      ) : (
                        <div className="mb-0.5 flex flex-col items-center gap-0.5">
                          <div className={`text-xs font-semibold uppercase tracking-wider ${player.approved || player.ready || isFriendVipRoom ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                            {isFriendVipRoom
                              ? (player.ready ? '✓ Sẵn sàng' : '✓ Đã vào')
                              : (player.approved ? '✓ GV Đã Duyệt' : player.ready ? 'Sẵn sàng (Chờ duyệt)' : 'Chờ GV duyệt')}
                          </div>
                          {isTeacher && !isFriendVipRoom && (
                            <button
                              type="button"
                              onClick={() => handleTeacherApproveLobbyPlayer?.(activePin, player.username, false)}
                              className={`px-2 py-0.5 rounded-md text-xs font-semibold border transition-colors ${
                                player.approved
                                  ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                                  : 'bg-white dark:bg-[#18181B] hover:bg-[#0369A1] text-[#0F172A] dark:text-[#FAFAFA] hover:text-white border-[#E2E8F0] dark:border-[#27272A]'
                              }`}
                            >
                              {player.approved ? '✓ Đã duyệt' : '+ Duyệt vào thi'}
                            </button>
                          )}
                        </div>
                      )}

                      <AnimalPilotAvatar
                        animalId={player.animalId || 'cat'}
                        accessoryId={player.accessoryId || 'none'}
                        colorId={player.colorId || 'cyan'}
                        avatarUrl={resolveSafePlayerAvatar(player.username, player.avatarUrl)}
                        size={54}
                        flip={idx % 2 === 1}
                        animate={true}
                        onShip={false}
                      />

                      <div className="w-11 h-2 bg-slate-900/20 dark:bg-black/50 rounded-full blur-[2px] -mt-1 mb-2" />

                      <button
                        type="button"
                        onClick={() => setInspectedLobbyUsername(player.username)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                          isSelf
                            ? 'bg-[#F0F9FF] dark:bg-sky-950/40 border-[#0369A1] dark:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8]'
                            : 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] hover:border-[#0369A1]'
                        }`}
                        title={`Xem nhanh hồ sơ ${player.name}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${player.ready || isHost ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                        <span className="truncate max-w-[130px]">
                          <VipMemberName user={usersDb[player.username] || player} fallbackName={player.name} badgeSize="xs" />
                        </span>
                      </button>
                      {pTitle && (
                        <span className={`mt-0.5 text-xs font-bold px-2 py-0.5 rounded-md border ${pTitle.gameBadgeClass}`}>
                          {pTitle.icon} {pTitle.label}
                        </span>
                      )}
                      {playerTeamMeta && (
                        <button
                          type="button"
                          disabled={!canCycleTeam}
                          onClick={() => canCycleTeam && handleSetPlayerTeam?.(activePin, player.username, nextTeamId)}
                          className={`mt-1 text-xs font-semibold px-2 py-0.5 rounded-md border transition ${playerTeamMeta.badgeCls} ${
                            canCycleTeam ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
                          }`}
                          title={canCycleTeam ? `Bấm để chuyển sang ${GAME_TEAM_META[nextTeamId]?.name}` : playerTeamMeta.name}
                        >
                          {playerTeamMeta.dot} {playerTeamMeta.short}{canCycleTeam ? ' ↻' : ''}
                        </button>
                      )}
                    </div>
                  );
                };

                if (!isTeamRoom) {
                  return (
                    <div className="space-y-4 my-auto pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs">
                        <span className="font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                          <span>Sảnh Đấu Đơn · {lobbyPlayersList.length} người</span>
                        </span>
                        <span className="font-medium text-[#475569] dark:text-[#A1A1AA]">
                          {studentLobbyPlayers.length === 0
                            ? `Đang chờ học viên nhập PIN #${room.pin}...`
                            : `${readyCount}/${lobbyPlayersList.length} người sẵn sàng`}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-3 min-h-[130px] py-2">
                        {lobbyPlayersList.map((player, idx) => renderLobbyPlayerUnit(player, idx, true))}
                      </div>
                    </div>
                  );
                }

                const refereeTeachers = !isFriendVipRoom
                  ? lobbyPlayersList.filter(p => p.role === 'teacher')
                  : [];
                const teamCombatants = !isFriendVipRoom
                  ? lobbyPlayersList.filter(p => p.role !== 'teacher')
                  : lobbyPlayersList;
                const teamGridColsCls =
                  activeTeamIds.length === 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : activeTeamIds.length === 3
                    ? 'grid-cols-1 md:grid-cols-3'
                    : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';
                const canSwitchMyTeam = Boolean(
                  myLobbyEntry && (isFriendVipRoom || myLobbyEntry.role !== 'teacher')
                );

                return (
                  <div className="space-y-3 my-auto pt-1">
                    {refereeTeachers.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs">
                        <span className="font-semibold text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1.5">
                          <Crown className="w-3.5 h-3.5 text-amber-500" />
                          <span>Chủ Phòng / Trọng Tài:</span>
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          {refereeTeachers.map((tPlayer, tIdx) => renderLobbyPlayerUnit(tPlayer, tIdx, true))}
                        </div>
                      </div>
                    )}

                    <div className={`grid ${teamGridColsCls} gap-3 items-stretch`}>
                      {activeTeamIds.map(tid => {
                        const tMeta = GAME_TEAM_META[tid];
                        const membersOfTeam = teamCombatants.filter((p, idx) => {
                          const assigned = activeTeamIds.includes(p.teamId)
                            ? p.teamId
                            : activeTeamIds[idx % activeTeamIds.length];
                          return assigned === tid;
                        });
                        const isMyTeam = canSwitchMyTeam && myLobbyEntry?.teamId === tid;

                        return (
                          <div
                            key={tid}
                            className={`rounded-lg border p-3.5 flex flex-col justify-between gap-3 min-h-[210px] ${tMeta.cardCls}`}
                          >
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0] dark:border-[#27272A]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span>{tMeta.dot}</span>
                                <span className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                                  {tMeta.name}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-bold tabular-nums">
                                  {membersOfTeam.length}
                                </span>
                              </div>
                              {canSwitchMyTeam && (
                                <button
                                  type="button"
                                  disabled={isMyTeam}
                                  onClick={() => !isMyTeam && handleSetPlayerTeam?.(activePin, currentUser.username, tid)}
                                  className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors shrink-0 ${
                                    isMyTeam
                                      ? `${tMeta.badgeCls} cursor-default`
                                      : 'bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
                                  }`}
                                >
                                  {isMyTeam ? '✓ Đội bạn' : `+ Vào ${tMeta.short}`}
                                </button>
                              )}
                            </div>

                            {membersOfTeam.length === 0 ? (
                              <div className="my-auto py-5 rounded-md border border-dashed border-[#CBD5E1] dark:border-[#3F3F46] bg-white/60 dark:bg-[#09090B]/50 flex flex-col items-center justify-center gap-1 text-center px-3">
                                <Users className="w-4 h-4 text-[#475569] dark:text-[#A1A1AA]" />
                                <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">
                                  Chờ thành viên {tMeta.short}
                                </span>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-start justify-center gap-3 my-auto py-1">
                                {membersOfTeam.map((player, mIdx) => renderLobbyPlayerUnit(player, mIdx, false))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Right: Persistent Live Lobby Chat Box */}
            {renderLobbyChatPanel('h-[270px] lg:h-[360px]', 'Chat Phòng Chờ')}
          </div>

          {/* Space Shooter Score Leaderboard inside Waiting Lobby */}
          <div className="max-w-6xl w-full mx-auto">
            {renderSpaceShooterLeaderboardCard('space-dropship-leaderboard', true)}
          </div>

          {/* Bottom Controls Bar (Animal Pilot Customize + Ready / Host Launch) */}
          <div className="max-w-6xl w-full mx-auto space-y-2">
            {showPilotDrawer && (
              <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4">
                {renderPilotCustomizer(true)}
              </div>
            )}
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-3 flex flex-col md:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3 bg-[#F8FAFC] dark:bg-[#09090B] px-3 py-1.5 rounded-md border border-[#E2E8F0] dark:border-[#27272A] flex-wrap justify-center">
                <AnimalPilotAvatar
                  animalId={activeAnimalId}
                  accessoryId={activeAccessoryId}
                  colorId={activeCrewColorId}
                  avatarUrl={myAvatarUrl}
                  size={36}
                  animate={false}
                  onShip={true}
                />
                <div className="text-left">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5">
                    <span>{activeAnimalObj.label}</span>
                    <span className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA]">
                      {activeAccessoryObj.icon} {activeAccessoryObj.label}
                    </span>
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">Phi công hiện tại</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPilotDrawer(v => !v)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                    showPilotDrawer
                      ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                      : 'bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
                  }`}
                >
                  {showPilotDrawer ? 'Thu Gọn' : 'Đổi Thú & Phụ Kiện'}
                </button>
              </div>

              <div className="flex items-center gap-2 flex-wrap justify-center shrink-0">
                {!isRoomHost &&
                  isRoomAlreadyPlayingWithoutLaunch &&
                  Boolean(myLiveMatchEntry || myLobbyEntry) &&
                  !myLiveMatchEntry?.eliminated &&
                  !myLiveMatchEntry?.finished && (
                    <button
                      type="button"
                      data-testid="lobby-enter-active-match-btn"
                      onClick={() => initGameCampaign(activePin, currentUser, myLiveMatchEntry || null)}
                      className="px-4 py-2 rounded-md font-bold text-xs sm:text-sm bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center gap-2 shadow-sm"
                    >
                      <Rocket className="w-4 h-4" />
                      <span>Vào Trận Ngay</span>
                    </button>
                  )}
                {!isRoomHost ? (
                  <button
                    type="button"
                    onClick={handleToggleLobbyReady}
                    className={`px-4 py-2 rounded-md font-semibold text-xs sm:text-sm transition-colors flex items-center gap-2 ${
                      myLobbyEntry?.ready
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-400'
                        : 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
                    }`}
                  >
                    <CheckCircle className="w-4 h-4" />
                    {isFriendVipRoom
                      ? (myLobbyEntry?.ready ? 'Đã Sẵn Sàng - Chờ Chủ Phòng' : 'Bấm Sẵn Sàng Đua Cùng Bạn')
                      : (myLobbyEntry?.approved
                        ? 'GV Đã Duyệt - Chờ Khởi Hành!'
                        : myLobbyEntry?.ready
                        ? 'Đã Sẵn Sàng (Chờ GV Duyệt)'
                        : 'Xin Duyệt & Sẵn Sàng')}
                  </button>
                ) : (
                  <>
                    {!isFriendVipRoom && hasStudentsInLobby && (
                      <button
                        type="button"
                        onClick={() => handleTeacherApproveLobbyPlayer?.(activePin, '', true)}
                        className="px-3.5 py-2 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Duyệt Tất Cả HS
                      </button>
                    )}
                    {room.status === 'PLAYING' && (
                      <button
                        type="button"
                        onClick={() => handleTeacherResetLobby(activePin)}
                        className="px-3.5 py-2 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" /> Mở Lại Sảnh (Cho Bạn Vào)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTeacherStartLobbyGame(activePin)}
                      disabled={!canHostLaunch}
                      title={canHostLaunch ? 'Khởi động trận đấu ngay' : 'Cần ít nhất 1 thành viên vào sảnh mới có thể bắt đầu'}
                      className={`px-5 py-2 rounded-md font-bold text-xs sm:text-sm transition-colors flex items-center gap-2 ${
                        canHostLaunch
                          ? 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
                          : 'bg-[#E2E8F0] dark:bg-[#27272A] text-[#94A3B8] dark:text-[#71717A] cursor-not-allowed'
                      }`}
                    >
                      <Rocket className="w-4 h-4" />
                      {isFriendVipRoom
                        ? `BẮT ĐẦU (${lobbyPlayersList.length} người)`
                        : hasStudentsInLobby
                        ? `BẮT ĐẦU (${studentLobbyPlayers.length} HS)`
                        : 'CHỜ HỌC SINH VÀO SẢNH (0 HS)'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Non-disruptive Quick Profile Card in Lobby */}
        {inspectedLobbyUsername && (() => {
          const member = usersDb[inspectedLobbyUsername] || room.lobbyPlayers?.[inspectedLobbyUsername];
          if (!member) return null;
          const isMemberTeacher = member.role === 'teacher';
          const memberAttempts = attempts.filter(a => a.studentId === inspectedLobbyUsername);
          const memberBands = memberAttempts.map(a => a.overallBand).filter(b => typeof b === 'number');
          const memberBest = memberBands.length > 0 ? Math.max(...memberBands) : null;
          const memberGameRec = room.players?.[member.name] || room.players?.[inspectedLobbyUsername];
          const memberVip = resolveUserVipNameVisual(member);
          return (
            <div
              className="fixed inset-0 bg-black/50 dark:bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4"
              onClick={() => setInspectedLobbyUsername(null)}
            >
              <div
                className={`rounded-lg max-w-sm w-full p-5 text-[#0F172A] dark:text-[#FAFAFA] space-y-4 ${
                  memberVip.showNeonCover
                    ? `bg-white dark:bg-[#18181B] border ${memberVip.neonCoverMeta.cardAccentClass}`
                    : 'bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A]'
                }`}
                onClick={e => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatarBadge user={member} sizeClass="w-12 h-12" textClass="text-lg" rounded="rounded-lg" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="font-bold text-sm text-[#0F172A] dark:text-[#FAFAFA] truncate">
                          <VipMemberName user={member} fallbackName={member.name || inspectedLobbyUsername} badgeSize="xs" />
                        </h3>
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                          isMemberTeacher
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                            : 'bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-sky-800/60'
                        }`}>
                          {isMemberTeacher ? 'Giáo viên' : 'Học viên'}
                        </span>
                        {(() => {
                          const mTitle = resolveVisibleTitleBadge(member, attempts, roomsDb, customTitles, paymentConfig, { gamePracticeLeaderboard, dailyRankTitles, usersDb });
                          if (!mTitle || mTitle.isRoleBuiltIn) return null;
                          return (
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-md border ${mTitle.gameBadgeClass}`}>
                              {mTitle.icon} {mTitle.label}
                            </span>
                          );
                        })()}
                      </div>
                      <p className="text-xs font-mono text-[#475569] dark:text-[#A1A1AA] mt-0.5">@{inspectedLobbyUsername}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedLobbyUsername(null)}
                    className="p-1.5 rounded-md text-[#475569] hover:text-[#0F172A] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA] hover:bg-slate-100 dark:hover:bg-[#27272A] transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {member.studyGoal && (
                  <p className="text-xs text-[#0F172A] dark:text-[#FAFAFA] bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md px-3 py-2 flex items-start gap-2">
                    <Target className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                    <span>{member.studyGoal}</span>
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md p-2.5">
                    <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center justify-center gap-1">
                      <Target className="w-3 h-3 text-amber-600 dark:text-amber-400" /> {isMemberTeacher ? 'Vai trò' : 'Target'}
                    </p>
                    <p className="font-bold text-amber-700 dark:text-amber-400 mt-0.5">
                      {isMemberTeacher ? 'GV IELTS' : `Band ${member.targetBand || '7.5'}`}
                    </p>
                  </div>
                  <div className="bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md p-2.5">
                    <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center justify-center gap-1">
                      <Award className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> {isMemberTeacher ? 'Đề thi' : 'Best Band'}
                    </p>
                    <p className="font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {isMemberTeacher ? 'Quản trị' : memberBest !== null ? memberBest : '-'}
                    </p>
                  </div>
                  <div className="bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md p-2.5">
                    <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] font-semibold uppercase flex items-center justify-center gap-1">
                      <Trophy className="w-3 h-3 text-[#0369A1] dark:text-[#38BDF8]" /> Game
                    </p>
                    <p className="font-bold text-[#0369A1] dark:text-[#38BDF8] mt-0.5 font-mono">
                      {memberGameRec ? `${memberGameRec.score}đ` : '0đ'}
                    </p>
                  </div>
                </div>

                {openMemberProfile && usersDb[inspectedLobbyUsername] && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetUname = inspectedLobbyUsername;
                      setInspectedLobbyUsername(null);
                      openMemberProfile(targetUname, 'GAME_ARENA');
                    }}
                    className="w-full py-2 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Mở Trang Hồ Sơ Đầy Đủ</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {/* Synchronized 3-2-1 Rocket Launch Countdown Overlay */}
        {gameSubState === 'COUNTDOWN' && (
          <div className="absolute inset-0 bg-[#F8FAFC]/90 dark:bg-slate-950/90 backdrop-blur-md z-50 flex flex-col items-center justify-center text-center p-6">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#007A7A] dark:text-cyan-400 mb-3">
              Tất cả phi hành gia chuẩn bị
            </p>
            <div className="text-7xl sm:text-8xl font-black text-[#0F172B] dark:text-white font-mono transition-transform duration-300 animate-pulse">
              {lobbyCountdown ?? 1}
            </div>
            <p className="text-sm text-[#475569] dark:text-slate-300 mt-4 font-semibold">
              {isTeacher ? 'Đang mở Bảng Xếp Hạng Trực Tiếp...' : 'Đang khởi động Đấu Trường Từ Vựng 4 Vòng...'}
            </p>
          </div>
        )}

        {isTeacher && !isFriendVipRoom && (
          <HostRoomInviteModal
            isOpen={showHostInviteModal}
            onClose={() => setShowHostInviteModal(false)}
            room={room}
            usersDb={usersDb}
            classesDb={classesDb}
            onHostAddStudents={handleHostAddStudentsToRoom}
            onHostInviteStudents={handleHostInviteStudentsToRoom}
          />
        )}
      </div>
    );
  }

  // 2B. TEACHER HOST LIVE "ĐUA TOP" SPECTATE LEADERBOARD (No Teacher Gameplay When Students Exist)
  if (gameSubState === 'HOST_SPECTATE' && isTeacher) {
    const mergedMap = {};
    studentLobbyPlayers.forEach(lp => {
      mergedMap[lp.username] = {
        username: lp.username,
        name: lp.name || lp.username,
        role: 'student',
        teamId: lp.teamId || '',
        colorId: lp.colorId || 'cyan',
        avatarUrl: resolveSafePlayerAvatar(lp.username, lp.avatarUrl),
        score: 0,
        streak: 0,
        lives: 3,
        round: 1,
        progressText: 'Đang vào trận...',
        finished: false,
        outcome: null
      };
    });
    Object.values(room.liveMatch || {}).forEach(lm => {
      if (!lm?.username || lm.role === 'teacher') return;
      mergedMap[lm.username] = {
        ...(mergedMap[lm.username] || {}),
        ...lm,
        teamId: lm.teamId || mergedMap[lm.username]?.teamId || '',
        avatarUrl: resolveSafePlayerAvatar(lm.username, lm.avatarUrl || mergedMap[lm.username]?.avatarUrl || '')
      };
    });

    const rankedPlayers = Object.values(mergedMap).sort((a, b) => {
      if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
      if ((b.streak || 0) !== (a.streak || 0)) return (b.streak || 0) - (a.streak || 0);
      if ((b.lives ?? 3) !== (a.lives ?? 3)) return (b.lives ?? 3) - (a.lives ?? 3);
      return (a.name || a.username).localeCompare(b.name || b.username);
    });

    const rankIndexMap = {};
    rankedPlayers.forEach((p, idx) => {
      rankIndexMap[p.username] = idx;
    });
    const stableDomPlayers = [...rankedPlayers].sort((a, b) => a.username.localeCompare(b.username));
    const finishedCount = rankedPlayers.filter(p => p.finished).length;
    const leaderScore = Math.max(150, rankedPlayers[0]?.score || 0);
    const ROW_STRIDE = 88;
    const podiumOrder = rankedPlayers.length >= 2 ? [1, 0, 2] : [0];
    const missedFreqMap = {};
    rankedPlayers.forEach(p => {
      (p.missed || []).forEach(wordStr => {
        const w = String(wordStr || '').trim().toUpperCase();
        if (w) missedFreqMap[w] = (missedFreqMap[w] || 0) + 1;
      });
    });
    const topMissedWords = Object.entries(missedFreqMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    return (
      <div className="min-h-viewport-full w-full bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] flex flex-col select-none relative overflow-x-hidden transition-colors duration-200">
        {/* Host Spectate Header */}
        <header className="shrink-0 bg-white dark:bg-[#18181B] border-b border-[#E2E8F0] dark:border-[#27272A] px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 flex-wrap z-30">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <button
              type="button"
              onClick={exitGame}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" /> Thoát Ra Bảng Tin
            </button>
            <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/60 px-3 py-1.5 rounded-md">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping shrink-0" />
              <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wide">Trực Tiếp</span>
            </div>
            <span className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] px-3 py-1.5 rounded-md max-w-full truncate">
              PIN: <b className="font-mono text-[#0369A1] dark:text-[#38BDF8]">{room.pin}</b> • {room.name}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              data-testid="open-arena-game-hub-btn"
              onClick={() => setArenaGameMode('hub')}
              className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
              <span>Chọn Game (2 Game)</span>
            </button>
            <button
              type="button"
              data-testid="lobby-switch-to-knight-game-btn"
              onClick={() => setArenaGameMode('knight_rpg')}
              className="px-3 py-1.5 rounded-md bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Game Hiệp Sĩ Diệt Rồng</span>
            </button>
            {themeToggleButton}
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border ${
              serverSyncConnected
                ? 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60'
                : 'bg-amber-50 dark:bg-amber-950/35 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/60'
            }`}>
              <Wifi className="w-3.5 h-3.5" /> {serverSyncConnected ? 'Live Sync' : 'Local'}
            </span>
            {!isFriendVipRoom && (
              <button
                type="button"
                data-testid="spectate-open-host-invite-btn"
                onClick={() => setShowHostInviteModal(true)}
                className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" /> Thêm / Mời HV
              </button>
            )}
            <span className="px-3 py-1.5 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] flex items-center gap-1.5 tabular-nums">
              <Users className="w-3.5 h-3.5" /> {finishedCount}/{rankedPlayers.length} Đã xong
            </span>
            {room.status !== 'ENDED' && (
              <button
                type="button"
                onClick={() => handleFinishRoomMatch(activePin)}
                className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <Trophy className="w-3.5 h-3.5" /> Chốt BXH &amp; Kết Thúc
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                handleTeacherResetLobby(activePin);
                setGameSubState('LOBBY');
              }}
              className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Mở Sảnh Ván Mới
            </button>
          </div>
        </header>

        {/* Main Spectate Race Body */}
        <div className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 relative z-10">
          {/* Left 8 Cols: Live Top-3 Podium + Animated Rank Tracks */}
          <div className="lg:col-span-7 xl:col-span-8 min-w-0 flex flex-col gap-4">
            {/* Live Team Standings (When Room Uses Teams) */}
            {isTeamRoom && (() => {
              const spectateTeamStandings = computeRoomTeamStandings(room);
              if (spectateTeamStandings.length === 0) return null;
              return (
                <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <Trophy className="w-4 h-4" /> Bảng Đua Điểm Theo Đội ({room.teamCount} Team)
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                    {spectateTeamStandings.map((team, tIdx) => (
                      <div key={team.teamId} className={`rounded-md border p-3 ${team.meta.cardCls}`}>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-1.5 min-w-0">
                            <span>#{tIdx + 1}</span>
                            <span className="truncate">{team.meta.dot} {team.meta.name}</span>
                          </span>
                          <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                            {team.totalScore}đ
                          </span>
                        </div>
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] truncate">
                          {team.members.length} thành viên{team.members.length > 0 ? `: ${team.members.map(m => m.name).join(', ')}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Top 3 Live Podium */}
            {rankedPlayers.length > 0 && (
              <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4">
                <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <Crown className="w-4 h-4" /> Top 3 Dẫn Đầu Hiện Tại
                  </h2>
                  <span className="text-xs text-[#475569] dark:text-[#A1A1AA]">Tự động cập nhật</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  {podiumOrder.map((rankIdx) => {
                    const p = rankedPlayers[rankIdx];
                    if (!p) return null;
                    const isFirst = rankIdx === 0;
                    const medalStyles =
                      rankIdx === 0
                        ? 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A] border-t-2 border-t-amber-500 sm:py-5'
                        : rankIdx === 1
                        ? 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A] border-t-2 border-t-slate-400 dark:border-t-zinc-400'
                        : 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A] border-t-2 border-t-orange-500';
                    const rankLabel = rankIdx === 0 ? 'HẠNG #1' : rankIdx === 1 ? 'HẠNG #2' : 'HẠNG #3';

                    return (
                      <div key={`pod-${p.username}`} className={`rounded-lg border p-3.5 flex flex-col items-center text-center transition-colors ${medalStyles}`}>
                        <span className={`text-[11px] font-bold tracking-wider px-2.5 py-0.5 rounded-md mb-2 ${
                          isFirst
                            ? 'bg-amber-500 text-white'
                            : rankIdx === 1
                            ? 'bg-slate-200 dark:bg-zinc-700 text-[#0F172A] dark:text-[#FAFAFA]'
                            : 'bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300 border border-orange-300 dark:border-orange-700/60'
                        }`}>
                          {rankLabel}
                        </span>
                        <AnimalPilotAvatar
                          animalId={p.animalId || 'cat'}
                          accessoryId={p.accessoryId || 'none'}
                          colorId={p.colorId || 'cyan'}
                          avatarUrl={p.avatarUrl}
                          size={isFirst ? 52 : 42}
                          animate={!p.finished && (p.lives ?? 3) > 0}
                          onShip={true}
                        />
                        <p className="font-bold text-sm text-[#0F172A] dark:text-[#FAFAFA] mt-1.5 truncate max-w-full">
                          <VipMemberName user={usersDb[p.username] || p} fallbackName={p.name} badgeSize="xs" />
                        </p>
                        {(() => {
                          const podTitle = resolveVisibleTitleBadge(usersDb[p.username] || p, attempts, roomsDb, customTitles, paymentConfig, { gamePracticeLeaderboard, dailyRankTitles, usersDb });
                          if (!podTitle) return null;
                          return (
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-md border mt-0.5 ${podTitle.gameBadgeClass}`}>
                              {podTitle.icon} {podTitle.label}
                            </span>
                          );
                        })()}
                        <p className="font-mono text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">{p.score || 0}đ</p>
                        <p className="text-xs text-[#475569] dark:text-[#A1A1AA] truncate max-w-full mt-0.5">{p.progressText || 'Đang đua'}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Smoothly Animated Live Leaderboard Tracks */}
            <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-4 flex-1">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" /> Bảng Xếp Hạng Thời Gian Thực
                </h3>
                <span className="text-xs font-medium text-[#475569] dark:text-[#A1A1AA] tabular-nums">
                  {rankedPlayers.length} thí sinh
                </span>
              </div>

              {rankedPlayers.length === 0 ? (
                <div className="py-10 text-center text-[#475569] dark:text-[#A1A1AA] text-sm">
                  Chưa có học sinh nào trong phòng. Nhấn <b>Mở Sảnh Ván Mới</b> để học sinh vào phòng.
                </div>
              ) : (
                <div className="relative" style={{ height: `${rankedPlayers.length * ROW_STRIDE}px` }}>
                  {stableDomPlayers.map((p) => {
                    const rankIdx = rankIndexMap[p.username] ?? 0;
                    const delta = liveRankDeltas[p.username] || 0;
                    const livesLeft = Math.max(0, Math.min(3, p.lives ?? 3));
                    const barPct = Math.max(6, Math.min(100, Math.round(((p.score || 0) / leaderScore) * 100)));
                    const rowBorder =
                      rankIdx === 0
                        ? 'border-amber-400/80 dark:border-amber-600/70 bg-amber-50/70 dark:bg-amber-950/20'
                        : rankIdx === 1
                        ? 'border-slate-300 dark:border-zinc-600 bg-[#F8FAFC] dark:bg-[#09090B]'
                        : rankIdx === 2
                        ? 'border-orange-300 dark:border-orange-700/60 bg-orange-50/60 dark:bg-orange-950/20'
                        : 'border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#09090B]';

                    return (
                      <div
                        key={p.username}
                        style={{ transform: `translateY(${rankIdx * ROW_STRIDE}px)` }}
                        className={`absolute inset-x-0 top-0 h-[78px] px-3 rounded-lg border ${rowBorder} flex items-center gap-2.5 sm:gap-3 transition-transform duration-500 ease-out overflow-hidden`}
                      >
                        {/* Rank Number + Delta Badge */}
                        <div className="w-10 shrink-0 flex flex-col items-center justify-center">
                          <span className={`w-8 h-8 rounded-md font-bold text-xs flex items-center justify-center tabular-nums ${
                            rankIdx === 0
                              ? 'bg-amber-500 text-white'
                              : rankIdx === 1
                              ? 'bg-slate-400 text-white dark:bg-zinc-600'
                              : rankIdx === 2
                              ? 'bg-orange-500 text-white'
                              : 'bg-[#F8FAFC] dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border border-[#E2E8F0] dark:border-[#27272A]'
                          }`}>
                            #{rankIdx + 1}
                          </span>
                          {delta !== 0 && (
                            <span className={`mt-0.5 text-[11px] font-bold inline-flex items-center gap-0.5 ${
                              delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}>
                              {delta > 0 ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                              {delta > 0 ? `+${delta}` : delta}
                            </span>
                          )}
                        </div>

                        {/* Animal Pilot Spaceship Character */}
                        <div className="shrink-0">
                          <AnimalPilotAvatar
                            animalId={p.animalId || 'cat'}
                            accessoryId={p.accessoryId || 'none'}
                            colorId={p.colorId || 'cyan'}
                            avatarUrl={p.avatarUrl}
                            size={40}
                            animate={!p.finished && livesLeft > 0}
                            onShip={true}
                          />
                        </div>

                        {/* Name, Progress Bar, Hearts & Combo */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-nowrap overflow-hidden min-w-0">
                            <span className="font-bold text-xs sm:text-sm text-[#0F172A] dark:text-[#FAFAFA] truncate min-w-0">
                              <VipMemberName user={usersDb[p.username] || p} fallbackName={p.name} badgeSize="xs" />
                            </span>
                            {(() => {
                              const rowTitle = resolveVisibleTitleBadge(usersDb[p.username] || p, attempts, roomsDb, customTitles, paymentConfig, { gamePracticeLeaderboard, dailyRankTitles, usersDb });
                              if (!rowTitle) return null;
                              return (
                                <span className={`hidden md:inline-flex text-[11px] font-bold px-1.5 py-0.5 rounded-md border shrink-0 ${rowTitle.gameBadgeClass}`}>
                                  {rowTitle.icon} {rowTitle.label}
                                </span>
                              );
                            })()}
                            {(p.fastestWinsCount || 0) > 0 && (
                              <span className="hidden sm:inline-flex items-center gap-0.5 text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 shrink-0">
                                <Zap className="w-3 h-3" /> {p.fastestWinsCount}x #1
                              </span>
                            )}
                            {p.finished ? (
                              <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-md border shrink-0 ${
                                p.outcome === 'VICTORY'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60'
                                  : 'bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800/60'
                              }`}>
                                {p.outcome === 'VICTORY' ? 'Hoàn thành' : 'Hết mạng'}
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-sky-800/60 truncate max-w-[120px] shrink-0">
                                {p.progressText || `Vòng ${p.round || 1}/3`}
                              </span>
                            )}
                            {(p.streak || 0) > 0 && (
                              <span className="hidden sm:inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/35 px-1.5 py-0.5 rounded-md shrink-0">
                                <Zap className="w-3 h-3" /> x{p.streak}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2.5 mt-1.5">
                            <div className="flex-1 h-2 bg-[#E2E8F0] dark:bg-[#27272A] rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  rankIdx === 0
                                    ? 'bg-amber-500'
                                    : p.finished && p.outcome === 'LOST'
                                    ? 'bg-rose-500'
                                    : 'bg-[#0369A1] dark:bg-[#0284C7]'
                                }`}
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0" title={`Còn ${livesLeft}/3 mạng`}>
                              {[0, 1, 2].map(i => (
                                <Heart
                                  key={i}
                                  className={`w-3 h-3 ${
                                    i < livesLeft ? 'text-rose-500 fill-rose-500' : 'text-[#CBD5E1] dark:text-[#3F3F46]'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Live Score */}
                        <div className="text-right shrink-0 pl-1">
                          <p className={`font-mono text-base sm:text-lg font-bold tabular-nums ${
                            rankIdx === 0 ? 'text-amber-600 dark:text-amber-400' : 'text-[#0369A1] dark:text-[#38BDF8]'
                          }`}>
                            {p.score || 0}<span className="text-xs font-semibold ml-0.5">đ</span>
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Classroom Most-Missed Words Analytics for Live Review */}
            {topMissedWords.length > 0 && (
              <div className="bg-white dark:bg-[#18181B] border border-rose-200 dark:border-rose-900/60 rounded-lg p-4">
                <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-500 dark:text-rose-400" /> Từ Cả Lớp Hay Sai Nhất
                  </h3>
                  <span className="text-xs text-[#475569] dark:text-[#A1A1AA]">Bấm từ để nghe mẫu</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {topMissedWords.map(([wordStr, errCount]) => (
                    <button
                      key={wordStr}
                      type="button"
                      onClick={() => speakWord(wordStr)}
                      className="px-3 py-1.5 rounded-md bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/35 dark:hover:bg-rose-950/55 border border-rose-200 dark:border-rose-800/60 text-xs font-semibold text-rose-800 dark:text-rose-300 flex items-center gap-1.5 transition-colors"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
                      <span className="font-mono">{wordStr}</span>
                      <span className="bg-rose-600 text-white text-[11px] px-1.5 py-0.5 rounded">{errCount} sai</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right 4 Cols: Live Lobby Chat during Match */}
          {renderLobbyChatPanel('h-[340px] lg:h-[520px]', 'Chat Trực Tiếp')}
        </div>

        {!isFriendVipRoom && (
          <HostRoomInviteModal
            isOpen={showHostInviteModal}
            onClose={() => setShowHostInviteModal(false)}
            room={room}
            usersDb={usersDb}
            classesDb={classesDb}
            onHostAddStudents={handleHostAddStudentsToRoom}
            onHostInviteStudents={handleHostInviteStudentsToRoom}
          />
        )}
      </div>
    );
  }

  const passedWordsCount = gameReviewLog.filter(i => i.passed).length;

  return (
    <div className="h-viewport-full w-full overflow-hidden bg-[#F8FAFC] dark:bg-slate-950 text-[#0F172B] dark:text-white flex flex-col select-none transition-colors duration-200">
      {/* Game Navigation Header */}
      <header className="shrink-0 bg-white/95 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-2 flex items-center justify-between text-xs flex-wrap gap-2 z-30">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <button
            onClick={exitGame}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#F8FAFC] dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 font-bold text-[#0F172B] dark:text-white transition"
          >
            <ChevronLeft className="w-4 h-4" /> Thoát Game
          </button>
          {isPracticeGameSession ? (
            <span className="bg-indigo-600 text-white px-2.5 py-1 rounded-full font-bold">
              Tự Luyện: {practiceTopicMeta?.topicLabel || 'IELTS Core'}
            </span>
          ) : (
            <span className="bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/40 px-2.5 py-1 rounded-full font-bold">
              Phòng: {activePin}
            </span>
          )}
          <span className="hidden sm:inline-flex bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40 px-2.5 py-1 rounded-full font-bold">
            {currentUser?.name || currentUser?.username}
          </span>
          <span className="hidden md:inline-flex items-center gap-1.5 bg-[#EDFFFD] dark:bg-cyan-500/15 text-[#007A7A] dark:text-cyan-200 border border-[#B5F5F1] dark:border-cyan-500/35 px-2.5 py-0.5 rounded-full font-bold">
            <AnimalPilotAvatar
              animalId={myAnimalId}
              accessoryId={myAccessoryId}
              colorId={myCrewColor}
              avatarUrl={myAvatarUrl}
              size={18}
              animate={false}
              onShip={true}
            />
            <span>{activeAnimalObj.label}</span>
            {activeAccessoryId !== 'none' && <span className="text-amber-600 dark:text-amber-300">{activeAccessoryObj.icon}</span>}
          </span>
          <button
            type="button"
            onClick={handleToggleGameMute}
            className={`px-2.5 py-1 rounded-lg font-bold border transition flex items-center gap-1 ${
              gameMuted
                ? 'bg-rose-50 dark:bg-rose-500/20 border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300'
                : 'bg-white hover:bg-[#F8FAFC] dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 text-[#007A7A] dark:text-cyan-300'
            }`}
            title={gameMuted ? 'Bật âm thanh Game' : 'Tắt âm thanh Game'}
          >
            {gameMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">{gameMuted ? 'Đang tắt tiếng' : 'Âm thanh'}</span>
          </button>
          {themeToggleButton}
          <button
            type="button"
            data-testid="lobby-switch-to-knight-game-btn"
            onClick={() => setArenaGameMode('knight_rpg')}
            className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-rose-600 to-amber-500 hover:opacity-95 text-slate-950 font-black transition inline-flex items-center gap-1 shadow-xs"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>⚔️ Game Hiệp Sĩ Diệt Rồng</span>
          </button>
          {isTeacher && isSandboxRound && gameSubState === 'PLAYING' && (
            <button
              type="button"
              onClick={handleToggleGamePause}
              className={`px-2.5 py-1 rounded-lg font-bold border transition flex items-center gap-1 ${
                gamePaused
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-white hover:bg-amber-50 dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 text-amber-700 dark:text-amber-300'
              }`}
            >
              {gamePaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{gamePaused ? 'Tiếp tục' : 'Tạm dừng'}</span>
            </button>
          )}
        </div>

        {/* Teacher Sandbox Controls (4 Rounds — hidden during ranked Self-Practice runs) */}
        {isTeacher && !isPracticeGameSession && (
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <span className="text-[#475569] dark:text-slate-400 font-bold hidden sm:inline">GV Sandbox:</span>
            <button
              onClick={() => jumpToGameSandboxRound(1)}
              className={`px-2.5 py-1 rounded font-bold transition ${gameRound === 1 ? 'bg-[#007A7A] dark:bg-cyan-500 text-white dark:text-slate-950' : 'bg-white dark:bg-slate-800 text-[#334155] dark:text-slate-300 hover:bg-[#F8FAFC] dark:hover:bg-slate-700 border border-slate-200 dark:border-transparent'}`}
            >
              Màn 1
            </button>
            <button
              onClick={() => jumpToGameSandboxRound(2)}
              className={`px-2.5 py-1 rounded font-bold transition ${gameRound === 2 ? 'bg-amber-500 text-slate-950' : 'bg-white dark:bg-slate-800 text-[#334155] dark:text-slate-300 hover:bg-[#F8FAFC] dark:hover:bg-slate-700 border border-slate-200 dark:border-transparent'}`}
            >
              Màn 2
            </button>
            <button
              onClick={() => jumpToGameSandboxRound(3)}
              className={`px-2.5 py-1 rounded font-bold transition ${gameRound === 3 ? 'bg-violet-600 text-white' : 'bg-white dark:bg-slate-800 text-[#334155] dark:text-slate-300 hover:bg-[#F8FAFC] dark:hover:bg-slate-700 border border-slate-200 dark:border-transparent'}`}
            >
              Màn 3
            </button>
            <button
              onClick={() => jumpToGameSandboxRound(4)}
              className={`px-2.5 py-1 rounded font-bold transition ${gameRound === 4 ? 'bg-rose-600 text-white' : 'bg-white dark:bg-slate-800 text-[#334155] dark:text-slate-300 hover:bg-[#F8FAFC] dark:hover:bg-slate-700 border border-slate-200 dark:border-transparent'}`}
            >
              Màn 4
            </button>
            <button
              onClick={() => {
                setCustomVocabInput(room.rawVocab || DEFAULT_VOCAB_TEXT);
                setShowVocabModal(true);
              }}
              className="bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 px-2.5 py-1 rounded font-bold transition"
            >
              Soạn Bộ Câu Hỏi
            </button>
          </div>
        )}
      </header>

      {/* HUD In-Game Bar */}
      <div className="shrink-0 w-full max-w-4xl mx-auto px-2 sm:px-0 pt-2 z-20">
        <div className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 p-3 sm:p-3.5 rounded-2xl shadow-lg">
          <div className="flex items-center justify-between font-bold text-xs sm:text-sm gap-2 flex-wrap mb-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`px-2.5 py-1 rounded-lg text-white font-extrabold text-xs sm:text-xs ${
                gameRound === 1
                  ? 'bg-[#007A7A] dark:bg-sky-600'
                  : gameRound === 2
                  ? 'bg-amber-600'
                  : gameRound === 3
                  ? 'bg-sky-600'
                  : 'bg-rose-600'
              }`}>
                {gameRound === 1
                  ? 'VÒNG 1/4: NHẬN DIỆN TỪ'
                  : gameRound === 2
                  ? 'VÒNG 2/4: GÕ TỪ FULL'
                  : gameRound === 3
                  ? 'VÒNG 3/4: ĐỒNG · TRÁI NGHĨA'
                  : 'VÒNG 4/4: ĐỌC CÂU & GÕ ĐÁP ÁN'}
              </span>
              <span className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-transparent px-2 py-1 rounded-lg text-[#334155] dark:text-slate-300 text-xs">
                Từ: {gameWordIdx + 1}/{gameQueues[gameRound]?.length || 1}
              </span>
              <span className="text-rose-500 text-sm tracking-wide" title={`Còn ${gameLives} mạng`}>
                {gameLives > 0 ? '❤️'.repeat(gameLives) : '💀'}
              </span>
              {(() => {
                const selfTitle = resolveVisibleTitleBadge(currentUser, attempts, roomsDb, customTitles, paymentConfig, { gamePracticeLeaderboard, dailyRankTitles, usersDb });
                if (!selfTitle) return null;
                return (
                  <span className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-extrabold border ${selfTitle.gameBadgeClass}`}>
                    {selfTitle.icon} {selfTitle.label}
                  </span>
                );
              })()}
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <span
                className={`px-2.5 py-1 rounded-lg font-mono font-extrabold text-xs flex items-center gap-1 border ${
                  isFrozenBoost
                    ? 'bg-sky-100 dark:bg-sky-500/25 text-sky-800 dark:text-sky-200 border-sky-300 dark:border-sky-400 animate-pulse'
                    : isLowTime
                    ? 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-500/50 animate-pulse'
                    : isMidTime
                    ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-500/50'
                    : 'bg-[#EDFFFD] dark:bg-cyan-500/15 text-[#007A7A] dark:text-cyan-300 border-[#B5F5F1] dark:border-cyan-500/30'
                }`}
              >
                <Clock className="w-3.5 h-3.5" /> {gameTimeLeft}s
              </span>
              {gameCombo >= 3 && (
                <span className="px-2 py-0.5 rounded-lg bg-gradient-to-r from-amber-500 to-rose-500 text-white dark:text-slate-950 font-black text-xs animate-pulse">
                  🔥 FEVER x2
                </span>
              )}
              <span className="text-amber-600 dark:text-amber-400 font-extrabold text-xs sm:text-sm">Combo: {gameCombo}</span>
              <span className="text-[#007A7A] dark:text-cyan-400 font-extrabold text-xs sm:text-sm tabular-nums">Điểm: {gameScore}</span>
            </div>
          </div>

          {/* Time Limit Progress Bar */}
          <div className="w-full h-1.5 bg-[#F1F5F9] dark:bg-slate-800 rounded-full overflow-hidden mb-2.5">
            <div
              className={`h-full transition-all duration-100 ${
                isLowTime ? 'bg-rose-500' : isMidTime ? 'bg-amber-400' : 'bg-[#007A7A] dark:bg-cyan-400'
              }`}
              style={{ width: `${timePct}%` }}
            />
          </div>

          {/* Active Question Prompt */}
          {activeQuestion && (
            <div className="bg-white dark:bg-slate-950/85 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-center">
              <div className="flex justify-center items-center gap-2 flex-wrap mb-1">
                <span className="text-xs text-[#007A7A] dark:text-cyan-400 uppercase font-bold tracking-wider">
                  {gameRound === 1
                    ? `Di chuyển & bắn từ đúng (hoặc bấm nút chọn - ${gameTimeLimit}s)`
                    : gameRound === 2
                    ? `Nghe & gõ đủ từ đầy đủ (GÕ FULL - ${gameTimeLimit}s)`
                    : gameRound === 3
                    ? `${activeQuestion.v3Badge || 'ĐỒNG · TRÁI NGHĨA'} - Bắn hoặc bấm đáp án (${gameTimeLimit}s)`
                    : `TYPING DIỆT BOSS - ĐỌC CÂU HỎI & GÕ ĐÁP ÁN (${gameTimeLimit}s)`}
                </span>
                <button
                  onClick={() =>
                    speakWord(
                      gameRound === 4
                        ? String(activeQuestion.v4Question || '').replace(/_{3,}/g, ' blank ')
                        : activeQuestion.word
                    )
                  }
                  className="bg-[#EDFFFD] hover:bg-[#D5FBF7] dark:bg-cyan-500/20 dark:hover:bg-cyan-500/30 text-[#007A7A] dark:text-cyan-300 border border-[#B5F5F1] dark:border-transparent px-2.5 py-0.5 rounded text-xs font-bold flex items-center gap-1 transition"
                >
                  <Volume2 className="w-3.5 h-3.5" /> {gameRound === 4 ? 'Đọc Câu (TAB)' : 'Nghe (TAB)'}
                </button>
                <button
                  type="button"
                  onClick={handleUseFreezePowerup}
                  disabled={freezeCharges <= 0 || gamePaused}
                  className={`px-2.5 py-0.5 rounded text-xs font-bold flex items-center gap-1 transition border ${
                    freezeCharges > 0 && !gamePaused
                      ? 'bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/20 dark:hover:bg-sky-500/30 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-400/40'
                      : 'bg-slate-100 dark:bg-slate-800/60 text-[#475569] dark:text-slate-400 border-slate-200 dark:border-slate-700 cursor-not-allowed'
                  }`}
                  title="Đóng băng thời gian & làm chậm Boss (+8 giây) - Phím tắt [2]"
                >
                  <Snowflake className="w-3 h-3" /> Đóng băng +8s [2] ({freezeCharges})
                </button>
                {(gameRound === 2 || gameRound === 4) && (
                  <>
                    <button
                      type="button"
                      onClick={handleGameHint}
                      disabled={gameScore < 300}
                      title={
                        gameScore < 300
                          ? 'Cần tối thiểu 300 điểm để dùng Gợi ý (-300đ)'
                          : 'Gợi ý đáp án (-300đ) — Phím tắt [1]'
                      }
                      className={`px-2.5 py-0.5 rounded text-xs font-bold flex items-center gap-1 border transition ${
                        gameScore >= 300
                          ? 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-transparent'
                          : 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 cursor-not-allowed'
                      }`}
                    >
                      <Lightbulb className="w-3 h-3" /> Gợi ý (-300đ)
                    </button>
                    {gameRound === 2 && (
                      <button
                        type="button"
                        onClick={() => setShowMobileKeyboard(v => !v)}
                        className="bg-[#F8FAFC] hover:bg-[#F1F5F9] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#334155] dark:text-slate-300 border border-slate-200 dark:border-transparent px-2 py-0.5 rounded text-xs font-bold transition"
                      >
                        {showMobileKeyboard ? 'Ẩn phím' : 'Phím ảo'}
                      </button>
                    )}
                  </>
                )}
              </div>

              {gameRound !== 4 && (
                <p className="text-sm sm:text-base font-bold text-[#0F172B] dark:text-white leading-snug">
                  {gameRound === 3 ? activeQuestion.v3Question : activeQuestion.prompt}
                </p>
              )}

              {/* Clickable Choice Cards for BOTH V1 (Meaning) & V3 (Syn/Ant/Def) — synced with Shooter so low-end / legacy devices always see & pick words */}
              {(gameRound === 1 || gameRound === 3) && (() => {
                const choices =
                  gameRound === 1
                    ? getStableRound1Choices(activeQuestion)
                    : Array.isArray(activeQuestion.v3Choices)
                    ? activeQuestion.v3Choices
                    : [];
                if (choices.length === 0) return null;
                return (
                  <div className={`grid ${gameRound === 1 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2'} gap-1.5 mt-2 text-left`}>
                    {choices.map((choiceText, cIdx) => (
                      <button
                        key={`${choiceText}-${cIdx}`}
                        type="button"
                        onClick={() => handleGameChoiceSelect?.(choiceText)}
                        className="px-2.5 py-2 rounded-xl bg-slate-50 hover:bg-[#EDFFFD] dark:bg-slate-900 dark:hover:bg-cyan-500/20 border border-slate-200 dark:border-slate-700 hover:border-[#007A7A] dark:hover:border-cyan-400 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 transition active:scale-[0.98]"
                      >
                        <span className="w-5 h-5 rounded-md bg-[#007A7A] text-white text-xs font-black flex items-center justify-center shrink-0">
                          {String.fromCharCode(65 + cIdx)}
                        </span>
                        <span className="leading-snug truncate">{choiceText}</span>
                      </button>
                    ))}
                  </div>
                );
              })()}

              {gameRound === 2 && (() => {
                const safeWord = String(activeQuestion.word || '');
                return (
                  <p className="text-xs sm:text-xs text-amber-700 dark:text-amber-300 font-mono mt-0.5">
                    Phiên âm: {activeQuestion.ipa || 'N/A'} • {safeWord.length} ký tự (Bắt đầu: &quot;{safeWord[0] || '?'}&quot;)
                  </p>
                );
              })()}

              {/* Full Typing Character Boxes for Round 2 (V2: GÕ TỪ FULL) */}
              {gameRound === 2 && (
                <div className="flex justify-center gap-1 sm:gap-1.5 mt-2 flex-wrap">
                  {String(activeQuestion.word || '').toUpperCase().split('').map((char, cIdx) => {
                    const isAlpha = /^[A-Z]$/.test(char);
                    const isTyped = cIdx < gameTypedProgress || !isAlpha;
                    const isCurrent = cIdx === gameTypedProgress;
                    const displayChar = isTyped ? char : '_';

                    return (
                      <div
                        key={cIdx}
                        className={`w-7 h-8 sm:w-8 sm:h-9 rounded-lg flex items-center justify-center font-mono font-bold text-sm sm:text-base transition-all ${
                          isTyped
                            ? 'bg-emerald-500 text-white dark:text-slate-950 border border-emerald-500 dark:border-emerald-400 scale-105'
                            : isCurrent
                            ? 'bg-amber-50 dark:bg-slate-800 text-[#0F172B] dark:text-white border-2 border-amber-500 dark:border-amber-400 shadow-md'
                            : 'bg-[#F8FAFC]/70 dark:bg-slate-900 text-[#475569] dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {displayChar}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Round 4: Fill-in-the-Blank Question Prompt + Multi-Answer Typing Box + Boss HP Bar */}
              {gameRound === 4 && (() => {
                const acceptedList = Array.isArray(activeQuestion.v4Answers) && activeQuestion.v4Answers.length > 0
                  ? activeQuestion.v4Answers
                  : [activeQuestion.v4Display || activeQuestion.collocation || activeQuestion.word];
                const evalRes = matchRound4TypingAnswer(gameRound4Input, acceptedList);
                const hpPct = Math.max(0, Math.round((1 - (evalRes.matchRatio || 0)) * 100));
                const sentenceParts = String(activeQuestion.v4Question || '').split(/(_{3,})/);
                const showMeaningSub =
                  activeQuestion.v4HintMeaning &&
                  !String(activeQuestion.v4Question || '').includes(activeQuestion.v4HintMeaning);

                return (
                  <div className="mt-1.5 space-y-2.5">
                    {/* Sentence Question Prompt with highlighted inline blank */}
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-left sm:text-center">
                      <p className="text-sm sm:text-base font-bold text-[#0F172B] dark:text-white leading-relaxed">
                        {sentenceParts.map((part, pIdx) =>
                          /^_{3,}$/.test(part) ? (
                            <span
                              key={pIdx}
                              className="inline-block mx-1 px-2.5 py-0.5 rounded-lg border-b-2 border-emerald-500 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-mono text-xs sm:text-sm font-black align-baseline min-w-[96px] text-center"
                            >
                              {gameRound4Input.trim() || '____________'}
                            </span>
                          ) : (
                            <span key={pIdx}>{part}</span>
                          )
                        )}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 mt-1.5">
                        {showMeaningSub && (
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            💡 Gợi ý nghĩa: {activeQuestion.v4HintMeaning}
                          </span>
                        )}
                        {acceptedList.length > 1 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold">
                            Chấp nhận {acceptedList.length} đáp án tương đương
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Boss HP Bar */}
                    <div className="max-w-lg mx-auto">
                      <div className="flex items-center justify-between text-xs font-extrabold mb-1">
                        <span className="text-rose-600 dark:text-rose-400">
                          ⚔️ Máu Boss Typing: {hpPct}%
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 font-mono">
                          {evalRes.matched ? '✅ Khớp đáp án! Nhấn Enter để hạ gục!' : 'Gõ đáp án rồi nhấn Enter'}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-150 ${
                            hpPct > 50 ? 'bg-rose-600' : hpPct > 25 ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${hpPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Real Typing Input Box + Submit Button */}
                    <form
                      onSubmit={e => {
                        e.preventDefault();
                        handleSubmitRound4Answer?.(gameRound4Input);
                      }}
                      className="max-w-xl mx-auto flex items-center gap-2"
                    >
                      <div className="relative flex-1">
                        <Keyboard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          autoFocus
                          autoComplete="off"
                          spellCheck="false"
                          disabled={gamePaused}
                          data-testid="game-round4-input"
                          value={gameRound4Input}
                          onChange={e => handleRound4InputChange?.(e.target.value)}
                          placeholder="Gõ từ / cụm từ cần điền vào chỗ trống rồi nhấn Enter..."
                          className={`w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 text-sm font-bold text-[#0F172B] dark:text-white focus:outline-none transition ${
                            evalRes.matched
                              ? 'border-emerald-500 ring-2 ring-emerald-500/25'
                              : 'border-rose-400/80 dark:border-rose-500/60 focus:border-[#007A7A] dark:focus:border-cyan-400'
                          }`}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={gamePaused || !gameRound4Input.trim()}
                        data-testid="game-round4-submit-btn"
                        className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs sm:text-sm font-extrabold shadow-sm inline-flex items-center gap-1.5 shrink-0 transition"
                      >
                        <Zap className="w-4 h-4" /> Bắn Boss
                      </button>
                    </form>
                  </div>
                );
              })()}

              {/* Optional On-Screen Keyboard (Round 2) */}
              {gameRound === 2 && showMobileKeyboard && gameSubState === 'PLAYING' && (
                <div className="mt-2.5 space-y-1">
                  {['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map(rowStr => (
                    <div key={rowStr} className="flex justify-center gap-1">
                      {rowStr.split('').map(letter => (
                        <button
                          key={letter}
                          type="button"
                          onClick={() => handleGameTypingInput(letter)}
                          className="px-2 py-1.5 min-w-[26px] sm:min-w-[32px] bg-white hover:bg-[#007A7A] dark:bg-slate-800 dark:hover:bg-cyan-500 hover:text-white dark:hover:text-slate-950 text-[#0F172B] dark:text-white font-mono font-bold text-xs rounded border border-slate-200 dark:border-slate-700 transition active:scale-95"
                        >
                          {letter}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Game Canvas Container (min-h guarantees canvas never collapses to 0px on legacy browsers) */}
      <div className="flex-1 min-h-[240px] sm:min-h-[300px] w-full max-w-4xl mx-auto px-2 sm:px-0 py-1.5 flex flex-col">
        <div className="relative flex-1 w-full min-h-[220px] sm:min-h-[280px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-b from-[#e0f2fe] via-[#fdecf2] to-[#fff5f8] dark:from-slate-950 dark:via-slate-950 dark:to-slate-950 overflow-hidden shadow-2xl">
          <canvas ref={canvasRef} className="absolute inset-0 w-full h-full cursor-crosshair block touch-none" />

          {/* Sandbox Pause Overlay */}
          {gamePaused && gameSubState === 'PLAYING' && (
            <div className="absolute inset-0 bg-white/85 dark:bg-slate-950/80 backdrop-blur-sm z-30 flex flex-col items-center justify-center p-6 text-center">
              <p className="text-xs font-extrabold uppercase tracking-widest text-amber-600 dark:text-amber-400 mb-2">Chế độ Giảng Bài GV</p>
              <h3 className="text-2xl font-black text-[#0F172B] dark:text-white mb-4">ĐANG TẠM DỪNG</h3>
              <button
                type="button"
                onClick={handleToggleGamePause}
                className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm transition flex items-center gap-2"
              >
                <Play className="w-4 h-4" /> Tiếp Tục Chơi
              </button>
            </div>
          )}

          {/* Feedback Toast Overlay */}
          {gameToast.visible && (
            <div className={`absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-2xl transition-all border z-30 max-w-[90%] text-center ${
              gameToast.isSuccess ? 'bg-emerald-600/95 text-white border-emerald-400' : 'bg-rose-600/95 text-white border-rose-400'
            }`}>
              {gameToast.text}
            </div>
          )}

          {/* Round Transition Screen */}
          {gameSubState === 'TRANSITION' && (
            <div className="absolute inset-0 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center z-40">
              <h2 className="text-xl sm:text-2xl font-extrabold text-amber-600 dark:text-amber-400 mb-2">HOÀN THÀNH VÒNG {gameRound}/4!</h2>
              <p className="text-xs sm:text-sm text-[#475569] dark:text-slate-300 max-w-md mb-3 leading-relaxed">
                Chuẩn bị bước sang <b>Vòng {gameRound + 1}/4</b> ({gameRound + 1 === 2 ? 'Gõ Từ Full' : gameRound + 1 === 3 ? 'Đồng nghĩa / Trái nghĩa / Định nghĩa' : 'Gõ Cụm Từ Collocation Diệt Boss'}) - giới hạn {getSpeedAdjustedTimeLimit(gameRound + 1, room.speedMode || 'normal')} giây/từ!
              </p>
              <p className="text-xs font-mono text-[#007A7A] dark:text-cyan-300 mb-5">
                Tự động bắt đầu sau {transitionCountdown} giây...
              </p>
              <button
                onClick={advanceNextGameRound}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-6 py-3 rounded-xl transition shadow-lg"
              >
                VÀO NGAY VÒNG TIẾP THEO
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full-Screen 2-Column Game Over & Review Summary Modal (prevents canvas clipping at 100% zoom) */}
      {gameSubState === 'GAMEOVER' && (() => {
        const totalLoggedWords = gameReviewLog.length;
        const accuracyPct = totalLoggedWords > 0 ? Math.round((passedWordsCount / totalLoggedWords) * 100) : 0;
        const practiceLbSource =
          spaceShooterLeaderboardRows.length > 0
            ? spaceShooterLeaderboardRows
            : gamePracticeLeaderboard;
        const matchEntries = Object.values(room.liveMatch || {});
        const topStandings =
          matchEntries.length > 0
            ? [...matchEntries].sort((a, b) => (b.score || 0) - (a.score || 0))
            : leaderboardPlayers;
        const gameoverTeamStandings = !isPracticeGameSession && isTeamRoom ? computeRoomTeamStandings(room) : [];

        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start md:items-center justify-center p-3 sm:p-4 overflow-y-auto"
          >
            <div className="w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden rounded-2xl bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] shadow-2xl my-auto">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 flex-1 min-h-0 overflow-y-auto md:overflow-hidden p-4 sm:p-5">
                {/* LEFT COLUMN (5 cols): Title, Score Stats, Word Review, Action Buttons */}
                <div className="md:col-span-5 flex flex-col gap-3 min-h-0 text-left">
                  <div className="shrink-0 space-y-2.5">
                    <div>
                      <h2
                        className={`text-lg sm:text-xl font-extrabold tracking-tight leading-snug ${
                          gameOutcome === 'LOST'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-[#0369A1] dark:text-[#38BDF8]'
                        }`}
                      >
                        {gameOutcome === 'LOST'
                          ? `HẾT MẠNG TẠI VÒNG ${gameRound}/4`
                          : isSandboxRound
                          ? `HOÀN THÀNH MÀN ${gameRound} (GV)`
                          : isPracticeGameSession
                          ? 'HOÀN THÀNH LUYỆN TẬP TỪ VỰNG'
                          : 'TỔNG KẾT KẾT QUẢ ĐẤU TRƯỜNG'}
                      </h2>
                      <p className="text-[11px] font-medium text-[#475569] dark:text-[#A1A1AA] mt-0.5">
                        Kết quả đã tự động lưu lên Bảng Xếp Hạng
                      </p>
                    </div>

                    {/* 3 Compact Score Stat Tiles */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] px-2.5 py-2 text-center">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                          Điểm số
                        </span>
                        <b className="block text-base sm:text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                          {Number(gameScore || 0).toLocaleString('vi-VN')}đ
                        </b>
                      </div>
                      <div className="rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] px-2.5 py-2 text-center">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                          Đạt
                        </span>
                        <b className="block text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                          {passedWordsCount}/{totalLoggedWords} từ
                        </b>
                      </div>
                      <div className="rounded-lg bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] px-2.5 py-2 text-center">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA]">
                          Chính xác
                        </span>
                        <b className="block text-base sm:text-lg font-extrabold text-[#0369A1] dark:text-[#38BDF8] tabular-nums mt-0.5">
                          {accuracyPct}%
                        </b>
                      </div>
                    </div>

                    {spaceStarterGiftUnlocked && (
                      <div
                        data-testid="starter-gift-10-wishes-banner"
                        className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 flex flex-col gap-2 text-left"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-xs font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
                            <Gift className="w-3.5 h-3.5 shrink-0" />
                            <span>QUÀ TÂN THỦ: +{STARTER_FIRST_GAME_FREE_WISHES} LƯỢT QUAY GACHA</span>
                          </p>
                          <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA]">
                            Hoàn thành ván đầu tiên — nhận lượt quay Gacha ở mục Hiệp Sĩ.
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid="claim-starter-open-gacha-btn"
                          onClick={() => {
                            setAutoOpenKnightShopOnEnter(true);
                            setArenaGameMode('knight_rpg');
                          }}
                          className="w-full px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
                        >
                          <span>Mở Quay Gacha Ngay</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Review List of Words (own scroll region) */}
                  <div className="flex-1 min-h-[120px] max-h-[220px] md:max-h-none overflow-y-auto pr-1 bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-3 text-left space-y-2 text-xs">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#A1A1AA] pb-1 border-b border-[#E2E8F0] dark:border-[#27272A]">
                      Từ vựng vừa ôn ({totalLoggedWords})
                    </p>
                    {gameReviewLog.length === 0 ? (
                      <p className="text-[#475569] dark:text-[#A1A1AA] text-center py-4">
                        Chưa có từ vựng nào được ghi nhận.
                      </p>
                    ) : (
                      gameReviewLog.map((item, idx) => (
                        <div
                          key={idx}
                          className="border-b border-[#E2E8F0] dark:border-[#27272A] pb-2 last:border-b-0"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] px-1.5 py-0.5 rounded font-semibold border border-[#E2E8F0] dark:border-[#27272A]">
                              V{item.round}
                            </span>
                            <span
                              className={
                                item.passed
                                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                  : 'text-rose-600 dark:text-rose-400 font-semibold'
                              }
                            >
                              {item.passed ? 'Đạt' : 'Cần ôn'}
                            </span>
                            <b className="text-[#0369A1] dark:text-[#38BDF8]">{item.word}</b>
                            <span className="text-[#475569] dark:text-[#A1A1AA] font-mono text-[11px]">
                              {item.ipa}
                            </span>
                            <button
                              type="button"
                              onClick={() => speakWord(item.word)}
                              className="ml-auto p-1 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] hover:bg-[#F0F9FF] dark:hover:bg-sky-950/40 text-[#0369A1] dark:text-[#38BDF8] border border-[#E2E8F0] dark:border-[#27272A] transition-colors"
                              title={`Nghe phát âm "${item.word}"`}
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-[#0F172A] dark:text-[#FAFAFA] mt-0.5 leading-snug">{item.prompt}</p>
                          {item.example && (
                            <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] italic mt-0.5 leading-snug">
                              &quot;{item.example}&quot;
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {/* Action Buttons (always visible at bottom of Left Column) */}
                  <div className="flex gap-2 flex-wrap shrink-0 pt-0.5">
                    {isPracticeGameSession ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEntryZone('practice');
                            setGameSubState('JOIN');
                            gameRuntimeRef.current.subState = 'JOIN';
                          }}
                          className="flex-1 min-w-[180px] bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white font-semibold text-xs px-3.5 py-2.5 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                          <span>Về Khu Luyện Tập &amp; Xem BXH</span>
                        </button>
                        {isTeacher && (
                          <button
                            type="button"
                            onClick={() => {
                              setEntryZone('live');
                              setGameSubState('LOBBY');
                              gameRuntimeRef.current.subState = 'LOBBY';
                            }}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-3.5 py-2.5 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                          >
                            <Users className="w-3.5 h-3.5 shrink-0" />
                            <span>Về Quản Lý Phòng Live</span>
                          </button>
                        )}
                      </>
                    ) : isRoomHost ? (
                      <>
                        <button
                          onClick={() => handleTeacherResetLobby(activePin)}
                          className="flex-1 min-w-[160px] bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white font-semibold text-xs px-3.5 py-2.5 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                          <span>Mở Sảnh Chờ Ván Mới</span>
                        </button>
                        {isTeacher && (
                          <button
                            onClick={() => initGameCampaign(activePin, currentUser)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-3.5 py-2.5 rounded-lg transition-colors"
                          >
                            Chơi Thử Lại (GV)
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        onClick={() => {
                          setGameSubState('LOBBY');
                          gameRuntimeRef.current.subState = 'LOBBY';
                        }}
                        className="flex-1 min-w-[160px] bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white font-semibold text-xs px-3.5 py-2.5 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                      >
                        <Rocket className="w-3.5 h-3.5 shrink-0" />
                        <span>Quay Lại Sảnh Chờ Phòng</span>
                      </button>
                    )}
                    <button
                      onClick={exitGame}
                      className="bg-white hover:bg-slate-50 dark:bg-[#18181B] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] font-semibold text-xs px-3.5 py-2.5 rounded-lg transition-colors border border-[#E2E8F0] dark:border-[#27272A]"
                    >
                      {isTeacher ? 'Về Quản Trị' : 'Về Trang Chủ'}
                    </button>
                  </div>
                </div>

                {/* RIGHT COLUMN (7 cols): Top 1-2-3 Podium pinned + #4-#10 in dedicated scroll area */}
                <div className="md:col-span-7 flex flex-col gap-2.5 min-h-0 text-left">
                  {isPracticeGameSession ? (
                    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-3.5 sm:p-4 text-xs">
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-2.5 flex items-center gap-1.5 shrink-0">
                        <Trophy className="w-3.5 h-3.5 shrink-0" />
                        <span>BXH Tự Luyện</span>
                      </p>
                      {practiceLbSource.length === 0 ? (
                        <p className="text-[#475569] dark:text-[#A1A1AA] text-center py-8">
                          Chưa có dữ liệu xếp hạng trong tuần này.
                        </p>
                      ) : (
                        <VerticalPodiumLeaderboard
                          compact
                          listMaxHeightClass="max-h-[280px] overflow-y-auto pr-1"
                          items={practiceLbSource.map((st, sIdx) => {
                            const rowUserObj = st.userObj || usersDb[st.username] || st;
                            const rowIsTeacher = Boolean(st.isTeacher || rowUserObj?.role === 'teacher');
                            return {
                              key: st.id || st.username || String(sIdx),
                              rank: st.rank,
                              userObj: rowUserObj,
                              name: st.name || st.username,
                              isMe: st.username === currentUser?.username,
                              extraBadges: rowIsTeacher ? (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700/60 shrink-0">
                                  <Crown className="w-2.5 h-2.5" /> GV
                                </span>
                              ) : null,
                              subtitle: st.topicLabel || 'Tự Luyện Tập',
                              scoreText: `${Number(st.score || 0).toLocaleString('vi-VN')}đ`
                            };
                          })}
                        />
                      )}
                    </div>
                  ) : (
                    <>
                      {gameoverTeamStandings.length > 0 && (
                        <div className="shrink-0 bg-white dark:bg-[#18181B] border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-3 text-left text-xs">
                          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-2 flex items-center gap-1.5">
                            <Trophy className="w-3.5 h-3.5" /> Xếp Hạng Đội - Phòng #{activePin} ({room.teamCount} Team)
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {gameoverTeamStandings.map((team, tIdx) => (
                              <div
                                key={team.teamId}
                                className={`flex items-center justify-between px-2.5 py-1.5 rounded-md border ${team.meta.cardCls}`}
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                                    #{tIdx + 1} {team.meta.dot} {team.meta.name}
                                  </p>
                                  <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] truncate">
                                    {team.members.length} thành viên
                                  </p>
                                </div>
                                <span className="font-mono font-bold text-amber-600 dark:text-amber-400 ml-2 shrink-0 tabular-nums">
                                  {team.totalScore}đ
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-xl p-3.5 sm:p-4 text-xs">
                        <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-2.5 flex items-center gap-1.5 shrink-0">
                          <Trophy className="w-3.5 h-3.5 shrink-0" />
                          <span>BXH Phòng #{activePin}</span>
                        </p>
                        {topStandings.length === 0 ? (
                          <p className="text-[#475569] dark:text-[#A1A1AA] text-center py-8">
                            Chưa có dữ liệu xếp hạng cho phòng này.
                          </p>
                        ) : (
                          <VerticalPodiumLeaderboard
                            compact
                            listMaxHeightClass="max-h-[280px] overflow-y-auto pr-1"
                            items={topStandings.map((st, sIdx) => {
                              const isMe = st.username === currentUser?.username || st.name === currentUser?.name;
                              const stTitle = st.username
                                ? resolveVisibleTitleBadge(
                                    usersDb[st.username] || st,
                                    attempts,
                                    roomsDb,
                                    customTitles,
                                    paymentConfig,
                                    {
                                      gamePracticeLeaderboard,
                                      dailyRankTitles,
                                      usersDb
                                    }
                                  )
                                : null;
                              return {
                                key: st.username || st.name || String(sIdx),
                                userObj: usersDb[st.username] || st,
                                name: st.name || st.username,
                                isMe,
                                extraBadges: (
                                  <>
                                    {stTitle && (
                                      <span
                                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border shrink-0 ${stTitle.gameBadgeClass}`}
                                      >
                                        {stTitle.icon} {stTitle.label}
                                      </span>
                                    )}
                                    {(st.fastestWinsCount || 0) > 0 && (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400 shrink-0">
                                        <Zap className="w-3 h-3" />
                                        {st.fastestWinsCount}
                                      </span>
                                    )}
                                  </>
                                ),
                                scoreText: `${Number(st.score || 0).toLocaleString('vi-VN')}đ`
                              };
                            })}
                          />
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Live Leaderboard Footer */}
      <div className="shrink-0 w-full bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-4xl mx-auto px-4 py-2 flex items-center justify-between text-xs sm:text-xs text-[#475569] dark:text-slate-400 gap-2 flex-wrap">
          <span className="truncate">
            {isPracticeGameSession
              ? `Top Phi Thuyền: ${(spaceShooterLeaderboardRows.length > 0 ? spaceShooterLeaderboardRows : gamePracticeLeaderboard).slice(0, 3).map((p, i) => `${i + 1}. ${p.name} (${p.score}đ)`).join(' • ') || 'Chưa có kỷ lục'}`
              : `Top: ${leaderboardPlayers.slice(0, 3).map((p, i) => `${i + 1}. ${p.name} (${p.score}đ)`).join(' • ') || 'Chưa có điểm'}`}
          </span>
          <span className="font-mono text-[#007A7A] dark:text-cyan-400">
            {gameRound === 4
              ? '[TAB] Nghe cụm từ • [1] Gợi ý • Gõ bàn phím liên tục diệt Boss Collocation'
              : gameRound === 2
              ? '[TAB] Nghe lại • [1] Gợi ý • Gõ bàn phím (Full từ)'
              : 'Chuột / ← → để lái • Click / Space để bắn hoặc Bấm chọn • [TAB] Nghe'}
          </span>
        </div>
      </div>
    </div>
  );
}
