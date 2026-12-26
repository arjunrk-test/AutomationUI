// @ts-check
const fs = require('fs');
const path = require('path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const rawPixelmatch = require('pixelmatch');
const pixelmatch = rawPixelmatch.default || rawPixelmatch;

const ROOT_DIR = typeof __dirname !== 'undefined'
  ? path.resolve(__dirname, '..')
  : path.resolve(process.cwd());

const FILE_UPLOADS_DIR = path.resolve(ROOT_DIR, 'File Uploads');

/**
 * Validates that a file path is safely contained inside the expected base directory.
 * @param {string} baseDir
 * @param {string} targetPath
 * @returns {boolean}
 */
function isPathContained(baseDir, targetPath) {
  const rel = path.relative(path.resolve(baseDir), path.resolve(targetPath));
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}

/**
 * Resolves an image input into a raw Buffer and file metadata.
 *
 * @param {string | Buffer | any} input
 * @param {string} [identifier='image']
 * @returns {Promise<{ buffer: Buffer, fileName: string, fileSizeBytes: number, fullPath?: string }>}
 */
async function resolveImageBuffer(input, identifier = 'image') {
  if (!input) {
    throw new Error(`[Image Loader] Target ${identifier} input is null or undefined`);
  }

  // 1. Direct Buffer
  if (Buffer.isBuffer(input)) {
    return {
      buffer: input,
      fileName: `${identifier}.png`,
      fileSizeBytes: input.length,
    };
  }

  // 2. Playwright Page or Locator object (takes live screenshot)
  if (typeof input === 'object' && typeof input.screenshot === 'function') {
    try {
      const screenshotBuffer = await input.screenshot();
      return {
        buffer: screenshotBuffer,
        fileName: `${identifier}-screenshot.png`,
        fileSizeBytes: screenshotBuffer.length,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`[Image Loader] Failed to capture Playwright screenshot: ${msg}`);
    }
  }

  // 3. Playwright Download object
  if (typeof input === 'object' && typeof input.path === 'function') {
    try {
      const downloadPath = await input.path();
      if (!downloadPath || !fs.existsSync(downloadPath)) {
        throw new Error(`Downloaded image does not exist: "${downloadPath}"`);
      }
      const buffer = fs.readFileSync(downloadPath);
      const fileName = typeof input.suggestedFilename === 'function'
        ? input.suggestedFilename()
        : path.basename(downloadPath);
      return {
        buffer,
        fileName,
        fileSizeBytes: buffer.length,
        fullPath: downloadPath,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`[Image Loader] Failed to resolve Playwright Download object: ${msg}`);
    }
  }

  // 4. File Path or Filename in "File Uploads"
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) {
      throw new Error(`[Image Loader] Target ${identifier} path is empty`);
    }

    // A. Check in "File Uploads/"
    const sanitizedName = path.basename(trimmed);
    const inUploads = path.resolve(FILE_UPLOADS_DIR, sanitizedName);
    if (fs.existsSync(inUploads) && fs.statSync(inUploads).isFile()) {
      const buffer = fs.readFileSync(inUploads);
      return {
        buffer,
        fileName: sanitizedName,
        fileSizeBytes: buffer.length,
        fullPath: inUploads,
      };
    }

    // B. Check as direct file path on disk
    const resolvedDirect = path.resolve(trimmed);
    if (fs.existsSync(resolvedDirect) && fs.statSync(resolvedDirect).isFile()) {
      const isAllowed = isPathContained(ROOT_DIR, resolvedDirect) || isPathContained(FILE_UPLOADS_DIR, resolvedDirect);
      if (!isAllowed) {
        throw new Error(`[Security] Access denied: Target file "${trimmed}" is outside the project workspace`);
      }

      const buffer = fs.readFileSync(resolvedDirect);
      return {
        buffer,
        fileName: path.basename(resolvedDirect),
        fileSizeBytes: buffer.length,
        fullPath: resolvedDirect,
      };
    }

    throw new Error(
      `[Image Loader] Image file not found: "${trimmed}". Searched in "File Uploads/" (${inUploads}) and workspace (${resolvedDirect})`
    );
  }

  throw new Error(`[Image Loader] Unsupported input format for ${identifier}. Expected Buffer, file path, Page, or Playwright Download.`);
}

