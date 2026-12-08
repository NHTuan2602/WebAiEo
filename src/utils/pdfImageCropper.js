import {
  extractNormalizedTextLines,
  extractPdfEmbeddedImageBoxesFromOps,
  normalizeVisionChartBox,
  refineBoxAgainstExamText,
  selectBestPdfGraphicBox
} from './pdfCropGeometry.js';

export { normalizeVisionChartBox };

let pdfJsPromise = null;

async function getPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    ]).then(([mod, workerMod]) => {
      if (mod?.GlobalWorkerOptions && workerMod?.default) {
        mod.GlobalWorkerOptions.workerSrc = workerMod.default;
      }
      return mod;
    });
  }
  return pdfJsPromise;
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc file đã chọn.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Dữ liệu file không hợp lệ.'));
        return;
      }
      resolve(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function dataUrlToUint8Array(dataUrl) {
  const match = String(dataUrl || '').match(/^data:[^;]+;base64,(.+)$/);
  if (!match) throw new Error('Dữ liệu PDF base64 không hợp lệ.');
  const binStr = atob(match[1]);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i += 1) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

async function pdfSourceToBytes(pdfSource) {
  if (pdfSource instanceof Uint8Array) return pdfSource;
  if (typeof Blob !== 'undefined' && pdfSource instanceof Blob) {
    return new Uint8Array(await pdfSource.arrayBuffer());
  }
  if (typeof pdfSource === 'string') return dataUrlToUint8Array(pdfSource);
  throw new Error('Nguồn PDF không hợp lệ.');
}

/**
 * Renders a 1-based page from a PDF File or PDF data URL onto a high-resolution crisp canvas
 * AND extracts embedded image bounding boxes + text line coordinates for exact diagram cropping.
 */
export async function renderPdfPageToDataUrl(pdfSource, pageNumber = 1, { scale = 3.0 } = {}) {
  if (typeof document === 'undefined') return null;
  const pdfjs = await getPdfJs();
  const bytes = await pdfSourceToBytes(pdfSource);

  const loadingTask = pdfjs.getDocument({ data: bytes });
  const pdfDoc = await loadingTask.promise;
  try {
    const totalPages = Math.max(1, Number(pdfDoc.numPages) || 1);
    const safePageNum = Math.min(totalPages, Math.max(1, Math.round(Number(pageNumber) || 1)));
    const page = await pdfDoc.getPage(safePageNum);
    const vp1 = page.getViewport({ scale: 1.0 });

    // Guard canvas max dimension (~3200px) so huge poster PDFs stay safe while standard A4/Letter get crisp 3x
    const maxDim = Math.max(vp1.width, vp1.height) || 800;
    const effectiveScale = Math.min(scale, Math.max(1.5, 3200 / maxDim));
    const viewport = page.getViewport({ scale: effectiveScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // White background so transparent PDFs look clean in Dark Mode too
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let embeddedImageBoxes = [];
    let textLines = [];
    try {
      const [opList, textContent] = await Promise.all([
        page.getOperatorList(),
        page.getTextContent()
      ]);
      embeddedImageBoxes = extractPdfEmbeddedImageBoxesFromOps(opList, vp1, pdfjs.OPS);
      textLines = extractNormalizedTextLines(textContent, vp1);
    } catch {
      // Non-fatal: fallback to AI bounding box
    }

    await page.render({ canvasContext: ctx, viewport }).promise;
    let dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > 2_800_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    }
    return {
      dataUrl,
      width: canvas.width,
      height: canvas.height,
      totalPages,
      pageNumber: safePageNum,
      embeddedImageBoxes,
      textLines
    };
  } finally {
    try {
      await pdfDoc.destroy();
    } catch {
      // ignore cleanup error
    }
  }
}

/**
 * Trims excess uniform white margins from a cropped diagram/chart canvas and adds
 * a balanced crisp white frame so maps/charts look sharp and cleanly centered.
 */
function trimCanvasWhitespace(srcCanvas, { whiteThreshold = 246 } = {}) {
  try {
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    if (w < 30 || h < 30) return srcCanvas;
    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (!srcCtx) return srcCanvas;
    const { data } = srcCtx.getImageData(0, 0, w, h);

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;

    // Step by 2px for speed on high-res canvases, then refine 2px around detected edges
    for (let y = 0; y < h; y += 2) {
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x += 2) {
        const idx = rowOffset + x * 4;
        if (
          data[idx + 3] > 20 &&
          (data[idx] < whiteThreshold || data[idx + 1] < whiteThreshold || data[idx + 2] < whiteThreshold)
        ) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX <= minX + 16 || maxY <= minY + 16) return srcCanvas;

    minX = Math.max(0, minX - 2);
    minY = Math.max(0, minY - 2);
    maxX = Math.min(w - 1, maxX + 2);
    maxY = Math.min(h - 1, maxY + 2);

    const trimW = maxX - minX + 1;
    const trimH = maxY - minY + 1;
    const padPx = Math.max(14, Math.min(32, Math.round(Math.min(trimW, trimH) * 0.02)));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = trimW + padPx * 2;
    outCanvas.height = trimH + padPx * 2;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return srcCanvas;
    outCtx.fillStyle = '#ffffff';
    outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(srcCanvas, minX, minY, trimW, trimH, padPx, padPx, trimW, trimH);
    return outCanvas;
  } catch {
    return srcCanvas;
  }
}

/**
 * Crops a normalized [ymin, xmin, ymax, xmax] (0..1000) region out of an image data URL,
 * preserving razor-sharp PNG quality and neatly trimming excess margins.
 */
export function cropNormalizedBoxFromImage(
  imageDataUrl,
  rawBox,
  { paddingPct = 0.012, autoTrimWhitespace = true, maxOutWidth = 2200 } = {}
) {
  return new Promise((resolve) => {
    const box = normalizeVisionChartBox(rawBox);
    if (!imageDataUrl || !box || typeof window === 'undefined' || typeof document === 'undefined') {
      resolve('');
      return;
    }
    const img = new window.Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve('');
          return;
        }
        const [ymin, xmin, ymax, xmax] = box;
        const padX = Math.round(w * paddingPct);
        const padY = Math.round(h * paddingPct);
        const sx = Math.max(0, Math.floor((xmin / 1000) * w) - padX);
        const sy = Math.max(0, Math.floor((ymin / 1000) * h) - padY);
        const ex = Math.min(w, Math.ceil((xmax / 1000) * w) + padX);
        const ey = Math.min(h, Math.ceil((ymax / 1000) * h) + padY);
        const cw = Math.max(20, ex - sx);
        const ch = Math.max(20, ey - sy);

        const scale = cw > maxOutWidth ? maxOutWidth / cw : 1;
        const rawCanvas = document.createElement('canvas');
        rawCanvas.width = Math.max(1, Math.round(cw * scale));
        rawCanvas.height = Math.max(1, Math.round(ch * scale));
        const ctx = rawCanvas.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, rawCanvas.width, rawCanvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, cw, ch, 0, 0, rawCanvas.width, rawCanvas.height);

        const finalCanvas = autoTrimWhitespace ? trimCanvasWhitespace(rawCanvas) : rawCanvas;
        let out = finalCanvas.toDataURL('image/png');
        if (out.length > 2_000_000) {
          out = finalCanvas.toDataURL('image/jpeg', 0.94);
        }
        resolve(out);
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = imageDataUrl;
  });
}

