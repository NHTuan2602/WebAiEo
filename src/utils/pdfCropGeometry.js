/**
 * Pure PDF geometry & bounding-box refinement helpers for cropping
 * IELTS Listening maps/diagrams and Writing Task 1 charts/maps/diagrams.
 */

function mulMat2D(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
  ];
}

function applyPoint2D(m, x, y) {
  return [
    m[0] * x + m[2] * y + m[4],
    m[1] * x + m[3] * y + m[5]
  ];
}

/**
 * Validates and clamps a normalized bounding box [ymin, xmin, ymax, xmax] (0..1000).
 */
export function normalizeVisionChartBox(rawBox) {
  if (!Array.isArray(rawBox) || rawBox.length !== 4) return null;
  const nums = rawBox.map(v => Number(v));
  if (nums.some(v => !Number.isFinite(v))) return null;
  const ymin = Math.max(0, Math.min(990, nums[0]));
  const xmin = Math.max(0, Math.min(990, nums[1]));
  const ymax = Math.max(0, Math.min(1000, nums[2]));
  const xmax = Math.max(0, Math.min(1000, nums[3]));
  if (ymax - ymin < 50 || xmax - xmin < 50) return null;
  return [ymin, xmin, ymax, xmax];
}

/**
 * Extracts normalized [ymin, xmin, ymax, xmax] (0..1000) bounding boxes for every
 * embedded raster image painted in a pdfjs-dist operator list.
 */
export function extractPdfEmbeddedImageBoxesFromOps(opList, viewport, OPS) {
  if (!opList || !viewport || !OPS || !viewport.width || !viewport.height) return [];
  const fnArray = opList.fnArray || [];
  const argsArray = opList.argsArray || [];
  const baseTransform = Array.isArray(viewport.transform) ? viewport.transform : [1, 0, 0, 1, 0, 0];
  let ctm = [...baseTransform];
  const stack = [];
  const boxes = [];

  for (let i = 0; i < fnArray.length; i += 1) {
    const fn = fnArray[i];
    const args = argsArray[i];
    if (fn === OPS.save) {
      stack.push([...ctm]);
    } else if (fn === OPS.restore) {
      ctm = stack.pop() || [...baseTransform];
    } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
      ctm = mulMat2D(ctm, args);
    } else if (
      fn === OPS.paintImageXObject ||
      fn === OPS.paintInlineImageXObject ||
      fn === OPS.paintImageXObjectRepeat ||
      fn === OPS.paintImageMaskXObject
    ) {
      const corners = [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1]
      ].map(([x, y]) => applyPoint2D(ctm, x, y));
      const xs = corners.map(p => p[0]);
      const ys = corners.map(p => p[1]);
      const xmin = Math.max(0, Math.min(1000, Math.round((Math.min(...xs) / viewport.width) * 1000)));
      const xmax = Math.max(0, Math.min(1000, Math.round((Math.max(...xs) / viewport.width) * 1000)));
      const ymin = Math.max(0, Math.min(1000, Math.round((Math.min(...ys) / viewport.height) * 1000)));
      const ymax = Math.max(0, Math.min(1000, Math.round((Math.max(...ys) / viewport.height) * 1000)));
      const w = xmax - xmin;
      const h = ymax - ymin;
      if (w >= 40 && h >= 40) {
        boxes.push({
          obj: String(args?.[0] || ''),
          box: [ymin, xmin, ymax, xmax],
          w,
          h,
          area: w * h
        });
      }
    }
  }
  return boxes;
}

/**
 * Extracts normalized text lines from pdfjs-dist `page.getTextContent()` output.
 */
