import { useCallback, useEffect, useRef, useState } from 'react';
import { Anchor, Heart, ShoppingBag } from 'lucide-react';
import { ESSAY_TOWN_FISH_TYPES, ESSAY_TOWN_MAX_FISH_PER_DAY } from '../../constants/essayTownData';
import { ESSAY_TOWN_SPRITES } from './essayTownSprites';

// ==========================================
// ESSAYTOWN v2 WATERCOLOR PIER FISHING MINIGAME
// - Hand-painted watercolor backdrop + real fish .webp sprites
// - 5-10s suspense wait with subtle fake nibbles before bite
// - Multi-hit tug-of-war scaled by species (Mackerel 2 hits -> Lobster 5 hits)
// - Uses requestAnimationFrame + setTimeout (zero setInterval)
// - Server-authoritative cast token & 0 passive coins
// Zero em-dash policy in all strings.
// ==========================================

function FishSprite({ fishId, size = 44, className = '' }) {
  const src = ESSAY_TOWN_SPRITES[fishId];
  const alt = ESSAY_TOWN_FISH_TYPES[fishId]?.label || fishId;
  return (
    <img
      src={src}
      alt={alt}
      className={`object-contain shrink-0 ${className}`}
      style={{ width: size, height: Math.round(size * 0.72) }}
    />
  );
}

