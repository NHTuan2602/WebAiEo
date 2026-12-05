// ==========================================
// KNIGHT BATTLE OVERHEAD TITLE BADGE HELPER
// Resolves equipped Member Title colors/gradients/glows for Canvas rendering
// in both 1vs1 PvP and Chinh Chiến (no React/DOM dependencies for server & test reuse).
// ==========================================

const COLOR_KEY_PALETTES = {
  amber: {
    bgStart: 'rgba(120, 53, 15, 0.92)',
    bgEnd: 'rgba(180, 83, 9, 0.92)',
    borderColor: '#fbbf24',
    textColor: '#fef3c7',
    glowColor: 'rgba(251, 191, 36, 0.55)'
  },
  gold: {
    bgStart: 'rgba(133, 77, 14, 0.94)',
    bgEnd: 'rgba(202, 138, 4, 0.94)',
    borderColor: '#fde047',
    textColor: '#fefce8',
    glowColor: 'rgba(253, 224, 71, 0.65)'
  },
  rose: {
    bgStart: 'rgba(136, 19, 55, 0.92)',
    bgEnd: 'rgba(190, 18, 60, 0.92)',
    borderColor: '#fb7185',
    textColor: '#ffe4e6',
    glowColor: 'rgba(251, 113, 133, 0.55)'
  },
  red: {
    bgStart: 'rgba(127, 29, 29, 0.92)',
    bgEnd: 'rgba(185, 28, 28, 0.92)',
    borderColor: '#f87171',
    textColor: '#fee2e2',
    glowColor: 'rgba(248, 113, 113, 0.55)'
  },
  pink: {
    bgStart: 'rgba(131, 24, 67, 0.92)',
    bgEnd: 'rgba(190, 24, 93, 0.92)',
    borderColor: '#f472b6',
    textColor: '#fce7f3',
    glowColor: 'rgba(244, 114, 182, 0.55)'
  },
  fuchsia: {
    bgStart: 'rgba(112, 26, 117, 0.92)',
    bgEnd: 'rgba(162, 28, 175, 0.92)',
    borderColor: '#e879f9',
    textColor: '#fae8ff',
    glowColor: 'rgba(232, 121, 249, 0.6)'
  },
  purple: {
    bgStart: 'rgba(88, 28, 135, 0.92)',
    bgEnd: 'rgba(126, 34, 206, 0.92)',
    borderColor: '#c084fc',
    textColor: '#f3e8ff',
    glowColor: 'rgba(192, 132, 252, 0.6)'
  },
  violet: {
    bgStart: 'rgba(76, 29, 149, 0.92)',
    bgEnd: 'rgba(109, 40, 217, 0.92)',
    borderColor: '#a78bfa',
    textColor: '#ede9fe',
    glowColor: 'rgba(167, 139, 250, 0.55)'
  },
  indigo: {
    bgStart: 'rgba(49, 46, 129, 0.92)',
    bgEnd: 'rgba(67, 56, 202, 0.92)',
    borderColor: '#818cf8',
    textColor: '#e0e7ff',
    glowColor: 'rgba(129, 140, 248, 0.55)'
  },
  sky: {
    bgStart: 'rgba(12, 74, 110, 0.92)',
    bgEnd: 'rgba(3, 105, 161, 0.92)',
    borderColor: '#38bdf8',
    textColor: '#e0f2fe',
    glowColor: 'rgba(56, 189, 248, 0.55)'
  },
  cyan: {
    bgStart: 'rgba(22, 78, 99, 0.92)',
    bgEnd: 'rgba(14, 116, 144, 0.92)',
    borderColor: '#22d3ee',
    textColor: '#cffafe',
    glowColor: 'rgba(34, 211, 238, 0.6)'
  },
  teal: {
    bgStart: 'rgba(19, 78, 74, 0.92)',
    bgEnd: 'rgba(15, 118, 110, 0.92)',
    borderColor: '#2dd4bf',
    textColor: '#ccfbf1',
    glowColor: 'rgba(45, 212, 191, 0.55)'
  },
  emerald: {
    bgStart: 'rgba(6, 78, 59, 0.92)',
    bgEnd: 'rgba(4, 120, 87, 0.92)',
    borderColor: '#34d399',
    textColor: '#d1fae5',
    glowColor: 'rgba(52, 211, 153, 0.55)'
  },
  orange: {
    bgStart: 'rgba(124, 45, 18, 0.92)',
    bgEnd: 'rgba(194, 65, 12, 0.92)',
    borderColor: '#fb923c',
    textColor: '#ffedd5',
    glowColor: 'rgba(251, 146, 60, 0.55)'
  },
  slate: {
    bgStart: 'rgba(30, 41, 59, 0.92)',
    bgEnd: 'rgba(51, 65, 85, 0.92)',
    borderColor: '#94a3b8',
    textColor: '#f1f5f9',
    glowColor: 'rgba(148, 163, 184, 0.4)'
  },
  rainbow: {
    bgStart: 'rgba(124, 58, 237, 0.94)',
    bgEnd: 'rgba(219, 39, 119, 0.94)',
    borderColor: '#fde047',
    textColor: '#ffffff',
    glowColor: 'rgba(232, 121, 249, 0.72)'
  }
};

