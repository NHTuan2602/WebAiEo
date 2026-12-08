// ==========================================
// KNIGHT & DRAGON 5★ HERO UNIQUE FINISHER VFX ENGINE
// - Every single 5★ hero (27/27) has a dedicated, unmistakable custom finisher choreography.
// - 4★ heroes use the classic default finisher cleanly (zero "SLOW MOTION" text).
// ==========================================

export const KNIGHT_5STAR_FINISHER_REGISTRY = {
  // ---- 10 STANDARD 5★ HEROES ----
  ronin_kenji: {
    id: 'finisher_ronin_kenji',
    heroId: 'ronin_kenji',
    styleKey: 'brain_thunder_pillar',
    label: 'LÔI TRÍ THIÊN PHẠT',
    primaryColor: '#38bdf8',
    secondaryColor: '#fde047',
    accentColor: '#e0f2fe',
    durationMs: 1900
  },
  assassin_kael: {
    id: 'finisher_assassin_kael',
    heroId: 'assassin_kael',
    styleKey: 'crimson_x_assassinate',
    label: 'HUYẾT ẢNH THẬP TỰ TRẢM',
    primaryColor: '#ef4444',
    secondaryColor: '#991b1b',
    accentColor: '#fecaca',
    durationMs: 1850
  },
  cyber_nova: {
    id: 'finisher_cyber_nova',
    heroId: 'cyber_nova',
    styleKey: 'rgb_cyber_glitch_beam',
    label: 'HẮC ÁM RGB XUNG KÍCH',
    primaryColor: '#06b6d4',
    secondaryColor: '#f43f5e',
    accentColor: '#a855f7',
    durationMs: 1900
  },
  pepe_wizard: {
    id: 'finisher_pepe_wizard',
    heroId: 'pepe_wizard',
    styleKey: 'arcane_rune_meteor',
    label: 'MA PHÁP PHONG ẤN PEPE',
    primaryColor: '#4ade80',
    secondaryColor: '#818cf8',
    accentColor: '#fef08a',
    durationMs: 1950
  },
  capybara_chill: {
    id: 'finisher_capybara_chill',
    heroId: 'capybara_chill',
    styleKey: 'citrus_bamboo_blossom',
    label: 'TRÚC LÂM QUÝT VŨ',
    primaryColor: '#f97316',
    secondaryColor: '#22c55e',
    accentColor: '#fde68a',
    durationMs: 1900
  },
  buff_doge_titan: {
    id: 'finisher_buff_doge_titan',
    heroId: 'buff_doge_titan',
    styleKey: 'titan_sky_leap_slam',
    label: 'THIÊN GIÁNG CƠ BẮP ĐẬP ĐẤT',
    primaryColor: '#f59e0b',
    secondaryColor: '#dc2626',
    accentColor: '#fef08a',
    durationMs: 2000
  },
  sigma_moai: {
    id: 'finisher_sigma_moai',
    heroId: 'sigma_moai',
    styleKey: 'monolith_sky_drop',
    label: 'CỘT ĐÁ PHỤC SINH GIÁNG TRẦN',
    primaryColor: '#94a3b8',
    secondaryColor: '#38bdf8',
    accentColor: '#e2e8f0',
    durationMs: 1950
  },
  maxwell_spin_cat: {
    id: 'finisher_maxwell_spin_cat',
    heroId: 'maxwell_spin_cat',
    styleKey: 'sonic_vinyl_vortex',
    label: 'XOAY VÒNG THÔI MIÊN',
    primaryColor: '#e879f9',
    secondaryColor: '#6366f1',
    accentColor: '#fae8ff',
    durationMs: 1900
  },
  thinking_monkey_sage: {
    id: 'finisher_thinking_monkey_sage',
    heroId: 'thinking_monkey_sage',
    styleKey: 'enlightenment_halo_lance',
    label: 'THIÊN CƠ CHỈ ĐIỂM',
    primaryColor: '#0284c7',
    secondaryColor: '#fde047',
    accentColor: '#bae6fd',
    durationMs: 1900
  },
  two_buttons_sweat_hero: {
    id: 'finisher_two_buttons_sweat_hero',
    heroId: 'two_buttons_sweat_hero',
    styleKey: 'dual_red_button_nuke',
    label: 'NHẤN ĐÔI NÚT ĐỎ HỦY DIỆT',
    primaryColor: '#ef4444',
    secondaryColor: '#fbbf24',
    accentColor: '#ffffff',
    durationMs: 1950
  },

  // ---- 17 EXCLUSIVE LIMITED 5★ HEROES ----
  dragon_empress: {
    id: 'finisher_dragon_empress',
    heroId: 'dragon_empress',
    styleKey: 'triple_dragon_breath',
    label: 'TAM LONG HỎA DIỆT',
    primaryColor: '#f59e0b',
    secondaryColor: '#ef4444',
    accentColor: '#fef08a',
    durationMs: 2050
  },
  berserker_drake: {
    id: 'finisher_berserker_drake',
    heroId: 'berserker_drake',
    styleKey: 'royal_gilded_cleave',
    label: 'HOÀNG GIA CHIẾN PHỦ',
    primaryColor: '#f97316',
    secondaryColor: '#fbbf24',
    accentColor: '#fff7ed',
    durationMs: 1950
  },
  archmage_zephyr: {
    id: 'finisher_archmage_zephyr',
    heroId: 'archmage_zephyr',
    styleKey: 'galaxy_supernova_beam',
    label: 'THIÊN HÀ SIÊU TÂN TINH',
    primaryColor: '#a855f7',
    secondaryColor: '#38bdf8',
    accentColor: '#f5d0fe',
    durationMs: 2050
  },
  valkyrie_celestia: {
    id: 'finisher_valkyrie_celestia',
    heroId: 'valkyrie_celestia',
    styleKey: 'geometry_laser_cage',
    label: 'MA TRẬN HÌNH HỌC ĐA CHIỀU',
    primaryColor: '#38bdf8',
    secondaryColor: '#fef08a',
    accentColor: '#ffffff',
    durationMs: 2000
  },
  emperor_raiden: {
    id: 'finisher_emperor_raiden',
    heroId: 'emperor_raiden',
    styleKey: 'raiden_thunder_tempest',
    label: 'LÔI ĐẾ CUỒNG BÃO',
    primaryColor: '#f43f5e',
    secondaryColor: '#facc15',
    accentColor: '#e879f9',
    durationMs: 2000
  },
  gigachad_knight: {
    id: 'finisher_gigachad_knight',
    heroId: 'gigachad_knight',
    styleKey: 'gigachad_orbital_slam',
    label: 'ĐẠI ĐẾ CHẤN ĐỘNG ĐẠI ĐỊA',
    primaryColor: '#fbbf24',
    secondaryColor: '#e2e8f0',
    accentColor: '#ffffff',
    durationMs: 2100
  },
  bing_chilling_panda: {
    id: 'finisher_bing_chilling_panda',
    heroId: 'bing_chilling_panda',
    styleKey: 'glacial_spear_shatter',
    label: 'BĂNG GIÁ VẠN TRƯỢNG',
    primaryColor: '#38bdf8',
    secondaryColor: '#e0f2fe',
    accentColor: '#0284c7',
    durationMs: 2000
  },
  shrek_swamp_king: {
    id: 'finisher_shrek_swamp_king',
    heroId: 'shrek_swamp_king',
    styleKey: 'swamp_seismic_eruption',
    label: 'ĐẦM LẦY ĐỊA CHẤN',
    primaryColor: '#84cc16',
    secondaryColor: '#bef264',
    accentColor: '#fef08a',
    durationMs: 2000
  },
  ultra_instinct_hamster: {
    id: 'finisher_ultra_instinct_hamster',
    heroId: 'ultra_instinct_hamster',
    styleKey: 'four_clone_omnislash',
    label: 'BẢN NĂNG TỨ PHƯƠNG TRẢM',
    primaryColor: '#38bdf8',
    secondaryColor: '#e2e8f0',
    accentColor: '#ffffff',
    durationMs: 2100
  },
  capybara_chill_minister: {
    id: 'finisher_capybara_chill_minister',
    heroId: 'capybara_chill_minister',
    styleKey: 'orbital_blade_rain',
    label: 'VẠN KIẾM SUỐI NÓNG',
    primaryColor: '#fb923c',
    secondaryColor: '#fde047',
    accentColor: '#38bdf8',
    durationMs: 2000
  },
  chill_guy_hands_pocket: {
    id: 'finisher_chill_guy_hands_pocket',
    heroId: 'chill_guy_hands_pocket',
    styleKey: 'chill_timestop_cleave',
    label: 'NGƯNG ĐỌNG THỜI KHÔNG',
    primaryColor: '#38bdf8',
    secondaryColor: '#94a3b8',
    accentColor: '#e0f2fe',
    durationMs: 2000
  },
  pedro_spinning_raccoon: {
    id: 'finisher_pedro_spinning_raccoon',
    heroId: 'pedro_spinning_raccoon',
    styleKey: 'rainbow_disco_cyclone',
    label: 'CUỒNG PHONG DISCO PEDRO',
    primaryColor: '#e879f9',
    secondaryColor: '#facc15',
    accentColor: '#22d3ee',
    durationMs: 2000
  },
  maxwell_spinning_cat: {
    id: 'finisher_maxwell_spinning_cat',
    heroId: 'maxwell_spinning_cat',
    styleKey: 'cat_3d_singularity',
    label: 'HỐ ĐEN QUỸ ĐẠO 3D',
    primaryColor: '#38bdf8',
    secondaryColor: '#ef4444',
    accentColor: '#f8fafc',
    durationMs: 2000
  },
  coffin_dance_captain: {
    id: 'finisher_coffin_dance_captain',
    heroId: 'coffin_dance_captain',
    styleKey: 'golden_spotlight_wave',
    label: 'VŨ ĐIỆU TIỄN SẢNH',
    primaryColor: '#fbbf24',
    secondaryColor: '#ef4444',
    accentColor: '#fef9c3',
    durationMs: 2050
  },
  uno_reverse_sorcerer: {
    id: 'finisher_uno_reverse_sorcerer',
    heroId: 'uno_reverse_sorcerer',
    styleKey: 'uno_reverse_shatter',
    label: 'ĐẢO NGƯỢC KHÔNG GIAN UNO',
    primaryColor: '#ef4444',
    secondaryColor: '#facc15',
    accentColor: '#3b82f6',
    durationMs: 2050
  },
  patrick_sigma_suit: {
    id: 'finisher_patrick_sigma_suit',
    heroId: 'patrick_sigma_suit',
    styleKey: 'sigma_crimson_barrage',
    label: 'LIÊN HOÀN ÁNH NHÌN SIGMA',
    primaryColor: '#e11d48',
    secondaryColor: '#fda4af',
    accentColor: '#ffffff',
    durationMs: 2000
  },
  el_risitas_laugh_lord: {
    id: 'finisher_el_risitas_laugh_lord',
    heroId: 'el_risitas_laugh_lord',
    styleKey: 'seismic_laugh_shockwave',
    label: 'SÓNG ÂM ĐẬP BÀN CHẤN THIÊN',
    primaryColor: '#facc15',
    secondaryColor: '#dc2626',
    accentColor: '#fef08a',
    durationMs: 2000
  },
  shuka_chains: {
    id: 'finisher_shuka_chains',
    heroId: 'shuka_chains',
    styleKey: 'crimson_chain_judgement',
    label: 'HOÀNG KIM PHÁN XÍCH',
    primaryColor: '#dc2626',
    secondaryColor: '#f59e0b',
    accentColor: '#fef08a',
    durationMs: 2100
  }
};