export function extractNormalizedTextLines(textContent, viewport) {
  if (!textContent || !Array.isArray(textContent.items) || !viewport?.width || !viewport?.height) {
    return [];
  }
  const baseTransform = Array.isArray(viewport.transform) ? viewport.transform : [1, 0, 0, 1, 0, 0];
  const rawItems = [];

  for (const item of textContent.items) {
    const str = String(item?.str || '').trim();
    if (!str || !Array.isArray(item.transform) || item.transform.length < 6) continue;
    const [tx, ty] = applyPoint2D(baseTransform, item.transform[4], item.transform[5]);
    const fontHeightPt = Math.max(8, Math.abs(item.height || item.transform[3] || item.transform[0] || 11));
    const widthPt = Math.max(4, Math.abs(item.width || str.length * fontHeightPt * 0.48));
    const xmin = Math.max(0, Math.min(1000, Math.round((tx / viewport.width) * 1000)));
    const xmax = Math.max(xmin + 1, Math.min(1000, Math.round(((tx + widthPt) / viewport.width) * 1000)));
    const ymax = Math.max(0, Math.min(1000, Math.round((ty / viewport.height) * 1000)));
    const ymin = Math.max(0, Math.min(ymax, Math.round(((ty - fontHeightPt) / viewport.height) * 1000)));
    rawItems.push({ str, xmin, xmax, ymin, ymax, yMid: (ymin + ymax) / 2 });
  }

  rawItems.sort((a, b) => a.ymin - b.ymin || a.xmin - b.xmin);
  const lines = [];
  for (const it of rawItems) {
    // Only merge items on the same horizontal line that are not separated into a different side column
    const prev = lines[lines.length - 1];
    if (
      prev &&
      Math.abs(prev.yMid - it.yMid) <= 10 &&
      it.xmin - prev.xmax <= 140
    ) {
      prev.text = `${prev.text} ${it.str}`.trim();
      prev.xmin = Math.min(prev.xmin, it.xmin);
      prev.xmax = Math.max(prev.xmax, it.xmax);
      prev.ymin = Math.min(prev.ymin, it.ymin);
      prev.ymax = Math.max(prev.ymax, it.ymax);
      prev.yMid = (prev.ymin + prev.ymax) / 2;
    } else {
      lines.push({
        text: it.str,
        xmin: it.xmin,
        xmax: it.xmax,
        ymin: it.ymin,
        ymax: it.ymax,
        yMid: it.yMid
      });
    }
  }
  return lines;
}

function boxIntersectionArea(a, b) {
  const iy = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const ix = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  return iy * ix;
}

function unionBoxes(boxes) {
  let ymin = 1000;
  let xmin = 1000;
  let ymax = 0;
  let xmax = 0;
  for (const b of boxes) {
    if (b[0] < ymin) ymin = b[0];
    if (b[1] < xmin) xmin = b[1];
    if (b[2] > ymax) ymax = b[2];
    if (b[3] > xmax) xmax = b[3];
  }
  return normalizeVisionChartBox([ymin, xmin, ymax, xmax]);
}

function isLikelyFooterBannerOrWatermark(img) {
  const aspect = img.w / Math.max(1, img.h);
  // Wide short brand signatures/logos pinned near the very bottom or very top edge
  if (img.box[0] >= 780 && img.h <= 170 && aspect >= 2.4) return true;
  if (img.box[2] <= 140 && img.h <= 120 && aspect >= 2.8) return true;
  return false;
}

/**
 * Picks the exact embedded PDF image box (or union of adjacent sibling charts)
 * when available, avoiding AI bounding-box drift into surrounding exam text.
 */
export function selectBestPdfGraphicBox(imgBoxes = [], { aiHintBox = null } = {}) {
  const hint = normalizeVisionChartBox(aiHintBox);
  const candidates = (Array.isArray(imgBoxes) ? imgBoxes : []).filter(img => {
    if (!img?.box) return false;
    const { w, h, area } = img;
    // Ignore tiny icons/bullets and full-page raster scans
    if (w < 95 || h < 75 || area < 14_000) return false;
    if (w > 920 && h > 890) return false;
    return true;
  });

  if (candidates.length === 0) return null;

  const nonLogos = candidates.filter(img => !isLikelyFooterBannerOrWatermark(img));
  const pool = nonLogos.length > 0 ? nonLogos : candidates;

  if (pool.length === 1) {
    return { box: pool[0].box, source: 'pdf-embedded' };
  }

  // Multiple embedded images on the page (e.g., 2 pie charts or 2 maps + optional logo):
  // prefer the images overlapping the AI hint box so we unite multi-part visuals cleanly.
  if (hint) {
    const overlapping = pool.filter(img => {
      const inter = boxIntersectionArea(img.box, hint);
      return inter / Math.max(1, img.area) >= 0.22;
    });
    if (overlapping.length > 0) {
      const merged = unionBoxes(overlapping.map(i => i.box));
      if (merged) return { box: merged, source: 'pdf-embedded' };
    }
  }

  // Fallback: largest graphic + any close sibling chart of comparable size
  const sorted = [...pool].sort((a, b) => b.area - a.area);
  const primary = sorted[0];
  const group = [primary];
  for (let i = 1; i < sorted.length; i += 1) {
    const cand = sorted[i];
    if (cand.area < primary.area * 0.25) continue;
    const gapY = Math.max(0, Math.max(cand.box[0] - primary.box[2], primary.box[0] - cand.box[2]));
    const gapX = Math.max(0, Math.max(cand.box[1] - primary.box[3], primary.box[1] - cand.box[3]));
    if (gapY <= 70 && gapX <= 70) {
      group.push(cand);
    }
  }
  const merged = unionBoxes(group.map(i => i.box));
  return merged ? { box: merged, source: 'pdf-embedded' } : null;
}

