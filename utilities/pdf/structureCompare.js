// @ts-check
const { PDFDocument } = require('pdf-lib');

/**
 * Method 3: Compares geometric document structure, page metrics, boxes, and orientation.
 *
 * @param {Buffer} actualBuffer - Actual PDF raw bytes
 * @param {Buffer} templateBuffer - Template PDF raw bytes
 * @param {Object} [options={}] - Configuration options
 * @param {number} [options.dimensionTolerance=2.0] - Allowable dimension variance in points (pt)
 * @param {boolean} [options.failFast=false]
 * @returns {Promise<import('./types').MethodComparisonResult>}
 */
async function comparePdfStructure(actualBuffer, templateBuffer, options = {}) {
  const startTime = Date.now();
  const { dimensionTolerance = 2.0, failFast = false } = options;

  /** @type {import('./types').ComparisonDifference[]} */
  const differences = [];

  const [actualPdf, templatePdf] = await Promise.all([
    PDFDocument.load(actualBuffer, { ignoreEncryption: true }),
    PDFDocument.load(templateBuffer, { ignoreEncryption: true }),
  ]);

  const actualPageCount = actualPdf.getPageCount();
  const templatePageCount = templatePdf.getPageCount();

  // 1. Page Count Validation
  if (actualPageCount !== templatePageCount) {
    differences.push({
      id: 'DIFF_STR_PAGE_COUNT',
      method: 'structure',
      severity: 'CRITICAL',
      category: 'Page Count Mismatch',
      description: `Document page count mismatch: expected ${templatePageCount} page(s), got ${actualPageCount} page(s).`,
      expected: templatePageCount,
      actual: actualPageCount,
    });
  }

  // 2. Per-Page Dimensions & Orientation Validation
  const maxPages = Math.min(actualPageCount, templatePageCount);
  for (let i = 0; i < maxPages; i++) {
    const aPage = actualPdf.getPage(i);
    const tPage = templatePdf.getPage(i);

    const aSize = aPage.getSize();
    const tSize = tPage.getSize();

    const aRot = aPage.getRotation().angle;
    const tRot = tPage.getRotation().angle;

    const widthDiff = Math.abs(aSize.width - tSize.width);
    const heightDiff = Math.abs(aSize.height - tSize.height);

    if (widthDiff > dimensionTolerance || heightDiff > dimensionTolerance) {
      differences.push({
        id: `DIFF_STR_DIM_P${i + 1}`,
        method: 'structure',
        severity: 'CRITICAL',
        pageNumber: { actual: i + 1, template: i + 1 },
        category: 'Page Dimension Mismatch',
        description: `Page ${i + 1} dimensions differ: expected ${tSize.width.toFixed(1)}x${tSize.height.toFixed(1)} pt, got ${aSize.width.toFixed(1)}x${aSize.height.toFixed(1)} pt.`,
        expected: `${tSize.width.toFixed(1)}x${tSize.height.toFixed(1)} pt`,
        actual: `${aSize.width.toFixed(1)}x${aSize.height.toFixed(1)} pt`,
        context: { widthDiff, heightDiff },
      });

      if (failFast) break;
    }

    if (aRot !== tRot) {
      differences.push({
        id: `DIFF_STR_ROT_P${i + 1}`,
        method: 'structure',
        severity: 'CRITICAL',
        pageNumber: { actual: i + 1, template: i + 1 },
        category: 'Page Rotation Mismatch',
        description: `Page ${i + 1} rotation differs: expected ${tRot}°, got ${aRot}°.`,
        expected: `${tRot}°`,
        actual: `${aRot}°`,
      });

      if (failFast) break;
    }
  }

  const executionTimeMs = Date.now() - startTime;
  /** @type {import('./types').ComparisonStatus} */
  let status = 'PASS';
  if (differences.some((d) => d.severity === 'CRITICAL')) {
    status = 'FAIL';
  } else if (differences.length > 0) {
    status = 'WARNING';
  }

  const summary = status === 'PASS'
    ? `Structure comparison PASSED: Page count (${actualPageCount}) and dimensions strictly match baseline.`
    : `Structure comparison FAILED: Found ${differences.length} structural discrepancy(ies).`;

  return {
    method: 'structure',
    status,
    executionTimeMs,
    summary,
    metrics: {
      actualPageCount,
      templatePageCount,
      discrepancyCount: differences.length,
      dimensionTolerance,
    },
    differences,
    details: {
      actualPageCount,
      templatePageCount,
    },
  };
}

module.exports = {
  comparePdfStructure,
};