/**
 * Loads an image buffer into an in-memory Canvas and returns pixel data.
 * @param {Buffer} buffer
 * @returns {Promise<{ width: number, height: number, canvas: any, context: any, imageData: ImageData }>}
 */
async function loadCanvasImage(buffer) {
  const img = await loadImage(buffer);
  const width = img.width;
  const height = img.height;

  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  context.drawImage(img, 0, 0);

  const imageData = context.getImageData(0, 0, width, height);
  return { width, height, canvas, context, imageData };
}

/**
 * Clusters mismatched coordinates into bounding box regions.
 * @param {Array<{ x: number, y: number }>} diffCoords
 * @param {number} [maxDistance=25]
 * @returns {Array<{ x: number, y: number, width: number, height: number, pixelCount: number }>}
 */
function clusterBoundingBoxes(diffCoords, maxDistance = 25) {
  if (diffCoords.length === 0) return [];
  if (diffCoords.length > 50000) {
    // For very large discrepancies, compute overall bounding box
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const pt of diffCoords) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    return [{
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX + 1),
      height: Math.max(1, maxY - minY + 1),
      pixelCount: diffCoords.length,
    }];
  }

  /** @type {Array<{ minX: number, minY: number, maxX: number, maxY: number, count: number }>} */
  const clusters = [];

  for (const pt of diffCoords) {
    let added = false;
    for (const c of clusters) {
      if (
        pt.x >= c.minX - maxDistance &&
        pt.x <= c.maxX + maxDistance &&
        pt.y >= c.minY - maxDistance &&
        pt.y <= c.maxY + maxDistance
      ) {
        c.minX = Math.min(c.minX, pt.x);
        c.maxX = Math.max(c.maxX, pt.x);
        c.minY = Math.min(c.minY, pt.y);
        c.maxY = Math.max(c.maxY, pt.y);
        c.count++;
        added = true;
        break;
      }
    }

    if (!added && clusters.length < 25) {
      clusters.push({ minX: pt.x, minY: pt.y, maxX: pt.x, maxY: pt.y, count: 1 });
    }
  }

  return clusters.map((c) => ({
    x: c.minX,
    y: c.minY,
    width: Math.max(1, c.maxX - c.minX + 1),
    height: Math.max(1, c.maxY - c.minY + 1),
    pixelCount: c.count,
  }));
}

/**
 * Compares an actual image/screenshot against a baseline template image pixel-by-pixel with color evaluation.
 *
 * @param {string | Buffer | any} actualInput - Screenshot buffer, file path, Playwright Page, or Download
 * @param {string | Buffer} templateInput - Baseline image name in "File Uploads", path, or Buffer
 * @param {Object} [options={}] - Comparison options
 * @param {number} [options.threshold=0.1] - Color difference threshold in YIQ color space (0.0 to 1.0). 0.0 is exact color, 0.05 is strict color, 0.1 is standard.
 * @param {number} [options.maxDiffPercent=0.05] - Maximum acceptable percentage of mismatched pixels (default: 0.05%)
 * @param {boolean} [options.includeAA=false] - Whether to detect anti-aliasing color shifts (strict)
 * @param {number[]} [options.diffColor=[239, 68, 68]] - RGB color for highlighting differences (default: red)
 * @param {boolean} [options.diffMask=false] - If true, diff image shows only differences without baseline backdrop
 * @param {boolean} [options.allowDimensionMismatch=true] - If true, pads images to compare overlapping area
 * @param {boolean} [options.failFast=false] - Stop on first failure
 * @returns {Promise<any>}
 */
