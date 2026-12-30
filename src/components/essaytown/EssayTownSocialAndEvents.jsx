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
  ShoppingBag,
  Sparkles,
  Star,
  Trophy,
  Truck,
  UserPlus,
  Users
} from 'lucide-react';
import {
  ESSAY_TOWN_CHAINS,
  ESSAY_TOWN_PRODUCTS,
  ESSAY_TOWN_WARDROBE
} from '../../constants/essayTownData';
import { ChibiAvatarSvg } from './EssayTownIsoMap';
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
      <p className="text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA]">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {list.map(item => {
          const isOwned = !item.cost || owned.includes(`${group}:${item.id}`);
          const active = draft[field] === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setDraft(prev => ({ ...prev, [field]: item.id }))}
              className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                active
                  ? 'bg-sky-50 dark:bg-sky-950/50 border-[#0369A1] dark:border-[#38BDF8] text-[#0369A1] dark:text-[#38BDF8]'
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
    <div className="bg-white dark:bg-[#18181B] rounded-xl border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
      <div className="md:col-span-4 flex flex-col items-center justify-center gap-3 p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A]">
        <ChibiAvatarSvg avatar={draft} size={116} />
        <div className="flex gap-2">
          {['female', 'male'].map(g => (
            <button
              key={g}
              type="button"
              onClick={() => setDraft(prev => ({ ...prev, gender: g }))}
              className={`px-3 py-1 rounded-md text-xs font-bold border ${
                draft.gender === g
                  ? 'bg-[#0369A1] text-white border-[#0369A1]'
                  : 'bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
              }`}
            >
              {g === 'female' ? 'Nữ' : 'Nam'}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={busy || profile.coins < totalCost}
          onClick={() => onSaveAvatar(draft)}
          className="w-full py-2 px-3 rounded-md bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-xs font-bold"
        >
          {totalCost > 0 ? `Mua & Mặc (${totalCost} Xu)` : 'Lưu tạo hình nhân vật'}
        </button>
      </div>
      <div className="md:col-span-8 space-y-3.5">
        {renderChoices('Tông da', 'skin', 'skin', ESSAY_TOWN_WARDROBE.skins)}
        {renderChoices('Kiểu tóc', 'hairStyle', 'hairStyle', ESSAY_TOWN_WARDROBE.hairStyles)}
        {renderChoices('Màu tóc', 'hairColor', 'hairColor', ESSAY_TOWN_WARDROBE.hairColors)}
        {renderChoices('Trang phục', 'outfit', 'outfit', ESSAY_TOWN_WARDROBE.outfits)}
        {renderChoices('Phụ kiện', 'accessory', 'accessory', ESSAY_TOWN_WARDROBE.accessories)}
      </div>
    </div>
  );
}

export function EssayTownMarketPanel({ profile, onSellProduct, onUnlockChain, busy }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Sell produce at delivery truck */}
      <div className="bg-white dark:bg-[#18181B] rounded-xl border border-[#E2E8F0] dark:border-[#27272A] p-4 space-y-3">
        <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
          <Truck className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
          Xe tải giao hàng - Bán nông sản kiếm Xu
        </h3>
        <div className="space-y-2">
          {Object.values(ESSAY_TOWN_PRODUCTS).map(prod => {
            const qty = Number(profile.inventory?.[prod.id] || 0);
            return (
              <div key={prod.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs">
                <div>
                  <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{prod.label}</p>
                  <p className="text-[#475569] dark:text-[#A1A1AA]">Tồn kho: <strong>{qty}</strong> · Giá: {prod.sellPrice} Xu/món</p>
                </div>
                <button
                  type="button"
                  disabled={busy || qty < 1}
                  onClick={() => onSellProduct(prod.id, 1)}
                  className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 disabled:opacity-45 text-white font-bold"
                >
                  Bán 1 (+{prod.sellPrice} Xu)
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Unlock new factory chains */}
      <div className="bg-white dark:bg-[#18181B] rounded-xl border border-[#E2E8F0] dark:border-[#27272A] p-4 space-y-3">
        <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
          <ShoppingBag className="w-4 h-4 text-emerald-600" />
          Mở khóa Chuỗi nhà máy &amp; Bài luận mới
        </h3>
        <div className="space-y-2.5">
          {ESSAY_TOWN_CHAINS.map(ch => {
            const unlocked = profile.unlockedChains.includes(ch.id);
            return (
              <div key={ch.id} className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">{ch.shortTitle}</p>
                  <p className="text-[#475569] dark:text-[#A1A1AA]">{ch.sentences.length} câu dịch IELTS · {ch.topic}</p>
                </div>
                {unlocked ? (
                  <span className="px-2.5 py-1 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 font-bold shrink-0">
                    Đã mở khóa
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy || profile.coins < ch.unlockCost}
                    onClick={() => onUnlockChain(ch.id)}
                    className="px-3 py-1.5 rounded-md bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-45 text-white font-bold shrink-0"
                  >
                    Mở ({ch.unlockCost} Xu)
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

export function EssayTownEssayBookPanel({ chains = ESSAY_TOWN_CHAINS, profile, onRewriteSentence }) {
  const effectiveChains = Array.isArray(chains) && chains.length > 0 ? chains : ESSAY_TOWN_CHAINS;
  return (
    <div className="space-y-4">
      {effectiveChains.filter(c => profile.unlockedChains.includes(c.id)).map(chain => (
        <div key={chain.id} className="bg-white dark:bg-[#18181B] rounded-xl border border-[#E2E8F0] dark:border-[#27272A] p-4 space-y-3">
          <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
            {chain.title}
          </h3>
          <div className="space-y-2 text-xs">
            {chain.sentences.map(s => {
              const sc = Number(profile.sentenceScores?.[s.id] || 0);
              const txt = profile.sentenceTexts?.[s.id] || '';
              return (
                <div key={s.id} className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-[#475569] dark:text-[#A1A1AA]">
                      {s.section} · Câu {s.order}: {s.vi}
                    </p>
                    <p className="text-[#0F172A] dark:text-[#FAFAFA]">
                      {txt || <span className="italic text-[#475569] dark:text-[#A1A1AA]">(Chưa dịch)</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2 py-0.5 rounded bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] font-bold tabular-nums text-[#0F172A] dark:text-[#FAFAFA]">
                      {sc}/10 Xu
                    </span>
                    {sc < 10 && (
                      <button
                        type="button"
                        onClick={() => onRewriteSentence(chain.id, s.id)}
                        className="px-2.5 py-1 rounded-md bg-[#0369A1] hover:bg-[#075985] text-white font-semibold"
                      >
                        {sc === 0 ? 'Dịch ngay' : 'Viết lại'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function EssayTownFriendsPanel({
  busy,
  friends = [],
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
    <div className="bg-white dark:bg-[#18181B] rounded-xl border border-[#E2E8F0] dark:border-[#27272A] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#27272A]">
        <div>
          <p className="text-xs font-semibold text-[#475569] dark:text-[#A1A1AA]">Mã kết bạn thị trấn của bạn</p>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-lg font-bold font-mono text-[#0369A1] dark:text-[#38BDF8]">{profile.friendCode}</span>
            <button
              type="button"
              onClick={() => onCopyCode(profile.friendCode)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA]"
            >
              <Copy className="w-3.5 h-3.5" /> Sao chép
            </button>
          </div>
        </div>
        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={friendCodeInput}
            onChange={e => setFriendCodeInput(e.target.value.toUpperCase())}
            placeholder="Nhập mã VD: ET-7K9P"
            className="px-3 py-2 rounded-md border border-[#CBD5E1] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] text-xs font-mono text-[#0F172A] dark:text-[#FAFAFA]"
          />
          <button
            type="submit"
            disabled={busy || !friendCodeInput.trim()}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-md bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-xs font-bold shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" /> Kết bạn
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {friends.map(fr => (
          <div key={fr.friendCode} className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#09090B] border border-[#E2E8F0] dark:border-[#27272A] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <ChibiAvatarSvg avatar={fr.avatar} size={46} className="shrink-0" />
              <div className="min-w-0 text-xs space-y-0.5">
                <p className="font-bold text-[#0F172A] dark:text-[#FAFAFA] truncate">
                  {fr.displayName} {fr.isNpc ? '' : ''}
                </p>
                <p className="font-mono text-[#0369A1] dark:text-[#38BDF8]">{fr.friendCode} · Lv.{fr.townLevel}</p>
                <p className="text-[#475569] dark:text-[#A1A1AA] inline-flex flex-wrap items-center gap-x-2">
                  <span className="inline-flex items-center gap-0.5"><Factory className="w-3 h-3" /> {fr.factoriesCount} xưởng</span>
                  <span className="inline-flex items-center gap-0.5"><Coins className="w-3 h-3" /> {fr.totalCoins}</span>
                  <span>TB: {fr.avgScore}/10</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onVisitTown(fr.friendCode)}
              className="px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-bold shrink-0"
            >
              Đi thăm
            </button>
          </div>
        ))}
      </div>
      <p className="text-xs text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1.5">
        <Users className="w-3.5 h-3.5 shrink-0" />
        <span>Tích hợp sẵn 2 nông trại mẫu NPC (ET-DEMO1, ET-DEMO2). Ghé thăm &amp; tặng sao nhận +5 Xu/bạn/ngày (tối đa 5 bạn/ngày).</span>
      </p>
    </div>
  );
}

export function EssayTownTournamentPanel({
  busy,
  chains = ESSAY_TOWN_CHAINS,
  isStaff,
  onCreateTournament,
  onFinalizeTournament,
  onSetStatus,
  onStartTournament,
  onSubmitTournamentSentence,
  tournaments = []
}) {
  const effectiveChains = Array.isArray(chains) && chains.length > 0 ? chains : ESSAY_TOWN_CHAINS;
  const [selectedId, setSelectedId] = useState(tournaments[0]?.id || '');
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('Đấu Giải Mùa Thu Hoạch - Tuần 1');
  const [newChainId, setNewChainId] = useState('tomato_education');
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
        <div className="bg-white dark:bg-[#18181B] rounded-xl border border-[#E2E8F0] dark:border-[#27272A] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FAFAFA] flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                Bảng điều khiển Hội trưởng (Admin / Giáo viên)
              </h3>
              <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                Mở giải 1-2 tuần/lần · Server ghi nhận thời gian bắt đầu · Yêu cầu TB ≥ 7.0/10 Xu &amp; khóa paste.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreate(v => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" /> {showCreate ? 'Đóng form' : 'Tạo Giải Đấu Mới'}
            </button>
          </div>

          {showCreate && (
            <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[#E2E8F0] dark:border-[#27272A] text-xs">
              <div className="space-y-1">
                <label className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">Tên giải đấu</label>
                <input value={newTitle} onChange={e => setNewTitle(e.target.value)} className="w-full px-3 py-2 rounded-md border border-[#CBD5E1] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA]" />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">Chuỗi bài luận có sẵn</label>
                <select value={newChainId} onChange={e => setNewChainId(e.target.value)} className="w-full px-3 py-2 rounded-md border border-[#CBD5E1] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B] text-[#0F172A] dark:text-[#FAFAFA]">
                  {effectiveChains.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-4 gap-2 md:col-span-2">
                <div>
                  <label className="font-bold block mb-1">Số ngày</label>
                  <input type="number" min={1} max={60} value={newDuration} onChange={e => setNewDuration(e.target.value)} className="w-full px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Hạng 1 (Xu)</label>
                  <input type="number" min={0} value={rank1Prize} onChange={e => setRank1Prize(e.target.value)} className="w-full px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Hạng 2 (Xu)</label>
                  <input type="number" min={0} value={rank2Prize} onChange={e => setRank2Prize(e.target.value)} className="w-full px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Hạng 3 (Xu)</label>
                  <input type="number" min={0} value={rank3Prize} onChange={e => setRank3Prize(e.target.value)} className="w-full px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B]" />
                </div>
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="font-bold text-[#0F172A] dark:text-[#FAFAFA]">Hoặc dán bài luận mới (mỗi dòng: Câu Việt | Câu mẫu Anh)</label>
                <textarea rows={2} value={customEssay} onChange={e => setCustomEssay(e.target.value)} placeholder="Để trống nếu dùng chuỗi bài luận có sẵn ở trên..." className="w-full px-3 py-2 rounded-md border border-[#CBD5E1] dark:border-[#27272A] bg-[#F8FAFC] dark:bg-[#09090B]" />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-md bg-[#0F766E] hover:bg-[#115E59] text-white font-bold">
                  Phát động Giải Đấu Ngay
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {tournaments.length === 0 ? (
        <div className="p-6 rounded-xl bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A] text-center text-xs text-[#475569] dark:text-[#A1A1AA]">
          Chưa có giải đấu nào được mở. {isStaff ? 'Bấm "Tạo Giải Đấu Mới" ở trên để chạy thử!' : 'Hãy chờ Hội trưởng phát động giải tiếp theo.'}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {tournaments.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => { setSelectedId(t.id); setActiveSentenceId(''); setLastGrade(null); }}
                className={`px-3 py-1.5 rounded-md border text-xs font-bold ${
                  activeT?.id === t.id
                    ? 'bg-[#0369A1] text-white border-[#0369A1]'
                    : 'bg-white dark:bg-[#18181B] text-[#0F172A] dark:text-[#FAFAFA] border-[#E2E8F0] dark:border-[#27272A]'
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
                  <h4 className="text-base font-bold text-[#0F172A] dark:text-[#FAFAFA]">{activeT.title}</h4>
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
                    Thưởng: Hạng 1 ({activeT.prizes?.rank1} Xu) · Hạng 2 ({activeT.prizes?.rank2} Xu) · Hạng 3 ({activeT.prizes?.rank3} Xu) · Hoàn thành ({activeT.prizes?.participation} Xu)
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {isStaff && !activeT.finalized && (
                    <>
                      <button
                        type="button"
                        onClick={() => onSetStatus(activeT.id, activeT.status === 'active' ? 'paused' : 'active')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E2E8F0] dark:border-[#27272A] text-xs font-semibold"
                      >
                        {activeT.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{activeT.status === 'active' ? 'Tạm dừng' : 'Mở lại'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onFinalizeTournament(activeT.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                      >
                        <Award className="w-3.5 h-3.5" /> Tổng kết &amp; Phát thưởng
                      </button>
                    </>
                  )}
                  {!activeT.myEntry && activeT.status === 'active' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onStartTournament(activeT.id)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-md bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Vào Đấu Giải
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

              {/* Live Tournament Leaderboard */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase text-[#475569] dark:text-[#A1A1AA] flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-500" />
                  Bảng Xếp Hạng trực tiếp (cần hoàn thành 100% &amp; TB ≥ {activeT.minAvgScore}/10)
                </p>
                {activeT.leaderboard.length === 0 ? (
                  <p className="text-xs text-[#475569] dark:text-[#A1A1AA] italic">Chưa có thí sinh tham gia.</p>
                ) : (
                  <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#27272A] rounded-lg">
                    <table className="w-full text-xs">
                      <thead className="bg-[#F8FAFC] dark:bg-[#09090B] text-left">
                        <tr>
                          <th className="p-2.5">Hạng</th>
                          <th className="p-2.5">Nông dân</th>
                          <th className="p-2.5">Tiến độ</th>
                          <th className="p-2.5">TB Xu</th>
                          <th className="p-2.5">Thời gian</th>
                          <th className="p-2.5">Thưởng</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                        {activeT.leaderboard.map(row => (
                          <tr key={row.username} className={row.isMe ? 'bg-sky-50/50 dark:bg-sky-950/20' : ''}>
                            <td className="p-2.5 font-bold">{row.rank ? `#${row.rank}` : 'Chưa đủ ĐK'}</td>
                            <td className="p-2.5 font-semibold">{row.displayName}</td>
                            <td className="p-2.5 tabular-nums">{row.completedCount}/{row.totalSentences}</td>
                            <td className="p-2.5 tabular-nums font-bold">{row.avgScore}/10</td>
                            <td className="p-2.5 tabular-nums">{formatElapsedMs(row.elapsedMs)}</td>
                            <td className="p-2.5 font-semibold">
                              {row.rewardPaid ? `Đã nhận +${row.rewardCoins} Xu` : (row.eligible ? 'Đủ ĐK nhận' : '-')}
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