const EXTERNAL_QUESTION_PROSE_RE =
  /^(?:(?:PART|SECTION)\s+\d+\b|Questions?\s+\d+|(?:WRITING\s+)?TASK\s+[12]\b|You should spend about|Summarise the information|Write\s+(?:at least|ONE|NO MORE)|Choose the correct|Label the (?:map|plan|diagram)|\d{1,2}\s*[.):]?\s+(?:What|Which|Why|How|Who|When|Where|For\s|In\s|The\s|According\s|How\s)|[A-D]\.\s+\S+\s+\S+)/i;

const NUMBERED_PROMPT_ITEM_RE = /^\d{1,2}\s*[.):]?\s+[A-Za-z][A-Za-z\s'-]{2,}$/;

/**
 * Clips an approximate AI Vision box against PDF text lines when no embedded raster
 * image box could be isolated (e.g. vector diagrams or scanned pages with OCR text),
 * preventing preceding MCQ options or adjacent Q15-20 lists from leaking into the crop.
 */
export function refineBoxAgainstExamText(rawBox, textLines = [], { mode = 'listening' } = {}) {
  const box = normalizeVisionChartBox(rawBox);
  if (!box || !Array.isArray(textLines) || textLines.length === 0) return box;

  let [ymin, xmin, ymax, xmax] = box;
  const origH = ymax - ymin;
  const origW = xmax - xmin;

  // 1. Clip external question prose intruding into the top 45% or bottom 30% of the box
  const topCutoff = ymin + origH * 0.45;
  const bottomCutoff = ymax - origH * 0.3;

  for (const line of textLines) {
    const txt = String(line?.text || '').trim();
    if (!txt) continue;
    const horizOverlap = Math.min(xmax, line.xmax) - Math.max(xmin, line.xmin);
    if (horizOverlap < Math.min(60, origW * 0.12)) continue;

    if (EXTERNAL_QUESTION_PROSE_RE.test(txt)) {
      if (line.ymin >= ymin - 10 && line.ymax <= topCutoff) {
        ymin = Math.max(ymin, line.ymax + 6);
      } else if (line.ymin >= bottomCutoff && line.ymax <= ymax + 10) {
        ymax = Math.min(ymax, line.ymin - 6);
      }
    }
  }

  // 2. For Listening maps, clip a right-hand column of numbered map prompts (e.g. "15 Drinks station" .. "20 Filming area")
  if (mode === 'listening') {
    const rightColPrompts = textLines.filter(line => {
      const txt = String(line?.text || '').trim();
      return (
        line.xmin >= xmin + origW * 0.62 &&
        line.xmin <= xmax + 15 &&
        line.ymax >= ymin &&
        line.ymin <= ymax &&
        NUMBERED_PROMPT_ITEM_RE.test(txt)
      );
    });
    if (rightColPrompts.length >= 2) {
      const minPromptX = Math.min(...rightColPrompts.map(l => l.xmin));
      if (minPromptX - xmin >= 180) {
        xmax = Math.min(xmax, minPromptX - 10);
      }
    }
  }

  return normalizeVisionChartBox([ymin, xmin, ymax, xmax]) || box;
}
