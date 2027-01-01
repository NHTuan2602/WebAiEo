import { useState } from 'react';
import {
  Award,
  BookOpen,
  Coins,
  Copy,
  Factory,
  Pause,
  Play,
  Plus,
  Sparkles,
  Sprout,
  Star,
  Trophy,
  UserPlus,
  Users
} from 'lucide-react';
import {
  ESSAY_TOWN_ESSAYS,
  ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY,
  ESSAY_TOWN_WARDROBE
} from '../../constants/essayTownData';
import EssayTownTranslationPanel from './EssayTownTranslationPanel';

function formatElapsedMs(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '-';
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}p ${String(s).padStart(2, '0')}s`;
}

export function EssayTownWardrobePanel({ profile, onSaveAvatar, busy }) {
  const [draft, setDraft] = useState(() => ({ ...profile.avatar }));
  const owned = profile.ownedItems || [];

  const getCost = (group, list, id) => {
    const found = list.find(x => x.id === id);
    if (!found || !found.cost) return 0;
    return owned.includes(`${group}:${id}`) ? 0 : found.cost;
  };

  const totalCost =
    getCost('skin', ESSAY_TOWN_WARDROBE.skins, draft.skin) +
    getCost('hairStyle', ESSAY_TOWN_WARDROBE.hairStyles, draft.hairStyle) +
    getCost('hairColor', ESSAY_TOWN_WARDROBE.hairColors, draft.hairColor) +
    getCost('outfit', ESSAY_TOWN_WARDROBE.outfits, draft.outfit) +
    getCost('accessory', ESSAY_TOWN_WARDROBE.accessories, draft.accessory);

  const renderChoices = (title, group, field, list) => (
    <div className="space-y-1.5">
      <p className="text-xs font-bold text-[#4e342e] dark:text-[#FAFAFA]">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {list.map(item => {
          const isOwned = !item.cost || owned.includes(`${group}:${item.id}`);
          const active = draft[field] === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setDraft(prev => ({ ...prev, [field]: item.id }))}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                active
                  ? 'bg-[#fef0ca] dark:bg-sky-950/50 border-[#4e342e] dark:border-[#38BDF8] text-[#4e342e] dark:text-[#38BDF8]'
                  : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]'
              }`}
            >
              {item.hex && <span className="w-3 h-3 rounded-full border border-slate-400" style={{ backgroundColor: item.hex }} />}
              <span>{item.label}</span>
              {!isOwned && <span className="text-amber-700 dark:text-amber-300">({item.cost} Xu)</span>}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
      <div className="md:col-span-4 flex flex-col items-center justify-center gap-3 p-4 rounded-xl bg-[#fff8e7] dark:bg-[#09090B] border border-[#4e342e]/20 dark:border-[#27272A]">
        <div className="w-24 h-24 rounded-2xl bg-[#fef0ca] border-2 border-[#4e342e]/30 flex items-center justify-center text-[#92400e] font-extrabold text-3xl">
          T
        </div>
        <div className="flex gap-2">
          {['female', 'male'].map(g => (
            <button
              key={g}
              type="button"
              onClick={() => setDraft(prev => ({ ...prev, gender: g }))}
              className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                draft.gender === g
                  ? 'bg-[#0369A1] text-white border-[#0369A1]'
                  : 'bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
              }`}
            >
              {g === 'female' ? 'Female' : 'Male'}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={busy || profile.coins < totalCost}
          onClick={() => onSaveAvatar(draft)}
          className="w-full py-2 px-3 rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-xs font-bold"
        >
          {totalCost > 0 ? `Buy & Equip (${totalCost} Coins)` : 'Save Character'}
        </button>
      </div>
      <div className="md:col-span-8 space-y-3.5">
        {renderChoices('Skin Tone', 'skin', 'skin', ESSAY_TOWN_WARDROBE.skins)}
        {renderChoices('Hair Style', 'hairStyle', 'hairStyle', ESSAY_TOWN_WARDROBE.hairStyles)}
        {renderChoices('Hair Color', 'hairColor', 'hairColor', ESSAY_TOWN_WARDROBE.hairColors)}
        {renderChoices('Outfit', 'outfit', 'outfit', ESSAY_TOWN_WARDROBE.outfits)}
        {renderChoices('Accessory', 'accessory', 'accessory', ESSAY_TOWN_WARDROBE.accessories)}
      </div>
    </div>
  );
}

export function EssayTownEssayBookPanel({
  busy = false,
  chains = ESSAY_TOWN_ESSAYS,
  onDeliverOrder = null,
  onRewriteSentence = null,
  onUnlockEssay = null,
  profile = null
}) {
  const effectiveEssays = Array.isArray(chains) && chains.length > 0 ? chains : ESSAY_TOWN_ESSAYS;
  const unlockedSet = new Set(profile?.unlockedEssays || ['z1_e01_education']);
  const completedSet = new Set(profile?.completedEssays || []);

  return (
    <div className="space-y-3.5">
      <div className="p-3 rounded-xl bg-[#fff8e7] dark:bg-amber-950/20 border border-amber-300/70 text-xs text-[#4e342e] dark:text-[#FAFAFA]">
        <strong>Town 1 (15/15 Essays):</strong> Each completed essay unlocks a new Factory or Villager house. Finish all Town 1 essays to unlock Road Trip travel to Town 2.
      </div>
      {effectiveEssays.map(essay => {
        const isUnlocked = unlockedSet.has(essay.id);
        const isDelivered = completedSet.has(essay.id);
        const prog = essay.progress || {
          scoredCount: (essay.sentences || []).filter(s => Number(profile?.sentenceScores?.[s.id] || 0) > 0).length,
          total: (essay.sentences || []).length,
          allDone: false
        };
        const canDeliver = isUnlocked && !isDelivered && prog.scoredCount === prog.total && prog.total > 0;

        return (
          <div
            key={essay.id}
            className={`rounded-xl border p-4 space-y-2.5 text-xs ${
              isDelivered
                ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/60'
                : isUnlocked
                ? 'bg-white dark:bg-[#18181B] border-[#4e342e]/25 dark:border-[#27272A]'
                : 'bg-[#F8FAFC] dark:bg-[#09090B] border-[#E2E8F0] dark:border-[#27272A] opacity-85'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 font-extrabold text-sm text-[#4e342e] dark:text-[#FAFAFA]">
                  <BookOpen className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                  <span>{essay.title}</span>
                </div>
                <p className="text-[#475569] dark:text-[#A1A1AA]">
                  Progress: <strong>{prog.scoredCount}/{prog.total}</strong> sentences · Delivery reward: <strong>+{essay.deliverRewardCoins} Coins</strong>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isDelivered ? (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 border border-emerald-400 text-emerald-800 font-extrabold">
                    Completed
                  </span>
                ) : canDeliver ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onDeliverOrder?.(essay.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white font-extrabold"
                  >
                    Deliver Order &amp; Lv.{essay.level}
                  </button>
                ) : !isUnlocked ? (
                  <button
                    type="button"
                    disabled={busy || Number(profile?.coins || 0) < essay.unlockCost}
                    onClick={() => onUnlockEssay?.(essay.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-45 text-white font-extrabold"
                  >
                    Unlock ({essay.unlockCost} Coins)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const nextS = (essay.sentences || []).find(s => Number(profile?.sentenceScores?.[s.id] || 0) < 10) || essay.sentences?.[0];
                      if (nextS) onRewriteSentence?.(essay.id, nextS.id);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0369A1] hover:bg-[#075985] text-white font-bold"
                  >
                    Continue
                  </button>
                )}
              </div>
            </div>

            {isUnlocked && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 pt-2 border-t border-[#E2E8F0] dark:border-[#27272A]">
                {(essay.sentences || []).map(s => {
                  const sc = Number(profile?.sentenceScores?.[s.id] || 0);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onRewriteSentence?.(essay.id, s.id)}
                      className="text-left p-2 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] hover:bg-[#fff8e7] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2"
                    >
                      <span className="truncate text-[#0F172A] dark:text-[#FAFAFA]">
                        {s.order}. {s.vi}
                      </span>
                      <span className={`shrink-0 px-1.5 py-0.5 rounded font-bold tabular-nums border ${
                        sc >= 7 ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : sc >= 4 ? 'bg-sky-50 text-[#0369A1] border-sky-300' : sc > 0 ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-white text-slate-500 border-slate-200'
                      }`}>
                        {sc}/10
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function EssayTownFriendsPanel({
  busy,
  friends = [],
  giftQuota = null,
  onAddFriend,
  onCopyCode,
  onVisitTown,
  profile
}) {
  const [friendCodeInput, setFriendCodeInput] = useState('');

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!friendCodeInput.trim()) return;
    const ok = await onAddFriend(friendCodeInput.trim().toUpperCase());
    if (ok) setFriendCodeInput('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
        <div>
          <p className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">Your Town Friend Code</p>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-lg font-extrabold font-mono text-[#0369A1] dark:text-[#38BDF8]">{profile.friendCode}</span>
            <button
              type="button"
              onClick={() => onCopyCode(profile.friendCode)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
          </div>
        </div>
        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={friendCodeInput}
            onChange={e => setFriendCodeInput(e.target.value.toUpperCase())}
            placeholder="Enter code e.g. ET-DEMO1"
            className="px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] text-xs font-mono"
          />
          <button
            type="submit"
            disabled={busy || !friendCodeInput.trim()}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-xs font-bold shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" /> Add Friend
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {friends.map(fr => (
          <div key={fr.friendCode} className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#fef0ca] border-2 border-[#4e342e]/30 flex items-center justify-center shrink-0 text-[#92400e] font-extrabold text-sm">
                {(fr.displayName || 'T').slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 text-xs space-y-0.5">
                <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">{fr.displayName}</p>
                <p className="font-mono text-[#0369A1] dark:text-[#38BDF8]">{fr.friendCode} · Lv.{fr.townLevel} ({fr.completedEssaysCount || 0}/21 essays)</p>
                <p className="text-[#475569] dark:text-[#A1A1AA] inline-flex flex-wrap items-center gap-x-2">
                  <span className="inline-flex items-center gap-0.5"><Factory className="w-3 h-3" /> {fr.factoriesCount} factories</span>
                  <span className="inline-flex items-center gap-0.5"><Coins className="w-3 h-3" /> {fr.totalCoins}</span>
                  <span>Avg: {fr.avgScore}/10</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onVisitTown(fr.friendCode)}
              className="px-3 py-1.5 rounded-lg bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-bold shrink-0"
            >
              Visit
            </button>
          </div>
        ))}
      </div>

      <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
        <Sprout className="w-4 h-4 shrink-0" />
        <span>
          <strong>Private Visit Mode:</strong> View a friend&apos;s town layout without exposing essays or sentence scores. Tap <strong>Gift Seeds</strong> to send 1 seed and receive 1 thank-you seed ({giftQuota?.usedToday || 0}/{giftQuota?.maxPerDay || ESSAY_TOWN_MAX_GIFT_SEEDS_PER_DAY} used today).
        </span>
      </div>
      <p className="text-[11px] text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1.5">
        <Users className="w-3.5 h-3.5 shrink-0" />
        <span>Built-in NPC demo towns: ET-DEMO1 (Lv.2 starter) and ET-DEMO2 (Lv.12 showcase).</span>
      </p>
    </div>
  );
}

export function EssayTownTournamentPanel({
  busy,
  chains = ESSAY_TOWN_ESSAYS,
  isStaff,
  onCreateTournament,
  onFinalizeTournament,
  onSetStatus,
  onStartTournament,
  onSubmitTournamentSentence,
  tournaments = []
}) {
  const effectiveEssays = Array.isArray(chains) && chains.length > 0 ? chains : ESSAY_TOWN_ESSAYS;
  const [selectedId, setSelectedId] = useState(tournaments[0]?.id || '');
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('Harvest Season Tournament - Week 1');
  const [newChainId, setNewChainId] = useState(effectiveEssays[0]?.id || 'z1_e01_education');
  const [newDuration, setNewDuration] = useState(7);
  const [rank1Prize, setRank1Prize] = useState(200);
  const [rank2Prize, setRank2Prize] = useState(120);
  const [rank3Prize, setRank3Prize] = useState(80);
  const [customEssay, setCustomEssay] = useState('');
  const [activeSentenceId, setActiveSentenceId] = useState('');
  const [lastGrade, setLastGrade] = useState(null);

  const activeT = tournaments.find(t => t.id === selectedId) || tournaments[0] || null;
  const currentSentence = activeT
    ? (activeT.sentences.find(s => s.id === activeSentenceId) ||
       activeT.sentences.find(s => !activeT.myEntry?.sentenceScores?.[s.id]) ||
       activeT.sentences[0])
    : null;

  const handleCreate = async (e) => {
    e.preventDefault();
    const ok = await onCreateTournament({
      title: newTitle,
      essayId: newChainId,
      chainId: newChainId,
      durationDays: Number(newDuration) || 7,
      customEssayText: customEssay.trim(),
      status: 'active',
      prizes: { rank1: Number(rank1Prize) || 0, rank2: Number(rank2Prize) || 0, rank3: Number(rank3Prize) || 0, participation: 25 }
    });
    if (ok) {
      setShowCreate(false);
      setCustomEssay('');
    }
  };

  return (
    <div className="space-y-4">
      {isStaff && (
        <div className="bg-[#fff8e7] dark:bg-[#09090B] rounded-xl border border-[#4e342e]/20 dark:border-[#27272A] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#4e342e] dark:text-[#FAFAFA] flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                Host Control Panel (Admin / Teacher)
              </h3>
              <p className="text-xs text-[#6d4c41] dark:text-[#A1A1AA]">
                Server tracks start time · Requires avg &gt;= 7.0/10 Coins &amp; paste disabled.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreate(v => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" /> {showCreate ? 'Close form' : 'New Tournament'}
            </button>
          </div>

          {showCreate && (
            <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[#4e342e]/15 text-xs">
              <div className="space-y-1">
                <label className="font-bold">Tournament Title</label>
                <input value={newTitle} onChange={e => setNewTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#27272A] bg-white dark:bg-[#18181B]" />
              </div>
              <div className="space-y-1">
                <label className="font-bold">Select Essay</label>
                <select value={newChainId} onChange={e => setNewChainId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#27272A] bg-white dark:bg-[#18181B]">
                  {effectiveEssays.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-4 gap-2 md:col-span-2">
                <div>
                  <label className="font-bold block mb-1">Days</label>
                  <input type="number" min={1} max={60} value={newDuration} onChange={e => setNewDuration(e.target.value)} className="w-full px-2 py-1.5 rounded border border-[#CBD5E1] bg-white dark:bg-[#18181B]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">1st (Coins)</label>
                  <input type="number" min={0} value={rank1Prize} onChange={e => setRank1Prize(e.target.value)} className="w-full px-2 py-1.5 rounded border border-[#CBD5E1] bg-white dark:bg-[#18181B]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">2nd (Coins)</label>
                  <input type="number" min={0} value={rank2Prize} onChange={e => setRank2Prize(e.target.value)} className="w-full px-2 py-1.5 rounded border border-[#CBD5E1] bg-white dark:bg-[#18181B]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">3rd (Coins)</label>
                  <input type="number" min={0} value={rank3Prize} onChange={e => setRank3Prize(e.target.value)} className="w-full px-2 py-1.5 rounded border border-[#CBD5E1] bg-white dark:bg-[#18181B]" />
                </div>
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="font-bold">Or paste custom essay (each line: Vietnamese prompt | English model)</label>
                <textarea rows={2} value={customEssay} onChange={e => setCustomEssay(e.target.value)} placeholder="Leave empty to use the selected essay above..." className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white dark:bg-[#18181B]" />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white font-bold">
                  Launch Tournament Now
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {tournaments.length === 0 ? (
        <div className="p-6 rounded-xl bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
          No tournaments yet. {isStaff ? 'Click "New Tournament" above to start one!' : 'Check back soon for the next event.'}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {tournaments.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => { setSelectedId(t.id); setActiveSentenceId(''); setLastGrade(null); }}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold ${
                  activeT?.id === t.id
                    ? 'bg-[#0369A1] text-white border-[#0369A1]'
                    : 'bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-[#27272A]'
                }`}
              >
                {t.title} ({t.status})
              </button>
            ))}
          </div>

          {activeT && (
            <div className="bg-white dark:bg-[#18181B] rounded-xl border border-[#E2E8F0] dark:border-[#27272A] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
                <div>
                  <h4 className="text-base font-bold">{activeT.title}</h4>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                    Prizes: 1st ({activeT.prizes?.rank1} Coins) · 2nd ({activeT.prizes?.rank2} Coins) · 3rd ({activeT.prizes?.rank3} Coins) · Participation ({activeT.prizes?.participation} Coins)
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {isStaff && !activeT.finalized && (
                    <>
                      <button
                        type="button"
                        onClick={() => onSetStatus(activeT.id, activeT.status === 'active' ? 'paused' : 'active')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold"
                      >
                        {activeT.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{activeT.status === 'active' ? 'Pause' : 'Resume'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onFinalizeTournament(activeT.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                      >
                        <Award className="w-3.5 h-3.5" /> Finalize &amp; Pay Prizes
                      </button>
                    </>
                  )}
                  {!activeT.myEntry && activeT.status === 'active' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onStartTournament(activeT.id)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Join Tournament
                    </button>
                  )}
                </div>
              </div>

              {activeT.myEntry && activeT.status === 'active' && currentSentence && (
                <EssayTownTranslationPanel
                  activeSentence={currentSentence}
                  chain={{ id: activeT.id, title: activeT.title, sentences: activeT.sentences }}
                  isGrading={busy}
                  isTournamentMode={true}
                  lastGrade={lastGrade}
                  onSelectSentence={sid => { setActiveSentenceId(sid); setLastGrade(null); }}
                  onSubmitSentence={async (sid, text) => {
                    const res = await onSubmitTournamentSentence(activeT.id, sid, text);
                    if (res) setLastGrade({ grade: res.grade, coinDelta: 0 });
                    return res;
                  }}
                  sentenceScores={activeT.myEntry.sentenceScores}
                  sentenceTexts={activeT.myEntry.sentenceTexts}
                />
              )}

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-500" />
                  Live Leaderboard (requires 100% completion &amp; avg &gt;= {activeT.minAvgScore}/10)
                </p>
                {activeT.leaderboard.length === 0 ? (
                  <p className="text-xs text-[#475569] italic">No participants yet.</p>
                ) : (
                  <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#27272A] rounded-lg">
                    <table className="w-full text-xs">
                      <thead className="bg-[#F8FAFC] dark:bg-[#09090B] text-left">
                        <tr>
                          <th className="p-2.5">Rank</th>
                          <th className="p-2.5">Player</th>
                          <th className="p-2.5">Progress</th>
                          <th className="p-2.5">Avg Coins</th>
                          <th className="p-2.5">Time</th>
                          <th className="p-2.5">Prize</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                        {activeT.leaderboard.map(row => (
                          <tr key={row.username} className={row.isMe ? 'bg-sky-50/50 dark:bg-sky-950/20' : ''}>
                            <td className="p-2.5 font-bold">{row.rank ? `#${row.rank}` : 'Pending'}</td>
                            <td className="p-2.5 font-semibold">{row.displayName}</td>
                            <td className="p-2.5 tabular-nums">{row.completedCount}/{row.totalSentences}</td>
                            <td className="p-2.5 tabular-nums font-bold">{row.avgScore}/10</td>
                            <td className="p-2.5 tabular-nums">{formatElapsedMs(row.elapsedMs)}</td>
                            <td className="p-2.5 font-semibold">
                              {row.rewardPaid ? `Paid +${row.rewardCoins} Coins` : (row.eligible ? 'Eligible' : '-')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