export const DEFAULT_4STAR_FINISHER_SPEC = {
  id: 'default_4star',
  heroId: '',
  styleKey: 'default_4star',
  label: 'KẾT LIỄU',
  primaryColor: '#fde047',
  secondaryColor: '#fb7185',
  accentColor: '#ffffff',
  durationMs: 1650,
  isCustom5Star: false
};

export function resolveHeroFinisherSpec(skin = null) {
  if (!skin || typeof skin !== 'object') return DEFAULT_4STAR_FINISHER_SPEC;
  const is5Star = Number(skin.starRarity) >= 5;
  if (!is5Star) return DEFAULT_4STAR_FINISHER_SPEC;
  const hit = KNIGHT_5STAR_FINISHER_REGISTRY[skin.id];
  if (hit) {
    return { ...hit, isCustom5Star: true };
  }
  return {
    id: `finisher_5star_${skin.id || 'custom'}`,
    heroId: skin.id || '',
    styleKey: 'four_clone_omnislash',
    label: 'TẤT SÁT 5 SAO',
    primaryColor: skin.slashColor || '#fbbf24',
    secondaryColor: skin.bladeColor || '#38bdf8',
    accentColor: '#ffffff',
    durationMs: 1900,
    isCustom5Star: true
  };
}

/**
 * Computes custom attacker sprite override offsets during a 5★ finisher
 * (e.g. high sky leap + ground dive for titan/gigachad/moai, or hidden main body during 4-clone vanish).
 */
