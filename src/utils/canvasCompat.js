/**
 * Installs a spec-compatible polyfill for CanvasRenderingContext2D.prototype.roundRect
 * on older browsers (Chrome < 99, Safari < 15.4, Firefox < 112, legacy Cốc Cốc / macOS).
 * Prevents `TypeError: ctx.roundRect is not a function` from crashing the Space Shooter
 * and Knight Dragon canvas render loops on low-end / older student machines.
 */
export function installCanvasRoundRectPolyfill(ctxProto = null) {
  const targetProto =
    ctxProto ||
    (typeof CanvasRenderingContext2D !== 'undefined' ? CanvasRenderingContext2D.prototype : null);
  if (!targetProto || typeof targetProto.roundRect === 'function') {
    return false;
  }

  targetProto.roundRect = function roundRectPolyfill(x, y, width, height, radii = 0) {
    let w = Number(width) || 0;
    let h = Number(height) || 0;
    let rx = Number(x) || 0;
    let ry = Number(y) || 0;
    if (w < 0) {
      rx += w;
      w = -w;
    }
    if (h < 0) {
      ry += h;
      h = -h;
    }

    const extractRadius = (val) => {
      if (typeof val === 'number') return Math.max(0, Number.isFinite(val) ? val : 0);
      if (val && typeof val === 'object') {
        const n = Number(val.x ?? val.y ?? 0);
        return Math.max(0, Number.isFinite(n) ? n : 0);
      }
      return 0;
    };

    let tl = 0;
    let tr = 0;
    let br = 0;
    let bl = 0;
    if (Array.isArray(radii)) {
      if (radii.length === 1) {
        tl = tr = br = bl = extractRadius(radii[0]);
      } else if (radii.length === 2) {
        tl = br = extractRadius(radii[0]);
        tr = bl = extractRadius(radii[1]);
      } else if (radii.length === 3) {
        tl = extractRadius(radii[0]);
        tr = bl = extractRadius(radii[1]);
        br = extractRadius(radii[2]);
      } else if (radii.length >= 4) {
        tl = extractRadius(radii[0]);
        tr = extractRadius(radii[1]);
        br = extractRadius(radii[2]);
        bl = extractRadius(radii[3]);
      }
    } else {
      tl = tr = br = bl = extractRadius(radii);
    }

    const maxR = Math.min(w / 2, h / 2);
    tl = Math.min(tl, maxR);
    tr = Math.min(tr, maxR);
    br = Math.min(br, maxR);
    bl = Math.min(bl, maxR);

    this.moveTo(rx + tl, ry);
    this.lineTo(rx + w - tr, ry);
    if (tr > 0) this.quadraticCurveTo(rx + w, ry, rx + w, ry + tr);
    this.lineTo(rx + w, ry + h - br);
    if (br > 0) this.quadraticCurveTo(rx + w, ry + h, rx + w - br, ry + h);
    this.lineTo(rx + bl, ry + h);
    if (bl > 0) this.quadraticCurveTo(rx, ry + h, rx, ry + h - bl);
    this.lineTo(rx, ry + tl);
    if (tl > 0) this.quadraticCurveTo(rx, ry, rx + tl, ry);
    this.closePath();
    return this;
  };

  return true;
}

/**
 * Deterministic choice ordering for Space Shooter Round 1 (V1) clickable cards
 * so options never reshuffle on every React timer tick.
 */
export function getStableRound1Choices(question) {
  if (!question || !question.word) return [];
  const rawList = [
    String(question.word),
    ...(Array.isArray(question.distractors) ? question.distractors.map(String) : [])
  ].filter(Boolean);
  const unique = Array.from(new Set(rawList));
  const seedBase = String(question.word || '').toLowerCase();
  const hashOf = (str) => {
    let h = 2166136261;
    const input = `${seedBase}::${str.toLowerCase()}`;
    for (let i = 0; i < input.length; i += 1) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  return unique.sort((a, b) => hashOf(a) - hashOf(b));
}
