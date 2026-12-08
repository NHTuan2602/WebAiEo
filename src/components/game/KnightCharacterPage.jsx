import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Gift,
  Lock,
  Music,
  QrCode,
  Settings,
  Users,
  VolumeX,
  Zap
} from 'lucide-react';
import { KNIGHT_CHARACTER_SKINS, getVisibleKnightSkins } from '../../constants/knightRpgData';

function playRosterUiSfx(kind = 'select', muted = false) {
  if (muted || typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const tone = (freq, start, dur, type = 'triangle', peak = 0.1) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(peak, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    };
    if (kind === 'equip') {
      tone(523.25, 0, 0.14, 'triangle', 0.12);
      tone(659.25, 0.07, 0.16, 'triangle', 0.13);
      tone(1046.5, 0.15, 0.32, 'sine', 0.15);
    } else {
      tone(659.25, 0, 0.09, 'sine', 0.08);
      tone(880, 0.05, 0.12, 'triangle', 0.08);
    }
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 650);
  } catch {}
}

export default function KnightCharacterPage({
  bgmMuted = false,
  isStrictAdmin = false,
  onBackToHub,
  onEquipSkin,
  onOpenGachaTab,
  onToggleBgm,
  rpgProfile,
  showToast
}) {
  const visibleSkins = useMemo(() => getVisibleKnightSkins(isStrictAdmin), [isStrictAdmin]);

  const unlockedSkins = useMemo(
    () =>
      isStrictAdmin
        ? visibleSkins.map(s => s.id)
        : Array.isArray(rpgProfile?.unlockedSkins)
        ? rpgProfile.unlockedSkins.filter(id => visibleSkins.some(s => s.id === id))
        : ['knight_arthur'],
    [isStrictAdmin, visibleSkins, rpgProfile?.unlockedSkins]
  );

  const equippedId = rpgProfile?.equippedSkin || 'knight_arthur';
  const [filterPool, setFilterPool] = useState('all'); // 'all' | 'limited' | 'standard5' | 'meme4' | 'owned'
  const [previewId, setPreviewId] = useState(equippedId);

  useEffect(() => {
    setPreviewId(equippedId);
  }, [equippedId]);

  const filteredSkins = useMemo(() => {
    return visibleSkins.filter(s => {
      if (filterPool === 'limited') return s.pool === 'limited';
      if (filterPool === 'standard5') return s.pool === 'standard' && s.starRarity === 5;
      if (filterPool === 'meme4') return s.starRarity === 4;
      if (filterPool === 'owned') return unlockedSkins.includes(s.id);
      return true;
    });
  }, [filterPool, unlockedSkins, visibleSkins]);

  const previewHero = useMemo(
    () =>
      visibleSkins.find(s => s.id === previewId) ||
      visibleSkins.find(s => s.id === equippedId) ||
      visibleSkins[0],
    [previewId, equippedId, visibleSkins]
  );

  const isPreviewOwned = unlockedSkins.includes(previewHero.id);
  const isPreviewEquipped = equippedId === previewHero.id;

  const limitedCount = visibleSkins.filter(s => s.pool === 'limited').length;
  const standard5Count = visibleSkins.filter(s => s.pool === 'standard' && s.starRarity === 5).length;
  const meme4Count = visibleSkins.filter(s => s.starRarity === 4).length;

  const previewRarityBorder =
    previewHero.pool === 'limited'
      ? 'border-t-amber-500'
      : previewHero.starRarity === 5
      ? 'border-t-[#0369A1] dark:border-t-[#38BDF8]'
      : 'border-t-violet-500';

  const previewFrameBorder =
    previewHero.pool === 'limited'
      ? 'border-amber-500'
      : previewHero.starRarity === 5
      ? 'border-[#0369A1] dark:border-[#38BDF8]'
      : 'border-violet-500';

  return (
    <div
      data-testid="knight-characters-page"
      className="flex-1 w-full bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA] py-3 px-3 sm:py-5 sm:px-6 transition-colors duration-200"
    >
      {/* Clean Page Container */}
      <div
        data-testid="knight-skin-shop-modal"
        className="max-w-6xl w-full mx-auto rounded-xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] dark:border-[#27272A] pb-4">
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              data-testid="close-knight-gacha-modal-btn"
              onClick={onBackToHub}
              className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#09090B] dark:hover:bg-[#27272A] border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Về Sảnh Chính
            </button>

            <div className="flex items-center gap-2 flex-wrap">
              <Users className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8]" />
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-[#FAFAFA]">
                Nhân Vật
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-bold tabular-nums">
                {unlockedSkins.length} / {visibleSkins.length}
              </span>
              {isStrictAdmin && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                  Admin: Mở Toàn Bộ
                </span>
              )}
            </div>
          </div>

          {/* Quick Cross-Navigation to Gacha Page & BGM */}
          <div className="flex items-center gap-2 flex-wrap">
            {onToggleBgm && (
              <button
                type="button"
                onClick={onToggleBgm}
                className={`px-3 py-1.5 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  bgmMuted
                    ? 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]'
                    : 'bg-[#F0F9FF] dark:bg-sky-950/40 border-[#BAE6FD] dark:border-sky-800/60 text-[#0369A1] dark:text-[#38BDF8]'
                }`}
              >
                {bgmMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Music className="w-3.5 h-3.5" />}
                <span>{bgmMuted ? 'Nhạc: Tắt' : 'Nhạc: Sảnh Nhân Vật'}</span>
              </button>
            )}

            <button
              type="button"
              data-testid="gacha-tab-character"
              onClick={() => onOpenGachaTab?.('character_event')}
              className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Gift className="w-3.5 h-3.5" />
              <span>Vòng Quay Gacha</span>
            </button>

            <button
              type="button"
              data-testid="gacha-tab-shop"
              onClick={() => onOpenGachaTab?.('shop')}
              className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Mua Lượt</span>
            </button>

            {isStrictAdmin && (
              <button
                type="button"
                data-testid="gacha-tab-admin"
                onClick={() => onOpenGachaTab?.('admin')}
                className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-50 dark:bg-[#09090B] dark:hover:bg-[#27272A] text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Quản Trị</span>
              </button>
            )}
          </div>
        </div>

        {/* Selected Hero Spotlight Card */}
        <div
          className={`rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] border-t-2 ${previewRarityBorder} p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center`}
        >
          <div className="md:col-span-4 flex items-center justify-center">
            <div
              className={`w-40 h-40 sm:w-48 sm:h-48 rounded-lg bg-[#09090B] border-2 ${previewFrameBorder} p-3 flex items-center justify-center relative overflow-hidden`}
            >
              <img
                src={previewHero.spriteUrl}
                alt={previewHero.name}
                className={`w-full h-full object-contain transition-transform duration-300 ${
                  isPreviewOwned ? 'scale-105' : 'grayscale opacity-70'
                }`}
              />
              <span
                className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                  previewHero.pool === 'limited'
                    ? 'bg-amber-500 text-white'
                    : previewHero.starRarity === 5
                    ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                    : 'bg-violet-600 text-white'
                }`}
              >
                {previewHero.pool === 'limited'
                  ? '5★ GIỚI HẠN'
                  : `${previewHero.starRarity}★`}
              </span>
            </div>
          </div>

          <div className="md:col-span-8 space-y-3 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-amber-600 dark:text-amber-400 text-sm font-bold tracking-wider">
                {'★'.repeat(previewHero.starRarity || 4)}
              </span>
              {isPreviewEquipped && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-700/60 text-xs font-bold">
                  ✓ ĐANG XUẤT CHIẾN
                </span>
              )}
            </div>

            <h3 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#FAFAFA] leading-tight">
              {previewHero.name}
            </h3>

            {previewHero.memeQuote && (
              <p className="text-xs sm:text-sm italic text-[#475569] dark:text-[#A1A1AA] bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] rounded-md px-3.5 py-2">
                {previewHero.memeQuote}
              </p>
            )}

            <div className="flex items-center gap-2 flex-wrap text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300">
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>{previewHero.passiveText}</span>
              </span>
            </div>

            <div className="pt-1">
              {isPreviewOwned ? (
                <button
                  type="button"
                  onClick={() => {
                    playRosterUiSfx('equip', bgmMuted);
                    onEquipSkin?.(previewHero);
                  }}
                  className={`px-5 py-2.5 rounded-md text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-2 ${
                    isPreviewEquipped
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#0369A1] hover:bg-[#075985] dark:bg-[#0284C7] dark:hover:bg-[#0369A1] text-white'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>{isPreviewEquipped ? 'Đang Xuất Chiến' : 'Trang Bị Xuất Chiến'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onOpenGachaTab?.(previewHero.pool === 'limited' ? 'character_event' : 'standard');
                    showToast?.(
                      previewHero.pool === 'limited'
                        ? 'Nhân vật 5★ Giới Hạn mở khóa tại Banner Giới Hạn hàng tuần!'
                        : 'Nhân vật mở khóa tại Vòng Quay Gacha!',
                      'info'
                    );
                  }}
                  className="px-5 py-2.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>Quay Gacha Để Mở Khóa</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'all', label: `Tất cả (${visibleSkins.length})` },
            { id: 'limited', label: `5★ Giới Hạn (${limitedCount})` },
            { id: 'standard5', label: `5★ Thường (${standard5Count})` },
            { id: 'meme4', label: `4★ Meme (${meme4Count})` },
            { id: 'owned', label: `Đã sở hữu (${unlockedSkins.length})` }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterPool(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                filterPool === tab.id
                  ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white border-[#0369A1] dark:border-[#0284C7]'
                  : 'bg-white hover:bg-slate-50 dark:bg-[#09090B] dark:hover:bg-[#27272A] border-[#E2E8F0] dark:border-[#27272A] text-[#475569] dark:text-[#A1A1AA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Character Roster Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredSkins.map(skin => {
            const unlocked = unlockedSkins.includes(skin.id);
            const equipped = equippedId === skin.id;
            const isSelected = previewHero.id === skin.id;
            const rarityTopBorder =
              skin.pool === 'limited'
                ? 'border-t-amber-500'
                : skin.starRarity === 5
                ? 'border-t-[#0369A1] dark:border-t-[#38BDF8]'
                : 'border-t-violet-500';
            const thumbBorder =
              skin.pool === 'limited'
                ? 'border-amber-500/80'
                : skin.starRarity === 5
                ? 'border-[#0369A1]/80 dark:border-[#38BDF8]/80'
                : 'border-violet-500/80';

            return (
              <div
                key={skin.id}
                data-testid={`knight-skin-card-${skin.id}`}
                onClick={() => {
                  playRosterUiSfx('select', bgmMuted);
                  setPreviewId(skin.id);
                }}
                className={`cursor-pointer p-3.5 rounded-lg border border-t-2 ${rarityTopBorder} flex flex-col justify-between gap-3 transition-colors ${
                  equipped
                    ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-400 dark:border-emerald-700/70'
                    : isSelected
                    ? 'bg-[#F0F9FF] dark:bg-sky-950/25 border-[#0369A1] dark:border-[#38BDF8]'
                    : unlocked
                    ? 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A] hover:border-[#94A3B8] dark:hover:border-[#52525B]'
                    : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] opacity-90 hover:opacity-100'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-[72px] h-[72px] rounded-md bg-[#09090B] flex items-center justify-center border ${thumbBorder} p-1.5 shrink-0 relative overflow-hidden`}
                  >
                    <img
                      src={skin.spriteUrl}
                      alt={skin.name}
                      className={`w-14 h-14 object-contain ${unlocked ? '' : 'grayscale opacity-65'}`}
                    />
                    <span
                      className={`absolute top-1 left-1 px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${
                        skin.pool === 'limited'
                          ? 'bg-amber-500 text-white'
                          : skin.starRarity === 5
                          ? 'bg-[#0369A1] dark:bg-[#0284C7] text-white'
                          : 'bg-violet-600 text-white'
                      }`}
                    >
                      {skin.pool === 'limited' ? '5★GH' : `${skin.starRarity}★`}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] line-clamp-2 leading-snug">
                      {skin.name}
                    </p>
                    <p className="text-xs text-[#475569] dark:text-[#A1A1AA] line-clamp-2 leading-snug">
                      {skin.passiveText}
                    </p>
                  </div>
                </div>

                {unlocked ? (
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      playRosterUiSfx('equip', bgmMuted);
                      onEquipSkin?.(skin);
                    }}
                    className={`w-full py-2 rounded-md text-xs font-semibold transition-colors ${
                      equipped
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#F8FAFC] hover:bg-[#0369A1] hover:text-white dark:bg-[#09090B] dark:hover:bg-[#0284C7] dark:hover:text-white border border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]'
                    }`}
                  >
                    {equipped ? '✓ Đang Xuất Chiến' : 'Trang Bị'}
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid={`locked-gacha-hero-btn-${skin.id}`}
                    onClick={e => {
                      e.stopPropagation();
                      onOpenGachaTab?.(skin.pool === 'limited' ? 'character_event' : 'standard');
                    }}
                    className="w-full py-2 rounded-md text-xs font-semibold bg-white hover:bg-amber-50 dark:bg-[#18181B] dark:hover:bg-amber-950/35 text-amber-800 dark:text-amber-300 border border-dashed border-amber-400 dark:border-amber-700/70 inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{skin.pool === 'limited' ? 'Banner Giới Hạn' : 'Quay Gacha'}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