export function getFinisherAttackerTransform(spec, progress = 0, dir = 1, w = 720, h = 230) {
  if (!spec?.isCustom5Star) return { dx: 0, dy: 0, alpha: 1, scale: 1, rot: 0 };
  const p = Math.max(0, Math.min(1, progress));
  const style = spec.styleKey;

  if (
    style === 'titan_sky_leap_slam' ||
    style === 'gigachad_orbital_slam' ||
    style === 'royal_gilded_cleave'
  ) {
    // Phase 1 (0..0.42): leap straight up into sky; Phase 2 (0.42..0.62): meteor dive onto target; Phase 3: crater shockwave
    if (p < 0.42) {
      const t = p / 0.42;
      return {
        dx: dir * w * 0.22 * t,
        dy: -Math.sin(t * Math.PI * 0.5) * h * 0.72,
        alpha: 1,
        scale: 1 + t * 0.16,
        rot: dir * t * 0.35
      };
    }
    if (p < 0.62) {
      const t = (p - 0.42) / 0.2;
      return {
        dx: dir * w * (0.22 + 0.24 * t),
        dy: -h * 0.72 * (1 - t * t),
        alpha: 1,
        scale: 1.16 - t * 0.08,
        rot: dir * (0.35 + t * 0.35)
      };
    }
    return {
      dx: dir * w * 0.46,
      dy: 0,
      alpha: 1,
      scale: 1.05,
      rot: dir * 0.1
    };
  }

  if (style === 'four_clone_omnislash' || style === 'crimson_x_assassinate' || style === 'sigma_crimson_barrage') {
    // Vanishes into hyper-speed clones between 0.15 and 0.80, then reappears in victorious stance
    if (p > 0.14 && p < 0.82) {
      return { dx: dir * w * 0.1, dy: 0, alpha: 0.18, scale: 0.95, rot: 0 };
    }
    return { dx: dir * w * 0.35, dy: 0, alpha: 1, scale: 1.06, rot: 0 };
  }

  if (style === 'chill_timestop_cleave') {
    // Casually walks right past target with hands in pockets before delayed shatter!
    const t = Math.min(1, p / 0.65);
    return {
      dx: dir * w * 0.52 * t,
      dy: 0,
      alpha: 1,
      scale: 1,
      rot: 0
    };
  }

  if (style === 'rainbow_disco_cyclone' || style === 'sonic_vinyl_vortex' || style === 'cat_3d_singularity') {
    const spinT = Math.min(1, p * 1.4);
    return {
      dx: dir * w * 0.38 * Math.sin(spinT * Math.PI * 0.5),
      dy: -Math.sin(p * Math.PI) * 32,
      alpha: 1,
      scale: 1 + Math.sin(p * Math.PI) * 0.15,
      rot: p * Math.PI * 6 * dir
    };
  }

  return {
    dx: dir * w * 0.16 * Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5),
    dy: 0,
    alpha: 1,
    scale: 1.04,
    rot: 0
  };
}