async function compareImage(actualInput, templateInput, options = {}) {
  const startTime = Date.now();
  const timestamp = new Date().toISOString();

  const {
    threshold = 0.1,
    maxDiffPercent = 0.05,
    includeAA = false,
    diffColor = [239, 68, 68],
    diffMask = false,
    allowDimensionMismatch = true,
    failFast = false,
  } = options;

  // 1. Resolve Actual and Template Buffers
  const [actualResolved, templateResolved] = await Promise.all([
    resolveImageBuffer(actualInput, 'actual'),
    resolveImageBuffer(templateInput, 'template'),
  ]);

  // 2. Load into Canvas
  let actualLoaded, templateLoaded;
  try {
    [actualLoaded, templateLoaded] = await Promise.all([
      loadCanvasImage(actualResolved.buffer),
      loadCanvasImage(templateResolved.buffer),
    ]);
  } catch (loadErr) {
    const msg = loadErr instanceof Error ? loadErr.message : String(loadErr);
    return {
      overallStatus: 'ERROR',
      matched: false,
      executionTimeMs: Date.now() - startTime,
      timestamp,
      summary: {
        totalDifferences: 1,
        message: `Image Decoding Error: ${msg}`,
      },
      differences: [{
        id: 'DIFF_ERR_DECODE',
        method: 'image',
        severity: 'CRITICAL',
        category: 'Image Decoding Error',
        description: msg,
      }],
    };
  }

  /** @type {any[]} */
  const differences = [];
  const dimMismatch =
    actualLoaded.width !== templateLoaded.width ||
    actualLoaded.height !== templateLoaded.height;

  if (dimMismatch) {
    if (!allowDimensionMismatch) {
      throw new Error(
        `Image dimensions mismatch: Expected ${templateLoaded.width}x${templateLoaded.height} px, got ${actualLoaded.width}x${actualLoaded.height} px.`
      );
    }

    differences.push({
      id: 'DIFF_DIMENSION_MISMATCH',
      method: 'image',
      severity: 'CRITICAL',
      category: 'Dimension Mismatch',
      description: `Image dimensions do not match: Expected ${templateLoaded.width}x${templateLoaded.height} px, got ${actualLoaded.width}x${actualLoaded.height} px.`,
      expected: `${templateLoaded.width}x${templateLoaded.height}`,
      actual: `${actualLoaded.width}x${actualLoaded.height}`,
    });
  }

  // 3. Align canvas dimensions if different
  const canvasWidth = Math.max(actualLoaded.width, templateLoaded.width);
  const canvasHeight = Math.max(actualLoaded.height, templateLoaded.height);

  let dataActual = actualLoaded.imageData.data;
  let dataTemplate = templateLoaded.imageData.data;

  if (dimMismatch) {
    // Create normalized actual canvas
    const normActualCanvas = createCanvas(canvasWidth, canvasHeight);
    const normActualCtx = normActualCanvas.getContext('2d');
    normActualCtx.drawImage(actualLoaded.canvas, 0, 0);
    dataActual = normActualCtx.getImageData(0, 0, canvasWidth, canvasHeight).data;

    // Create normalized template canvas
    const normTplCanvas = createCanvas(canvasWidth, canvasHeight);
    const normTplCtx = normTplCanvas.getContext('2d');
    normTplCtx.drawImage(templateLoaded.canvas, 0, 0);
    dataTemplate = normTplCtx.getImageData(0, 0, canvasWidth, canvasHeight).data;
  }

  // 4. Pixel-by-Pixel Color Comparison via Pixelmatch
  const diffCanvas = createCanvas(canvasWidth, canvasHeight);
  const diffCtx = diffCanvas.getContext('2d');
  const diffImageData = diffCtx.createImageData(canvasWidth, canvasHeight);

  const diffPixels = pixelmatch(
    dataActual,
    dataTemplate,
    diffImageData.data,
    canvasWidth,
    canvasHeight,
    {
      threshold,
      includeAA,
      diffColor,
      diffMask,
      alpha: 0.25,
    }
  );

  const totalPixels = canvasWidth * canvasHeight;
  const diffPercent = totalPixels > 0
    ? Math.round((diffPixels / totalPixels) * 10000) / 100
    : 0;

  // 5. Sample Coordinate Offsets for Bounding Box Cluster Analysis
  /** @type {Array<{ x: number, y: number }>} */
  const diffCoords = [];
  let maxColorDelta = 0;
  let peakActualRgb = null;
  let peakExpectedRgb = null;

  for (let y = 0; y < canvasHeight; y++) {
    for (let x = 0; x < canvasWidth; x++) {
      const idx = (y * canvasWidth + x) * 4;
      const dr = Math.abs(dataActual[idx] - dataTemplate[idx]);
      const dg = Math.abs(dataActual[idx + 1] - dataTemplate[idx + 1]);
      const db = Math.abs(dataActual[idx + 2] - dataTemplate[idx + 2]);
      const delta = dr + dg + db;

      if (delta > 0) {
        diffCoords.push({ x, y });

        if (delta > maxColorDelta) {
          maxColorDelta = delta;
          peakActualRgb = `rgb(${dataActual[idx]}, ${dataActual[idx + 1]}, ${dataActual[idx + 2]})`;
          peakExpectedRgb = `rgb(${dataTemplate[idx]}, ${dataTemplate[idx + 1]}, ${dataTemplate[idx + 2]})`;
        }
      }
    }
  }

  const clusters = clusterBoundingBoxes(diffCoords);

  // 6. Draw Bounding Boxes on Diff Canvas if discrepancies exist
  diffCtx.putImageData(diffImageData, 0, 0);

  if (clusters.length > 0 && clusters.length <= 15) {
    diffCtx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
    diffCtx.lineWidth = 2;
    diffCtx.setLineDash([4, 4]);

    for (const b of clusters) {
      diffCtx.strokeRect(b.x - 2, b.y - 2, b.width + 4, b.height + 4);
    }
  }

  const diffPngBuffer = diffCanvas.toBuffer('image/png');

  // 7. Evaluate Status & Build Differences
  const exceedsTolerance = diffPercent > maxDiffPercent;

  if (exceedsTolerance) {
    differences.push({
      id: 'DIFF_PIXEL_COLOR_MISMATCH',
      method: 'image',
      severity: 'CRITICAL',
      category: 'Visual Pixel & Color Mismatch',
      description: `Visual layout/color discrepancy of ${diffPercent}% (${diffPixels} pixels). Exceeds tolerance of ${maxDiffPercent}%.`,
      expected: `Pixel diff <= ${maxDiffPercent}%`,
      actual: `${diffPercent}% mismatch (${diffPixels} pixels)`,
      context: {
        diffPixels,
        diffPercent,
        threshold,
        maxColorDelta,
        peakExpectedRgb,
        peakActualRgb,
        clusters,
      },
    });
  } else if (diffPercent > 0) {
    differences.push({
      id: 'DIFF_PIXEL_COLOR_WARN',
      method: 'image',
      severity: 'WARNING',
      category: 'Minor Visual Shift',
      description: `Minor pixel variation of ${diffPercent}% (${diffPixels} pixels) within acceptable tolerance (${maxDiffPercent}%).`,
      expected: `Pixel diff <= ${maxDiffPercent}%`,
      actual: `${diffPercent}% mismatch`,
      context: { diffPixels, diffPercent },
    });
  }

  /** @type {'PASS' | 'FAIL' | 'WARNING'} */
  let overallStatus = 'PASS';
  if (differences.some((d) => d.severity === 'CRITICAL')) {
    overallStatus = 'FAIL';
  } else if (differences.some((d) => d.severity === 'WARNING')) {
    overallStatus = 'WARNING';
  }

  const matched = overallStatus === 'PASS';
  const executionTimeMs = Date.now() - startTime;

  const criticalCount = differences.filter((d) => d.severity === 'CRITICAL').length;
  const warningCount = differences.filter((d) => d.severity === 'WARNING').length;

  const summaryMessage = matched
    ? `Image comparison PASSED: 0% pixel difference (${totalPixels.toLocaleString()} pixels compared).`
    : overallStatus === 'WARNING'
    ? `Image comparison PASSED with warnings: ${diffPercent}% difference within ${maxDiffPercent}% tolerance.`
    : `Image comparison FAILED: Detected ${diffPercent}% discrepancy (${diffPixels.toLocaleString()} pixels) across ${clusters.length} region(s).`;

  return {
    overallStatus,
    matched,
    executionTimeMs,
    timestamp,
    actualImage: {
      fileName: actualResolved.fileName,
      width: actualLoaded.width,
      height: actualLoaded.height,
      fileSizeBytes: actualResolved.fileSizeBytes,
    },
    templateImage: {
      fileName: templateResolved.fileName,
      width: templateLoaded.width,
      height: templateLoaded.height,
      fileSizeBytes: templateResolved.fileSizeBytes,
    },
    optionsApplied: {
      threshold,
      maxDiffPercent,
      includeAA,
      diffColor,
      diffMask,
      allowDimensionMismatch,
    },
    metrics: {
      totalPixels,
      diffPixels,
      diffPercent,
      maxDiffPercentAllowed: maxDiffPercent,
      thresholdUsed: threshold,
      maxColorDelta,
      peakExpectedRgb,
      peakActualRgb,
      boundingBoxCount: clusters.length,
    },
    clusters,
    differences,
    diffPngBuffer,
    summary: {
      totalDifferences: differences.length,
      criticalCount,
      warningCount,
      message: summaryMessage,
    },
  };
}