function resolveBestCropBoxForRenderedPage(rendered, aiHintBox, { mode = 'listening' } = {}) {
  const embedded = selectBestPdfGraphicBox(rendered?.embeddedImageBoxes, { aiHintBox });
  if (embedded?.box) {
    return { box: embedded.box, paddingPct: 0, source: 'pdf-embedded' };
  }
  const refined = refineBoxAgainstExamText(aiHintBox, rendered?.textLines, { mode });
  if (refined) {
    return { box: refined, paddingPct: 0.008, source: 'ai-refined' };
  }
  const normalizedHint = normalizeVisionChartBox(aiHintBox);
  if (normalizedHint) {
    return { box: normalizedHint, paddingPct: 0.012, source: 'ai-raw' };
  }
  return null;
}

/**
 * Automatically renders/crops the Task 1 chart/map/diagram from a Writing PDF or uploaded image(s),
 * preferring exact embedded PDF graphic coordinates over approximate AI boxes.
 */
export async function attachAutoCroppedWritingChart(
  extracted,
  { pdfFile = null, pdfDataUrl = '', images = [] } = {}
) {
  if (!extracted || typeof extracted !== 'object') return extracted;
  const task1 = extracted.task1 || {};
  const hasVisual = Boolean(task1.hasChartImage);
  const warnings = Array.isArray(extracted.warnings) ? [...extracted.warnings] : [];
  if (!hasVisual) {
    return {
      ...extracted,
      task1: {
        ...task1,
        imageUrl: task1.imageUrl || '',
        fullPageImageUrl: ''
      },
      warnings
    };
  }

  let rendered = null;
  let sourcePageUrl = '';
  try {
    if (pdfFile || pdfDataUrl) {
      rendered = await renderPdfPageToDataUrl(
        pdfFile || pdfDataUrl,
        Number(task1.chartPageNumber) || 1,
        { scale: 3.0 }
      );
      sourcePageUrl = rendered?.dataUrl || '';
    } else if (Array.isArray(images) && images.length > 0) {
      const idx = Math.min(images.length - 1, Math.max(0, Math.round(Number(task1.chartImageIndex) || 0)));
      sourcePageUrl = images[idx] || images[0] || '';
    }
  } catch (err) {
    warnings.push(`Không thể tự render trang biểu đồ Task 1 từ PDF (${err?.message || 'lỗi trình duyệt'}) — bạn có thể tải ảnh biểu đồ thủ công ở bên dưới.`);
  }

  if (!sourcePageUrl) {
    return {
      ...extracted,
      task1: { ...task1, imageUrl: task1.imageUrl || '', fullPageImageUrl: '' },
      warnings
    };
  }

  const cropPlan = rendered
    ? resolveBestCropBoxForRenderedPage(rendered, task1.chartBox, { mode: 'writing' })
    : task1.chartBox
    ? { box: task1.chartBox, paddingPct: 0.01, source: 'image-ai' }
    : null;

  const cropped = cropPlan?.box
    ? await cropNormalizedBoxFromImage(sourcePageUrl, cropPlan.box, {
        paddingPct: cropPlan.paddingPct,
        autoTrimWhitespace: true
      })
    : '';

  return {
    ...extracted,
    task1: {
      ...task1,
      imageUrl: cropped || sourcePageUrl,
      croppedImageUrl: cropped || '',
      fullPageImageUrl: sourcePageUrl
    },
    warnings
  };
}