function drawRadialImpactBurst(ctx, x, y, radius, primary, secondary, alpha) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const g = ctx.createRadialGradient(x, y, 4, x, y, radius);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.35, primary);
  g.addColorStop(0.7, secondary);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGroundCraterShockwave(ctx, x, groundY, progress, primary, secondary) {
  const t = Math.max(0, Math.min(1, progress));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let r = 0; r < 3; r += 1) {
    const rt = Math.max(0, Math.min(1, t * 1.35 - r * 0.16));
    if (rt <= 0) continue;
    ctx.strokeStyle = r === 0 ? '#ffffff' : r === 1 ? primary : secondary;
    ctx.globalAlpha = (1 - rt) * 0.9;
    ctx.lineWidth = Math.max(1.5, (1 - rt) * 6);
    ctx.beginPath();
    ctx.ellipse(x, groundY + 2, 22 + rt * 155, 8 + rt * 34, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Erupting ground debris pillars
  for (let i = -3; i <= 3; i += 1) {
    const spreadX = x + i * (18 + t * 28);
    const pillarH = Math.max(0, (1 - t) * (42 + (3 - Math.abs(i)) * 18));
    ctx.fillStyle = i % 2 === 0 ? primary : secondary;
    ctx.globalAlpha = (1 - t) * 0.85;
    ctx.beginPath();
    ctx.moveTo(spreadX - 8, groundY + 4);
    ctx.lineTo(spreadX, groundY - pillarH);
    ctx.lineTo(spreadX + 8, groundY + 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSlashLine(ctx, x1, y1, x2, y2, color, width = 5, alpha = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.2, width * 0.38);
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders the hero's finisher VFX on the 2D duel canvas.
 * - For 4★ heroes: clean default katana horizon cut + cinema letterbox (NO "SLOW MOTION" text).
 * - For 5★ heroes: 27 tailored visual finishers matching each hero's unique theme!
 */
export function renderHeroFinisherCanvasEffect(
  ctx,
  {
    w,
    h,
    groundY,
    progress = 0,
    attackerX,
    targetX,
    targetY,
    dir = 1,
    spec = DEFAULT_4STAR_FINISHER_SPEC,
    attackerImg = null,
    attackerDrawW = 84,
    attackerDrawH = 96,
    now = Date.now()
  } = {}
) {
  if (!ctx) return;
  const p = Math.max(0, Math.min(1, progress));
  const rem = 1 - p;
  const primary = spec?.primaryColor || '#fde047';
  const secondary = spec?.secondaryColor || '#fb7185';
  const accent = spec?.accentColor || '#ffffff';
  const cy = targetY ?? groundY - 54;

  // 4★ Default Finisher (clean katana horizon cut + letterbox, zero text)
  if (!spec?.isCustom5Star) {
    drawSlashLine(ctx, 0, h * 0.64, w, h * 0.36, primary, Math.max(1.5, rem * 5.5), 0.88);
    const barH = Math.round(h * 0.1);
    ctx.fillStyle = 'rgba(4, 6, 12, 0.9)';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
    return;
  }

  // Dramatic vignette dim for all 5★ Ultimate Finishers
  ctx.save();
  ctx.fillStyle = `rgba(3, 6, 18, ${0.42 * Math.sin(p * Math.PI)})`;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  const style = spec.styleKey;

  switch (style) {
    // 1. 4-DIRECTION PHANTOM CLONE OMNISLASH CONVERGENCE (Ultra Instinct Hamster)
    case 'four_clone_omnislash': {
      const offsets = [
        { ox: -105, oy: -55 },
        { ox: 105, oy: -55 },
        { ox: -95, oy: 28 },
        { ox: 95, oy: 28 }
      ];
      const convergeT = p < 0.35 ? p / 0.35 : p < 0.72 ? 1 - (p - 0.35) / 0.37 : 0;
      offsets.forEach((off, idx) => {
        const cx = targetX + off.ox * convergeT;
        const py = cy + off.oy * convergeT;
        if (attackerImg && attackerImg.complete && attackerImg.naturalWidth > 0 && p < 0.78) {
          ctx.save();
          ctx.globalAlpha = 0.68 * (1 - Math.abs(p - 0.45));
          ctx.translate(cx, py + attackerDrawH * 0.45);
          if (off.ox > 0) ctx.scale(-1, 1);
          ctx.shadowColor = primary;
          ctx.shadowBlur = 16;
          ctx.drawImage(attackerImg, -attackerDrawW / 2, -attackerDrawH, attackerDrawW * 0.88, attackerDrawH * 0.88);
          ctx.restore();
        }
        if (p >= 0.38) {
          const slAlpha = Math.max(0, 1 - (p - 0.38) * 1.9);
          drawSlashLine(ctx, targetX + off.ox * 1.1, cy + off.oy * 1.1, targetX - off.ox * 0.85, cy - off.oy * 0.85, idx % 2 === 0 ? primary : accent, 6.5 * slAlpha, slAlpha);
        }
      });
      if (p >= 0.52) {
        drawRadialImpactBurst(ctx, targetX, cy, 35 + (p - 0.52) * 210, accent, primary, 1 - (p - 0.52) * 1.8);
      }
      break;
    }

    // 2. SKY LEAP & METEOR GROUND SLAM (Buff Doge / GigaChad / Berserker Drake)
    case 'titan_sky_leap_slam':
    case 'gigachad_orbital_slam':
    case 'royal_gilded_cleave': {
      if (p >= 0.36 && p <= 0.68) {
        // Blazing meteor dive trail from sky to target
        const trailGrad = ctx.createLinearGradient(targetX, 0, targetX, groundY);
        trailGrad.addColorStop(0, 'rgba(255,255,255,0)');
        trailGrad.addColorStop(0.5, primary);
        trailGrad.addColorStop(1, accent);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = trailGrad;
        ctx.fillRect(targetX - 24, 0, 48, groundY);
        ctx.restore();
      }
      if (p >= 0.54) {
        const imp = (p - 0.54) / 0.46;
        drawGroundCraterShockwave(ctx, targetX, groundY, imp, primary, secondary);
        drawRadialImpactBurst(ctx, targetX, groundY - 22, 40 + imp * 165, primary, secondary, 1 - imp);
      }
      break;
    }

    // 3. MONOLITH SKY DROP (Sigma Moai)
    case 'monolith_sky_drop': {
      const dropT = Math.min(1, p / 0.52);
      const stoneY = -90 + (groundY + 75) * (dropT * dropT);
      ctx.save();
      ctx.translate(targetX, Math.min(groundY, stoneY));
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 3;
      ctx.shadowColor = secondary;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(-26, 0);
      ctx.lineTo(-20, -92);
      ctx.lineTo(18, -96);
      ctx.lineTo(26, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🗿', 0, -34);
      ctx.restore();
      if (p >= 0.48) {
        drawGroundCraterShockwave(ctx, targetX, groundY, (p - 0.48) / 0.52, secondary, primary);
      }
      break;
    }

    // 4. TRIPLE DRAGON BREATH CONVERGENCE (Dragon Empress Kevin)
    case 'triple_dragon_breath': {
      [-36, 0, 36].forEach((dy, idx) => {
        const beamColor = idx === 1 ? accent : idx === 0 ? primary : secondary;
        const beamW = (idx === 1 ? 18 : 11) * Math.sin(p * Math.PI);
        drawSlashLine(ctx, attackerX + dir * 20, cy + dy - 14, targetX, cy, beamColor, Math.max(2, beamW), 0.9);
      });
      drawRadialImpactBurst(ctx, targetX, cy, 30 + p * 145, primary, secondary, rem * 1.25);
      break;
    }

    // 5. COSMIC GALAXY SUPERNOVA BEAM (Archmage Zephyr)
    case 'galaxy_supernova_beam': {
      const beamH = 12 + Math.sin(p * Math.PI) * 44;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(attackerX, cy, targetX, cy);
      grad.addColorStop(0, primary);
      grad.addColorStop(0.5, secondary);
      grad.addColorStop(1, accent);
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.85 * Math.sin(p * Math.PI);
      const minX = Math.min(attackerX, targetX);
      ctx.fillRect(minX, cy - beamH / 2, Math.abs(targetX - attackerX), beamH);
      // Orbiting galaxy stars
      for (let s = 0; s < 14; s += 1) {
        const ang = now * 0.012 + (Math.PI * 2 * s) / 14;
        const rad = 24 + p * 85;
        ctx.fillStyle = s % 2 === 0 ? '#ffffff' : primary;
        ctx.beginPath();
        ctx.arc(targetX + Math.cos(ang) * rad, cy + Math.sin(ang) * rad * 0.5, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      drawRadialImpactBurst(ctx, targetX, cy, 45 + p * 120, primary, secondary, rem * 1.1);
      break;
    }

    // 6. GEOMETRIC MATH LASER CAGE (Valkyrie Celestia)
    case 'geometry_laser_cage': {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = primary;
      ctx.shadowColor = secondary;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = Math.sin(p * Math.PI);
      const r = 72 * (1 - p * 0.35);
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI * 2 * i) / 6 + p * 2.4;
        const px = targetX + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(targetX, cy, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      // Floating glowing math symbols
      ctx.fillStyle = secondary;
      ctx.font = 'bold 13px monospace';
      ['sin²θ', 'π', '∑', '√x', '∞'].forEach((sym, i) => {
        const a = p * 4 + (Math.PI * 2 * i) / 5;
        ctx.fillText(sym, targetX + Math.cos(a) * (r + 18), cy + Math.sin(a) * (r * 0.7));
      });
      ctx.restore();
      if (p > 0.5) drawRadialImpactBurst(ctx, targetX, cy, (p - 0.5) * 220, primary, secondary, 1 - (p - 0.5) * 2);
      break;
    }

    // 7. UNO REVERSE DIMENSIONAL CARD SHATTER (Uno Reverse Sorcerer)
    case 'uno_reverse_shatter': {
      ctx.save();
      ctx.translate(targetX, cy);
      ctx.rotate(p * Math.PI * 2);
      const sc = p < 0.65 ? 0.5 + (p / 0.65) * 0.9 : 1.4 + (p - 0.65) * 2.2;
      ctx.scale(sc, sc);
      ctx.globalAlpha = p < 0.75 ? 0.95 : Math.max(0, 1 - (p - 0.75) * 4);
      ctx.fillStyle = primary;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-24, -34, 48, 68, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = secondary;
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔄', 0, 0);
      ctx.restore();
      if (p >= 0.58) {
        drawRadialImpactBurst(ctx, targetX, cy, (p - 0.58) * 260, secondary, accent, 1 - (p - 0.58) * 2.2);
      }
      break;
    }

    // 8. GLACIAL ICE SPEAR SHATTER (Bing Chilling Panda)
    case 'glacial_spear_shatter': {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i += 1) {
        const ang = -Math.PI * 0.85 + (Math.PI * 0.7 * i) / 5;
        const dist = (1 - Math.min(1, p * 1.4)) * 130;
        const sx = targetX + Math.cos(ang) * dist;
        const sy = cy + Math.sin(ang) * dist;
        drawSlashLine(ctx, sx + Math.cos(ang) * 42, sy + Math.sin(ang) * 42, sx, sy, i % 2 === 0 ? primary : secondary, 5.5, rem * 1.2);
      }
      ctx.restore();
      if (p >= 0.5) {
        drawGroundCraterShockwave(ctx, targetX, groundY, (p - 0.5) * 2, primary, secondary);
      }
      break;
    }

    // 9. SWAMP SEISMIC ERUPTION (Shrek Swamp King)
    case 'swamp_seismic_eruption': {
      drawGroundCraterShockwave(ctx, targetX, groundY, p, primary, secondary);
      for (let i = 0; i < 8; i += 1) {
        const bx = targetX + Math.sin(i * 2.1) * (15 + p * 85);
        const by = groundY - p * (60 + (i % 4) * 32);
        ctx.save();
        ctx.globalAlpha = rem;
        ctx.fillStyle = i % 2 === 0 ? primary : secondary;
        ctx.beginPath();
        ctx.arc(bx, by, 7 + (i % 3) * 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    // 10. ORBITAL BLADE / CITRUS RAIN (Capybara Minister / Capybara Chill)
    case 'orbital_blade_rain':
    case 'citrus_bamboo_blossom': {
      for (let i = 0; i < 10; i += 1) {
        const dropP = Math.max(0, Math.min(1, p * 1.6 - i * 0.06));
        const bx = targetX + (i - 4.5) * 22;
        const by = -20 + dropP * (groundY + 18);
        drawSlashLine(ctx, bx - dir * 16, by - 32, bx, by, i % 2 === 0 ? primary : secondary, 4.5, 1 - dropP * 0.5);
      }
      if (p >= 0.45) {
        drawRadialImpactBurst(ctx, targetX, cy, (p - 0.45) * 190, primary, secondary, 1 - (p - 0.45) * 1.7);
      }
      break;
    }

    // 11. CHILL TIME-STOP WALK-BY CLEAVE (Chill Guy)
    case 'chill_timestop_cleave': {
      // Cool monochrome time-freeze tint + delayed crisp horizon cleave at p=0.65
      ctx.save();
      ctx.fillStyle = `rgba(14, 116, 144, ${0.22 * Math.sin(p * Math.PI)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      if (p >= 0.58) {
        const cutT = (p - 0.58) / 0.42;
        drawSlashLine(ctx, targetX - 110, cy + 28, targetX + 110, cy - 28, accent, 8 * (1 - cutT), 1 - cutT);
        drawSlashLine(ctx, targetX - 85, cy - 34, targetX + 85, cy + 34, primary, 5 * (1 - cutT), 1 - cutT);
        drawRadialImpactBurst(ctx, targetX, cy, cutT * 140, primary, accent, 1 - cutT);
      }
      break;
    }

    // 12. RAINBOW DISCO CYCLONE / SPINNING VORTEX (Pedro / Maxwell Spin / Maxwell 3D)
    case 'rainbow_disco_cyclone':
    case 'sonic_vinyl_vortex':
    case 'cat_3d_singularity': {
      const palette = ['#f43f5e', '#facc15', '#22d3ee', '#a855f7', '#4ade80'];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let ring = 0; ring < 5; ring += 1) {
        const r = 18 + ring * 20 + p * 46;
        ctx.strokeStyle = style === 'rainbow_disco_cyclone' ? palette[ring] : ring % 2 === 0 ? primary : secondary;
        ctx.lineWidth = 4 * rem;
        ctx.globalAlpha = rem * 0.9;
        ctx.beginPath();
        ctx.ellipse(targetX, cy, r, r * 0.36, p * 5 + ring * 0.7, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      drawRadialImpactBurst(ctx, targetX, cy, 35 + p * 125, primary, secondary, rem);
      break;
    }

    // 13. DUAL RED BUTTON TACTICAL NUKE (Two Buttons Hero)
    case 'dual_red_button_nuke': {
      if (p < 0.45) {
        ctx.save();
        [-28, 28].forEach(ox => {
          ctx.fillStyle = primary;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(targetX + ox, cy - 46, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
        ctx.restore();
      } else {
        const boom = (p - 0.45) / 0.55;
        drawRadialImpactBurst(ctx, targetX, cy, 40 + boom * 220, primary, secondary, 1 - boom);
        drawGroundCraterShockwave(ctx, targetX, groundY, boom, secondary, primary);
      }
      break;
    }

    // 14. CRIMSON X ASSASSINATION / SIGMA CRIMSON BARRAGE (Assassin Kael / Patrick Sigma)
    case 'crimson_x_assassinate':
    case 'sigma_crimson_barrage': {
      const cuts = style === 'sigma_crimson_barrage' ? 6 : 4;
      for (let i = 0; i < cuts; i += 1) {
        const tCut = p - i * 0.08;
        if (tCut < 0) continue;
        const a = Math.max(0, 1 - tCut * 1.4);
        const ang = (Math.PI * i) / cuts - Math.PI * 0.35;
        const len = 115;
        drawSlashLine(
          ctx,
          targetX - Math.cos(ang) * len,
          cy - Math.sin(ang) * len,
          targetX + Math.cos(ang) * len,
          cy + Math.sin(ang) * len,
          i % 2 === 0 ? primary : secondary,
          6.5 * a,
          a
        );
      }
      drawRadialImpactBurst(ctx, targetX, cy, 24 + p * 135, primary, accent, rem * 0.95);
      break;
    }

    // 15. GOLDEN SPOTLIGHT COFFIN WAVE (Coffin Dance Captain)
    case 'golden_spotlight_wave': {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      [-60, 0, 60].forEach((ox, idx) => {
        const beamGrad = ctx.createLinearGradient(targetX + ox, 0, targetX + ox, groundY);
        beamGrad.addColorStop(0, idx === 1 ? primary : secondary);
        beamGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.45 * Math.sin(p * Math.PI);
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(targetX + ox - 8, 0);
        ctx.lineTo(targetX + ox + 8, 0);
        ctx.lineTo(targetX + ox + 42, groundY);
        ctx.lineTo(targetX + ox - 42, groundY);
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();
      drawGroundCraterShockwave(ctx, targetX, groundY, p, primary, secondary);
      break;
    }

    // 16. SEISMIC LAUGH SHOCKWAVE (El Risitas)
    case 'seismic_laugh_shockwave': {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let wv = 0; wv < 4; wv += 1) {
        const wt = Math.max(0, Math.min(1, p * 1.4 - wv * 0.18));
        if (wt <= 0) continue;
        ctx.strokeStyle = wv % 2 === 0 ? primary : secondary;
        ctx.lineWidth = (1 - wt) * 7;
        ctx.globalAlpha = 1 - wt;
        ctx.beginPath();
        ctx.arc(targetX, cy, 18 + wt * 150, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      drawGroundCraterShockwave(ctx, targetX, groundY, p, primary, secondary);
      break;
    }

    // 17. BRAIN THUNDER PILLAR (Ronin Kenji — electric mind lightning dome)
    case 'brain_thunder_pillar': {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const domeR = 26 + Math.sin(p * Math.PI) * 76;
      ctx.strokeStyle = primary;
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.sin(p * Math.PI);
      ctx.beginPath();
      ctx.arc(targetX, cy, domeR, 0, Math.PI * 2);
      ctx.stroke();
      for (let b = 0; b < 5; b += 1) {
        const ang = (Math.PI * 2 * b) / 5 + now * 0.015;
        drawSlashLine(
          ctx,
          targetX + Math.cos(ang) * domeR,
          cy + Math.sin(ang) * domeR,
          targetX,
          cy,
          b % 2 === 0 ? primary : secondary,
          3.5,
          Math.sin(p * Math.PI)
        );
      }
      ctx.restore();
      drawRadialImpactBurst(ctx, targetX, cy, 30 + p * 120, primary, secondary, rem);
      break;
    }

    // 18. RGB CYBER GLITCH BEAM (Cyber Nova Kermit — chromatic horizontal scanline slices)
    case 'rgb_cyber_glitch_beam': {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const colors = ['#06b6d4', '#f43f5e', '#a855f7'];
      for (let i = 0; i < 9; i += 1) {
        const gy = h * 0.14 + (h * 0.68 * i) / 8;
        const shift = Math.sin(now * 0.05 + i * 2.1) * 44;
        ctx.fillStyle = colors[i % 3];
        ctx.globalAlpha = 0.55 * Math.sin(p * Math.PI);
        ctx.fillRect(Math.min(attackerX, targetX) - 30 + shift, gy, Math.abs(targetX - attackerX) + 90, 5 + (i % 3) * 3);
      }
      ctx.restore();
      drawRadialImpactBurst(ctx, targetX, cy, 32 + p * 145, primary, secondary, rem);
      break;
    }

    // 19. ARCANE RUNE METEOR (Pepe Wizard — spinning magic seal circle + green meteor)
    case 'arcane_rune_meteor': {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2.8;
      ctx.globalAlpha = Math.sin(p * Math.PI);
      ctx.beginPath();
      ctx.ellipse(targetX, groundY, 74, 18, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = secondary;
      ctx.beginPath();
      ctx.ellipse(targetX, groundY, 48, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      const mT = Math.min(1, p / 0.58);
      const mx = targetX - dir * 130 * (1 - mT);
      const my = -30 + (cy + 30) * mT;
      drawRadialImpactBurst(ctx, mx, my, 28 + mT * 36, primary, accent, 0.95);
      if (p >= 0.52) {
        drawRadialImpactBurst(ctx, targetX, cy, (p - 0.52) * 260, primary, secondary, 1 - (p - 0.52) * 2);
      }
      break;
    }

    // 20. ENLIGHTENMENT HALO LANCE (Thinking Monkey Sage — golden sky spear of wisdom)
    case 'enlightenment_halo_lance': {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 3.5;
      ctx.globalAlpha = Math.sin(p * Math.PI);
      ctx.beginPath();
      ctx.ellipse(targetX, 28, 56, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      const lanceP = Math.min(1, p / 0.55);
      drawSlashLine(ctx, targetX, 28, targetX, 28 + (groundY - 28) * lanceP, secondary, 12 * rem + 3, 0.95);
      if (p >= 0.48) {
        drawGroundCraterShockwave(ctx, targetX, groundY, (p - 0.48) / 0.52, secondary, primary);
      }
      break;
    }

    // 20b. CRIMSON CHAIN JUDGEMENT (Shuka — 4-corner golden metallic chains bind & shatter target)
    case 'crimson_chain_judgement': {
      const bindP = Math.min(1, p / 0.52);
      const corners = [
        [20, 18],
        [w - 20, 18],
        [20, groundY],
        [w - 20, groundY]
      ];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      corners.forEach(([sx, sy]) => {
        const ex = sx + (targetX - sx) * bindP;
        const ey = sy + (cy - sy) * bindP;
        ctx.strokeStyle = secondary;
        ctx.shadowColor = primary;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 5;
        ctx.setLineDash([12, 6]);
        ctx.globalAlpha = Math.sin(p * Math.PI);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      });
      ctx.setLineDash([]);
      ctx.restore();
      if (p >= 0.45) {
        const burstP = (p - 0.45) / 0.55;
        drawRadialImpactBurst(ctx, targetX, cy, 28 + burstP * 155, primary, secondary, (1 - burstP) * 1.2);
        drawGroundCraterShockwave(ctx, targetX, groundY, burstP, primary, secondary);
      }
      break;
    }

    // 21. RAIDEN THUNDER TEMPEST (Emperor Raiden — crimson-gold multi-bolt lightning storm)
    case 'raiden_thunder_tempest':
    default: {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      [-40, -14, 14, 40].forEach((ox, idx) => {
        const bx = targetX + ox;
        ctx.strokeStyle = idx % 2 === 0 ? primary : secondary;
        ctx.shadowColor = accent;
        ctx.shadowBlur = 18;
        ctx.lineWidth = idx === 1 || idx === 2 ? 5.2 : 3.0;
        ctx.globalAlpha = Math.sin(p * Math.PI);
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        for (let s = 1; s <= 6; s += 1) {
          const py = (groundY * s) / 6;
          const jag = s === 6 ? 0 : Math.sin(now * 0.065 + s * 2.5 + idx * 1.9) * 18;
          ctx.lineTo(bx + jag, py);
        }
        ctx.stroke();
      });
      ctx.restore();
      drawRadialImpactBurst(ctx, targetX, cy, 35 + p * 145, primary, secondary, rem * 1.15);
      drawGroundCraterShockwave(ctx, targetX, groundY, p, primary, secondary);
      break;
    }
  }

  // Widescreen cinema letterbox bars (clean, zero "SLOW MOTION" text)
  const barH = Math.round(h * 0.095);
  ctx.fillStyle = 'rgba(4, 6, 12, 0.9)';
  ctx.fillRect(0, 0, w, barH);
  ctx.fillRect(0, h - barH, w, barH);
}
