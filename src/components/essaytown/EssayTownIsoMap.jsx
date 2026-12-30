import { useRef, useState } from 'react';
import { Lock, Maximize2, Minus, Plus } from 'lucide-react';
import { ESSAY_TOWN_WARDROBE } from '../../constants/essayTownData';

const STATION_COORDS = {
  tomato_field: { x: 255, y: 265 },
  juice_factory: { x: 475, y: 205 },
  can_factory: { x: 675, y: 295 },
  delivery_truck: { x: 545, y: 405 },
  wheat_field: { x: 245, y: 415 },
  bakery: { x: 405, y: 455 }
};

export function ChibiAvatarSvg({ avatar = {}, size = 48, className = '' }) {
  const skinHex = (ESSAY_TOWN_WARDROBE.skins.find(s => s.id === avatar?.skin) || ESSAY_TOWN_WARDROBE.skins[0]).hex;
  const hairHex = (ESSAY_TOWN_WARDROBE.hairColors.find(h => h.id === avatar?.hairColor) || ESSAY_TOWN_WARDROBE.hairColors[0]).hex;
  const outfit = ESSAY_TOWN_WARDROBE.outfits.find(o => o.id === avatar?.outfit) || ESSAY_TOWN_WARDROBE.outfits[0];
  const hairStyle = avatar?.hairStyle || 'bob';
  const acc = avatar?.accessory || 'none';

  return (
    <svg width={size} height={size} viewBox="0 0 60 72" className={className} aria-hidden="true">
      {/* Ground shadow */}
      <ellipse cx="30" cy="65" rx="14" ry="5" fill="#0F172A" opacity="0.22" />
      {/* Boots */}
      <rect x="20" y="57" width="8" height="7" rx="3" fill="#4E342E" />
      <rect x="32" y="57" width="8" height="7" rx="3" fill="#4E342E" />
      {/* Body / Outfit */}
      <path d="M18 39 C18 34, 42 34, 42 39 L44 57 C44 59, 16 59, 16 57 Z" fill={outfit.color} stroke="#1E293B" strokeWidth="1.6" />
      {/* Apron / Overalls detail */}
      <path d="M23 41 L37 41 L38 56 L22 56 Z" fill={outfit.accent} opacity="0.9" />
      <circle cx="25" cy="43" r="1.4" fill="#FDE047" />
      <circle cx="35" cy="43" r="1.4" fill="#FDE047" />
      {/* Arms */}
      <circle cx="15" cy="46" r="4.2" fill={skinHex} stroke="#1E293B" strokeWidth="1.3" />
      <circle cx="45" cy="46" r="4.2" fill={skinHex} stroke="#1E293B" strokeWidth="1.3" />
      {/* Hair back */}
      {hairStyle === 'ponytail' && (
        <ellipse cx="45" cy="24" rx="6" ry="9" fill={hairHex} stroke="#1E293B" strokeWidth="1.4" transform="rotate(18 45 24)" />
      )}
      {hairStyle === 'bob' && (
        <rect x="13" y="16" width="34" height="22" rx="12" fill={hairHex} stroke="#1E293B" strokeWidth="1.4" />
      )}
      {hairStyle === 'bun' && (
        <circle cx="30" cy="8" r="7" fill={hairHex} stroke="#1E293B" strokeWidth="1.4" />
      )}
      {/* Head */}
      <circle cx="30" cy="25" r="13.5" fill={skinHex} stroke="#1E293B" strokeWidth="1.6" />
      {/* Hair bangs */}
      <path d="M16 24 C16 11, 44 11, 44 24 C40 18, 22 18, 16 24 Z" fill={hairHex} stroke="#1E293B" strokeWidth="1.2" />
      {/* Eyes & blush */}
      <circle cx="24.5" cy="26.5" r="2.1" fill="#1E293B" />
      <circle cx="35.5" cy="26.5" r="2.1" fill="#1E293B" />
      <circle cx="25.2" cy="25.8" r="0.7" fill="#FFFFFF" />
      <circle cx="36.2" cy="25.8" r="0.7" fill="#FFFFFF" />
      <ellipse cx="21" cy="29.5" rx="2.2" ry="1.2" fill="#FDA4AF" opacity="0.75" />
      <ellipse cx="39" cy="29.5" rx="2.2" ry="1.2" fill="#FDA4AF" opacity="0.75" />
      {/* Smile */}
      <path d="M26.5 31.5 Q30 35 33.5 31.5" fill="none" stroke="#7C2D12" strokeWidth="1.6" strokeLinecap="round" />
      {/* Accessories */}
      {acc === 'glasses' && (
        <g fill="none" stroke="#0F172A" strokeWidth="1.6">
          <circle cx="24.5" cy="26.5" r="4.5" />
          <circle cx="35.5" cy="26.5" r="4.5" />
          <line x1="29" y1="26.5" x2="31" y2="26.5" />
        </g>
      )}
      {acc === 'straw_hat' && (
        <g>
          <ellipse cx="30" cy="14" rx="19" ry="5" fill="#FDE047" stroke="#854D0E" strokeWidth="1.5" />
          <path d="M19 14 C19 4, 41 4, 41 14 Z" fill="#FACC15" stroke="#854D0E" strokeWidth="1.5" />
          <rect x="19" y="11" width="22" height="3" fill="#DC2626" />
        </g>
      )}
      {acc === 'chef_hat' && (
        <g>
          <rect x="20" y="9" width="20" height="7" rx="2" fill="#FFFFFF" stroke="#475569" strokeWidth="1.4" />
          <circle cx="24" cy="7" r="5" fill="#FFFFFF" stroke="#475569" strokeWidth="1.2" />
          <circle cx="30" cy="5.5" r="5.5" fill="#FFFFFF" stroke="#475569" strokeWidth="1.2" />
          <circle cx="36" cy="7" r="5" fill="#FFFFFF" stroke="#475569" strokeWidth="1.2" />
        </g>
      )}
      {acc === 'crown' && (
        <path d="M19 15 L21 5 L27 11 L30 3 L33 11 L39 5 L41 15 Z" fill="#FACC15" stroke="#92400E" strokeWidth="1.5" strokeLinejoin="round" />
      )}
    </svg>
  );
}