export default function EssayTownFishingModal({
  busy = false,
  onCast = null,
  onOpenShop = null,
  onReel = null,
  profile = null
}) {
  const [phase, setPhase] = useState('idle'); // 'idle' | 'casting' | 'waiting' | 'biting' | 'result'
  const [activeCast, setActiveCast] = useState(null); // { castId, fish }
  const [cursor, setCursor] = useState(0.5);
  const [zoneStart, setZoneStart] = useState(0.35);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [nibbleActive, setNibbleActive] = useState(false);
  const [waitSecLabel, setWaitSecLabel] = useState(0);
  const [feedback, setFeedback] = useState(''); // '' | 'early' | 'perfect' | 'good' | 'miss'
  const [splashKey, setSplashKey] = useState(0);
  const [result, setResult] = useState(null);
  const [errMsg, setErrMsg] = useState('');
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const castTimerRef = useRef(null);
  const waitTimerRef = useRef(null);
  const nibbleTimersRef = useRef([]);
  const waitTickRef = useRef(null);
  const feedbackTimerRef = useRef(null);
  const rafRef = useRef(null);
  const cursorRef = useRef(0.05);
  const dirRef = useRef(1);
  const lastFrameRef = useRef(0);
  const hitsRef = useRef(0);
  const missesRef = useRef(0);
  const perfectHitsRef = useRef(0);
  const speedMultRef = useRef(1);

  const inventory = profile?.inventory || {};
  const catchesToday = profile?.fishingLog?.date === today ? Number(profile.fishingLog.count || 0) : 0;
  const maxCatches = ESSAY_TOWN_MAX_FISH_PER_DAY;
  const fishList = Object.values(ESSAY_TOWN_FISH_TYPES);

  const stopLoops = useCallback(() => {
    if (castTimerRef.current) { clearTimeout(castTimerRef.current); castTimerRef.current = null; }
    if (waitTimerRef.current) { clearTimeout(waitTimerRef.current); waitTimerRef.current = null; }
    if (waitTickRef.current) { clearTimeout(waitTickRef.current); waitTickRef.current = null; }
    if (feedbackTimerRef.current) { clearTimeout(feedbackTimerRef.current); feedbackTimerRef.current = null; }
    for (const t of nibbleTimersRef.current) clearTimeout(t);
    nibbleTimersRef.current = [];
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
  }, []);

  useEffect(() => () => stopLoops(), [stopLoops]);

  const flashFeedback = useCallback((kind, ms = 750) => {
    setFeedback(kind);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setFeedback(''), ms);
  }, []);

  const pickNextZoneStart = useCallback((zw) => {
    const min = 0.08;
    const max = Math.max(min, 0.92 - zw);
    return min + Math.random() * (max - min);
  }, []);

  // 60fps oscillating hook cursor during multi-hit tug-of-war
  useEffect(() => {
    if (phase !== 'biting' || !activeCast?.fish) return undefined;
    const baseSpeed = Number(activeCast.fish.speed || 0.9);
    lastFrameRef.current = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;
      const effSpeed = baseSpeed * speedMultRef.current;
      let next = cursorRef.current + dirRef.current * effSpeed * dt;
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
      if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    };
  }, [phase, activeCast]);

  const scheduleWaitCountdown = useCallback((endMs) => {
    const tickWait = () => {
      const remain = Math.max(0, Math.ceil((endMs - Date.now()) / 1000));
      setWaitSecLabel(remain);
      if (remain > 0) {
        waitTickRef.current = setTimeout(tickWait, 400);
      }
    };
    tickWait();
  }, []);

  const startCast = useCallback(async () => {
    if (busy || phase === 'casting' || phase === 'waiting' || phase === 'biting') return;
    setErrMsg('');
    setResult(null);
    setFeedback('');
    setNibbleActive(false);
    stopLoops();

    const data = await onCast?.();
    if (!data?.ok || !data?.castId || !data?.fish) {
      setErrMsg(data?.error || 'Unable to cast line right now.');
      setPhase('idle');
      return;
    }

    const zw = Number(data.fish.zoneWidth || 0.28);
    setZoneStart(pickNextZoneStart(zw));
    setActiveCast({ castId: data.castId, fish: data.fish });
    hitsRef.current = 0;
    missesRef.current = 0;
    perfectHitsRef.current = 0;
    speedMultRef.current = 1;
    setHits(0);
    setMisses(0);
    cursorRef.current = 0.05;
    dirRef.current = 1;
    setCursor(0.05);

    // Phase 1: 450ms casting arc into the turquoise sea
    setPhase('casting');
    castTimerRef.current = setTimeout(() => {
      // Phase 2: 5.0s - 10.0s suspense wait with 1-2 subtle fake nibbles
      const waitMs = 5000 + Math.floor(Math.random() * 5000);
      setPhase('waiting');
      scheduleWaitCountdown(Date.now() + waitMs);

      const n1 = Math.max(1200, Math.floor(waitMs * 0.36));
      nibbleTimersRef.current.push(setTimeout(() => {
        setNibbleActive(true);
        nibbleTimersRef.current.push(setTimeout(() => setNibbleActive(false), 550));
      }, n1));

      if (waitMs >= 7200) {
        const n2 = Math.floor(waitMs * 0.68);
        nibbleTimersRef.current.push(setTimeout(() => {
          setNibbleActive(true);
          nibbleTimersRef.current.push(setTimeout(() => setNibbleActive(false), 550));
        }, n2));
      }

      waitTimerRef.current = setTimeout(() => {
        setNibbleActive(false);
        setWaitSecLabel(0);
        setSplashKey(k => k + 1);
        setPhase('biting');
      }, waitMs);
    }, 450);
  }, [busy, phase, onCast, stopLoops, pickNextZoneStart, scheduleWaitCountdown]);

  const handleEarlyPull = useCallback(() => {
    if (phase !== 'waiting') return;
    flashFeedback('early', 1100);
  }, [phase, flashFeedback]);

  const finishFishing = useCallback(async (castId, finalQuality) => {
    stopLoops();
    const data = await onReel?.(castId, finalQuality);
    if (!data?.ok) {
      setErrMsg(data?.error || 'Fishing session interrupted.');
      setActiveCast(null);
      setPhase('idle');
      return;
    }
    setResult(data);
    setActiveCast(null);
    setPhase('result');
  }, [onReel, stopLoops]);

  const doPullHit = useCallback(() => {
    if (phase !== 'biting' || !activeCast?.fish) return;
    const fish = activeCast.fish;
    const zw = Number(fish.zoneWidth || 0.28);
    const hitsNeeded = Math.max(1, Number(fish.hitsNeeded || 2));
    const maxMisses = Math.max(1, Number(fish.maxMisses || 2));
    const zoneEnd = zoneStart + zw;
    const center = zoneStart + zw / 2;
    const perfectHalf = zw * 0.18;
    const pos = cursorRef.current;

    let hitKind = 'miss';
    if (Math.abs(pos - center) <= perfectHalf) hitKind = 'perfect';
    else if (pos >= zoneStart && pos <= zoneEnd) hitKind = 'good';

    setSplashKey(k => k + 1);

    if (hitKind === 'miss') {
      missesRef.current += 1;
      setMisses(missesRef.current);
      flashFeedback('miss', 750);
      if (missesRef.current > maxMisses) {
        finishFishing(activeCast.castId, 'miss');
        return;
      }
      setZoneStart(pickNextZoneStart(zw));
      return;
    }

    hitsRef.current += 1;
    setHits(hitsRef.current);
    if (hitKind === 'perfect') {
      perfectHitsRef.current += 1;
    }
    flashFeedback(hitKind, 650);

    if (hitsRef.current >= hitsNeeded) {
      const quality = perfectHitsRef.current >= Math.ceil(hitsNeeded / 2) ? 'perfect' : 'good';
      finishFishing(activeCast.castId, quality);
      return;
    }

    // Move catch zone & ramp tug-of-war speed slightly for the next hit
    speedMultRef.current = Math.min(1.45, speedMultRef.current + 0.06);
    setZoneStart(pickNextZoneStart(zw));
  }, [phase, activeCast, zoneStart, flashFeedback, finishFishing, pickNextZoneStart]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (phase === 'idle' || phase === 'result') startCast();
        else if (phase === 'waiting') handleEarlyPull();
        else if (phase === 'biting') doPullHit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, startCast, handleEarlyPull, doPullHit]);

  const fishMeta = activeCast?.fish || null;
  const zw = Number(fishMeta?.zoneWidth || 0.28);
  const hitsNeeded = Math.max(1, Number(fishMeta?.hitsNeeded || 2));
  const maxMisses = Math.max(1, Number(fishMeta?.maxMisses || 2));
  const heartsLeft = Math.max(0, maxMisses + 1 - misses);
  const maxHearts = maxMisses + 1;
  const perfectStart = zoneStart + zw * 0.32;
  const perfectWidth = zw * 0.36;

  // Dynamic bobber coordinates on the 900x360 watercolor backdrop
  const bobX = phase === 'casting' ? 405 : (phase === 'biting' ? 492 + (hits % 2 === 0 ? -6 : 6) : 495);
  const bobY = phase === 'casting' ? 148 : (phase === 'biting' ? 236 : (nibbleActive ? 228 : 216));
  const rodTipY = phase === 'biting' ? 88 : (phase === 'casting' ? 62 : 72);

  return (
    <div className="space-y-3 text-xs text-[#4e342e]">
      <style>{`
        @keyframes etFishFloat { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-4px); } }
        @keyframes etFishSwim { 0%, 100% { transform: translateX(0px); } 50% { transform: translateX(-18px); } }
        @keyframes etSplashRing { 0% { opacity: 0.9; transform: scale(0.5); } 100% { opacity: 0; transform: scale(2.1); } }
        .et-fish-bob { animation: etFishFloat 1.5s ease-in-out infinite; }
        .et-fish-swim { animation: etFishSwim 2.2s ease-in-out infinite; }
        .et-splash-ring { animation: etSplashRing 0.7s ease-out forwards; transform-box: fill-box; transform-origin: center; }
      `}</style>

      {/* Watercolor Fish Basket & Daily Quota */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {fishList.map(f => (
            <span
              key={f.id}
              className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-0.5 rounded-full bg-white border-2 border-[#4e342e]/20 font-extrabold shadow-sm"
            >
              <FishSprite fishId={f.id} size={28} />
              <span>{f.label.split(' ').slice(0, 2).join(' ')}:</span>
              <strong className="text-[#0369a1] tabular-nums">{Number(inventory[f.id] || 0)}</strong>
            </span>
          ))}
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#e0f2fe] border-2 border-[#0369a1]/40 font-extrabold text-[#0c4a6e] tabular-nums">
          <Anchor className="w-3.5 h-3.5" /> {catchesToday}/{maxCatches} casts today
        </span>
      </div>

      {/* Hand-Painted Watercolor Seaside Pier Scene */}
      <div className="relative rounded-2xl overflow-hidden border-[3px] border-[#4e342e] shadow-[0_6px_18px_rgba(78,52,46,0.25)] bg-[#bae6fd]">
        <svg viewBox="0 0 900 360" className="block w-full h-auto" aria-label="EssayTown Fishing Pier">
          <image
            href={ESSAY_TOWN_SPRITES.fishing_scene_bg}
            x="0"
            y="0"
            width="900"
            height="360"
            preserveAspectRatio="xMidYMid slice"
          />

          {/* Flexible Wooden Fishing Rod */}
          <path
            d={`M 238 192 Q 355 ${phase === 'biting' ? 54 : 84} 465 ${rodTipY}`}
            fill="none"
            stroke="#5d4037"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d={`M 238 192 Q 355 ${phase === 'biting' ? 54 : 84} 465 ${rodTipY}`}
            fill="none"
            stroke="#d97706"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.7"
          />

          {/* Casting Arc / Taut Line */}
          {phase !== 'idle' && phase !== 'result' && (
            <path
              d={phase === 'biting'
                ? `M 465 ${rodTipY} L ${bobX} ${bobY}`
                : `M 465 ${rodTipY} Q ${(465 + bobX) / 2 + 12} ${(rodTipY + bobY) / 2 + 18} ${bobX} ${bobY}`
              }
              fill="none"
              stroke="#fffdf7"
              strokeWidth={phase === 'biting' ? '2.4' : '1.9'}
              opacity="0.95"
            />
          )}

          {/* Faint Underwater Fish Shadow */}
          {(phase === 'waiting' || phase === 'biting') && (
            <g transform={`translate(${phase === 'biting' ? bobX + 14 : 585}, ${phase === 'biting' ? 248 : 262})`}>
              <g className={phase === 'biting' ? '' : 'et-fish-swim'} opacity={phase === 'biting' ? 0.78 : 0.36}>
                <ellipse cx="0" cy="0" rx="44" ry="16" fill="#0c4a6e" />
                <polygon points="36,0 60,-14 54,0 60,14" fill="#0c4a6e" />
              </g>
            </g>
          )}

          {/* Water Ripples & Splash Rings */}
          {(phase === 'waiting' || phase === 'biting') && (
            <g style={{ pointerEvents: 'none' }}>
              <ellipse
                cx={bobX}
                cy={bobY + 4}
                rx={phase === 'biting' ? 52 : (nibbleActive ? 38 : 28)}
                ry={phase === 'biting' ? 14 : (nibbleActive ? 10 : 7)}
                fill="none"
                stroke="#ffffff"
                strokeWidth="2.8"
                opacity="0.85"
              />
              {splashKey > 0 && phase === 'biting' && (
                <ellipse
                  key={splashKey}
                  cx={bobX}
                  cy={bobY + 4}
                  rx="36"
                  ry="11"
                  fill="none"
                  stroke="#fef08a"
                  strokeWidth="4"
                  className="et-splash-ring"
                />
              )}
            </g>
          )}

          {/* Bobbing Red & White Float */}
          {phase !== 'idle' && phase !== 'result' && (
            <g transform={`translate(${bobX}, ${bobY})`}>
              <g className={phase === 'waiting' && !nibbleActive ? 'et-fish-bob' : ''}>
                <circle cx="0" cy="0" r="11" fill="#ef4444" stroke="#4e342e" strokeWidth="2.6" />
                <path d="M-11 0 A11 11 0 0 0 11 0 Z" fill="#fffdf7" stroke="#4e342e" strokeWidth="2.6" />
                <rect x="-2" y="-18" width="4" height="8" rx="1.5" fill="#fde047" stroke="#4e342e" strokeWidth="1.5" />
              </g>
            </g>
          )}

          {/* Subtle Nibble Hint */}
          {phase === 'waiting' && nibbleActive && (
            <g transform={`translate(${bobX}, ${bobY - 40})`}>
              <rect x="-46" y="-14" width="92" height="24" rx="12" fill="#e0f2fe" stroke="#0369a1" strokeWidth="2" />
              <text x="0" y="3" textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#0c4a6e">...nibble...</text>
            </g>
          )}

          {/* Bite Callout */}
          {phase === 'biting' && (
            <g transform={`translate(${bobX}, 148)`}>
              <rect x="-86" y="-22" width="172" height="38" rx="19" fill="#fde047" stroke="#4e342e" strokeWidth="3" />
              <text x="0" y="3" textAnchor="middle" fontSize="16" fontWeight="900" fill="#4e342e">
                {feedback === 'perfect' ? 'PERFECT!' : feedback === 'good' ? 'GOOD!' : feedback === 'miss' ? 'TIGHT LINE!' : 'BITE! REEL NOW!'}
              </text>
            </g>
          )}
        </svg>

        {/* Subtle Waiting Overlay Pill */}
        {phase === 'waiting' && (
          <div className="absolute top-3 left-3 px-3 py-1.5 rounded-full bg-[#fff9ec]/95 border-2 border-[#4e342e] text-xs font-extrabold shadow-sm">
            {feedback === 'early'
              ? 'No bite yet! Wait for the bobber to dip before pulling!'
              : `Waiting for a bite... (~${waitSecLabel}s)`}
          </div>
        )}
      </div>

      {errMsg && (
        <div className="p-2.5 rounded-xl bg-rose-100 border border-rose-400 text-rose-800 font-bold text-center">
          {errMsg}
        </div>
      )}

      {/* Multi-Hit Tug-of-War Controls */}
      {phase === 'biting' && fishMeta && (
        <div className="p-3 rounded-2xl bg-[#fffdf7] border-2 border-[#4e342e]/30 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
            <div className="flex items-center gap-2">
              <span>Reel progress:</span>
              <div className="flex items-center gap-1">
                {Array.from({ length: hitsNeeded }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-5 h-2.5 rounded-full border border-[#4e342e] ${
                      idx < hits ? 'bg-[#22c55e]' : 'bg-[#e5dcc5]'
                    }`}
                  />
                ))}
              </div>
              <span className="tabular-nums text-[#166534]">{hits}/{hitsNeeded}</span>
            </div>

            <div className="flex items-center gap-3">
              <span className="px-2 py-0.5 rounded-full bg-[#fef0ca] border border-[#4e342e]/30 text-[11px]">
                Fight: <strong>{fishMeta.difficultyLabel || 'Medium'}</strong>
              </span>
              <span className="inline-flex items-center gap-0.5" title="Line durability">
                {Array.from({ length: maxHearts }).map((_, idx) => (
                  <Heart
                    key={idx}
                    className={`w-4 h-4 ${idx < heartsLeft ? 'text-rose-500 fill-rose-500' : 'text-stone-300'}`}
                  />
                ))}
              </span>
            </div>
          </div>

          <div className="relative h-9 rounded-full bg-slate-800 border-[3px] border-[#4e342e] overflow-hidden shadow-inner">
            <div
              className="absolute top-0 bottom-0 bg-emerald-400/90 border-x-2 border-emerald-900"
              style={{ left: `${zoneStart * 100}%`, width: `${zw * 100}%` }}
            />
            <div
              className="absolute top-0 bottom-0 bg-yellow-300"
              style={{ left: `${perfectStart * 100}%`, width: `${perfectWidth * 100}%` }}
            />
            <div
              className="absolute top-[-2px] bottom-[-2px] w-3.5 -ml-[7px] rounded-full bg-white border-[2.5px] border-[#4e342e] shadow-md"
              style={{ left: `${cursor * 100}%` }}
            />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={doPullHit}
            className="w-full py-3 rounded-2xl bg-[#f59e0b] hover:bg-amber-600 border-2 border-[#4e342e] text-white text-sm font-extrabold shadow-[0_3px_0_#4e342e]"
          >
            Reel! ({hits}/{hitsNeeded}) · Press Space
          </button>
        </div>
      )}

      {/* Idle / Casting / Waiting Actions */}
      {phase === 'idle' && (
        <button
          type="button"
          disabled={busy || catchesToday >= maxCatches}
          onClick={startCast}
          className="w-full py-3 rounded-2xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-45 border-2 border-[#14532d] text-white text-sm font-extrabold shadow-[0_3px_0_#14532d]"
        >
          {catchesToday >= maxCatches ? 'Daily cast limit reached' : 'Cast Line! (Press Space)'}
        </button>
      )}
      {phase === 'casting' && (
        <div className="py-3 rounded-2xl bg-[#e0f2fe] border-2 border-[#0369a1]/40 text-center font-extrabold text-sm text-[#0c4a6e]">
          Casting line into the sea...
        </div>
      )}
      {phase === 'waiting' && (
        <button
          type="button"
          onClick={handleEarlyPull}
          className="w-full py-3 rounded-2xl bg-[#fef0ca] hover:bg-[#fde68a] border-2 border-[#4e342e]/40 text-sm font-extrabold text-[#4e342e]"
        >
          Wait for the bobber to dip (5-10s)... do not pull early!
        </button>
      )}

      {/* Result Card with Watercolor Fish Sprite */}
      {phase === 'result' && result && (
        <div className={`p-4 rounded-2xl border-2 space-y-3 ${result.caught ? 'bg-[#dcfce7] border-[#16a34a]' : 'bg-[#fef3c7] border-[#d97706]'}`}>
          {result.caught ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-2xl bg-white border-2 border-[#4e342e]/20 shadow-sm">
                  <FishSprite fishId={result.fish.id} size={86} />
                </div>
                <div>
                  <p className="font-extrabold text-base text-[#14532d]">
                    {result.hitQuality === 'perfect' ? 'AWESOME!' : 'CAUGHT IT!'} +{result.caughtQty} {result.fish.label}
                  </p>
                  <p className="text-[11px] font-bold text-[#166534]">
                    {result.fish.rarityLabel} · Sell price: {result.fish.sellPrice} Coins each
                  </p>
                  <p className="text-[11px] text-[#5d4037]">
                    Process at <strong>Sushi &amp; Seafood Bar</strong> or <strong>Export Cargo Ship</strong>!
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="font-extrabold text-sm text-[#92400e] text-center">
              Line snapped! {result.fish.label} was too strong and got away. Try casting again!
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || catchesToday >= maxCatches}
              onClick={startCast}
              className="flex-1 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-45 border-2 border-[#14532d] text-white font-extrabold"
            >
              Cast Again (Space)
            </button>
            {onOpenShop && (
              <button
                type="button"
                onClick={onOpenShop}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#fde047] hover:bg-yellow-300 border-2 border-[#4e342e] text-[#4e342e] font-extrabold"
              >
                <ShoppingBag className="w-3.5 h-3.5" /> Open Shop to Sell Fish
              </button>
            )}
          </div>
        </div>
      )}

      {/* Recipe Footer */}
      <div className="p-2.5 rounded-xl bg-[#fffdf7] border border-[#4e342e]/20 text-[11px] font-semibold text-[#5d4037] flex flex-wrap gap-x-4 gap-y-1">
        <span><strong>Export Cargo Ship:</strong> 2x Mackerel -&gt; Export Crate (72 Coins)</span>
        <span><strong>Sushi &amp; Seafood Bar:</strong> 2x Ocean Salmon -&gt; Salmon Sushi Platter (88 Coins)</span>
      </div>
    </div>
  );
}
