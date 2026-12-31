import { useCallback, useEffect, useRef, useState } from 'react';
import { Anchor, ShoppingBag } from 'lucide-react';
import { ESSAY_TOWN_FISH_TYPES, ESSAY_TOWN_MAX_FISH_PER_DAY } from '../../constants/essayTownData';

// ==========================================
// ESSAYTOWN v2 ZONE 3 PIER FISHING MINIGAME
// - Uses requestAnimationFrame (zero setInterval)
// - Server-authoritative weighted cast + single-use reel token
// - Feeds fresh catches directly into Quán Sushi & Hải Sản and Tàu Hàng Xuất Khẩu
// - Zero passive coins (sell fish or craft sushi to earn Xu)
// Zero em-dash policy in all strings.
// ==========================================

function FishIcon({ fishId, size = 48 }) {
  const color = ESSAY_TOWN_FISH_TYPES[fishId]?.color || '#38bdf8';
  if (fishId === 'fish_lobster') {
    return (
      <svg viewBox="0 0 64 40" width={size} height={Math.round(size * 0.625)} aria-hidden="true">
        <ellipse cx="32" cy="22" rx="18" ry="10" fill={color} stroke="#4e342e" strokeWidth="2.4" />
        <path d="M14 22 L4 15 L6 22 L4 29 Z" fill="#f97316" stroke="#4e342e" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M46 17 Q56 8 59 15 Q54 20 48 20 Z" fill="#fb923c" stroke="#4e342e" strokeWidth="2" />
        <path d="M46 27 Q56 36 59 29 Q54 24 48 24 Z" fill="#fb923c" stroke="#4e342e" strokeWidth="2" />
        <line x1="25" y1="13" x2="25" y2="31" stroke="#9a3412" strokeWidth="2" />
        <line x1="33" y1="12" x2="33" y2="32" stroke="#9a3412" strokeWidth="2" />
        <circle cx="42" cy="19" r="2.2" fill="#4e342e" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 40" width={size} height={Math.round(size * 0.625)} aria-hidden="true">
      <polygon points="18,20 4,10 8,20 4,30" fill={color} stroke="#4e342e" strokeWidth="2.4" strokeLinejoin="round" />
      <ellipse cx="34" cy="20" rx="20" ry="12" fill={color} stroke="#4e342e" strokeWidth="2.5" />
      <path d="M28 8 Q35 2 41 9 Z" fill="#fde68a" stroke="#4e342e" strokeWidth="1.8" strokeLinejoin="round" />
      <ellipse cx="36" cy="24" rx="12" ry="5" fill="#fffdf7" opacity="0.45" />
      <path d="M42 13 Q37 20 42 27" fill="none" stroke="#4e342e" strokeWidth="1.6" />
      <circle cx="46" cy="17.5" r="2.5" fill="#ffffff" stroke="#4e342e" strokeWidth="1.4" />
      <circle cx="46.8" cy="17.5" r="1.2" fill="#4e342e" />
    </svg>
  );
}

export default function EssayTownFishingModal({
  busy = false,
  onCast = null,
  onOpenShop = null,
  onReel = null,
  profile = null
}) {
  const [phase, setPhase] = useState('idle'); // 'idle' | 'waiting' | 'biting' | 'result'
  const [activeCast, setActiveCast] = useState(null); // { castId, fish }
  const [cursor, setCursor] = useState(0.5);
  const [zoneStart, setZoneStart] = useState(0.35);
  const [result, setResult] = useState(null);
  const [errMsg, setErrMsg] = useState('');
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const waitTimerRef = useRef(null);
  const rafRef = useRef(null);
  const cursorRef = useRef(0.5);
  const dirRef = useRef(1);
  const lastFrameRef = useRef(0);

  const inventory = profile?.inventory || {};
  const catchesToday = profile?.fishingLog?.date === today ? Number(profile.fishingLog.count || 0) : 0;
  const maxCatches = ESSAY_TOWN_MAX_FISH_PER_DAY;
  const fishList = Object.values(ESSAY_TOWN_FISH_TYPES);

  const stopLoops = useCallback(() => {
    if (waitTimerRef.current) {
      clearTimeout(waitTimerRef.current);
      waitTimerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => () => stopLoops(), [stopLoops]);

  useEffect(() => {
    if (phase !== 'biting' || !activeCast?.fish) return undefined;
    const speed = Number(activeCast.fish.speed || 1.0);
    lastFrameRef.current = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;
      let next = cursorRef.current + dirRef.current * speed * dt;
      if (next >= 1) {
        next = 1;
        dirRef.current = -1;
      } else if (next <= 0) {
        next = 0;
        dirRef.current = 1;
      }
      cursorRef.current = next;
      setCursor(next);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [phase, activeCast]);

  const startCast = useCallback(async () => {
    if (busy || phase === 'waiting' || phase === 'biting') return;
    setErrMsg('');
    setResult(null);
    stopLoops();
    const data = await onCast?.();
    if (!data?.ok || !data?.castId || !data?.fish) {
      setErrMsg(data?.error || 'Không thể thả câu lúc này.');
      setPhase('idle');
      return;
    }
    const zw = Number(data.fish.zoneWidth || 0.28);
    const start = Math.max(0.08, Math.min(0.92 - zw, 0.14 + Math.random() * (0.72 - zw)));
    setZoneStart(start);
    setActiveCast({ castId: data.castId, fish: data.fish });
    cursorRef.current = 0.05;
    dirRef.current = 1;
    setCursor(0.05);
    setPhase('waiting');
    const delayMs = 900 + Math.floor(Math.random() * 700);
    waitTimerRef.current = setTimeout(() => {
      setPhase('biting');
    }, delayMs);
  }, [busy, phase, onCast, stopLoops]);

  const doReel = useCallback(async () => {
    if (phase !== 'biting' || !activeCast?.castId) return;
    stopLoops();
    const zw = Number(activeCast.fish.zoneWidth || 0.28);
    const zoneEnd = zoneStart + zw;
    const center = zoneStart + zw / 2;
    const perfectHalf = zw * 0.18;
    const pos = cursorRef.current;
    let hitQuality = 'miss';
    if (Math.abs(pos - center) <= perfectHalf) hitQuality = 'perfect';
    else if (pos >= zoneStart && pos <= zoneEnd) hitQuality = 'good';

    const data = await onReel?.(activeCast.castId, hitQuality);
    if (!data?.ok) {
      setErrMsg(data?.error || 'Lượt câu bị gián đoạn.');
      setActiveCast(null);
      setPhase('idle');
      return;
    }
    setResult(data);
    setActiveCast(null);
    setPhase('result');
  }, [phase, activeCast, zoneStart, onReel, stopLoops]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (phase === 'idle' || phase === 'result') startCast();
        else if (phase === 'biting') doReel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, startCast, doReel]);

  const zw = Number(activeCast?.fish?.zoneWidth || 0.28);
  const perfectStart = zoneStart + zw * 0.32;
  const perfectWidth = zw * 0.36;

  return (
    <div className="space-y-4 text-xs text-[#4e342e]">
      {/* Basket & Daily Quota */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {fishList.map(f => (
            <span
              key={f.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border-2 border-[#4e342e]/20 font-extrabold"
            >
              <FishIcon fishId={f.id} size={22} />
              <span>{f.label.split(' ').slice(0, 2).join(' ')}:</span>
              <strong className="text-[#0369a1] tabular-nums">{Number(inventory[f.id] || 0)}</strong>
            </span>
          ))}
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#e0f2fe] border border-[#0369a1] font-extrabold text-[#0c4a6e] tabular-nums">
          <Anchor className="w-3.5 h-3.5" /> {catchesToday}/{maxCatches} lượt hôm nay
        </span>
      </div>

      {/* Illustrated Pier Water Scene */}
      <div className="relative rounded-2xl overflow-hidden border-2 border-[#4e342e] bg-[#bae6fd] shadow-inner">
        <svg viewBox="0 0 600 185" className="block w-full h-auto" aria-label="Cầu cảng câu cá EssayTown">
          <rect x="0" y="0" width="600" height="72" fill="#e0f2fe" />
          <circle cx="520" cy="36" r="22" fill="#fef08a" stroke="#f59e0b" strokeWidth="2" />
          <rect x="0" y="68" width="600" height="117" fill="#38bdf8" />
          <path d="M0 78 Q75 68 150 78 T300 78 T450 78 T600 78 V185 H0 Z" fill="#0ea5e9" opacity="0.45" />
          <path d="M0 105 Q90 95 180 105 T360 105 T600 105 V185 H0 Z" fill="#0284c7" opacity="0.32" />
          {/* Wooden pier edge */}
          <rect x="0" y="54" width="142" height="18" rx="4" fill="#b45309" stroke="#4e342e" strokeWidth="2.5" />
          <rect x="108" y="68" width="14" height="54" rx="2" fill="#78350f" stroke="#4e342e" strokeWidth="2" />
          {/* Fishing rod & line */}
          <line x1="118" y1="54" x2="295" y2="16" stroke="#78350f" strokeWidth="4.5" strokeLinecap="round" />
          <line
            x1="295"
            y1="16"
            x2="310"
            y2={phase === 'biting' ? 116 : phase === 'waiting' ? 92 : 76}
            stroke="#fffdf7"
            strokeWidth="1.8"
          />
          {/* Water ripples & bobber */}
          <ellipse cx="310" cy="108" rx={phase === 'biting' ? 42 : 24} ry={phase === 'biting' ? 11 : 6} fill="none" stroke="#ffffff" strokeWidth="2.2" opacity="0.8" />
          <g transform={`translate(310, ${phase === 'biting' ? 116 : phase === 'waiting' ? 94 : 78})`}>
            <circle cx="0" cy="0" r="10" fill="#ef4444" stroke="#4e342e" strokeWidth="2.2" />
            <path d="M-10 0 A10 10 0 0 0 10 0 Z" fill="#fffdf7" stroke="#4e342e" strokeWidth="2" />
          </g>
          {/* Fish silhouette underwater */}
          {(phase === 'waiting' || phase === 'biting') && (
            <g transform={`translate(${phase === 'biting' ? 316 : 395}, ${phase === 'biting' ? 128 : 138}) scale(-1, 1)`} opacity={phase === 'biting' ? 0.92 : 0.45}>
              <ellipse cx="0" cy="0" rx="28" ry="12" fill="#0c4a6e" />
              <polygon points="-24,0 -40,-10 -36,0 -40,10" fill="#0c4a6e" />
            </g>
          )}
          {phase === 'biting' && (
            <g transform="translate(310, 56)">
              <rect x="-56" y="-17" width="112" height="32" rx="16" fill="#fde047" stroke="#4e342e" strokeWidth="2.5" />
              <text x="0" y="4" textAnchor="middle" fontSize="14" fontWeight="900" fill="#4e342e">CẮN CÂU! KÉO!</text>
            </g>
          )}
        </svg>
      </div>

      {errMsg && (
        <div className="p-2.5 rounded-xl bg-rose-100 border border-rose-400 text-rose-800 font-bold text-center">
          {errMsg}
        </div>
      )}

      {/* Timing Bar while biting */}
      {phase === 'biting' && activeCast?.fish && (
        <div className="space-y-2.5">
          <div className="relative h-9 rounded-full bg-slate-800 border-[3px] border-[#4e342e] overflow-hidden">
            {/* Green catch zone */}
            <div
              className="absolute top-0 bottom-0 bg-emerald-400/90 border-x-2 border-emerald-900"
              style={{ left: `${zoneStart * 100}%`, width: `${zw * 100}%` }}
            />
            {/* Gold perfect center */}
            <div
              className="absolute top-0 bottom-0 bg-yellow-300"
              style={{ left: `${perfectStart * 100}%`, width: `${perfectWidth * 100}%` }}
            />
            {/* Moving hook cursor */}
            <div
              className="absolute top-[-2px] bottom-[-2px] w-3 -ml-1.5 rounded-full bg-white border-[2.5px] border-[#4e342e] shadow-md"
              style={{ left: `${cursor * 100}%` }}
            />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={doReel}
            className="w-full py-3 rounded-2xl bg-[#f59e0b] hover:bg-amber-600 border-2 border-[#4e342e] text-white text-sm font-extrabold shadow-[0_3px_0_#4e342e]"
          >
            Kéo cần ngay! (Phím Space)
          </button>
        </div>
      )}

      {/* Idle / Waiting CTA */}
      {phase === 'idle' && (
        <button
          type="button"
          disabled={busy || catchesToday >= maxCatches}
          onClick={startCast}
          className="w-full py-3 rounded-2xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-45 border-2 border-[#14532d] text-white text-sm font-extrabold shadow-[0_3px_0_#14532d]"
        >
          {catchesToday >= maxCatches ? 'Hết lượt câu hôm nay' : 'Thả câu! (Phím Space)'}
        </button>
      )}
      {phase === 'waiting' && (
        <div className="py-3 rounded-2xl bg-[#fef0ca] border-2 border-[#4e342e]/30 text-center font-extrabold text-sm">
          Đang chờ cá cắn câu... chuẩn bị bấm Space / Kéo cần!
        </div>
      )}

      {/* Result Card */}
      {phase === 'result' && result && (
        <div className={`p-4 rounded-2xl border-2 space-y-3 ${result.caught ? 'bg-[#dcfce7] border-[#16a34a]' : 'bg-[#fef3c7] border-[#d97706]'}`}>
          {result.caught ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-white border-2 border-[#4e342e]/20">
                  <FishIcon fishId={result.fish.id} size={58} />
                </div>
                <div>
                  <p className="font-extrabold text-sm text-[#14532d]">
                    {result.hitQuality === 'perfect' ? 'XUẤT SẮC!' : 'TRÚNG RỒI!'} +{result.caughtQty} {result.fish.label}
                  </p>
                  <p className="text-[11px] font-bold text-[#166534]">
                    {result.fish.rarityLabel} · Bán ngay: {result.fish.sellPrice} Xu/con (0 Xu tự động)
                  </p>
                  <p className="text-[11px] text-[#5d4037]">
                    Dùng làm nguyên liệu cho <strong>Quán Sushi &amp; Hải Sản</strong> hoặc <strong>Tàu Hàng Xuất Khẩu</strong>!
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="font-extrabold text-sm text-[#92400e] text-center">
              Trượt nhịp rồi! {result.fish.label} đã vùng khỏi lưỡi câu. Thử lại nhé!
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || catchesToday >= maxCatches}
              onClick={startCast}
              className="flex-1 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-45 border-2 border-[#14532d] text-white font-extrabold"
            >
              Câu tiếp (Space)
            </button>
            {onOpenShop && (
              <button
                type="button"
                onClick={onOpenShop}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#fde047] hover:bg-yellow-300 border-2 border-[#4e342e] text-[#4e342e] font-extrabold"
              >
                <ShoppingBag className="w-3.5 h-3.5" /> Mở Cửa Hàng bán cá
              </button>
            )}
          </div>
        </div>
      )}

      {/* Recipe Hint */}
      <div className="p-2.5 rounded-xl bg-[#fffdf7] border border-[#4e342e]/20 text-[11px] font-semibold text-[#5d4037] flex flex-wrap gap-x-4 gap-y-1">
        <span><strong>Tàu Hàng Xuất Khẩu:</strong> 2x Cá Thu Tươi → Thùng Cá Xuất Khẩu (72 Xu)</span>
        <span><strong>Quán Sushi &amp; Hải Sản:</strong> 2x Cá Hồi Đại Dương → Khay Sushi Cá Hồi (88 Xu)</span>
      </div>
    </div>
  );
}
