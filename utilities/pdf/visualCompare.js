// @ts-check
const { createCanvas } = require('@napi-rs/canvas');
const rawPixelmatch = require('pixelmatch');
const { PNG } = require('pngjs');
const path = require('path');
const { pathToFileURL } = require('url');

const pixelmatch = rawPixelmatch.default || rawPixelmatch;

/**
 * Lazily loads pdfjs-dist.
 */
let pdfjsPromise = null;
async function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      try {
        const resolved = require.resolve('pdfjs-dist/legacy/build/pdf.mjs');
        return await import(pathToFileURL(resolved).href);
      } catch {
        const fallbackPath = path.resolve(__dirname, '..', '..', 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.mjs');
        return await import(pathToFileURL(fallbackPath).href);
      }
    })();
  }
  return pdfjsPromise;
}

/**
 * Renders a specific page of a PDF Buffer into a PNG buffer.
 *
 * @param {Buffer} pdfBuffer - Raw PDF bytes
 * @param {number} pageNumber - 1-based page index
 * @param {number} [scale=1.5] - Render scale
 * @returns {Promise<{ pngBuffer: Buffer, width: number, height: number }>}
 */
async function renderPageToPng(pdfBuffer, pageNumber = 1, scale = 1.5) {
  const pdfjsLib = await getPdfjs();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(pdfBuffer),
    useSystemFonts: true,
    disableFontFace: false,
    isEvalSupported: false,
  });

  const pdfDoc = await loadingTask.promise;
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });

  const width = Math.floor(viewport.width);
  const height = Math.floor(viewport.height);

  const canvas = createCanvas(width, height);
  const canvasContext = canvas.getContext('2d');

  await page.render({ canvasContext, viewport }).promise;
  const pngBuffer = canvas.toBuffer('image/png');

  return { pngBuffer, width, height };
}

/**
 * Method 2: Compares visual page rasterizations pixel-by-pixel.
 *
 * @param {Buffer} actualBuffer - Actual PDF raw bytes
 * @param {Buffer} templateBuffer - Template PDF raw bytes
 * @param {import('./types').PageAlignmentResult} pageAlignment - Aligned page pairs
 * @param {Object} [options={}] - Configuration options
 * @param {number} [options.scale=1.5] - Rendering scale (DPI multiplier)
 * @param {number} [options.threshold=0.1] - Perceptual pixel sensitivity (0.0 to 1.0)
 * @param {number} [options.maxDiffPercent=0.05] - Allowable mismatch % (0.05 = 0.05%)
 * @param {'all' | number[]} [options.pages='all'] - Subset of pages to visually compare
 * @param {boolean} [options.failFast=false]
 * @returns {Promise<import('./types').MethodComparisonResult>}
 */
