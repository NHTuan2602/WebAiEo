import { useEffect, useRef } from 'react';

const PALETTES = {
  suspense: ['#38bdf8', '#818cf8', '#e879f9', '#facc15', '#22d3ee', '#ffffff'],
  5: ['#fde047', '#fbbf24', '#f97316', '#f43f5e', '#e879f9', '#38bdf8', '#34d399', '#ffffff'],
  4: ['#e879f9', '#c084fc', '#a855f7', '#38bdf8', '#f472b6', '#ffffff'],
  3: ['#38bdf8', '#60a5fa', '#22d3ee', '#818cf8', '#e0f2fe', '#ffffff']
};

function pickColor(palette, idx) {
  return palette[Math.abs(idx) % palette.length];
}

function drawFourPointStar(ctx, x, y, r, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.14, y - r * 0.14, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.14, y + r * 0.14, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.14, y + r * 0.14, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.14, y - r * 0.14, x, y - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export default function KnightGachaCutsceneCanvas({
  phase = 'meteor_suspense',
  rarity = 3,
  burstNonce = 0
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef({
    phase,
    rarity,
    phaseStartedAt: 0,
    lastBurstNonce: -1,
    particles: [],
    stars: [],
    warpLines: [],
    rings: []
  });

  useEffect(() => {
    const st = stateRef.current;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const phaseChanged = st.phase !== phase;
    const burstChanged = st.lastBurstNonce !== burstNonce;
    st.phase = phase;
    st.rarity = rarity;

    if (phaseChanged) {
      st.phaseStartedAt = now;
    }

    const canvas = canvasRef.current;
    const w = canvas ? canvas.clientWidth || window.innerWidth : 1280;
    const h = canvas ? canvas.clientHeight || window.innerHeight : 720;
    const cx = w / 2;
    const cy = h / 2;

    const spawnBurst = (count, pal, speedMin, speedMax) => {
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        st.particles.push({
          x: cx + (Math.random() - 0.5) * 20,
          y: cy + (Math.random() - 0.5) * 20,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2.5 + Math.random() * 6.5,
          life: 1,
          decay: 0.008 + Math.random() * 0.015,
          color: pickColor(pal, i + Math.floor(Math.random() * pal.length)),
          shape: i % 3 === 0 ? 'star' : i % 3 === 1 ? 'diamond' : 'dot',
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.16
        });
      }
    };

    const spawnConfettiCannons = (starRarity) => {
      if (starRarity < 4) return;
      const pal = PALETTES[starRarity] || PALETTES[5];
      const countPerSide = starRarity === 5 ? 55 : 32;
      [-1, 1].forEach(side => {
        const ox = side < 0 ? w * 0.08 : w * 0.92;
        const oy = h * 0.78;
        for (let i = 0; i < countPerSide; i += 1) {
          const baseAngle = side < 0 ? -Math.PI * 0.34 : -Math.PI * 0.66;
          const angle = baseAngle + (Math.random() - 0.5) * 0.72;
          const speed = 9 + Math.random() * 11;
          st.particles.push({
            x: ox,
            y: oy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            gravity: 0.28,
            size: 5 + Math.random() * 6,
            life: 1,
            decay: 0.008 + Math.random() * 0.008,
            color: pickColor(pal, i + Math.floor(Math.random() * pal.length)),
            shape: 'confetti',
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 0.28
          });
        }
      });
    };

    if (phaseChanged && phase === 'meteor_climax') {
      const pal = PALETTES[rarity] || PALETTES[3];
      const count = rarity === 5 ? 210 : rarity === 4 ? 140 : 85;
      spawnBurst(count, pal, 2.2, rarity === 5 ? 16 : 12);
      spawnConfettiCannons(rarity);
      st.rings =
        rarity === 5
          ? [
              { r: 10, maxR: Math.max(w, h) * 0.72, color: '#fde047', delay: 0, width: 7 },
              { r: 10, maxR: Math.max(w, h) * 0.65, color: '#f43f5e', delay: 110, width: 5.5 },
              { r: 10, maxR: Math.max(w, h) * 0.58, color: '#38bdf8', delay: 220, width: 4.5 }
            ]
          : rarity === 4
          ? [
              { r: 10, maxR: Math.max(w, h) * 0.62, color: '#e879f9', delay: 0, width: 6 },
              { r: 10, maxR: Math.max(w, h) * 0.52, color: '#38bdf8', delay: 140, width: 4.5 }
            ]
          : [{ r: 10, maxR: Math.max(w, h) * 0.48, color: '#38bdf8', delay: 0, width: 4.5 }];
    }

    if (burstChanged && burstNonce > 0) {
      st.lastBurstNonce = burstNonce;
      const pal = PALETTES[rarity] || PALETTES[3];
      const count = rarity === 5 ? 120 : rarity === 4 ? 80 : 45;
      spawnBurst(count, pal, 1.8, rarity === 5 ? 12 : 8.5);
      spawnConfettiCannons(rarity);
    }
  }, [phase, rarity, burstNonce]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    const st = stateRef.current;
    if (st.stars.length === 0) {
      for (let i = 0; i < 110; i += 1) {
        st.stars.push({
          rx: Math.random(),
          ry: Math.random(),
          r: 0.9 + Math.random() * 2.4,
          twinkleSpeed: 0.002 + Math.random() * 0.005,
          phase: Math.random() * Math.PI * 2,
          hue: (i * 31) % 360
        });
      }
    }
    if (st.warpLines.length === 0) {
      for (let i = 0; i < 64; i += 1) {
        st.warpLines.push({
          angle: (Math.PI * 2 * i) / 64 + Math.random() * 0.08,
          dist: Math.random(),
          speed: 0.012 + Math.random() * 0.022,
          colorIdx: i
        });
      }
    }
    st.phaseStartedAt = performance.now();

    const render = (now) => {
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const cx = w / 2;
      const cy = h / 2;
      const curPhase = st.phase;
      const curRarity = st.rarity;
      const elapsed = Math.max(0, now - st.phaseStartedAt);
      const pal = curPhase === 'meteor_suspense' ? PALETTES.suspense : PALETTES[curRarity] || PALETTES[3];

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // 1. Drifting Prismatic Aurora Nebula Clouds
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const nebulaColors =
        curPhase === 'meteor_suspense'
          ? ['rgba(56,189,248,0.16)', 'rgba(168,85,247,0.16)', 'rgba(244,114,182,0.12)']
          : curRarity === 5
          ? ['rgba(251,191,36,0.22)', 'rgba(244,63,94,0.18)', 'rgba(56,189,248,0.16)']
          : curRarity === 4
          ? ['rgba(232,121,249,0.22)', 'rgba(139,92,246,0.20)', 'rgba(34,211,238,0.14)']
          : ['rgba(56,189,248,0.18)', 'rgba(99,102,241,0.15)', 'rgba(34,211,238,0.12)'];

      nebulaColors.forEach((col, i) => {
        const ox = cx + Math.cos(now * 0.0005 + i * 2.1) * (w * 0.18);
        const oy = cy + Math.sin(now * 0.00045 + i * 1.7) * (h * 0.14);
        const rad = Math.max(w, h) * 0.42;
        const grad = ctx.createRadialGradient(ox, oy, 10, ox, oy, rad);
        grad.addColorStop(0, col);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      });
      ctx.restore();

      // 2. Twinkling Rainbow Starfield
      st.stars.forEach(star => {
        const sx = star.rx * w;
        const sy = star.ry * h;
        const alpha = 0.25 + 0.7 * (0.5 + 0.5 * Math.sin(now * star.twinkleSpeed + star.phase));
        const col = `hsl(${(star.hue + now * 0.02) % 360}, 90%, 78%)`;
        if (star.r > 2.3) {
          drawFourPointStar(ctx, sx, sy, star.r * 2.4, col, alpha);
        } else {
          ctx.fillStyle = col;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.globalAlpha = 1;

      // 3. Phase-Specific Spectacle
      if (curPhase === 'meteor_suspense' && !reducedMotion) {
        const t = Math.min(1, elapsed / 3000);
        // Prismatic Hyperspace Warp Tunnel
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const maxDiag = Math.hypot(cx, cy);
        st.warpLines.forEach(line => {
          line.dist += line.speed * (0.8 + t * 2.2);
          if (line.dist > 1) line.dist -= 1;
          const r1 = 38 + line.dist * maxDiag;
          const r2 = r1 + 36 + t * 90;
          ctx.strokeStyle = pickColor(pal, line.colorIdx);
          ctx.lineWidth = 1.2 + line.dist * 2.6;
          ctx.globalAlpha = Math.sin(line.dist * Math.PI) * (0.4 + t * 0.5);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(line.angle) * r1, cy + Math.sin(line.angle) * r1);
          ctx.lineTo(cx + Math.cos(line.angle) * r2, cy + Math.sin(line.angle) * r2);
          ctx.stroke();
        });

        // Spinning Arcane Magic Star Mandala in center
        ctx.translate(cx, cy);
        ctx.rotate(now * 0.0012);
        const mandalaR = 85 + t * 75;
        ctx.strokeStyle = `hsla(${(now * 0.08) % 360}, 95%, 70%, ${0.35 + t * 0.45})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = (Math.PI * 2 * i) / 8;
          const b = (Math.PI * 2 * ((i + 3) % 8)) / 8;
          ctx.moveTo(Math.cos(a) * mandalaR, Math.sin(a) * mandalaR);
          ctx.lineTo(Math.cos(b) * mandalaR, Math.sin(b) * mandalaR);
        }
        ctx.stroke();
        ctx.restore();

        // Spawn continuous colorful trail sparks from incoming meteor path
        if (st.particles.length < 180) {
          const mx = w * (0.1 + t * 0.42);
          const my = h * (0.12 + t * 0.38) - Math.sin(t * Math.PI) * 55;
          for (let k = 0; k < 3; k += 1) {
            st.particles.push({
              x: mx + (Math.random() - 0.5) * 18,
              y: my + (Math.random() - 0.5) * 18,
              vx: -2.2 - Math.random() * 3.5,
              vy: -1.6 + (Math.random() - 0.5) * 3.2,
              size: 2.2 + Math.random() * 4.2,
              life: 1,
              decay: 0.025 + Math.random() * 0.02,
              color: pickColor(pal, Math.floor(now + k * 7)),
              shape: k === 0 ? 'star' : 'dot',
              rot: Math.random() * Math.PI,
              vrot: 0.1
            });
          }
        }
      }

      if (curPhase === 'meteor_climax' || curPhase === 'reveal') {
        // Rotating Multi-Color God Rays Sunburst
        const rayCount = curRarity === 5 ? 24 : curRarity === 4 ? 18 : 12;
        const rayLen = Math.hypot(cx, cy) * (curPhase === 'meteor_climax' ? 1.15 : 0.88);
        const baseAlpha = curPhase === 'meteor_climax' ? 0.34 : 0.2;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(cx, cy);
        ctx.rotate(now * (curPhase === 'meteor_climax' ? 0.0014 : 0.00055));
        for (let i = 0; i < rayCount; i += 1) {
          const a = (Math.PI * 2 * i) / rayCount;
          const spread = (Math.PI / rayCount) * (i % 2 === 0 ? 0.62 : 0.32);
          const rayCol =
            curRarity === 5
              ? `hsla(${(i * 22 + now * 0.09) % 360}, 98%, 66%, ${baseAlpha})`
              : curRarity === 4
              ? i % 2 === 0
                ? `rgba(232,121,249,${baseAlpha})`
                : `rgba(56,189,248,${baseAlpha * 0.8})`
              : `rgba(56,189,248,${baseAlpha * 0.85})`;
          const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, rayLen);
          grad.addColorStop(0, rayCol);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, rayLen, a - spread, a + spread);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // 4-Point Cinema Lens Flare Crossbeam on Climax
        if (curPhase === 'meteor_climax') {
          const flareAlpha = Math.max(0, 1 - elapsed / 1200);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = flareAlpha;
          const gradH = ctx.createLinearGradient(0, cy, w, cy);
          gradH.addColorStop(0, 'rgba(255,255,255,0)');
          gradH.addColorStop(0.5, curRarity === 5 ? '#fef08a' : curRarity === 4 ? '#f0abfc' : '#bae6fd');
          gradH.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = gradH;
          ctx.fillRect(0, cy - 6, w, 12);
          drawFourPointStar(ctx, cx, cy, 110 + (1 - flareAlpha) * 140, '#ffffff', flareAlpha * 0.9);
          ctx.restore();
        }

        // Expanding Prismatic Shockwave Rings
        st.rings.forEach(ring => {
          const ringElapsed = elapsed - ring.delay;
          if (ringElapsed <= 0) return;
          const p = Math.min(1, ringElapsed / 1050);
          const eased = 1 - (1 - p) * (1 - p) * (1 - p);
          const curR = ring.r + eased * ring.maxR;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = ring.color;
          ctx.lineWidth = Math.max(1, ring.width * (1 - p));
          ctx.globalAlpha = Math.max(0, 1 - p);
          ctx.shadowColor = ring.color;
          ctx.shadowBlur = 24;
          ctx.beginPath();
          ctx.arc(cx, cy, curR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        });
      }

      // 4. Ambient Floating Prism Sparkles on Reveal & Summary
      if ((curPhase === 'reveal' || curPhase === 'summary') && !reducedMotion && st.particles.length < 75 && Math.random() < 0.42) {
        st.particles.push({
          x: Math.random() * w,
          y: h + 12,
          vx: (Math.random() - 0.5) * 0.9,
          vy: -1.1 - Math.random() * 2.0,
          size: 2 + Math.random() * 4.5,
          life: 1,
          decay: 0.006 + Math.random() * 0.006,
          color: pickColor(pal, Math.floor(Math.random() * pal.length)),
          shape: Math.random() < 0.55 ? 'star' : 'dot',
          rot: Math.random() * Math.PI,
          vrot: 0.04
        });
      }

      // 5. Update & Render Particles
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = st.particles.length - 1; i >= 0; i -= 1) {
        const pt = st.particles[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        if (pt.gravity) {
          pt.vy += pt.gravity;
          pt.vx *= 0.985;
        } else if (curPhase === 'meteor_climax') {
          pt.vx *= 0.968;
          pt.vy *= 0.968;
        }
        pt.rot += pt.vrot;
        pt.life -= pt.decay;
        if (pt.life <= 0) {
          st.particles.splice(i, 1);
          continue;
        }
        if (pt.shape === 'confetti') {
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.globalAlpha = Math.min(1, pt.life * 1.4);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size, -pt.size * 0.42, pt.size * 2, pt.size * 0.84);
          ctx.restore();
        } else if (pt.shape === 'star') {
          drawFourPointStar(ctx, pt.x, pt.y, pt.size * 1.9, pt.color, pt.life);
        } else if (pt.shape === 'diamond') {
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.globalAlpha = pt.life;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.moveTo(0, -pt.size);
          ctx.lineTo(pt.size * 0.65, 0);
          ctx.lineTo(0, pt.size);
          ctx.lineTo(-pt.size * 0.65, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else {
          ctx.globalAlpha = pt.life;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * 0.75, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      ctx.restore();

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
    />
  );
}
