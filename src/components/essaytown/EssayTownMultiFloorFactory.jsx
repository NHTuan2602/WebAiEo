import { memo } from 'react';

// ==========================================
// ESSAYTOWN MULTI-FLOOR LIVING INTERIOR OVERLAYS
// - ZERO flat SVG buildings! All 2-story & 3-story factories are hand-painted watercolor .webp dioramas.
// - Renders ONLY transparent, pixel-calibrated living interior overlays aligned to the painted rooms:
//   * Moving items along painted empty straight, diagonal inclined, and curved U-shaped belts (active only)
//   * Calm miniature floor workers scaling with factory level (Lv.1 -> F1, Lv.2 -> F1+F2, Lv.3 -> all floors)
//   * Subtle gear shimmer, oven glow, water sparkles, and falling coffee-bean stream
// - Zero em-dash policy.
// ==========================================

const INK = '#5a392c';

// Calm miniature storybook floor worker (enlarged proportional scale, clear boots on planks)
function MiniFloorWorker({
  x = 0,
  y = 0,
  apronColor = '#3b82f6',
  shirtColor = '#fff8e7',
  hairColor = '#6b4226',
  capColor = null,
  skinColor = '#fcd9b6',
  scale = 1.22,
  flip = 1,
  animated = false,
  tool = 'none'
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale * flip}, ${scale})`} style={{ pointerEvents: 'none' }}>
      <ellipse cx="0" cy="14" rx="10" ry="3.5" fill={INK} opacity="0.24" />
      <g className={animated ? 'et-breathe' : undefined}>
        <ellipse cx="-4.5" cy="12" rx="3.2" ry="2.2" fill="#6b4423" stroke={INK} strokeWidth="1.2" />
        <ellipse cx="4.5" cy="12" rx="3.2" ry="2.2" fill="#6b4423" stroke={INK} strokeWidth="1.2" />
        <path d="M-8 0 C-8 -5, 8 -5, 8 0 L9 10 C9 12, -9 12, -9 10 Z" fill={shirtColor} stroke={INK} strokeWidth="1.35" />
        <path d="M-5.5 0 L5.5 0 L6.5 11 L-6.5 11 Z" fill={apronColor} stroke={INK} strokeWidth="1.1" />
        <g className={animated ? 'et-scrub-r' : undefined}>
          <circle cx="9.5" cy="4" r="2.8" fill={skinColor} stroke={INK} strokeWidth="1.15" />
          {tool === 'paddle' && (
            <rect x="8.5" y="-6" width="2.4" height="14" rx="1" fill="#a16207" stroke={INK} strokeWidth="0.9" />
          )}
          {tool === 'jar' && (
            <rect x="11" y="0" width="5.5" height="6.5" rx="1.4" fill="#fef3c7" stroke={INK} strokeWidth="1" />
          )}
        </g>
        <circle cx="-9" cy="4.5" r="2.6" fill={skinColor} stroke={INK} strokeWidth="1.15" />
        <circle cx="0" cy="-9.5" r="9.8" fill={skinColor} stroke={INK} strokeWidth="1.45" />
        <path d="M-9.5 -10 C-9.5 -20, 9.5 -20, 9.5 -10 C6 -14.5, -6 -14.5, -9.5 -10 Z" fill={hairColor} stroke={INK} strokeWidth="1.2" />
        {capColor && (
          <path d="M-9 -14 C-9 -22, 9 -22, 9 -14 Z" fill={capColor} stroke={INK} strokeWidth="1.2" />
        )}
        <circle cx="-3.6" cy="-9" r="1.4" fill={INK} />
        <circle cx="3.6" cy="-9" r="1.4" fill={INK} />
        <circle cx="-5.8" cy="-7" r="1.8" fill="#fca5a5" opacity="0.7" />
        <circle cx="5.8" cy="-7" r="1.8" fill="#fca5a5" opacity="0.7" />
        <path d="M-2 -6.2 Q0 -4.8 2 -6.2" fill="none" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
      </g>
    </g>
  );
}

// Smoothly glides items along any painted straight, diagonal, or curved U-shaped SVG path
function MotionBeltItems({ pathD, count = 3, dur = 3.0, running = false, renderItem }) {
  if (!running) return null;
  return (
    <g style={{ pointerEvents: 'none' }}>
      {Array.from({ length: count }).map((_, i) => (
        <g key={i}>
          <animateMotion
            dur={`${dur}s`}
            repeatCount="indefinite"
            begin={`${-(dur / count) * i}s`}
            path={pathD}
          />
          {renderItem(i)}
        </g>
      ))}
    </g>
  );
}

// Subtle translucent spinning ring highlight over painted brass gears (active only)
function SubtleGearSpin({ cx, cy, r = 10, running = false, color = '#f59e0b' }) {
  if (!running) return null;
  return (
    <g transform={`translate(${cx}, ${cy})`} style={{ pointerEvents: 'none' }}>
      <g className="et-spin" style={{ animationDuration: '3.4s' }}>
        <circle cx="0" cy="0" r={r} fill="none" stroke={color} strokeWidth="2.8" strokeDasharray="4 4" opacity="0.65" />
      </g>
    </g>
  );
}

// ==========================================
// V3: GLASS MILK BOTTLE 3-STORY OVERLAY (scene_dairy_farm.webp)
// Paired logical U-turn flow: back belt feeds INTO machine, front belt EXITS machine.
// Floor 1 back exit belt streams finished cheese wheels out the doorway to exterior truck belt.
// ==========================================
const DairyMilkBottleOverlay = memo(function DairyMilkBottleOverlay({ level = 1, running = false }) {
  const f3BackPath = 'M 538 226 L 614 256';
  const f3FrontPath = 'M 618 258 L 552 296';
  const f2BackPath = 'M 564 366 L 620 388';
  const f2FrontPath = 'M 624 388 L 546 438';
  const f1FrontPath = 'M 538 560 L 602 520';
  const f1ExitPath = 'M 584 470 L 618 486';

  return (
    <g style={{ pointerEvents: 'none' }}>
      <defs>
        <clipPath id="et-v3-f1-inner">
          <rect x="440" y="445" width="172" height="165" />
        </clipPath>
      </defs>

      {/* Subtle active belt track dashes aligned to painted steel belts */}
      {running && (
        <>
          <path d={f3BackPath} fill="none" stroke="#e2e8f0" strokeWidth="1.6" strokeDasharray="5 8" opacity="0.6" className="et-belt-flow" />
          <path d={f3FrontPath} fill="none" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="5 8" opacity="0.72" className="et-belt-flow" />
          <path d={f2BackPath} fill="none" stroke="#e2e8f0" strokeWidth="1.6" strokeDasharray="5 8" opacity="0.6" className="et-belt-flow" />
          <path d={f2FrontPath} fill="none" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="5 8" opacity="0.72" className="et-belt-flow" />
          <path d={f1FrontPath} fill="none" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="5 8" opacity="0.72" className="et-belt-flow" />
        </>
      )}

      {/* Floor 3 back: raw milk cans into bottling machine */}
      <MotionBeltItems
        pathD={f3BackPath}
        count={2}
        dur={2.6}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -4)">
            <rect x="-3.4" y="-5" width="6.8" height="9" rx="1.4" fill="#cbd5e1" stroke={INK} strokeWidth="1" />
            <rect x="-2.2" y="-7.2" width="4.4" height="2.4" rx="0.6" fill="#94a3b8" stroke={INK} strokeWidth="0.8" />
          </g>
        )}
      />

      {/* Floor 3 front: filled white milk bottles exiting machine down-left */}
      <MotionBeltItems
        pathD={f3FrontPath}
        count={3}
        dur={2.8}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -6)">
            <ellipse cx="0" cy="5.5" rx="4.5" ry="1.8" fill={INK} opacity="0.22" />
            <rect x="-3.6" y="-6.5" width="7.2" height="11.5" rx="1.8" fill="#ffffff" stroke={INK} strokeWidth="1.2" />
            <rect x="-2.2" y="-9.5" width="4.4" height="3.2" rx="0.8" fill="#38bdf8" stroke={INK} strokeWidth="0.9" />
          </g>
        )}
      />

      {/* Floor 2 back: milk curds entering cheese press */}
      <MotionBeltItems
        pathD={f2BackPath}
        count={2}
        dur={2.5}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -3)">
            <ellipse cx="0" cy="1" rx="5.5" ry="3.2" fill="#fef9c3" stroke={INK} strokeWidth="1" />
          </g>
        )}
      />

      {/* Floor 2 front: pressed golden cheese wheels exiting press down-left */}
      <MotionBeltItems
        pathD={f2FrontPath}
        count={3}
        dur={2.9}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -4)">
            <ellipse cx="0" cy="4" rx="7" ry="2.6" fill={INK} opacity="0.24" />
            <ellipse cx="0" cy="0" rx="6.6" ry="3.6" fill="#facc15" stroke={INK} strokeWidth="1.2" />
            <circle cx="-2" cy="-0.6" r="1" fill="#ca8a04" opacity="0.7" />
            <circle cx="2.2" cy="0.8" r="1.2" fill="#ca8a04" opacity="0.65" />
          </g>
        )}
      />

      {/* Floor 1 front: uniform crisp white-blue milk cartons into packaging scanner */}
      <MotionBeltItems
        pathD={f1FrontPath}
        count={3}
        dur={2.7}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -5)">
            <rect x="-4.5" y="-5.5" width="9" height="10.5" rx="1.5" fill="#e0f2fe" stroke={INK} strokeWidth="1.2" />
            <line x1="-4.5" y1="-1.5" x2="4.5" y2="-1.5" stroke="#0284c7" strokeWidth="1.4" />
          </g>
        )}
      />

      {/* Floor 1 back exit: golden cheese wheels clipped cleanly inside glass bottle wall pillar (x <= 612) */}
      <g clipPath="url(#et-v3-f1-inner)">
        {running && (
          <path d={f1ExitPath} fill="none" stroke="#e2e8f0" strokeWidth="1.7" strokeDasharray="5 8" opacity="0.68" className="et-belt-flow" />
        )}
        <MotionBeltItems
          pathD={f1ExitPath}
          count={2}
          dur={2.1}
          running={running}
          renderItem={() => (
            <g transform="translate(0, -3)">
              <ellipse cx="0" cy="0" rx="5.8" ry="3.2" fill="#fde047" stroke={INK} strokeWidth="1.1" />
            </g>
          )}
        />
      </g>

      <SubtleGearSpin cx={638} cy={366} r={9} running={running} />

      {/* Floor workers scale with factory level */}
      <MiniFloorWorker x={526} y={540} apronColor="#0284c7" hairColor="#4e342e" animated={running} scale={1.18} />
      {level >= 2 && (
        <MiniFloorWorker x={508} y={418} apronColor="#d97706" hairColor="#5a392c" capColor="#fff8e7" animated={running} tool="paddle" scale={1.18} />
      )}
      {level >= 3 && (
        <MiniFloorWorker x={518} y={276} apronColor="#16a34a" hairColor="#6b4226" animated={running} scale={1.16} flip={-1} />
      )}
    </g>
  );
});

// ==========================================
// V5: 2-STORY GIANT CARROT LOFT OVERLAY (scene_carrot_farm.webp)
// ==========================================
const CarrotTwoStoryOverlay = memo(function CarrotTwoStoryOverlay({ level = 1, running = false }) {
  const elevPath = 'M 600 456 L 518 358';
  return (
    <g style={{ pointerEvents: 'none' }}>
      {running && (
        <>
          <path d={elevPath} fill="none" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="5 8" opacity="0.7" className="et-belt-flow" />
          <circle cx="500" cy="432" r="2.2" fill="#e0f2fe" className="et-bubble-rise" />
          <circle cx="508" cy="428" r="1.8" fill="#7dd3fc" className="et-bubble-rise" style={{ animationDelay: '-0.6s' }} />
          <ellipse cx="628" cy="306" rx="14" ry="4" fill="#fde68a" opacity="0.35" className="et-hero-ring" />
          <SubtleGearSpin cx={588} cy={286} r={9} running={running} />
        </>
      )}

      {/* Carrots riding up the painted inclined steel elevator */}
      <MotionBeltItems
        pathD={elevPath}
        count={4}
        dur={2.8}
        running={running}
        renderItem={() => (
          <g transform="rotate(38)">
            <path d="M-7 1.5 L6 -2.5 L6.5 2 L-6.5 4.5 Z" fill="#f97316" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
            <path d="M6 -1 L10 -3 M6 1 L10 2.5" stroke="#16a34a" strokeWidth="1.3" strokeLinecap="round" />
          </g>
        )}
      />

      {/* Floor workers scaled by factory level */}
      <MiniFloorWorker x={532} y={458} apronColor="#16a34a" hairColor="#5a392c" animated={running} scale={1.2} />
      {level >= 2 && (
        <MiniFloorWorker x={508} y={316} apronColor="#f97316" hairColor="#6b4226" capColor="#fff8e7" animated={running} scale={1.18} />
      )}
      {level >= 3 && (
        <MiniFloorWorker x={592} y={322} apronColor="#0284c7" hairColor="#4e342e" animated={running} scale={1.18} flip={-1} tool="jar" />
      )}
    </g>
  );
});

// ==========================================
// V6: 3-STORY FOREST MUSHROOM OVERLAY (scene_mushroom_forest.webp)
// ==========================================
const MushroomThreeStoryOverlay = memo(function MushroomThreeStoryOverlay({ level = 1, running = false }) {
  const f1Curve = 'M 510 534 C 538 560, 594 558, 622 532';
  const f2Curve = 'M 522 362 C 476 400, 540 434, 628 370';
  const f3Chute = 'M 698 256 L 758 316 L 756 392';

  return (
    <g style={{ pointerEvents: 'none' }}>
      {running && (
        <>
          <path d={f1Curve} fill="none" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="5 8" opacity="0.68" className="et-belt-flow" />
          <path d={f2Curve} fill="none" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="5 8" opacity="0.68" className="et-belt-flow" />
          <path d={f3Chute} fill="none" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="5 8" opacity="0.68" className="et-belt-flow" />
          <SubtleGearSpin cx={464} cy={210} r={9} running={running} />
          <circle cx="496" cy="240" r="8" fill="#fb923c" opacity="0.28" className="et-hero-ring" />
          <circle cx="626" cy="492" r="8" fill="#fb923c" opacity="0.25" className="et-hero-ring" />
        </>
      )}

      {/* Floor 1 curved U-shaped mushroom basket belt */}
      <MotionBeltItems
        pathD={f1Curve}
        count={4}
        dur={3.2}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -3)">
            <ellipse cx="0" cy="2.5" rx="7.5" ry="4" fill="#d49a68" stroke={INK} strokeWidth="1.1" />
            <circle cx="-2.4" cy="-0.6" r="2.6" fill="#fef3c7" stroke={INK} strokeWidth="0.85" />
            <circle cx="2.6" cy="-1" r="2.8" fill="#b45309" stroke={INK} strokeWidth="0.85" />
          </g>
        )}
      />

      {/* Floor 2 curved U-shaped sorting belt */}
      <MotionBeltItems
        pathD={f2Curve}
        count={4}
        dur={3.4}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -3)">
            <ellipse cx="0" cy="2" rx="6.8" ry="3.5" fill="#d49a68" stroke={INK} strokeWidth="1.1" />
            <circle cx="-2" cy="-1" r="2.5" fill="#b45309" stroke={INK} strokeWidth="0.85" />
            <circle cx="2.2" cy="-1.2" r="2.4" fill="#92400e" stroke={INK} strokeWidth="0.85" />
          </g>
        )}
      />

      {/* Floor 3 upper-right chute dropping jars into hanging wooden crate */}
      <MotionBeltItems
        pathD={f3Chute}
        count={2}
        dur={2.5}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -5)">
            <rect x="-4.5" y="-5.5" width="9" height="10.5" rx="2" fill="#fef3c7" stroke={INK} strokeWidth="1.1" />
            <rect x="-3.8" y="-7.5" width="7.6" height="2.6" rx="0.8" fill="#b45309" stroke={INK} strokeWidth="0.85" />
          </g>
        )}
      />

      {/* Floor workers scaled by factory level */}
      <MiniFloorWorker x={556} y={502} apronColor="#22c55e" hairColor="#5a392c" animated={running} scale={1.2} />
      {level >= 2 && (
        <MiniFloorWorker x={558} y={362} apronColor="#0284c7" hairColor="#facc15" animated={running} scale={1.14} />
      )}
      {level >= 3 && (
        <MiniFloorWorker x={548} y={286} apronColor="#e11d48" hairColor="#5a392c" capColor="#fff8e7" animated={running} tool="jar" scale={1.18} />
      )}
    </g>
  );
});

// ==========================================
// V7: 3-STORY UPRIGHT OAK BARREL OVERLAY (scene_vineyard_cellar.webp)
// ==========================================
const VineyardBarrelOverlay = memo(function VineyardBarrelOverlay({ level = 1, running = false }) {
  const elevPath = 'M 528 494 L 610 382';
  const topBeltPath = 'M 582 188 L 498 232';
  const chutePath = 'M 624 156 L 676 206 L 638 260';

  return (
    <g style={{ pointerEvents: 'none' }}>
      {running && (
        <>
          <path d={elevPath} fill="none" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="5 8" opacity="0.68" className="et-belt-flow" />
          <path d={topBeltPath} fill="none" stroke="#e2e8f0" strokeWidth="1.8" strokeDasharray="5 8" opacity="0.68" className="et-belt-flow" />
          <path d={chutePath} fill="none" stroke="#e2e8f0" strokeWidth="1.6" strokeDasharray="5 8" opacity="0.6" className="et-belt-flow" />
          <circle cx="524" cy="340" r="10" fill="#c084fc" opacity="0.22" className="et-hero-ring" />
        </>
      )}

      {/* Purple grape clusters climbing diagonal steel elevator belt */}
      <MotionBeltItems
        pathD={elevPath}
        count={4}
        dur={3.0}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -3)">
            <circle cx="-2.8" cy="-1.6" r="2.6" fill="#9333ea" stroke={INK} strokeWidth="0.9" />
            <circle cx="2.8" cy="-1.6" r="2.6" fill="#7e22ce" stroke={INK} strokeWidth="0.9" />
            <circle cx="0" cy="1.8" r="2.7" fill="#a855f7" stroke={INK} strokeWidth="0.9" />
          </g>
        )}
      />

      {/* Grape juice bottles gliding along Floor 3 bottling belt */}
      <MotionBeltItems
        pathD={topBeltPath}
        count={3}
        dur={2.8}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -6)">
            <rect x="-3.4" y="-5" width="6.8" height="10" rx="1.6" fill="#7e22ce" stroke={INK} strokeWidth="1.1" />
            <rect x="-1.6" y="-8.8" width="3.2" height="4" rx="0.7" fill="#581c87" />
            <rect x="-2.4" y="-2" width="4.8" height="3" rx="0.5" fill="#fde68a" />
          </g>
        )}
      />

      {/* Bottles descending right-wall wooden chute */}
      <MotionBeltItems
        pathD={chutePath}
        count={2}
        dur={2.2}
        running={running}
        renderItem={() => (
          <g>
            <rect x="-3" y="-4.5" width="6" height="9" rx="1.4" fill="#7e22ce" stroke={INK} strokeWidth="1" />
            <rect x="-1.5" y="-7.5" width="3" height="3" fill="#d97706" />
          </g>
        )}
      />

      {/* Floor workers scaled by factory level */}
      <MiniFloorWorker x={578} y={486} apronColor="#9333ea" hairColor="#5a392c" animated={running} scale={1.2} />
      {level >= 2 && (
        <MiniFloorWorker x={576} y={336} apronColor="#7e22ce" hairColor="#4e342e" animated={running} scale={1.2} flip={-1} />
      )}
      {level >= 3 && (
        <MiniFloorWorker x={608} y={224} apronColor="#16a34a" hairColor="#5a392c" capColor="#fff8e7" animated={running} tool="jar" scale={1.18} />
      )}
    </g>
  );
});

// ==========================================
// MAIN MULTI-FLOOR OVERLAY SWITCH
// ==========================================
export function EssayTownMultiFloorFactory({ regionId, factories = {}, nowMs = 0 }) {
  if (regionId === 'dairy_cheese') {
    const f = factories?.cheese_factory;
    const running = f?.state === 'processing' && (f?.readyAtMs || 0) > nowMs;
    return <DairyMilkBottleOverlay level={Number(f?.level || 1)} running={running} />;
  }
  if (regionId === 'carrot_garden') {
    const f = factories?.carrot_mill;
    const running = f?.state === 'processing' && (f?.readyAtMs || 0) > nowMs;
    return <CarrotTwoStoryOverlay level={Number(f?.level || 1)} running={running} />;
  }
  if (regionId === 'mushroom_forest') {
    const f = factories?.mushroom_dryer;
    const running = f?.state === 'processing' && (f?.readyAtMs || 0) > nowMs;
    return <MushroomThreeStoryOverlay level={Number(f?.level || 1)} running={running} />;
  }
  if (regionId === 'vineyard_cellar') {
    const f = factories?.grape_press;
    const running = f?.state === 'processing' && (f?.readyAtMs || 0) > nowMs;
    return <VineyardBarrelOverlay level={Number(f?.level || 1)} running={running} />;
  }
  return null;
}

// ==========================================
// CALM INTERIOR WORKERS & V4 BEAN STREAM FOR PAINTED .WEBP SCENES (V1, V2, V4)
// ==========================================
const TomatoInteriorMemo = memo(function TomatoInteriorMemo({ jLvl, cLvl, jRun, cRun }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      {jLvl >= 2 && (
        <MiniFloorWorker x={462} y={386} apronColor="#dc2626" hairColor="#5a392c" capColor="#fff8e7" animated={jRun} scale={1.22} />
      )}
      {cLvl >= 3 && (
        <MiniFloorWorker x={612} y={372} apronColor="#0284c7" hairColor="#4e342e" animated={cRun} scale={1.2} flip={-1} tool="jar" />
      )}
    </g>
  );
});

const WheatInteriorMemo = memo(function WheatInteriorMemo({ bLvl, bRun }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      {bLvl >= 2 && (
        <MiniFloorWorker x={494} y={406} apronColor="#f59e0b" hairColor="#6b4226" capColor="#fff8e7" animated={bRun} scale={1.22} />
      )}
      {bLvl >= 3 && (
        <MiniFloorWorker x={626} y={354} apronColor="#d97706" hairColor="#5a392c" animated={bRun} scale={1.22} flip={-1} tool="paddle" />
      )}
    </g>
  );
});

const CoffeeInteriorMemo = memo(function CoffeeInteriorMemo({ cLvl, cRun }) {
  const dropPath = 'M 472 288 L 472 346';
  return (
    <g style={{ pointerEvents: 'none' }}>
      {/* Delicate animated falling coffee beans along painted wall */}
      <MotionBeltItems
        pathD={dropPath}
        count={3}
        dur={2.0}
        running={cRun}
        renderItem={() => (
          <circle cx="0" cy="0" r="2.8" fill="#451a03" stroke="#fde68a" strokeWidth="0.7" />
        )}
      />
      {cRun && (
        <>
          <circle cx="486" cy="212" r="5" fill="#fff8e7" className="et-steam" />
          <circle cx="496" cy="202" r="4" fill="#fff8e7" className="et-steam" style={{ animationDelay: '-0.9s' }} />
        </>
      )}
      <MiniFloorWorker x={552} y={268} apronColor="#78350f" hairColor="#4e342e" capColor="#fff8e7" animated={cRun} scale={1.18} tool="paddle" />
      {cLvl >= 2 && (
        <MiniFloorWorker x={560} y={424} apronColor="#15803d" hairColor="#6b4226" animated={cRun} scale={1.22} flip={-1} tool="jar" />
      )}
    </g>
  );
});

export function PaintedFactoryInteriorOverlay({ regionId, factories = {}, nowMs = 0 }) {
  if (regionId === 'tomato_education') {
    const jLvl = Number(factories?.juice_factory?.level || 1);
    const cLvl = Number(factories?.can_factory?.level || 1);
    const jRun = factories?.juice_factory?.state === 'processing' && (factories?.juice_factory?.readyAtMs || 0) > nowMs;
    const cRun = factories?.can_factory?.state === 'processing' && (factories?.can_factory?.readyAtMs || 0) > nowMs;
    return <TomatoInteriorMemo jLvl={jLvl} cLvl={cLvl} jRun={jRun} cRun={cRun} />;
  }
  if (regionId === 'wheat_environment') {
    const bLvl = Number(factories?.bakery?.level || 1);
    const bRun = factories?.bakery?.state === 'processing' && (factories?.bakery?.readyAtMs || 0) > nowMs;
    return <WheatInteriorMemo bLvl={bLvl} bRun={bRun} />;
  }
  if (regionId === 'coffee_cafe') {
    const cLvl = Number(factories?.cafe_roastery?.level || 1);
    const cRun = factories?.cafe_roastery?.state === 'processing' && (factories?.cafe_roastery?.readyAtMs || 0) > nowMs;
    return <CoffeeInteriorMemo cLvl={cLvl} cRun={cRun} />;
  }
  return null;
}

export default EssayTownMultiFloorFactory;