function inferColorKeyFromBadgeClass(badgeClass = '', titleObj = {}) {
  const explicitKey = String(titleObj?.colorKey || '').trim().toLowerCase();
  if (explicitKey && COLOR_KEY_PALETTES[explicitKey]) return explicitKey;

  const cls = `${badgeClass || ''} ${titleObj?.heroBadgeClass || ''} ${titleObj?.gameBadgeClass || ''} ${titleObj?.vipHaloClass || ''}`.toLowerCase();
  if (titleObj?.isVipBundleTitle || titleObj?.isPaidTitle || cls.includes('vip') || cls.includes('rainbow')) {
    if (cls.includes('amber') || cls.includes('yellow') || cls.includes('gold')) return 'gold';
    if (cls.includes('cyan') || cls.includes('teal')) return 'cyan';
    if (cls.includes('fuchsia') || cls.includes('pink')) return 'rainbow';
  }
  const order = [
    'fuchsia',
    'purple',
    'violet',
    'rose',
    'pink',
    'red',
    'amber',
    'orange',
    'cyan',
    'teal',
    'emerald',
    'sky',
    'indigo'
  ];
  for (const key of order) {
    if (cls.includes(key)) return key;
  }
  return 'amber';
}

/**
 * Converts a resolved profile title object (or lightweight server title payload) into
 * a compact, serializable badge descriptor with exact canvas colors/gradients.
 */
export function resolveBattleTitleBadgePayload(titleObj = null) {
  if (!titleObj || typeof titleObj !== 'object') return null;
  const label = String(titleObj.label || '').trim();
  if (!label) return null;

  // Already normalized canvas badge payload
  if (titleObj.bgStart && titleObj.borderColor && titleObj.textColor) {
    return {
      id: String(titleObj.id || ''),
      label: label.slice(0, 44),
      icon: String(titleObj.icon || '').slice(0, 6),
      bgStart: String(titleObj.bgStart),
      bgEnd: String(titleObj.bgEnd || titleObj.bgStart),
      borderColor: String(titleObj.borderColor),
      textColor: String(titleObj.textColor),
      glowColor: String(titleObj.glowColor || 'rgba(251, 191, 36, 0.45)'),
      isShimmer: Boolean(titleObj.isShimmer)
    };
  }

  const colorKey = inferColorKeyFromBadgeClass(titleObj.badgeClass, titleObj);
  const palette = COLOR_KEY_PALETTES[colorKey] || COLOR_KEY_PALETTES.amber;
  const isShimmer = Boolean(
    titleObj.isVipBundleTitle ||
      titleObj.isPaidTitle ||
      titleObj.isDailyRankTitle ||
      titleObj.isSecretTitle ||
      titleObj.isStaffOnly ||
      titleObj.vipHaloClass
  );

  return {
    id: String(titleObj.id || ''),
    label: label.slice(0, 44),
    icon: String(titleObj.icon || '').slice(0, 6),
    bgStart: palette.bgStart,
    bgEnd: palette.bgEnd,
    borderColor: palette.borderColor,
    textColor: palette.textColor,
    glowColor: palette.glowColor,
    isShimmer
  };
}

/**
 * Draws a crisp, glow-bordered Title pill on a 2D battle canvas directly above the fighter's nameplate.
 * Automatically clips text cleanly to `maxWidth` so it never overflows or collides with hearts/HP bars.
 */
export function drawCanvasOverheadTitlePill(
  ctx,
  { x, centerY, titleBadge, maxWidth = 178, now = Date.now() } = {}
) {
  if (!ctx || !titleBadge || !titleBadge.label) return;
  const rawText = titleBadge.icon ? `${titleBadge.icon} ${titleBadge.label}` : titleBadge.label;

  ctx.save();
  ctx.font = '800 10px sans-serif';
  let displayText = rawText;
  const padX = 14;
  if (ctx.measureText(displayText).width + padX > maxWidth) {
    while (displayText.length > 6 && ctx.measureText(`${displayText}…`).width + padX > maxWidth) {
      displayText = displayText.slice(0, -1);
    }
    displayText = `${displayText.trim()}…`;
  }

  const pillW = Math.min(maxWidth, Math.max(66, Math.ceil(ctx.measureText(displayText).width + padX)));
  const pillH = 16;
  const leftX = x - pillW / 2;
  const topY = centerY - pillH / 2;

  const grad = ctx.createLinearGradient(leftX, topY, leftX + pillW, topY + pillH);
  grad.addColorStop(0, titleBadge.bgStart || 'rgba(120, 53, 15, 0.92)');
  grad.addColorStop(1, titleBadge.bgEnd || 'rgba(180, 83, 9, 0.92)');

  ctx.shadowColor = titleBadge.glowColor || 'rgba(251, 191, 36, 0.5)';
  ctx.shadowBlur = titleBadge.isShimmer ? 8 + Math.sin(now * 0.008) * 3 : 5;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(leftX, topY, pillW, pillH, 999);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = titleBadge.borderColor || '#fbbf24';
  ctx.lineWidth = titleBadge.isShimmer ? 1.4 : 1.0;
  ctx.stroke();

  // Subtle animated shimmer highlight sweep for VIP / Ranked / Secret titles
  if (titleBadge.isShimmer) {
    const sweepT = ((now % 2600) / 2600);
    const sweepX = leftX + sweepT * pillW;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(leftX, topY, pillW, pillH, 999);
    ctx.clip();
    const shine = ctx.createLinearGradient(sweepX - 18, topY, sweepX + 18, topY + pillH);
    shine.addColorStop(0, 'rgba(255,255,255,0)');
    shine.addColorStop(0.5, 'rgba(255,255,255,0.28)');
    shine.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shine;
    ctx.fillRect(leftX, topY, pillW, pillH);
    ctx.restore();
  }

  ctx.fillStyle = titleBadge.textColor || '#fef3c7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayText, x, centerY + 0.5);
  ctx.restore();
}