async function detectMapPageNumberInPdf(pdfSource, part = {}) {
  if (typeof document === 'undefined') return 0;
  try {
    const pdfjs = await getPdfJs();
    const bytes = await pdfSourceToBytes(pdfSource);
    const mapQs = (Array.isArray(part?.questions) ? part.questions : []).filter(
      q => q?.type === 'map_diagram' || q?.type === 'diagram_label'
    );
    const searchTokens = mapQs
      .map(q => String(q?.question || '').replace(/^\d+\s*[.):\-–]?\s*/, '').trim().toLowerCase())
      .filter(s => s.length >= 4 && s !== 'câu hỏi');

    const pdfDoc = await pdfjs.getDocument({ data: bytes }).promise;
    try {
      const total = Math.max(1, Number(pdfDoc.numPages) || 1);
      for (let p = 1; p <= total; p += 1) {
        const page = await pdfDoc.getPage(p);
        const content = await page.getTextContent();
        const pageText = (content?.items || []).map(it => it?.str || '').join(' ').toLowerCase();
        if (
          /label the (?:map|plan|diagram)|plan below|map below/.test(pageText) ||
          (searchTokens.length > 0 && searchTokens.some(tok => pageText.includes(tok)))
        ) {
          return p;
        }
      }
    } finally {
      await pdfDoc.destroy?.();
    }
  } catch {}
  return 0;
}

/**
 * Automatically renders and crops Map / Plan / Diagram images from a Listening PDF
 * at high resolution (3x), preferring exact PDF embedded image bounding boxes so
 * preceding MCQ text and adjacent Q15-20 lists never leak into the cropped map.
 */
export async function attachAutoCroppedListeningMaps(
  extracted,
  { pdfFile = null, pdfDataUrl = '' } = {}
) {
  if (!extracted || typeof extracted !== 'object' || !Array.isArray(extracted.parts)) {
    return extracted;
  }
  const pdfSource = pdfFile || pdfDataUrl;
  if (!pdfSource) return extracted;

  const warnings = Array.isArray(extracted.warnings) ? [...extracted.warnings] : [];
  const nextParts = await Promise.all(
    extracted.parts.map(async (part) => {
      const questions = Array.isArray(part?.questions) ? part.questions : [];
      const hasMapQ = questions.some(q => q?.type === 'map_diagram' || q?.type === 'diagram_label');
      const wantsMap = Boolean(part?.hasMapImage || part?.mapBox || hasMapQ);
      if (!wantsMap) return part;
      if (part?.imageUrl) {
        return {
          ...part,
          questions: questions.map(q =>
            q?.type === 'map_diagram' || q?.type === 'diagram_label'
              ? { ...q, imageUrl: q.imageUrl || part.imageUrl }
              : q
          )
        };
      }

      let pageNum = Number(part?.mapPageNumber) || 0;
      if (!pageNum) {
        pageNum = await detectMapPageNumberInPdf(pdfSource, part);
      }
      if (!pageNum) return part;

      try {
        const rendered = await renderPdfPageToDataUrl(pdfSource, pageNum, { scale: 3.0 });
        const sourcePageUrl = rendered?.dataUrl || '';
        if (!sourcePageUrl) return part;

        const cropPlan = resolveBestCropBoxForRenderedPage(rendered, part?.mapBox, { mode: 'listening' });
        const cropped = cropPlan?.box
          ? await cropNormalizedBoxFromImage(sourcePageUrl, cropPlan.box, {
              paddingPct: cropPlan.paddingPct,
              autoTrimWhitespace: true
            })
          : '';
        const finalUrl = cropped || sourcePageUrl;
        return {
          ...part,
          mapPageNumber: pageNum,
          imageUrl: finalUrl,
          questions: questions.map(q =>
            q?.type === 'map_diagram' || q?.type === 'diagram_label'
              ? { ...q, imageUrl: q.imageUrl || finalUrl }
              : q
          )
        };
      } catch (err) {
        warnings.push(`Không thể tự cắt ảnh bản đồ/sơ đồ trang ${pageNum} từ PDF Listening (${err?.message || 'lỗi trình duyệt'}).`);
        return part;
      }
    })
  );

  return {
    ...extracted,
    parts: nextParts,
    warnings
  };
}