async function comparePdfVisual(actualBuffer, templateBuffer, pageAlignment, options = {}) {
  const startTime = Date.now();
  const {
    scale = 1.5,
    threshold = 0.1,
    maxDiffPercent = 0.05,
    pages = 'all',
    maxPages = 10,
    failFast = false,
  } = options;

  /** @type {import('./types').ComparisonDifference[]} */
  const differences = [];
  /** @type {Array<{ page: number, templatePage: number, diffPixels: number, diffPercent: number, diffPngBuffer?: Buffer, width: number, height: number }>} */
  const visualPages = [];

  let totalPixelsCompared = 0;
  let totalMismatchedPixels = 0;

  // If page alignment produced no paired matches (e.g. documents have disjoint text or no OCR),
  // fall back to positional 1:1 page pairing so visual comparison can rasterize and inspect the pages.
  let alignedPairs = pageAlignment.alignedPairs;
  if (!alignedPairs || alignedPairs.length === 0) {
    const actCount = pageAlignment.insertedPages && pageAlignment.insertedPages.length > 0
      ? Math.max(...pageAlignment.insertedPages)
      : (Array.isArray(pages) ? Math.max(...pages) : 1);
    const tplCount = pageAlignment.deletedPages && pageAlignment.deletedPages.length > 0
      ? Math.max(...pageAlignment.deletedPages)
      : 1;
    const count = Math.min(actCount, tplCount);
    alignedPairs = [];
    for (let i = 1; i <= Math.max(1, count); i++) {
      alignedPairs.push({
        actualPage: i,
        templatePage: i,
        similarity: 0,
        state: /** @type {'MATCHED_MODIFIED'} */ ('MATCHED_MODIFIED'),
      });
    }
  }

  let pairsToCompare = alignedPairs.filter((pair) => {
    if (pages === 'all') return true;
    if (Array.isArray(pages)) return pages.includes(pair.actualPage);
    return true;
  });

  if (pages === 'all' && typeof maxPages === 'number' && maxPages > 0) {
    pairsToCompare = pairsToCompare.slice(0, maxPages);
  }

  for (const pair of pairsToCompare) {
    try {
      const [actualRender, templateRender] = await Promise.all([
        renderPageToPng(actualBuffer, pair.actualPage, scale),
        renderPageToPng(templateBuffer, pair.templatePage, scale),
      ]);

      const imgActual = PNG.sync.read(actualRender.pngBuffer);
      const imgTemplate = PNG.sync.read(templateRender.pngBuffer);

      const width = Math.max(imgActual.width, imgTemplate.width);
      const height = Math.max(imgActual.height, imgTemplate.height);

      let dataActual = imgActual.data;
      let dataTemplate = imgTemplate.data;

      if (imgActual.width !== width || imgActual.height !== height) {
        const resizedActual = new PNG({ width, height });
        PNG.bitblt(imgActual, resizedActual, 0, 0, imgActual.width, imgActual.height, 0, 0);
        dataActual = resizedActual.data;
      }

      if (imgTemplate.width !== width || imgTemplate.height !== height) {
        const resizedTemplate = new PNG({ width, height });
        PNG.bitblt(imgTemplate, resizedTemplate, 0, 0, imgTemplate.width, imgTemplate.height, 0, 0);
        dataTemplate = resizedTemplate.data;
      }

      const diffImg = new PNG({ width, height });
      const mismatchedPixels = pixelmatch(
        dataActual,
        dataTemplate,
        diffImg.data,
        width,
        height,
        {
          threshold,
          diffColor: [239, 68, 68],
          alpha: 0.3,
        }
      );

      const totalPagePixels = width * height;
      const diffPercent = totalPagePixels > 0
        ? Math.round((mismatchedPixels / totalPagePixels) * 10000) / 100
        : 0;

      totalPixelsCompared += totalPagePixels;
      totalMismatchedPixels += mismatchedPixels;

      const diffPngBuffer = PNG.sync.write(diffImg);

      visualPages.push({
        page: pair.actualPage,
        templatePage: pair.templatePage,
        diffPixels: mismatchedPixels,
        diffPercent,
        diffPngBuffer,
        actualPngBuffer: actualRender.pngBuffer,
        templatePngBuffer: templateRender.pngBuffer,
        width,
        height,
      });

      if (diffPercent > maxDiffPercent) {
        differences.push({
          id: `DIFF_VIS_P${pair.actualPage}`,
          method: 'visual',
          severity: 'CRITICAL',
          pageNumber: { actual: pair.actualPage, template: pair.templatePage },
          category: 'Visual Layout Mismatch',
          description: `Page ${pair.actualPage}: Visual layout differs by ${diffPercent}% (${mismatchedPixels} pixels). Exceeds ${maxDiffPercent}% tolerance.`,
          expected: `Visual diff <= ${maxDiffPercent}%`,
          actual: `${diffPercent}% mismatch`,
          context: { diffPixels: mismatchedPixels, width, height },
        });

        if (failFast) break;
      } else if (diffPercent > 0) {
        differences.push({
          id: `DIFF_VIS_P${pair.actualPage}_WARN`,
          method: 'visual',
          severity: 'WARNING',
          pageNumber: { actual: pair.actualPage, template: pair.templatePage },
          category: 'Subpixel Variance',
          description: `Page ${pair.actualPage}: Minor visual variance of ${diffPercent}% (${mismatchedPixels} pixels) within allowable tolerance.`,
          expected: `Visual diff <= ${maxDiffPercent}%`,
          actual: `${diffPercent}% mismatch`,
        });
      }
    } catch (renderErr) {
      const msg = renderErr instanceof Error ? renderErr.message : String(renderErr);
      differences.push({
        id: `DIFF_VIS_ERR_P${pair.actualPage}`,
        method: 'visual',
        severity: 'CRITICAL',
        pageNumber: { actual: pair.actualPage, template: pair.templatePage },
        category: 'Rendering Error',
        description: `Page ${pair.actualPage} failed to rasterize: ${msg}`,
      });
      if (failFast) break;
    }
  }

  const executionTimeMs = Date.now() - startTime;
  const overallDiffPercent = totalPixelsCompared > 0
    ? Math.round((totalMismatchedPixels / totalPixelsCompared) * 10000) / 100
    : 0;

  /** @type {import('./types').ComparisonStatus} */
  let status = 'PASS';
  if (visualPages.length === 0 && differences.length === 0) {
    differences.push({
      id: 'DIFF_VIS_NO_PAGES',
      method: 'visual',
      severity: 'CRITICAL',
      category: 'Unpaired Documents',
      description: 'Visual comparison found no comparable pages between the documents.',
      expected: 'At least one comparable page',
      actual: '0 comparable pages',
    });
    status = 'FAIL';
  } else if (differences.some((d) => d.severity === 'CRITICAL')) {
    status = 'FAIL';
  } else if (differences.some((d) => d.severity === 'WARNING')) {
    status = 'WARNING';
  }

  const summary = status === 'PASS'
    ? `Visual comparison PASSED: 0% layout discrepancy across ${visualPages.length} rendered page(s).`
    : `Visual comparison FAILED: Detected layout shifts on ${differences.length} page(s) (${overallDiffPercent}% total diff).`;

  return {
    method: 'visual',
    status,
    executionTimeMs,
    summary,
    metrics: {
      pagesCompared: visualPages.length,
      totalPixelsCompared,
      totalMismatchedPixels,
      overallDiffPercent,
      maxDiffPercentAllowed: maxDiffPercent,
    },
    differences,
    details: {
      visualPages,
      scale,
      threshold,
    },
  };
}

module.exports = {
  renderPageToPng,
  comparePdfVisual,
};
