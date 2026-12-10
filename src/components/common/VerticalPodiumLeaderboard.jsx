import { Crown } from 'lucide-react';
import UserAvatarBadge from './UserAvatarBadge';
import VipMemberName from './VipMemberName';
import { resolveUserVipNameVisual } from '../../constants/profileCustomization';

export default function VerticalPodiumLeaderboard({
  items = [],
  compact = false,
  maxHeightClass = '',
  listMaxHeightClass = '',
  accentTheme = 'amber',
  showSelfOutsideTop10 = true
}) {
  const normalizedItems = Array.isArray(items)
    ? items.map((item, idx) => ({
        ...item,
        displayRank: Number(item?.rank) > 0 ? Math.floor(Number(item.rank)) : idx + 1
      }))
    : [];
  const topItems = normalizedItems.filter(item => item.displayRank <= 10).slice(0, 10);
  const selfOutsideItem = showSelfOutsideTop10
    ? normalizedItems.find(item => item.isMe && item.displayRank > 10) || null
    : null;
  if (topItems.length === 0 && !selfOutsideItem) return null;

  const podiumItems = topItems.slice(0, 3);
  const listItems = topItems.slice(3, 10);

  const podiumGridClass =
    podiumItems.length === 1
      ? 'grid grid-cols-1 max-w-sm mx-auto w-full'
      : podiumItems.length === 2
      ? 'grid grid-cols-2 gap-2 sm:gap-3 items-end'
      : 'grid grid-cols-3 gap-2 sm:gap-3 items-end';

  const scoreAccentCls =
    accentTheme === 'teal'
      ? 'text-[#0369A1] dark:text-[#38BDF8]'
      : 'text-amber-700 dark:text-amber-400';

  return (
    <div className={`space-y-3 ${maxHeightClass}`.trim()}>
      {/* Top 1 - Top 3 Podium Row */}
      <div data-testid="leaderboard-podium-row" className={podiumGridClass}>
        {podiumItems.map((item, idx) => {
          const rank = item.displayRank || idx + 1;
          const isFirst = rank === 1;
          const isSecond = rank === 2;
          const vipVisual = resolveUserVipNameVisual(item.userObj);

          const orderClass =
            podiumItems.length === 3
              ? isFirst
                ? 'order-2'
                : isSecond
                ? 'order-1'
                : 'order-3'
              : '';

          const cardThemeClass = isFirst
            ? 'bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] border-t-2 border-t-amber-500'
            : isSecond
            ? 'bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] border-t-2 border-t-slate-400 dark:border-t-zinc-400'
            : 'bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] border-t-2 border-t-orange-500';

          const paddingClass = isFirst
            ? compact
              ? 'px-2 py-3 sm:px-3 sm:py-4'
              : 'px-2.5 py-3.5 sm:px-4 sm:py-5'
            : compact
            ? 'px-2 py-2.5 sm:p-3'
            : 'px-2 py-3 sm:p-3.5';

          const selfRingClass = item.isMe ? 'ring-2 ring-[#0369A1] dark:ring-[#38BDF8]' : '';

          const cardInner = (
            <div
              data-leaderboard-rank={rank}
              className={`min-w-0 overflow-hidden flex flex-col items-center text-center transition-colors ${
                vipVisual.showNeonCover
                  ? 'rounded-[6px] bg-white dark:bg-[#18181B]'
                  : `rounded-lg ${cardThemeClass}`
              } ${paddingClass} ${selfRingClass}`}
            >
              {isFirst ? (
                <span className="inline-flex items-center gap-1 bg-amber-500 text-white font-bold text-[10px] sm:text-xs px-2 sm:px-2.5 py-0.5 rounded-md mb-2">
                  <Crown className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>TOP 1</span>
                </span>
              ) : isSecond ? (
                <span className="inline-flex items-center gap-1 bg-slate-200 dark:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA] font-bold text-[10px] sm:text-xs px-2 py-0.5 rounded-md mb-2">
                  <span>TOP 2</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 bg-orange-100 dark:bg-orange-950/50 text-orange-800 dark:text-orange-300 border border-orange-300 dark:border-orange-700/60 font-bold text-[10px] sm:text-xs px-2 py-0.5 rounded-md mb-2">
                  <span>TOP 3</span>
                </span>
              )}

              <UserAvatarBadge
                user={item.userObj}
                sizeClass={
                  isFirst
                    ? compact
                      ? 'w-11 h-11 sm:w-14 sm:h-14'
                      : 'w-12 h-12 sm:w-16 sm:h-16'
                    : compact
                    ? 'w-9 h-9 sm:w-11 sm:h-11'
                    : 'w-10 h-10 sm:w-12 sm:h-12'
                }
                textClass={isFirst ? 'text-sm sm:text-lg' : 'text-xs sm:text-sm'}
                rounded="rounded-lg"
              />

              <div className="w-full min-w-0 mt-2 flex items-center justify-center gap-1 flex-nowrap overflow-hidden">
                <VipMemberName
                  user={item.userObj}
                  fallbackName={item.name}
                  badgeSize="xs"
                  className="truncate max-w-full text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA]"
                />
                {item.isMe && (
                  <span className="text-[10px] sm:text-xs font-bold text-[#0369A1] dark:text-[#38BDF8] shrink-0">
                    (Bạn)
                  </span>
                )}
                {item.extraBadges}
              </div>

              {item.subtitle ? (
                <p className="text-[10px] sm:text-xs text-[#475569] dark:text-[#A1A1AA] truncate max-w-full mt-0.5 leading-4">
                  {item.subtitle}
                </p>
              ) : (
                <div className="h-4 mt-0.5" aria-hidden="true" />
              )}

              <span
                className={
                  isFirst
                    ? `text-sm sm:text-xl font-mono font-bold tabular-nums mt-1 ${
                        accentTheme === 'teal' ? scoreAccentCls : 'text-amber-600 dark:text-amber-400'
                      }`
                    : isSecond
                    ? `text-xs sm:text-lg font-mono font-bold tabular-nums mt-1 ${
                        accentTheme === 'teal' ? scoreAccentCls : 'text-[#0F172A] dark:text-[#FAFAFA]'
                      }`
                    : `text-xs sm:text-lg font-mono font-bold tabular-nums mt-1 ${
                        accentTheme === 'teal' ? scoreAccentCls : 'text-orange-700 dark:text-orange-400'
                      }`
                }
              >
                {item.scoreText}
              </span>
            </div>
          );

          if (vipVisual.showNeonCover) {
            return (
              <div
                key={item.key || idx}
                className={`min-w-0 rounded-lg p-[2px] transition-all ${orderClass} ${vipVisual.neonCoverMeta.cardRimWrapClass}`}
              >
                {cardInner}
              </div>
            );
          }

          return (
            <div key={item.key || idx} className={`min-w-0 ${orderClass}`}>
              {cardInner}
            </div>
          );
        })}
      </div>

      {/* Top 4 - Top 10 Vertical Rows */}
      {listItems.length > 0 && (
        <div
          data-testid="leaderboard-vertical-list"
          className={`flex flex-col gap-2 ${listMaxHeightClass}`.trim()}
        >
          {listItems.map((item, idx) => {
            const rank = item.displayRank || idx + 4;
            const vipVisual = resolveUserVipNameVisual(item.userObj);

            const rowContent = (
              <div
                data-leaderboard-rank={rank}
                className={`w-full min-w-0 flex items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs transition-colors ${
                  vipVisual.showNeonCover
                    ? 'rounded-[6px] bg-white dark:bg-[#18181B]'
                    : item.isMe
                    ? 'rounded-lg border bg-[#F0F9FF] dark:bg-sky-950/35 border-[#0369A1] dark:border-[#38BDF8]'
                    : 'rounded-lg border bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="w-8 h-7 sm:w-9 sm:h-8 rounded-md font-mono font-bold text-xs flex items-center justify-center shrink-0 bg-[#F8FAFC] dark:bg-[#09090B] text-[#475569] dark:text-[#A1A1AA] border border-[#E2E8F0] dark:border-[#27272A] tabular-nums">
                    #{rank}
                  </span>
                  <UserAvatarBadge
                    user={item.userObj}
                    sizeClass="w-8 h-8"
                    textClass="text-xs"
                    rounded="rounded-md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate flex items-center gap-1.5 flex-wrap">
                      <VipMemberName
                        user={item.userObj}
                        fallbackName={item.name}
                        badgeSize="xs"
                      />
                      {item.isMe && (
                        <span className="text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8] shrink-0">
                          (Bạn)
                        </span>
                      )}
                      {item.extraBadges}
                    </div>
                    {item.subtitle && (
                      <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] truncate mt-0.5">
                        {item.subtitle}
                      </p>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <span className={`font-mono font-bold text-sm tabular-nums ${scoreAccentCls}`}>
                    {item.scoreText}
                  </span>
                </div>
              </div>
            );

            if (vipVisual.showNeonCover) {
              return (
                <div
                  key={item.key || rank}
                  className={`rounded-lg p-[2px] transition-all ${vipVisual.neonCoverMeta.cardRimWrapClass}`}
                >
                  {rowContent}
                </div>
              );
            }

            return <div key={item.key || rank}>{rowContent}</div>;
          })}
        </div>
      )}

      {/* Current User Rank Row when outside Top 10 (never reveals total player count) */}
      {selfOutsideItem && (() => {
        const selfRank = selfOutsideItem.displayRank;
        const selfVipVisual = resolveUserVipNameVisual(selfOutsideItem.userObj);
        const selfRowInner = (
          <div
            data-testid="leaderboard-self-outside-top10"
            data-leaderboard-rank={selfRank}
            className={`w-full min-w-0 flex items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs transition-colors ${
              selfVipVisual.showNeonCover
                ? 'rounded-[6px] bg-white dark:bg-[#18181B]'
                : 'rounded-lg border bg-[#F0F9FF] dark:bg-sky-950/35 border-[#0369A1] dark:border-[#38BDF8]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <span className="min-w-8 h-7 sm:min-w-9 sm:h-8 px-1.5 rounded-md font-mono font-bold text-xs flex items-center justify-center shrink-0 bg-[#0369A1] dark:bg-[#0284C7] text-white tabular-nums">
                #{selfRank}
              </span>
              <UserAvatarBadge
                user={selfOutsideItem.userObj}
                sizeClass="w-8 h-8"
                textClass="text-xs"
                rounded="rounded-md"
              />
              <div className="min-w-0 flex-1">
                <div className="font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate flex items-center gap-1.5 flex-wrap">
                  <VipMemberName
                    user={selfOutsideItem.userObj}
                    fallbackName={selfOutsideItem.name}
                    badgeSize="xs"
                  />
                  <span className="text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8] shrink-0">
                    (Bạn)
                  </span>
                  {selfOutsideItem.extraBadges}
                </div>
                {selfOutsideItem.subtitle && (
                  <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] truncate mt-0.5">
                    {selfOutsideItem.subtitle}
                  </p>
                )}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <span className={`font-mono font-bold text-sm tabular-nums ${scoreAccentCls}`}>
                {selfOutsideItem.scoreText}
              </span>
            </div>
          </div>
        );

        return (
          <div className="pt-2 border-t border-dashed border-[#CBD5E1] dark:border-[#3F3F46] space-y-1.5">
            <p className="text-[11px] font-semibold text-[#475569] dark:text-[#A1A1AA]">
              Vị trí hiện tại của bạn
            </p>
            {selfVipVisual.showNeonCover ? (
              <div className={`rounded-lg p-[2px] transition-all ${selfVipVisual.neonCoverMeta.cardRimWrapClass}`}>
                {selfRowInner}
              </div>
            ) : (
              selfRowInner
            )}
          </div>
        );
      })()}
    </div>
  );
}
