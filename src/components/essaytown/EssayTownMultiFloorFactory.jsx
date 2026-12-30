// ==========================================
// ESSAYTOWN MULTI-FLOOR CUTAWAY FACTORIES
// - Hand-inked storybook SVG architecture matching Mystery Farm references
// - Progressive tier escalation:
//   * V1 Tomato, V2 Bakery: 1-floor painted .webp + calm interior mini-workers
//   * V3 Dairy Milk Bottle: 3-story vertical glass bottle cutaway
//   * V4 Pumpkin Cafe: 2-story painted .webp + wired 2nd-floor roaster & bean chute
//   * V5 Carrot Mill: 2-story interior loft upgrade + inclined carrot elevator
//   * V6 Mushroom Forest: 3-story tall mushroom cutaway + curved U-belts + top-right chute crate
//   * V7 Vineyard Cellar: 3-story upright oak barrel + wooden ladders + inclined grape elevator
// - Zero em-dash policy. Zero goofy laser/spray gadgets.
// ==========================================

const INK = '#5a392c';

// Calm miniature storybook floor worker (no loud badges, no body rocking)
function MiniFloorWorker({
  x = 0,
  y = 0,
  apronColor = '#3b82f6',
  shirtColor = '#fff8e7',
  hairColor = '#6b4226',
  capColor = null,
  skinColor = '#fcd9b6',
  scale = 1,
  flip = 1,
  animated = false,
  tool = 'none'
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale * flip}, ${scale})`} style={{ pointerEvents: 'none' }}>
      <ellipse cx="0" cy="14" rx="10" ry="3.5" fill={INK} opacity="0.22" />
      <g className={animated ? 'et-breathe' : undefined}>
        {/* Boots */}
        <ellipse cx="-4.5" cy="12" rx="3.2" ry="2.2" fill="#6b4423" stroke={INK} strokeWidth="1.2" />
        <ellipse cx="4.5" cy="12" rx="3.2" ry="2.2" fill="#6b4423" stroke={INK} strokeWidth="1.2" />
        {/* Torso & apron */}
        <path d="M-8 0 C-8 -5, 8 -5, 8 0 L9 10 C9 12, -9 12, -9 10 Z" fill={shirtColor} stroke={INK} strokeWidth="1.35" />
        <path d="M-5.5 0 L5.5 0 L6.5 11 L-6.5 11 Z" fill={apronColor} stroke={INK} strokeWidth="1.1" />
        {/* Subtle working hand */}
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
        {/* Head */}
        <circle cx="0" cy="-9.5" r="9.8" fill={skinColor} stroke={INK} strokeWidth="1.45" />
        {/* Hair */}
        <path d="M-9.5 -10 C-9.5 -20, 9.5 -20, 9.5 -10 C6 -14.5, -6 -14.5, -9.5 -10 Z" fill={hairColor} stroke={INK} strokeWidth="1.2" />
        {/* Optional cap / kerchief */}
        {capColor && (
          <path d="M-9 -14 C-9 -22, 9 -22, 9 -14 Z" fill={capColor} stroke={INK} strokeWidth="1.2" />
        )}
        {/* Cute eyes & blush */}
        <circle cx="-3.6" cy="-9" r="1.4" fill={INK} />
        <circle cx="3.6" cy="-9" r="1.4" fill={INK} />
        <circle cx="-5.8" cy="-7" r="1.8" fill="#fca5a5" opacity="0.7" />
        <circle cx="5.8" cy="-7" r="1.8" fill="#fca5a5" opacity="0.7" />
        <path d="M-2 -6.2 Q0 -4.8 2 -6.2" fill="none" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
      </g>
    </g>
  );
}

// Reusable wooden gear for cozy industrial charm
function BrassGear({ cx, cy, r = 10, running = false, speed = '5s', color = '#d99b43' }) {
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      <g className={running ? 'et-spin' : undefined} style={running ? { animationDuration: speed } : undefined}>
        {[0, 45, 90, 135].map(deg => (
          <rect
            key={deg}
            x={-r * 0.22}
            y={-r * 1.18}
            width={r * 0.44}
            height={r * 2.36}
            rx={r * 0.14}
            fill={color}
            stroke={INK}
            strokeWidth="1.2"
            transform={`rotate(${deg})`}
          />
        ))}
        <circle cx="0" cy="0" r={r * 0.85} fill={color} stroke={INK} strokeWidth="1.4" />
        <circle cx="0" cy="0" r={r * 0.34} fill="#fef3c7" stroke={INK} strokeWidth="1.2" />
      </g>
    </g>
  );
}

// Reusable wooden wall ladder
function WoodLadder({ x, y1, y2, w = 22 }) {
  const rungs = Math.max(3, Math.floor((y2 - y1) / 17));
  return (
    <g>
      <line x1={x} y1={y1} x2={x} y2={y2} stroke={INK} strokeWidth="5.2" strokeLinecap="round" />
      <line x1={x + w} y1={y1} x2={x + w} y2={y2} stroke={INK} strokeWidth="5.2" strokeLinecap="round" />
      <line x1={x} y1={y1} x2={x} y2={y2} stroke="#b6804d" strokeWidth="2.8" strokeLinecap="round" />
      <line x1={x + w} y1={y1} x2={x + w} y2={y2} stroke="#b6804d" strokeWidth="2.8" strokeLinecap="round" />
      {Array.from({ length: rungs }).map((_, i) => {
        const ry = y1 + 10 + (i * (y2 - y1 - 18)) / Math.max(1, rungs - 1);
        return (
          <g key={i}>
            <line x1={x + 1} y1={ry} x2={x + w - 1} y2={ry} stroke={INK} strokeWidth="4" />
            <line x1={x + 1} y1={ry} x2={x + w - 1} y2={ry} stroke="#cfa070" strokeWidth="2" />
          </g>
        );
      })}
    </g>
  );
}

// Tiny SVG item traveling smoothly along any straight or curved SVG path via animateMotion
function MotionBeltItems({ pathD, count = 3, dur = 3.2, running = false, renderItem }) {
  if (!running) return null;
  return (
    <g>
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

// ==========================================
// V3: 3-STORY GLASS MILK BOTTLE CUTAWAY (Dairy Farm)
// ==========================================
function DairyMilkBottleCutaway({ level = 1, running = false }) {
  const topBeltPath = 'M 556 238 L 638 258';
  const midBeltPath = 'M 526 352 L 622 330';
  const lowBeltPath = 'M 442 444 L 616 444';

  return (
    <g style={{ pointerEvents: 'none' }}>
      <defs>
        <linearGradient id="et-milk-glass" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#d8eef8" />
          <stop offset="22%" stopColor="#f5fcff" />
          <stop offset="78%" stopColor="#eef9ff" />
          <stop offset="100%" stopColor="#c4e2f2" />
        </linearGradient>
        <linearGradient id="et-steel-tank" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="35%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
        <linearGradient id="et-wood-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ecd6b0" />
          <stop offset="100%" stopColor="#d3b27e" />
        </linearGradient>
      </defs>

      {/* Soft ground shadow & cozy outer milk-can accents */}
      <ellipse cx="540" cy="492" rx="158" ry="26" fill={INK} opacity="0.2" />
      <g transform="translate(362, 434)">
        <rect x="0" y="10" width="22" height="32" rx="5" fill="url(#et-steel-tank)" stroke={INK} strokeWidth="1.8" />
        <rect x="4" y="2" width="14" height="9" rx="2" fill="#cbd5e1" stroke={INK} strokeWidth="1.5" />
      </g>
      <g transform="translate(332, 444)">
        <rect x="0" y="8" width="20" height="28" rx="5" fill="url(#et-steel-tank)" stroke={INK} strokeWidth="1.7" />
        <rect x="4" y="1" width="12" height="8" rx="2" fill="#cbd5e1" stroke={INK} strokeWidth="1.4" />
      </g>

      {/* Glass Bottle Silhouette */}
      <path
        d="M 482 104 L 598 104 L 598 134 C 668 158, 696 206, 696 254 L 696 446 C 696 480, 650 494, 540 494 C 430 494, 384 480, 384 446 L 384 254 C 384 206, 412 158, 482 134 Z"
        fill="url(#et-milk-glass)"
        stroke={INK}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Glossy cream milk neck rim */}
      <ellipse cx="540" cy="146" rx="72" ry="13" fill="#fffbeb" opacity="0.9" stroke="#e2d9b8" strokeWidth="1.5" />
      {/* Metal bottle cap */}
      <rect x="472" y="72" width="136" height="34" rx="12" fill="url(#et-steel-tank)" stroke={INK} strokeWidth="2.8" />
      <ellipse cx="540" cy="72" rx="68" ry="15" fill="#cbd5e1" stroke={INK} strokeWidth="2.8" />
      <ellipse cx="540" cy="72" rx="48" ry="9" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.4" />

      {/* Cutaway cream interior backing */}
      <path
        d="M 408 250 C 408 208, 434 172, 488 164 L 592 164 C 646 172, 672 208, 672 250 L 672 444 C 672 466, 636 476, 540 476 C 444 476, 408 466, 408 444 Z"
        fill="#f7efe0"
        stroke="#9bb8cc"
        strokeWidth="2.4"
      />

      {/* ====== FLOOR 3 (TOP): Pasteurizing & Bottling ====== */}
      <path d="M 408 262 L 672 262 L 672 272 L 408 272 Z" fill="url(#et-wood-floor)" stroke={INK} strokeWidth="2" />
      <line x1="422" y1="262" x2="658" y2="262" stroke="#fff8e7" strokeWidth="1.4" opacity="0.7" />
      {/* Overhead silver milk pipes */}
      <path d="M 432 192 L 432 174 L 500 174 L 500 198" fill="none" stroke="#94a3b8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 432 192 L 432 174 L 500 174 L 500 198" fill="none" stroke={INK} strokeWidth="1.2" opacity="0.5" />
      <path d="M 556 196 L 556 178 L 620 178 L 620 202" fill="none" stroke="#94a3b8" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      {/* Pasteurizer tank & chiller */}
      <rect x="444" y="198" width="44" height="58" rx="8" fill="url(#et-steel-tank)" stroke={INK} strokeWidth="1.8" />
      <ellipse cx="466" cy="198" rx="22" ry="6" fill="#cbd5e1" stroke={INK} strokeWidth="1.6" />
      <rect x="506" y="196" width="48" height="60" rx="4" fill="#cbd5e1" stroke={INK} strokeWidth="1.8" />
      <rect x="514" y="206" width="32" height="24" rx="2" fill="#e0f2fe" stroke={INK} strokeWidth="1.2" />
      {/* Floor 3 Belt */}
      <path d="M 552 232 L 642 254 L 638 262 L 548 240 Z" fill="#64748b" stroke={INK} strokeWidth="1.6" />
      <path d={topBeltPath} stroke="#cbd5e1" strokeWidth="2" strokeDasharray="5 7" className={running ? 'et-belt-flow' : undefined} />
      <MotionBeltItems
        pathD={topBeltPath}
        count={3}
        dur={2.8}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -5)">
            <rect x="-4" y="-7" width="8" height="12" rx="2" fill="#ffffff" stroke={INK} strokeWidth="1.2" />
            <rect x="-2.5" y="-10" width="5" height="3.2" rx="0.8" fill="#38bdf8" stroke={INK} strokeWidth="0.9" />
          </g>
        )}
      />
      {/* Mini workers unlock at Lv.3 */}
      {level >= 3 && (
        <>
          <MiniFloorWorker x={494} y={244} apronColor="#0284c7" hairColor="#6b4226" animated={running} scale={0.92} />
          <MiniFloorWorker x={592} y={244} apronColor="#34d399" hairColor="#4e342e" animated={running} scale={0.9} flip={-1} />
        </>
      )}

      {/* Vertical transfer pipe F3 -> F2 with red valve */}
      <rect x="626" y="256" width="12" height="60" rx="2" fill="#cbd5e1" stroke={INK} strokeWidth="1.6" />
      <circle cx="632" cy="288" r="6" fill="#dc2626" stroke={INK} strokeWidth="1.3" />
      <line x1="628" y1="288" x2="636" y2="288" stroke="#fef2f2" strokeWidth="1.4" />

      {/* ====== FLOOR 2 (MID): Butter Churn & Cheese Press ====== */}
      <path d="M 408 368 L 672 368 L 672 378 L 408 378 Z" fill="url(#et-wood-floor)" stroke={INK} strokeWidth="2" />
      {/* Churn vat */}
      <ellipse cx="458" cy="348" rx="22" ry="9" fill="#fef08a" stroke={INK} strokeWidth="1.6" />
      <rect x="436" y="330" width="44" height="22" rx="4" fill="url(#et-steel-tank)" stroke={INK} strokeWidth="1.7" />
      <ellipse cx="458" cy="330" rx="22" ry="7" fill="#fef9c3" stroke={INK} strokeWidth="1.5" />
      {/* Wooden cheese press with brass gears */}
      <rect x="500" y="314" width="38" height="48" rx="4" fill="#b6804d" stroke={INK} strokeWidth="1.8" />
      <rect x="507" y="324" width="24" height="18" rx="2" fill="#facc15" stroke={INK} strokeWidth="1.3" />
      <BrassGear cx={548} cy={340} r={8.5} running={running} speed="3.6s" />
      <BrassGear cx={560} cy={352} r={6.5} running={running} speed="2.8s" color="#f59e0b" />
      {/* Floor 2 Belt */}
      <path d="M 526 346 L 626 324 L 628 334 L 528 356 Z" fill="#64748b" stroke={INK} strokeWidth="1.6" />
      <path d={midBeltPath} stroke="#cbd5e1" strokeWidth="2" strokeDasharray="5 7" className={running ? 'et-belt-flow' : undefined} />
      <MotionBeltItems
        pathD={midBeltPath}
        count={3}
        dur={2.6}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -4)">
            <rect x="-6.5" y="-5" width="13" height="9" rx="2" fill="#facc15" stroke={INK} strokeWidth="1.2" />
            <circle cx="-2" cy="-1" r="1.2" fill="#ca8a04" />
            <circle cx="2.5" cy="1" r="1.4" fill="#ca8a04" />
          </g>
        )}
      />
      {level >= 2 && (
        <MiniFloorWorker x={486} y={350} apronColor="#d97706" hairColor="#5a392c" capColor="#fff8e7" animated={running} tool="paddle" scale={0.94} />
      )}

      {/* Vertical pipe F2 -> F1 */}
      <rect x="434" y="368" width="12" height="58" rx="2" fill="#cbd5e1" stroke={INK} strokeWidth="1.6" />

      {/* ====== FLOOR 1 (GROUND): Carton Packing & Exit Chute ====== */}
      {/* Wooden cheese/milk shelf */}
      <rect x="580" y="394" width="64" height="52" rx="3" fill="#b6804d" stroke={INK} strokeWidth="1.8" />
      {[408, 424, 439].map(sy => (
        <line key={sy} x1="582" y1={sy} x2="642" y2={sy} stroke={INK} strokeWidth="1.8" />
      ))}
      <rect x="588" y="398" width="12" height="9" rx="1.5" fill="#facc15" stroke={INK} strokeWidth="1" />
      <rect x="608" y="398" width="12" height="9" rx="1.5" fill="#38bdf8" stroke={INK} strokeWidth="1" />
      <rect x="596" y="414" width="14" height="9" rx="1.5" fill="#fde047" stroke={INK} strokeWidth="1" />
      <rect x="620" y="414" width="12" height="9" rx="1.5" fill="#ffffff" stroke={INK} strokeWidth="1" />
      {/* Lower conveyor belt leading to exterior exit */}
      <rect x="432" y="438" width="194" height="14" rx="4" fill="#64748b" stroke={INK} strokeWidth="1.8" />
      <line x1="442" y1="444" x2="616" y2="444" stroke="#cbd5e1" strokeWidth="2.2" strokeDasharray="6 8" className={running ? 'et-belt-flow' : undefined} />
      <MotionBeltItems
        pathD={lowBeltPath}
        count={4}
        dur={3.0}
        running={running}
        renderItem={(i) => (
          i % 2 === 0 ? (
            <g transform="translate(0, -5)">
              <rect x="-5" y="-6" width="10" height="12" rx="1.6" fill="#e0f2fe" stroke={INK} strokeWidth="1.2" />
              <line x1="-5" y1="-2" x2="5" y2="-2" stroke="#0284c7" strokeWidth="1.6" />
            </g>
          ) : (
            <g transform="translate(0, -5)">
              <rect x="-6.5" y="-5" width="13" height="10" rx="2" fill="#fde047" stroke={INK} strokeWidth="1.2" />
            </g>
          )
        )}
      />
      {/* Stacked wooden crates at right exit */}
      <rect x="634" y="440" width="24" height="22" rx="2" fill="#d49a68" stroke={INK} strokeWidth="1.6" />
      <line x1="636" y1="459" x2="656" y2="443" stroke="#9c6b43" strokeWidth="1.4" />
      {/* Ground worker (always visible at Lv.1+) */}
      <MiniFloorWorker x={522} y={424} apronColor="#c084fc" hairColor="#4e342e" animated={running} scale={0.96} />
      {level >= 2 && (
        <MiniFloorWorker x={568} y={450} apronColor="#fb7185" hairColor="#f59e0b" animated={running} scale={0.92} flip={-1} />
      )}
      {/* Right-side exit chute connecting smoothly to exterior belt at (696,400) */}
      <path d="M 664 402 L 698 394 L 702 414 L 664 422 Z" fill="#cbd5e1" stroke={INK} strokeWidth="2" />

      {/* Subtle glass highlight streak along left shoulder */}
      <path d="M 412 248 C 414 210, 434 176, 476 154" fill="none" stroke="#ffffff" strokeWidth="5.5" strokeLinecap="round" opacity="0.6" />
      <path d="M 404 316 L 404 424" fill="none" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" opacity="0.45" />
    </g>
  );
}

// ==========================================
// V5: 2-STORY INTERIOR LOFT INSIDE PAINTED CARROT SHELL
// ==========================================
function CarrotTwoStoryLoft({ level = 1, running = false }) {
  const elevPath = 'M 464 388 L 560 286';
  const bottlePath = 'M 608 294 L 634 396';

  return (
    <g style={{ pointerEvents: 'none' }}>
      {/* Warm upper loft wood deck added inside painted carrot shell */}
      <rect x="434" y="308" width="212" height="12" rx="3" fill="#c79563" stroke={INK} strokeWidth="2" />
      <line x1="438" y1="312" x2="642" y2="312" stroke="#f5e6c8" strokeWidth="1.2" opacity="0.7" />
      {/* Support beams */}
      <rect x="444" y="320" width="9" height="86" fill="#9c6b43" stroke={INK} strokeWidth="1.5" />
      <rect x="630" y="320" width="9" height="72" fill="#9c6b43" stroke={INK} strokeWidth="1.5" />

      {/* Left wooden ladder connecting Floor 1 & Floor 2 */}
      <WoodLadder x={422} y1={284} y2={394} w={18} />

      {/* Floor 2: Juice Press Hopper & Glass Tank */}
      <rect x="540" y="256" width="44" height="52" rx="5" fill="#e2e8f0" stroke={INK} strokeWidth="1.8" />
      <polygon points="534,256 590,256 576,272 548,272" fill="#d99b43" stroke={INK} strokeWidth="1.6" />
      <rect x="594" y="262" width="32" height="46" rx="8" fill="#fed7aa" stroke={INK} strokeWidth="1.8" />
      <rect x="599" y="274" width="22" height="28" rx="4" fill="#fb923c" opacity="0.88" />
      <BrassGear cx={536} cy={286} r={7.5} running={running} speed="3.4s" />

      {/* Inclined carrot elevator belt climbing from Floor 1 washer to Floor 2 hopper */}
      <path d="M 458 386 L 552 280 L 564 290 L 470 396 Z" fill="#64748b" stroke={INK} strokeWidth="1.7" />
      <path d={elevPath} stroke="#cbd5e1" strokeWidth="2" strokeDasharray="5 7" className={running ? 'et-belt-flow' : undefined} />
      <MotionBeltItems
        pathD={elevPath}
        count={3}
        dur={2.6}
        running={running}
        renderItem={() => (
          <g transform="rotate(-38)">
            <path d="M-7 1 L6 -3 L6 2 L-7 4 Z" fill="#f97316" stroke={INK} strokeWidth="1.1" />
            <path d="M6 -1 L10 -3 M6 1 L10 2" stroke="#16a34a" strokeWidth="1.3" strokeLinecap="round" />
          </g>
        )}
      />

      {/* Copper bottling drop chute down to exterior belt */}
      <path d="M 604 296 L 616 296 L 642 396 L 628 398 Z" fill="#d97706" stroke={INK} strokeWidth="1.5" opacity="0.88" />
      <MotionBeltItems
        pathD={bottlePath}
        count={2}
        dur={2.2}
        running={running}
        renderItem={() => (
          <g>
            <rect x="-4" y="-6" width="8" height="11" rx="2" fill="#fb923c" stroke={INK} strokeWidth="1.1" />
            <rect x="-2.2" y="-8.5" width="4.4" height="2.8" rx="0.6" fill="#fde047" />
          </g>
        )}
      />

      {/* Floor workers scaled by factory level */}
      <MiniFloorWorker x={486} y={404} apronColor="#16a34a" hairColor="#5a392c" animated={running} scale={0.92} />
      {level >= 2 && (
        <MiniFloorWorker x={506} y={292} apronColor="#f97316" hairColor="#6b4226" capColor="#fff8e7" animated={running} scale={0.86} />
      )}
      {level >= 3 && (
        <MiniFloorWorker x={626} y={292} apronColor="#0284c7" hairColor="#4e342e" animated={running} scale={0.84} flip={-1} tool="jar" />
      )}
    </g>
  );
}

// ==========================================
// V6: 3-STORY TALL MUSHROOM CUTAWAY (Mushroom Farm DAY 5)
// ==========================================
function MushroomThreeStoryCutaway({ level = 1, running = false }) {
  const f1BeltPath = 'M 426 422 Q 492 478 588 446';
  const f2BeltPath = 'M 466 312 Q 528 352 608 320';
  const f3ChutePath = 'M 618 228 L 716 268';

  return (
    <g style={{ pointerEvents: 'none' }}>
      <defs>
        <linearGradient id="et-mush-cap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c57d46" />
          <stop offset="60%" stopColor="#9c562a" />
          <stop offset="100%" stopColor="#773d1b" />
        </linearGradient>
        <linearGradient id="et-mush-stem" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#efe2c4" />
          <stop offset="50%" stopColor="#fbf4e2" />
          <stop offset="100%" stopColor="#dfd0aa" />
        </linearGradient>
      </defs>

      {/* Soft ground shadow & tiny forest mushrooms at base */}
      <ellipse cx="536" cy="494" rx="146" ry="24" fill={INK} opacity="0.22" />
      <g transform="translate(392, 464)">
        <rect x="-4" y="0" width="8" height="12" rx="2" fill="#f5e6c8" stroke={INK} strokeWidth="1.4" />
        <path d="M-12 2 Q0 -12 12 2 Z" fill="#b45309" stroke={INK} strokeWidth="1.6" />
        <circle cx="-4" cy="-3" r="1.8" fill="#fef3c7" />
        <circle cx="4" cy="-2" r="1.5" fill="#fef3c7" />
      </g>
      <g transform="translate(372, 476)">
        <rect x="-3" y="0" width="6" height="9" rx="1.5" fill="#f5e6c8" stroke={INK} strokeWidth="1.2" />
        <path d="M-9 1 Q0 -9 9 1 Z" fill="#c2410c" stroke={INK} strokeWidth="1.4" />
      </g>

      {/* Tall curved ivory mushroom stem */}
      <path
        d="M 442 204 C 446 270, 396 346, 396 426 C 396 474, 456 494, 536 494 C 616 494, 676 474, 676 426 C 676 346, 626 270, 630 204 Z"
        fill="url(#et-mush-stem)"
        stroke={INK}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Wide chestnut mushroom cap */}
      <path
        d="M 352 206 C 344 102, 434 40, 536 40 C 638 40, 728 102, 720 206 C 680 236, 392 236, 352 206 Z"
        fill="url(#et-mush-cap)"
        stroke={INK}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Cap spots */}
      <ellipse cx="446" cy="96" rx="22" ry="12" fill="#e6b07c" opacity="0.45" transform="rotate(-18 446 96)" />
      <ellipse cx="622" cy="108" rx="18" ry="10" fill="#e6b07c" opacity="0.4" transform="rotate(14 622 108)" />
      <ellipse cx="534" cy="64" rx="16" ry="8" fill="#f3d2a8" opacity="0.38" />

      {/* Warm cutaway interior spanning 3 stacked floors */}
      <path
        d="M 418 424 C 418 352, 454 294, 454 222 C 454 150, 488 122, 536 122 C 584 122, 626 150, 626 222 C 626 294, 654 352, 654 424 C 654 462, 610 478, 536 478 C 462 478, 418 462, 418 424 Z"
        fill="#f0e1c2"
        stroke={INK}
        strokeWidth="2.5"
      />

      {/* ====== FLOOR 3 (CAP LOFT): Drying Racks, Brass Gears & Side Chute ====== */}
      <path d="M 448 258 L 628 258 L 628 268 L 448 268 Z" fill="#cfa070" stroke={INK} strokeWidth="2" />
      <BrassGear cx={474} cy={176} r={9} running={running} speed="4.2s" />
      <BrassGear cx={492} cy={190} r={6.5} running={running} speed="3.1s" color="#eab308" />
      {/* Mini kiln / oven */}
      <path d="M 498 202 L 498 254 L 538 254 L 538 202 Q518 184 498 202 Z" fill="#d9a066" stroke={INK} strokeWidth="1.8" />
      <path d="M 508 252 L 508 228 Q518 214 528 228 L 528 252 Z" fill={running ? '#f97316' : '#78350f'} stroke={INK} strokeWidth="1.5" />
      {/* Drying shelves */}
      <rect x="556" y="182" width="54" height="68" rx="3" fill="#b6804d" stroke={INK} strokeWidth="1.7" />
      {[198, 215, 232].map(ry => (
        <line key={ry} x1="558" y1={ry} x2="608" y2={ry} stroke={INK} strokeWidth="1.7" />
      ))}
      <circle cx="570" cy="193" r="4" fill="#b45309" stroke={INK} strokeWidth="1" />
      <circle cx="584" cy="193" r="4" fill="#92400e" stroke={INK} strokeWidth="1" />
      <circle cx="574" cy="210" r="4" fill="#b45309" stroke={INK} strokeWidth="1" />
      <circle cx="592" cy="210" r="4" fill="#d97706" stroke={INK} strokeWidth="1" />

      {/* Top-right protruding wooden side chute belt -> hanging crate! */}
      <path d="M 610 222 L 716 262 L 710 278 L 604 238 Z" fill="#64748b" stroke={INK} strokeWidth="2" />
      <path d={f3ChutePath} stroke="#cbd5e1" strokeWidth="2" strokeDasharray="5 7" className={running ? 'et-belt-flow' : undefined} />
      <MotionBeltItems
        pathD={f3ChutePath}
        count={2}
        dur={2.4}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -5)">
            <rect x="-5" y="-6" width="10" height="12" rx="2" fill="#fef3c7" stroke={INK} strokeWidth="1.2" />
            <rect x="-4" y="-8" width="8" height="3" rx="0.8" fill="#b45309" stroke={INK} strokeWidth="0.9" />
          </g>
        )}
      />
      {/* Hanging wooden crate platform */}
      <g transform="translate(700, 268)">
        <rect x="-2" y="16" width="44" height="8" rx="2" fill="#9c6b43" stroke={INK} strokeWidth="1.6" />
        <line x1="6" y1="24" x2="6" y2="48" stroke="#78350f" strokeWidth="4" />
        <line x1="34" y1="24" x2="34" y2="48" stroke="#78350f" strokeWidth="4" />
        <rect x="4" y="-6" width="32" height="24" rx="2.5" fill="#d49a68" stroke={INK} strokeWidth="1.9" />
        <line x1="6" y1="15" x2="34" y2="-3" stroke="#9c6b43" strokeWidth="1.6" />
      </g>
      {level >= 3 && (
        <MiniFloorWorker x={546} y={240} apronColor="#e11d48" hairColor="#5a392c" capColor="#fff8e7" animated={running} tool="jar" scale={0.86} />
      )}

      {/* Vertical copper lift pipe F2 -> F3 */}
      <rect x="454" y="252" width="11" height="58" rx="2" fill="#c9854a" stroke={INK} strokeWidth="1.5" />

      {/* ====== FLOOR 2 (MIDDLE): Curved Sorting Belt ====== */}
      <path d="M 436 364 L 638 364 L 638 374 L 436 374 Z" fill="#cfa070" stroke={INK} strokeWidth="2" />
      {/* Left intake furnace */}
      <rect x="444" y="302" width="34" height="58" rx="5" fill="#d9a066" stroke={INK} strokeWidth="1.8" />
      {/* Curved U-shaped middle sorting belt */}
      <path d={f2BeltPath} fill="none" stroke={INK} strokeWidth="18" strokeLinecap="round" />
      <path d={f2BeltPath} fill="none" stroke="#64748b" strokeWidth="13" strokeLinecap="round" />
      <path d={f2BeltPath} fill="none" stroke="#cbd5e1" strokeWidth="2.2" strokeDasharray="6 8" className={running ? 'et-belt-flow' : undefined} />
      <MotionBeltItems
        pathD={f2BeltPath}
        count={4}
        dur={3.2}
        running={running}
        renderItem={() => (
          <g>
            <ellipse cx="0" cy="2" rx="8" ry="4.5" fill="#d49a68" stroke={INK} strokeWidth="1.2" />
            <circle cx="-2.5" cy="-1" r="3" fill="#b45309" stroke={INK} strokeWidth="0.9" />
            <circle cx="2.5" cy="-1.5" r="2.8" fill="#92400e" stroke={INK} strokeWidth="0.9" />
          </g>
        )}
      />
      {level >= 2 && (
        <MiniFloorWorker x={534} y={346} apronColor="#0284c7" hairColor="#facc15" animated={running} scale={0.92} />
      )}

      {/* Vertical copper lift pipe F1 -> F2 */}
      <rect x="614" y="352" width="11" height="58" rx="2" fill="#c9854a" stroke={INK} strokeWidth="1.5" />

      {/* ====== FLOOR 1 (GROUND): Washer + Curved U-Belt ====== */}
      {/* White/blue mushroom washer basin */}
      <rect x="434" y="392" width="42" height="36" rx="5" fill="#f1f5f9" stroke={INK} strokeWidth="1.8" />
      <ellipse cx="455" cy="396" rx="15" ry="5" fill="#7dd3fc" stroke="#0284c7" strokeWidth="1.2" />
      {/* Roaster box on right */}
      <rect x="576" y="394" width="44" height="44" rx="5" fill="#d9a066" stroke={INK} strokeWidth="1.8" />
      <rect x="586" y="406" width="24" height="16" rx="2" fill={running ? '#fb923c' : '#92400e'} stroke={INK} strokeWidth="1.2" />

      {/* Curved U-shaped lower basket conveyor belt */}
      <path d={f1BeltPath} fill="none" stroke={INK} strokeWidth="20" strokeLinecap="round" />
      <path d={f1BeltPath} fill="none" stroke="#64748b" strokeWidth="15" strokeLinecap="round" />
      <path d={f1BeltPath} fill="none" stroke="#cbd5e1" strokeWidth="2.4" strokeDasharray="6 9" className={running ? 'et-belt-flow' : undefined} />
      <MotionBeltItems
        pathD={f1BeltPath}
        count={4}
        dur={3.4}
        running={running}
        renderItem={() => (
          <g>
            <ellipse cx="0" cy="2" rx="8.5" ry="4.5" fill="#d49a68" stroke={INK} strokeWidth="1.2" />
            <circle cx="-3" cy="-1.5" r="3" fill="#fef3c7" stroke={INK} strokeWidth="0.9" />
            <circle cx="2.5" cy="-2" r="3.2" fill="#b45309" stroke={INK} strokeWidth="0.9" />
          </g>
        )}
      />
      <MiniFloorWorker x={516} y={422} apronColor="#22c55e" hairColor="#5a392c" animated={running} scale={0.94} />
      {level >= 2 && (
        <MiniFloorWorker x={562} y={418} apronColor="#0f766e" hairColor="#4e342e" animated={running} scale={0.9} flip={-1} />
      )}
    </g>
  );
}

// ==========================================
// V7: 3-STORY UPRIGHT OAK BARREL CUTAWAY (Vineyard DAY 7)
// ==========================================
function VineyardBarrelCutaway({ level = 1, running = false }) {
  const grapeElevPath = 'M 454 446 L 604 344';
  const midBottlePath = 'M 456 322 L 584 322';
  const topPackPath = 'M 470 202 L 620 202';
  const exitChutePath = 'M 634 224 L 680 412';

  return (
    <g style={{ pointerEvents: 'none' }}>
      <defs>
        <linearGradient id="et-oak-barrel" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#9d6437" />
          <stop offset="22%" stopColor="#c9905a" />
          <stop offset="76%" stopColor="#be8352" />
          <stop offset="100%" stopColor="#8a522a" />
        </linearGradient>
        <linearGradient id="et-iron-hoop" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="40%" stopColor="#64748b" />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>
      </defs>

      {/* Shadow & heavy timber base cradles */}
      <ellipse cx="550" cy="494" rx="156" ry="26" fill={INK} opacity="0.22" />
      <rect x="430" y="470" width="240" height="22" rx="6" fill="#7a5030" stroke={INK} strokeWidth="2.4" />

      {/* Tall upright oak wine barrel silhouette */}
      <path
        d="M 432 76 C 468 50, 632 50, 668 76 C 708 166, 708 386, 668 476 C 632 496, 468 496, 432 476 C 392 386, 392 166, 432 76 Z"
        fill="url(#et-oak-barrel)"
        stroke={INK}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Subtle vertical stave lines */}
      {[468, 510, 550, 592, 634].map(sx => (
        <path key={sx} d={`M ${sx} 64 Q ${sx + (sx - 550) * 0.08} 276 ${sx} 486`} fill="none" stroke="#6e4220" strokeWidth="1.2" opacity="0.5" />
      ))}

      {/* Steel barrel hoops */}
      <path d="M 424 106 Q 550 120 676 106 L 680 122 Q 550 136 420 122 Z" fill="url(#et-iron-hoop)" stroke={INK} strokeWidth="2" />
      <path d="M 398 242 Q 550 256 702 242 L 702 258 Q 550 272 398 258 Z" fill="url(#et-iron-hoop)" stroke={INK} strokeWidth="2" />
      <path d="M 412 418 Q 550 432 688 418 L 684 434 Q 550 448 416 434 Z" fill="url(#et-iron-hoop)" stroke={INK} strokeWidth="2" />

      {/* Warm cutaway wood interior */}
      <path
        d="M 448 118 C 482 102, 618 102, 652 118 C 674 190, 674 378, 652 456 C 618 474, 482 474, 448 456 C 426 378, 426 190, 448 118 Z"
        fill="#edd8b8"
        stroke={INK}
        strokeWidth="2.5"
      />

      {/* ====== FLOOR 3 (TOP): Bottling & Corking ====== */}
      <path d="M 444 232 L 656 232 L 656 244 L 444 244 Z" fill="#cfa070" stroke={INK} strokeWidth="2" />
      <rect x="460" y="198" width="166" height="12" rx="3" fill="#64748b" stroke={INK} strokeWidth="1.6" />
      <line x1="470" y1="204" x2="620" y2="204" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="5 7" className={running ? 'et-belt-flow' : undefined} />
      <MotionBeltItems
        pathD={topPackPath}
        count={4}
        dur={3.0}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -6)">
            <rect x="-4" y="-6" width="8" height="11" rx="2" fill="#7e22ce" stroke={INK} strokeWidth="1.1" />
            <rect x="-1.8" y="-10.5" width="3.6" height="4.8" rx="0.8" fill="#581c87" />
            <rect x="-3" y="-3" width="6" height="3.8" rx="0.6" fill="#fde68a" />
          </g>
        )}
      />
      {/* Stacked shipping crate */}
      <rect x="598" y="156" width="28" height="24" rx="2" fill="#d49a68" stroke={INK} strokeWidth="1.6" />
      <line x1="600" y1="178" x2="624" y2="158" stroke="#9c6b43" strokeWidth="1.3" />
      {level >= 3 && (
        <MiniFloorWorker x={526} y={214} apronColor="#9333ea" hairColor="#5a392c" capColor="#fff8e7" animated={running} tool="jar" scale={0.86} />
      )}

      {/* Right-side wooden delivery chute descending F3 -> exterior belt */}
      <path d="M 628 220 L 642 216 L 688 408 L 672 412 Z" fill="#b6804d" stroke={INK} strokeWidth="1.9" opacity="0.92" />
      <MotionBeltItems
        pathD={exitChutePath}
        count={3}
        dur={3.0}
        running={running}
        renderItem={() => (
          <g>
            <rect x="-4" y="-6" width="8" height="11" rx="2" fill="#7e22ce" stroke={INK} strokeWidth="1.1" />
            <rect x="-2" y="-9.5" width="4" height="3.6" fill="#d97706" />
          </g>
        )}
      />

      {/* ====== FLOOR 2 (MIDDLE): Stainless Fermentation Tanks & Oak Casks ====== */}
      <path d="M 436 356 L 664 356 L 664 368 L 436 368 Z" fill="#cfa070" stroke={INK} strokeWidth="2" />
      {/* Left wooden ladder connecting F2 -> F3 */}
      <WoodLadder x={448} y1={212} y2={348} w={20} />
      {/* Twin stainless steel tanks */}
      <rect x="488" y="274" width="38" height="72" rx="12" fill="url(#et-steel-tank)" stroke={INK} strokeWidth="1.8" />
      <circle cx="507" cy="296" r="5" fill="#fef3c7" stroke={INK} strokeWidth="1.2" />
      <rect x="536" y="274" width="38" height="72" rx="12" fill="url(#et-steel-tank)" stroke={INK} strokeWidth="1.8" />
      <circle cx="555" cy="296" r="5" fill="#fef3c7" stroke={INK} strokeWidth="1.2" />
      {/* Mini oak casks */}
      <ellipse cx="606" cy="316" rx="18" ry="12" fill="#a3683b" stroke={INK} strokeWidth="1.7" />
      <ellipse cx="606" cy="316" rx="12" ry="7.5" fill="#c9905a" stroke={INK} strokeWidth="1.2" />
      {/* Mid transfer belt */}
      <line x1="456" y1="322" x2="584" y2="322" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="5 7" opacity="0.65" className={running ? 'et-belt-flow' : undefined} />
      <MotionBeltItems
        pathD={midBottlePath}
        count={2}
        dur={2.8}
        running={running}
        renderItem={() => (
          <circle cx="0" cy="-2" r="4" fill="#a855f7" stroke={INK} strokeWidth="1" />
        )}
      />
      {level >= 2 && (
        <MiniFloorWorker x={596} y={338} apronColor="#7e22ce" hairColor="#4e342e" animated={running} scale={0.9} flip={-1} />
      )}

      {/* ====== FLOOR 1 (GROUND): Grape Crusher & Inclined Grape Elevator Belt ====== */}
      {/* Left wooden ladder connecting F1 -> F2 */}
      <WoodLadder x={446} y1={336} y2={456} w={20} />
      {/* Grape sorting barrel / crusher */}
      <rect x="480" y="400" width="44" height="44" rx="5" fill="#8b5a2b" stroke={INK} strokeWidth="1.8" />
      <ellipse cx="502" cy="402" rx="19" ry="7" fill="#9333ea" stroke={INK} strokeWidth="1.4" />
      <circle cx="496" cy="400" r="3.4" fill="#c084fc" />
      <circle cx="508" cy="402" r="3.2" fill="#a855f7" />

      {/* Diagonal inclined grape elevator belt climbing Floor 1 -> Floor 2 */}
      <path d="M 448 440 L 600 338 L 610 350 L 458 452 Z" fill="#64748b" stroke={INK} strokeWidth="1.9" />
      <path d={grapeElevPath} stroke="#cbd5e1" strokeWidth="2.2" strokeDasharray="6 8" className={running ? 'et-belt-flow' : undefined} />
      <MotionBeltItems
        pathD={grapeElevPath}
        count={4}
        dur={3.2}
        running={running}
        renderItem={() => (
          <g transform="translate(0, -4)">
            <circle cx="-3" cy="-2" r="2.9" fill="#9333ea" stroke={INK} strokeWidth="1" />
            <circle cx="3" cy="-2" r="2.9" fill="#7e22ce" stroke={INK} strokeWidth="1" />
            <circle cx="0" cy="2" r="3" fill="#a855f7" stroke={INK} strokeWidth="1" />
          </g>
        )}
      />
      <MiniFloorWorker x={562} y={442} apronColor="#9333ea" hairColor="#5a392c" animated={running} scale={0.94} />
      {level >= 2 && (
        <MiniFloorWorker x={614} y={440} apronColor="#16a34a" hairColor="#facc15" animated={running} scale={0.88} flip={-1} />
      )}
    </g>
  );
}

// ==========================================
// MAIN MULTI-FLOOR CUTAWAY SWITCH
// ==========================================
export function EssayTownMultiFloorFactory({ regionId, factories = {}, nowMs = 0 }) {
  if (regionId === 'dairy_cheese') {
    const f = factories?.cheese_factory;
    const running = f?.state === 'processing' && (f?.readyAtMs || 0) > nowMs;
    return <DairyMilkBottleCutaway level={Number(f?.level || 1)} running={running} />;
  }
  if (regionId === 'carrot_garden') {
    const f = factories?.carrot_mill;
    const running = f?.state === 'processing' && (f?.readyAtMs || 0) > nowMs;
    return <CarrotTwoStoryLoft level={Number(f?.level || 1)} running={running} />;
  }
  if (regionId === 'mushroom_forest') {
    const f = factories?.mushroom_dryer;
    const running = f?.state === 'processing' && (f?.readyAtMs || 0) > nowMs;
    return <MushroomThreeStoryCutaway level={Number(f?.level || 1)} running={running} />;
  }
  if (regionId === 'vineyard_cellar') {
    const f = factories?.grape_press;
    const running = f?.state === 'processing' && (f?.readyAtMs || 0) > nowMs;
    return <VineyardBarrelCutaway level={Number(f?.level || 1)} running={running} />;
  }
  return null;
}

// ==========================================
// CALM INTERIOR WORKERS & 2ND-FLOOR PIPE FOR PAINTED .WEBP SCENES (V1, V2, V4)
// ==========================================
export function PaintedFactoryInteriorOverlay({ regionId, factories = {}, nowMs = 0 }) {
  if (regionId === 'tomato_education') {
    const jLvl = Number(factories?.juice_factory?.level || 1);
    const cLvl = Number(factories?.can_factory?.level || 1);
    const jRun = factories?.juice_factory?.state === 'processing' && (factories?.juice_factory?.readyAtMs || 0) > nowMs;
    const cRun = factories?.can_factory?.state === 'processing' && (factories?.can_factory?.readyAtMs || 0) > nowMs;
    return (
      <g style={{ pointerEvents: 'none' }}>
        {jLvl >= 2 && (
          <MiniFloorWorker x={450} y={372} apronColor="#dc2626" hairColor="#5a392c" capColor="#fff8e7" animated={jRun} scale={0.86} />
        )}
        {cLvl >= 3 && (
          <MiniFloorWorker x={600} y={356} apronColor="#0284c7" hairColor="#4e342e" animated={cRun} scale={0.84} flip={-1} tool="jar" />
        )}
      </g>
    );
  }
  if (regionId === 'wheat_environment') {
    const bLvl = Number(factories?.bakery?.level || 1);
    const bRun = factories?.bakery?.state === 'processing' && (factories?.bakery?.readyAtMs || 0) > nowMs;
    return (
      <g style={{ pointerEvents: 'none' }}>
        {bLvl >= 2 && (
          <MiniFloorWorker x={472} y={362} apronColor="#f59e0b" hairColor="#6b4226" capColor="#fff8e7" animated={bRun} scale={0.88} />
        )}
        {bLvl >= 3 && (
          <MiniFloorWorker x={626} y={356} apronColor="#d97706" hairColor="#5a392c" animated={bRun} scale={0.86} flip={-1} tool="paddle" />
        )}
      </g>
    );
  }
  if (regionId === 'coffee_cafe') {
    const cLvl = Number(factories?.cafe_roastery?.level || 1);
    const cRun = factories?.cafe_roastery?.state === 'processing' && (factories?.cafe_roastery?.readyAtMs || 0) > nowMs;
    const dropPath = 'M 472 280 L 472 356';
    return (
      <g style={{ pointerEvents: 'none' }}>
        {/* 2nd-floor vertical bean drop pipe connecting painted upper roaster to lower bar */}
        <rect x="466" y="276" width="12" height="84" rx="2" fill="#92400e" stroke={INK} strokeWidth="1.6" opacity="0.88" />
        <MotionBeltItems
          pathD={dropPath}
          count={3}
          dur={2.1}
          running={cRun}
          renderItem={() => (
            <circle cx="0" cy="0" r="3" fill="#451a03" stroke="#fde68a" strokeWidth="0.7" />
          )}
        />
        {/* Gentle warm steam on Floor 2 copper roaster */}
        {cRun && (
          <>
            <circle cx="486" cy="212" r="5" fill="#fff8e7" className="et-steam" />
            <circle cx="496" cy="202" r="4" fill="#fff8e7" className="et-steam" style={{ animationDelay: '-0.9s' }} />
          </>
        )}
        {/* Floor 2 mini roaster worker */}
        <MiniFloorWorker x={516} y={248} apronColor="#78350f" hairColor="#4e342e" capColor="#fff8e7" animated={cRun} scale={0.82} tool="paddle" />
        {/* Floor 1 mini barista unlocked at Lv.2+ */}
        {cLvl >= 2 && (
          <MiniFloorWorker x={568} y={396} apronColor="#15803d" hairColor="#6b4226" animated={cRun} scale={0.88} flip={-1} tool="jar" />
        )}
      </g>
    );
  }
  return null;
}

export default EssayTownMultiFloorFactory;