/**
 * 2.5D Isometric Township-style overview map with smooth pan/zoom,
 * animated conveyor belts, factory vibration, swaying crops, and moving Chibi avatar.
 */
export default function EssayTownIsoMap({
  activeZone = 'tomato_field',
  avatar = {},
  buildingsBuilt = ['tomato_field'],
  isVisitMode = false,
  onClickLockedZone = null,
  onSelectZone = null,
  sentenceScores = {},
  unlockedChains = ['tomato_education']
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  const tomatoProgress = ['t1', 't2', 't3', 't4', 't5', 't6'].filter(id => (sentenceScores?.[id] || 0) >= 1).length;
  const juiceBuilt = buildingsBuilt.includes('juice_factory') || (sentenceScores?.t7 || 0) >= 1;
  const juiceRunning = (sentenceScores?.t8 || 0) >= 1 || (sentenceScores?.t9 || 0) >= 1;
  const canBuilt = buildingsBuilt.includes('can_factory') || (sentenceScores?.t10 || 0) >= 1;
  const canRunning = (sentenceScores?.t11 || 0) >= 1 || (sentenceScores?.t12 || 0) >= 1;
  const wheatUnlocked = unlockedChains.includes('wheat_environment');
  const bakeryBuilt = buildingsBuilt.includes('bakery') || (sentenceScores?.w4 || 0) >= 1;

  const avatarPos = STATION_COORDS[activeZone] || STATION_COORDS.tomato_field;

  const handlePointerDown = (e) => {
    if (e.target.closest?.('[data-et-interactive="true"]')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan({
      x: Math.max(-260, Math.min(260, dragRef.current.originX + dx)),
      y: Math.max(-180, Math.min(180, dragRef.current.originY + dy))
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setZoom(prev => Math.max(0.7, Math.min(1.8, Math.round((prev + delta) * 100) / 100)));
  };

  const resetCamera = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div
      className="et-map relative w-full h-[360px] sm:h-[440px] lg:h-[500px] rounded-xl border border-[#CBD5E1] dark:border-[#27272A] overflow-hidden select-none cursor-grab active:cursor-grabbing bg-gradient-to-b from-[#BAE6FD] via-[#DCFCE7] to-[#86EFAC] dark:from-[#0F2937] dark:via-[#112A24] dark:to-[#13261F]"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      style={{ touchAction: 'none' }}
    >
      <style>{`
        @keyframes et-belt-move {
          from { stroke-dashoffset: 0; }
          to { stroke-dashoffset: -24; }
        }
        @keyframes et-bob {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4px); }
        }
        @keyframes et-sway {
          0%, 100% { transform: rotate(-2deg); }
          50% { transform: rotate(2deg); }
        }
        @keyframes et-vibrate {
          0%, 100% { transform: translate(0px, 0px); }
          25% { transform: translate(-1px, 0.8px); }
          75% { transform: translate(1px, -0.8px); }
        }
        @keyframes et-steam {
          0% { transform: translateY(0px) scale(0.8); opacity: 0.75; }
          100% { transform: translateY(-22px) scale(1.4); opacity: 0; }
        }
        @keyframes et-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes et-conveyor-item-a {
          0% { transform: translate(0px, 0px); opacity: 0; }
          15% { opacity: 1; }
          85% { opacity: 1; }
          100% { transform: translate(145px, -42px); opacity: 0; }
        }
        @keyframes et-conveyor-item-b {
          0% { transform: translate(0px, 0px); opacity: 0; }
          15% { opacity: 1; }
          85% { opacity: 1; }
          100% { transform: translate(145px, 68px); opacity: 0; }
        }
        @keyframes et-cloud {
          0%, 100% { transform: translateX(0px); }
          50% { transform: translateX(26px); }
        }
        .et-belt-line { animation: et-belt-move 0.9s linear infinite; }
        .et-bob { animation: et-bob 1.5s ease-in-out infinite; }
        .et-sway { transform-box: fill-box; transform-origin: bottom center; animation: et-sway 2.8s ease-in-out infinite; }
        .et-vibrate { animation: et-vibrate 0.28s linear infinite; }
        .et-steam { animation: et-steam 2.2s ease-out infinite; }
        .et-spin { transform-box: fill-box; transform-origin: center; animation: et-spin 5s linear infinite; }
        .et-item-a { animation: et-conveyor-item-a 3.2s linear infinite; }
        .et-item-b { animation: et-conveyor-item-b 3.4s linear infinite; }
        .et-cloud { animation: et-cloud 12s ease-in-out infinite; }
      `}</style>

      {/* Camera zoom controls */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1 bg-white/90 dark:bg-[#18181B]/90 backdrop-blur-sm border border-[#E2E8F0] dark:border-[#27272A] rounded-lg p-1 shadow-sm" data-et-interactive="true">
        <button
          type="button"
          onClick={() => setZoom(z => Math.max(0.7, Math.round((z - 0.15) * 100) / 100))}
          className="p-1.5 rounded hover:bg-[#F1F5F9] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]"
          aria-label="Thu nhỏ bản đồ"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="text-xs font-bold tabular-nums px-1 text-[#0F172A] dark:text-[#FAFAFA]">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom(z => Math.min(1.8, Math.round((z + 0.15) * 100) / 100))}
          className="p-1.5 rounded hover:bg-[#F1F5F9] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]"
          aria-label="Phóng to bản đồ"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="p-1.5 rounded hover:bg-[#F1F5F9] dark:hover:bg-[#27272A] text-[#0F172A] dark:text-[#FAFAFA]"
          aria-label="Đặt lại góc nhìn"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Mode Badge */}
      <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-md bg-white/90 dark:bg-[#18181B]/90 border border-[#E2E8F0] dark:border-[#27272A] text-xs font-bold text-[#0F172A] dark:text-[#FAFAFA] shadow-sm">
        {isVisitMode ? 'Đang tham quan thị trấn bạn (Chỉ xem)' : 'Bản đồ 2.5D · Kéo & Cuộn để thu phóng'}
      </div>

      {/* Interactive SVG Isometric World */}
      <div
        className="w-full h-full flex items-center justify-center transition-transform duration-150 ease-out"
        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
      >
        <svg viewBox="0 0 960 560" className="w-full h-full max-w-[960px]">
          {/* Soft clouds */}
          <g className="et-cloud" opacity="0.72">
            <ellipse cx="140" cy="54" rx="44" ry="16" fill="#FFFFFF" />
            <ellipse cx="165" cy="46" rx="28" ry="14" fill="#FFFFFF" />
          </g>
          <g className="et-cloud" opacity="0.65" style={{ animationDelay: '-5s' }}>
            <ellipse cx="780" cy="64" rx="52" ry="18" fill="#FFFFFF" />
            <ellipse cx="755" cy="56" rx="30" ry="14" fill="#FFFFFF" />
          </g>

          {/* Main 2.5D Isometric Island Base */}
          <polygon points="480,95 900,290 480,505 60,290" fill="#4D7C0F" opacity="0.32" transform="translate(0, 18)" />
          <polygon points="480,95 900,290 480,492 60,290" fill="#86C45F" stroke="#4D7C0F" strokeWidth="4" />
          {/* Island dirt thickness side */}
          <polygon points="60,290 480,492 480,516 60,314" fill="#9A6B43" />
          <polygon points="900,290 480,492 480,516 900,314" fill="#785032" />

          {/* Decorative cobblestone roads */}
          <path d="M235,285 L470,220 L685,305 L540,400 L265,415 Z" fill="none" stroke="#E7DCC4" strokeWidth="26" strokeLinejoin="round" />
          <path d="M235,285 L470,220 L685,305 L540,400 L265,415 Z" fill="none" stroke="#C9B796" strokeWidth="22" strokeDasharray="8 6" strokeLinejoin="round" />

          {/* Cute River / Pond corner */}
          <ellipse cx="145" cy="310" rx="48" ry="24" fill="#38BDF8" stroke="#0284C7" strokeWidth="3" />
          <ellipse cx="136" cy="306" rx="18" ry="5" fill="#BAE6FD" opacity="0.7" />
          <ellipse cx="162" cy="314" rx="10" ry="5" fill="#22C55E" />

          {/* Outer trees */}
          {[[380, 118], [520, 118], [810, 260], [165, 225], [820, 325]].map(([tx, ty], i) => (
            <g key={i} className="et-sway" style={{ animationDelay: `${i * 0.4}s` }}>
              <rect x={tx - 5} y={ty} width="10" height="18" rx="3" fill="#7C4A2D" />
              <circle cx={tx} cy={ty - 8} r="19" fill="#22A04E" />
              <circle cx={tx - 6} cy={ty - 13} r="10" fill="#4ADE80" opacity="0.75" />
            </g>
          ))}

          {/* CONVEYOR BELT #1: Tomato Field -> Juice Factory */}
          <g>
            <line x1="295" y1="262" x2="442" y2="218" stroke="#334155" strokeWidth="16" strokeLinecap="round" />
            <line x1="295" y1="262" x2="442" y2="218" stroke="#94A3B8" strokeWidth="10" strokeDasharray="6 6" className={juiceBuilt ? 'et-belt-line' : ''} strokeLinecap="round" />
            {tomatoProgress >= 4 && (
              <>
                <circle cx="295" cy="262" r="6" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.2" className="et-item-a" />
                <circle cx="295" cy="262" r="6" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.2" className="et-item-a" style={{ animationDelay: '-1.6s' }} />
              </>
            )}
          </g>

          {/* CONVEYOR BELT #2: Juice Factory -> Can Factory */}
          <g>
            <line x1="518" y1="220" x2="665" y2="288" stroke="#334155" strokeWidth="16" strokeLinecap="round" />
            <line x1="518" y1="220" x2="665" y2="288" stroke="#94A3B8" strokeWidth="10" strokeDasharray="6 6" className={canBuilt ? 'et-belt-line' : ''} strokeLinecap="round" />
            {juiceRunning && (
              <>
                <rect x="514" y="212" width="8" height="12" rx="2" fill="#F97316" stroke="#7C2D12" strokeWidth="1.2" className="et-item-b" />
                <rect x="514" y="212" width="8" height="12" rx="2" fill="#F97316" stroke="#7C2D12" strokeWidth="1.2" className="et-item-b" style={{ animationDelay: '-1.7s' }} />
              </>
            )}
          </g>

          {/* ZONE 1: TOMATO FIELD */}
          <g
            data-et-interactive="true"
            className="cursor-pointer"
            onClick={() => onSelectZone?.('tomato_field')}
          >
            <polygon points="255,212 340,256 255,300 170,256" fill="#925831" stroke="#5C3419" strokeWidth="4" />
            {[
              [216, 252], [248, 236], [280, 252],
              [232, 270], [264, 254], [296, 270]
            ].map(([cx, cy], idx) => {
              const planted = tomatoProgress >= 3;
              const flowering = tomatoProgress >= 4;
              const ripe = tomatoProgress >= 5;
              return (
                <g key={idx}>
                  <ellipse cx={cx} cy={cy + 6} rx="12" ry="5" fill="#6D3F20" />
                  {planted && (
                    <g className="et-sway" style={{ animationDelay: `${idx * 0.25}s` }}>
                      <path d={`M${cx},${cy + 5} L${cx},${cy - 8}`} stroke="#15803D" strokeWidth="3" />
                      <circle cx={cx - 5} cy={cy - 4} r="5.5" fill="#22C55E" />
                      <circle cx={cx + 5} cy={cy - 5} r="5.5" fill="#16A34A" />
                      {flowering && <circle cx={cx} cy={cy - 10} r="3" fill="#FDE047" />}
                      {ripe && (
                        <>
                          <circle cx={cx - 4} cy={cy - 1} r="4.2" fill="#EF4444" stroke="#991B1B" strokeWidth="1" />
                          <circle cx={cx + 5} cy={cy - 2} r="4" fill="#DC2626" stroke="#991B1B" strokeWidth="1" />
                        </>
                      )}
                    </g>
                  )}
                </g>
              );
            })}
            <rect x="200" y="302" width="110" height="22" rx="6" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
            <text x="255" y="317" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">
              Ruộng Cà chua ({tomatoProgress}/6)
            </text>
          </g>

          {/* ZONE 2: TOMATO JUICE FACTORY */}
          <g
            data-et-interactive="true"
            className={`cursor-pointer ${juiceRunning ? 'et-vibrate' : ''}`}
            onClick={() => onSelectZone?.('juice_factory')}
          >
            <polygon points="480,162 555,200 480,238 405,200" fill={juiceBuilt ? '#FED7AA' : '#E2E8F0'} stroke={juiceBuilt ? '#EA580C' : '#94A3B8'} strokeWidth="3" />
            {juiceBuilt ? (
              <g>
                <rect x="438" y="138" width="84" height="58" rx="8" fill="#FFF7ED" stroke="#C2410C" strokeWidth="3" />
                <polygon points="432,142 480,115 528,142" fill="#EF4444" stroke="#991B1B" strokeWidth="2.5" />
                {/* Chimney & Steam */}
                <rect x="500" y="106" width="14" height="24" fill="#64748B" stroke="#334155" strokeWidth="2" />
                {juiceRunning && (
                  <>
                    <circle cx="507" cy="99" r="6" fill="#FFFFFF" className="et-steam" />
                    <circle cx="509" cy="96" r="5" fill="#FFFFFF" className="et-steam" style={{ animationDelay: '-1s' }} />
                  </>
                )}
                {/* Juice glass window */}
                <rect x="454" y="156" width="24" height="24" rx="4" fill="#FB923C" stroke="#9A3412" strokeWidth="2" />
                <rect x="486" y="160" width="24" height="20" rx="3" fill="#38BDF8" stroke="#0369A1" strokeWidth="2" />
                {/* Blinking indicator */}
                <circle cx="448" cy="150" r="4" fill={juiceRunning ? '#22C55E' : '#FACC15'} />
              </g>
            ) : (
              <g>
                <rect x="442" y="156" width="76" height="40" rx="8" fill="#CBD5E1" stroke="#64748B" strokeDasharray="5 4" strokeWidth="2" />
                <text x="480" y="180" textAnchor="middle" fontSize="11" fontWeight="700" fill="#334155">Móng câu #7</text>
              </g>
            )}
            <rect x="415" y="232" width="130" height="22" rx="6" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
            <text x="480" y="247" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">
              {juiceBuilt ? 'Nhà máy Nước ép' : 'Chưa xây Nước ép'}
            </text>
          </g>

          {/* ZONE 3: TOMATO CAN FACTORY */}
          <g
            data-et-interactive="true"
            className={`cursor-pointer ${canRunning ? 'et-vibrate' : ''}`}
            onClick={() => onSelectZone?.('can_factory')}
          >
            <polygon points="675,245 752,284 675,323 598,284" fill={canBuilt ? '#E0F2FE' : '#E2E8F0'} stroke={canBuilt ? '#0284C7' : '#94A3B8'} strokeWidth="3" />
            {canBuilt ? (
              <g>
                <rect x="632" y="220" width="86" height="62" rx="8" fill="#F8FAFC" stroke="#0369A1" strokeWidth="3" />
                <polygon points="626,224 675,196 724,224" fill="#0284C7" stroke="#075985" strokeWidth="2.5" />
                {/* Sealing cans shelf */}
                <rect x="646" y="244" width="16" height="22" rx="3" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.8" />
                <rect x="668" y="244" width="16" height="22" rx="3" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.8" />
                <rect x="690" y="244" width="16" height="22" rx="3" fill="#CBD5E1" stroke="#334155" strokeWidth="1.8" />
                {/* Roof lamp */}
                <circle cx="675" cy="208" r="5" fill={canRunning ? '#22C55E' : '#FACC15'} />
              </g>
            ) : (
              <g>
                <rect x="638" y="240" width="74" height="40" rx="8" fill="#CBD5E1" stroke="#64748B" strokeDasharray="5 4" strokeWidth="2" />
                <text x="675" y="264" textAnchor="middle" fontSize="11" fontWeight="700" fill="#334155">Móng câu #10</text>
              </g>
            )}
            <rect x="615" y="318" width="120" height="22" rx="6" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
            <text x="675" y="333" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">
              {canBuilt ? 'Xưởng Lon Cà chua' : 'Chưa xây Xưởng Lon'}
            </text>
          </g>

          {/* ZONE 4: DELIVERY TRUCK */}
          <g
            data-et-interactive="true"
            className="cursor-pointer et-bob"
            style={{ animationDuration: '2.6s' }}
            onClick={() => onSelectZone?.('delivery_truck')}
          >
            <polygon points="545,375 612,408 545,441 478,408" fill="#CBD5E1" opacity="0.55" />
            <rect x="504" y="366" width="54" height="32" rx="5" fill="#FDE047" stroke="#A16207" strokeWidth="2.5" />
            <rect x="556" y="376" width="24" height="22" rx="4" fill="#EF4444" stroke="#991B1B" strokeWidth="2.5" />
            <rect x="562" y="381" width="12" height="9" rx="2" fill="#BAE6FD" />
            <circle cx="518" cy="400" r="8" fill="#1E293B" />
            <circle cx="566" cy="400" r="8" fill="#1E293B" />
            <circle cx="518" cy="400" r="3" fill="#CBD5E1" />
            <circle cx="566" cy="400" r="3" fill="#CBD5E1" />
            <rect x="492" y="414" width="106" height="20" rx="6" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
            <text x="545" y="428" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">
              Xe Giao Hàng (Bán)
            </text>
          </g>

          {/* ZONE 5: WHEAT FIELD & BAKERY (Unlockable Chain #2 - 85 Xu) */}
          <g
            data-et-interactive="true"
            className="cursor-pointer"
            onClick={() => (wheatUnlocked ? onSelectZone?.('wheat_field') : onClickLockedZone?.('wheat_environment'))}
          >
            <polygon points="270,368 355,410 270,452 185,410" fill={wheatUnlocked ? '#FEF08A' : '#CBD5E1'} stroke={wheatUnlocked ? '#CA8A04' : '#64748B'} strokeWidth="3.5" strokeDasharray={wheatUnlocked ? 'none' : '6 5'} />
            {wheatUnlocked ? (
              <g>
                {/* Cute Windmill */}
                <polygon points="240,398 250,350 264,350 274,398" fill="#FEF3C7" stroke="#92400E" strokeWidth="2" />
                <g transform="translate(257, 355)">
                  <g className="et-spin">
                    <rect x="-3" y="-26" width="6" height="52" rx="2" fill="#B45309" />
                    <rect x="-26" y="-3" width="52" height="6" rx="2" fill="#B45309" />
                  </g>
                </g>
                {/* Wheat stalks */}
                {[290, 306, 322].map((wx, i) => (
                  <rect key={i} x={wx} y="394" width="6" height="22" rx="2" fill="#EAB308" className="et-sway" />
                ))}
                {bakeryBuilt && (
                  <g transform="translate(348, 392)">
                    <rect x="0" y="0" width="44" height="32" rx="5" fill="#FFFBEB" stroke="#B45309" strokeWidth="2" />
                    <polygon points="-4,2 22,-14 48,2" fill="#D97706" stroke="#78350F" strokeWidth="2" />
                  </g>
                )}
              </g>
            ) : (
              <g transform="translate(255, 394)">
                <rect x="-56" y="-12" width="112" height="28" rx="8" fill="#0F172A" opacity="0.82" />
                <text x="0" y="6" textAnchor="middle" fontSize="11" fontWeight="700" fill="#FDE047">
                  Mở Lúa mì · 85 Xu
                </text>
              </g>
            )}
            <rect x="200" y="454" width="142" height="22" rx="6" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
            <text x="271" y="469" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">
              {wheatUnlocked ? 'Lúa mì & Tiệm Bánh mì' : 'Khóa: Tiệm Bánh mì'}
            </text>
          </g>

          {/* PREVIEW LOCKED ZONES: Dairy/Cheese & Coffee/Cafe */}
          <g opacity="0.85">
            <polygon points="750,350 825,388 750,426 675,388" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="2.5" strokeDasharray="6 5" />
            <text x="750" y="384" textAnchor="middle" fontSize="11" fontWeight="700" fill="#334155">Trại Sữa &amp; Phô mai</text>
            <text x="750" y="400" textAnchor="middle" fontSize="10" fontWeight="600" fill="#64748B">Sắp mở · 220 Xu</text>
          </g>
          <g opacity="0.85">
            <polygon points="620,422 695,460 620,498 545,460" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="2.5" strokeDasharray="6 5" />
            <text x="620" y="456" textAnchor="middle" fontSize="11" fontWeight="700" fill="#334155">Quán Cà phê</text>
            <text x="620" y="472" textAnchor="middle" fontSize="10" fontWeight="600" fill="#64748B">Sắp mở · 380 Xu</text>
          </g>

          {/* Moving Chibi Avatar positioned at active work station */}
          <foreignObject
            x={avatarPos.x - 28}
            y={avatarPos.y - 68}
            width="56"
            height="68"
            style={{ transition: 'x 0.55s ease-in-out, y 0.55s ease-in-out', pointerEvents: 'none' }}
          >
            <div className="et-bob flex items-center justify-center">
              <ChibiAvatarSvg avatar={avatar} size={52} />
            </div>
          </foreignObject>
        </svg>
      </div>

      {/* Tiny Legend */}
      <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#FAFAFA] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-sm px-2.5 py-1 rounded-md border border-[#E2E8F0] dark:border-[#27272A]">
        <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
        <span>Bấm trực tiếp vào ruộng / nhà máy / xe tải để thao tác</span>
      </div>
    </div>
  );
}