/**
 * Asserts that an actual image or screenshot matches a baseline template image.
 * Throws a descriptive test assertion failure if the status is not 'PASS'.
 *
 * @param {string | Buffer | any} actualInput
 * @param {string | Buffer} templateInput
 * @param {Object} [options={}]
 * @returns {Promise<any>}
 */
async function assertImageMatch(actualInput, templateInput, options = {}) {
  const result = await compareImage(actualInput, templateInput, options);

  if (!result.matched) {
    const diffList = result.differences
      .map((d) => `  • [${d.category} | ${d.severity}] ${d.description}${d.expected ? ` | Expected: ${JSON.stringify(d.expected)}` : ''}${d.actual ? ` | Actual: ${JSON.stringify(d.actual)}` : ''}`)
      .join('\n');

    throw new Error(
      `[ImageCompare Assertion Failed] Overall Status: ${result.overallStatus}\n${result.summary.message}\nDiscrepancies:\n${diffList}`
    );
  }

  return result;
}

/**
 * Directly compares a Playwright live page or locator screenshot against a baseline template.
 *
 * @param {any} pageOrLocator - Playwright Page or Locator object
 * @param {string} templateName - Baseline template image in "File Uploads"
 * @param {Object} [options={}]
 * @returns {Promise<any>}
 */
async function compareScreenshot(pageOrLocator, templateName, options = {}) {
  if (!pageOrLocator || typeof pageOrLocator.screenshot !== 'function') {
    throw new Error('[compareScreenshot] First argument must be a Playwright Page or Locator object');
  }

  const screenshotBuffer = await pageOrLocator.screenshot();
  return compareImage(screenshotBuffer, templateName, options);
}

/**
 * Convenience helper to compare an image downloaded during a Playwright test.
 *
 * @param {any} download - Playwright Download event object
 * @param {string} templateName - Baseline template in "File Uploads"
 * @param {Object} [options={}]
 * @returns {Promise<any>}
 */
async function compareDownloadedImage(download, templateName, options = {}) {
  return compareImage(download, templateName, options);
}

module.exports = {
  compareImage,
  assertImageMatch,
  compareScreenshot,
  compareDownloadedImage,
  clusterBoundingBoxes,
  resolveImageBuffer,
  FILE_UPLOADS_DIR,
};
