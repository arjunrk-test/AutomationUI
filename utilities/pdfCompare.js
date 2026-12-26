// @ts-check
const path = require('path');
const { pathToFileURL } = require('url');
const {
  resolvePdfBuffer,
  validateAndLoadPdf,
  FILE_UPLOADS_DIR,
} = require('./pdf/pdfLoader.js');
const { alignDocumentPages } = require('./pdf/pageAlignment.js');
const { comparePdfText } = require('./pdf/textCompare.js');
const { comparePdfVisual } = require('./pdf/visualCompare.js');
const { comparePdfStructure } = require('./pdf/structureCompare.js');
const { comparePdfMetadata } = require('./pdf/metadataCompare.js');
const { resolveOverallStatus } = require('./pdf/types.js');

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
        const fallbackPath = path.resolve(__dirname, '..', 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.mjs');
        return await import(pathToFileURL(fallbackPath).href);
      }
    })();
  }
  return pdfjsPromise;
}

/**
 * Extracts text page-by-page from a PDF buffer using pdfjs-dist.
 * @param {Buffer} pdfBuffer
 * @param {string} [password]
 * @param {number} [maxPages]
 * @returns {Promise<string[]>}
 */
async function extractPageTexts(pdfBuffer, password, maxPages) {
  const pdfjsLib = await getPdfjs();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(pdfBuffer),
    password,
    useSystemFonts: true,
    disableFontFace: false,
    isEvalSupported: false,
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = typeof maxPages === 'number' && maxPages > 0
    ? Math.min(pdfDoc.numPages, maxPages)
    : pdfDoc.numPages;
  const pageTexts = [];

  for (let i = 1; i <= numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ');
    pageTexts.push(text);
  }

  return pageTexts;
}

/**
 * Master PDF Comparison Engine Function.
 * Orchestrates multi-method comparison (Text, Visual, Structure, Metadata) between
 * an actual PDF and a baseline template PDF.
 *
 * @param {string | Buffer | any} actualInput - Downloaded PDF, file path, or Buffer
 * @param {string | Buffer} templateInput - Baseline PDF name in "File Uploads", path, or Buffer
 * @param {Object} [options={}] - Comprehensive comparison options
 * @param {string[]} [options.methods=['text', 'visual', 'structure', 'metadata']] - Active methods
 * @param {boolean} [options.failFast=false] - If true, stops on first failure
 * @param {boolean} [options.pageAlignment=true] - Enable 5-state page sequence alignment
 * @param {string} [options.password] - Password for encrypted PDFs
 * @param {Object} [options.textOptions] - Options for Method 1: Text Comparison
 * @param {Object} [options.visualOptions] - Options for Method 2: Visual Comparison
 * @param {Object} [options.structureOptions] - Options for Method 3: Structural Comparison
 * @param {Object} [options.metadataOptions] - Options for Method 7: Metadata Comparison
 * @returns {Promise<import('./pdf/types').PdfComparisonResult>}
 */
async function comparePdf(actualInput, templateInput, options = {}) {
  const startTime = Date.now();
  const {
    methods = ['text', 'visual', 'structure', 'metadata'],
    failFast = false,
    pageAlignment = true,
    password,
    maxPages,
    textOptions = {},
    visualOptions = {},
    structureOptions = {},
    metadataOptions = {},
  } = options;

  const timestamp = new Date().toISOString();

  // 1. Resolve Actual PDF Buffer
  let actualResolved;
  try {
    actualResolved = await resolvePdfBuffer(actualInput, 'actual');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return createErrorResult('actual', msg, 'FILE_RESOLUTION_ERROR', startTime, timestamp, methods);
  }

  // 2. Resolve Template PDF Buffer
  let templateResolved;
  try {
    templateResolved = await resolvePdfBuffer(templateInput, 'template');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return createErrorResult('template', msg, 'TEMPLATE_RESOLUTION_ERROR', startTime, timestamp, methods);
  }

  // 3. Validate and Parse Actual Document
  const actualValidation = await validateAndLoadPdf(actualResolved.buffer, actualResolved.fileName, password);
  if (!actualValidation.isValid) {
    return createErrorResult(
      'actual',
      actualValidation.error || 'Failed to parse actual PDF',
      actualValidation.errorCode || 'PARSING_ERROR',
      startTime,
      timestamp,
      methods
    );
  }

  // 4. Validate and Parse Template Document
  const templateValidation = await validateAndLoadPdf(templateResolved.buffer, templateResolved.fileName, password);
  if (!templateValidation.isValid) {
    return createErrorResult(
      'template',
      templateValidation.error || 'Failed to parse template PDF',
      templateValidation.errorCode || 'TEMPLATE_PARSING_ERROR',
      startTime,
      timestamp,
      methods
    );
  }

  const actualDocument = {
    fileName: actualResolved.fileName,
    fileSizeBytes: actualResolved.fileSizeBytes,
    pageCount: actualValidation.pageCount,
    title: actualValidation.title,
  };

  const templateDocument = {
    fileName: templateResolved.fileName,
    fileSizeBytes: templateResolved.fileSizeBytes,
    pageCount: templateValidation.pageCount,
    title: templateValidation.title,
  };

  // 5. Extract Page Texts & Run Page Alignment Engine
  let actualPageTexts = [];
  let templatePageTexts = [];
  try {
    [actualPageTexts, templatePageTexts] = await Promise.all([
      extractPageTexts(actualResolved.buffer, password, maxPages),
      extractPageTexts(templateResolved.buffer, password, maxPages),
    ]);
  } catch (extractErr) {
    const msg = extractErr instanceof Error ? extractErr.message : String(extractErr);
    return createErrorResult('pipeline', `Text extraction failed: ${msg}`, 'EXTRACTION_ERROR', startTime, timestamp, methods);
  }

  const alignmentResult = pageAlignment
    ? alignDocumentPages(actualPageTexts, templatePageTexts)
    : {
        alignedPairs: Array.from({ length: Math.min(actualValidation.pageCount, templateValidation.pageCount) }, (_, i) => ({
          actualPage: i + 1,
          templatePage: i + 1,
          similarity: 1.0,
          state: /** @type {'MATCHED_IDENTICAL'} */ ('MATCHED_IDENTICAL'),
        })),
        insertedPages: actualValidation.pageCount > templateValidation.pageCount
          ? Array.from({ length: actualValidation.pageCount - templateValidation.pageCount }, (_, i) => templateValidation.pageCount + i + 1)
          : [],
        deletedPages: templateValidation.pageCount > actualValidation.pageCount
          ? Array.from({ length: templateValidation.pageCount - actualValidation.pageCount }, (_, i) => actualValidation.pageCount + i + 1)
          : [],
        reorderedPages: [],
        modifiedPages: [],
      };

  // 6. Execute Selected Comparison Methods
  /** @type {Record<string, import('./pdf/types').MethodComparisonResult>} */
  const methodResults = {};
  /** @type {import('./pdf/types').ComparisonDifference[]} */
  const allDifferences = [];
  /** @type {import('./pdf/types').ComparisonStatus[]} */
  const methodStatuses = [];

  // A. Structural Comparison
  if (methods.includes('structure')) {
    const res = await comparePdfStructure(actualResolved.buffer, templateResolved.buffer, {
      ...structureOptions,
      failFast,
    });
    methodResults.structure = res;
    methodStatuses.push(res.status);
    allDifferences.push(...res.differences);
  }

  // B. Text Comparison
  if (methods.includes('text') && (!failFast || !methodStatuses.includes('FAIL'))) {
    const res = comparePdfText(actualPageTexts, templatePageTexts, alignmentResult, {
      ...textOptions,
      failFast,
    });
    methodResults.text = res;
    methodStatuses.push(res.status);
    allDifferences.push(...res.differences);
  }

  // C. Metadata Comparison
  if (methods.includes('metadata') && (!failFast || !methodStatuses.includes('FAIL'))) {
    const res = await comparePdfMetadata(actualResolved.buffer, templateResolved.buffer, {
      ...metadataOptions,
      failFast,
    });
    methodResults.metadata = res;
    methodStatuses.push(res.status);
    allDifferences.push(...res.differences);
  }

  // D. Visual Comparison
  if (methods.includes('visual') && (!failFast || !methodStatuses.includes('FAIL'))) {
    const res = await comparePdfVisual(actualResolved.buffer, templateResolved.buffer, alignmentResult, {
      maxPages: maxPages || visualOptions.maxPages || 10,
      ...visualOptions,
      failFast,
    });
    methodResults.visual = res;
    methodStatuses.push(res.status);
    allDifferences.push(...res.differences);
  }

  // 7. Resolve Overall Status with Precedence: ERROR > FAIL > WARNING > PASS > SKIPPED
  const overallStatus = resolveOverallStatus(methodStatuses);
  const matched = overallStatus === 'PASS';
  const executionTimeMs = Date.now() - startTime;

  const criticalCount = allDifferences.filter((d) => d.severity === 'CRITICAL').length;
  const majorCount = allDifferences.filter((d) => d.severity === 'MAJOR').length;
  const warningCount = allDifferences.filter((d) => d.severity === 'WARNING').length;
  const infoCount = allDifferences.filter((d) => d.severity === 'INFO').length;

  let summaryMessage = '';
  if (matched) {
    summaryMessage = `PDF comparison PASSED: All ${methods.length} active method(s) matched template "${templateResolved.fileName}".`;
  } else if (overallStatus === 'WARNING') {
    summaryMessage = `PDF comparison WARNING: Found ${warningCount} non-fatal warning(s) across active method(s).`;
  } else {
    summaryMessage = `PDF comparison FAILED: Found ${criticalCount + majorCount} discrepancy(ies) across ${methods.length} active method(s).`;
  }

  return {
    overallStatus,
    matched,
    executionTimeMs,
    timestamp,
    actualDocument,
    templateDocument,
    optionsApplied: {
      activeMethods: methods,
      failFast,
      pageAlignmentEnabled: pageAlignment,
      ocrEnabled: false,
    },
    pageAlignment: alignmentResult,
    methodResults,
    differences: allDifferences,
    summary: {
      totalDifferences: allDifferences.length,
      criticalCount,
      majorCount,
      warningCount,
      infoCount,
      message: summaryMessage,
    },
  };
}

/**
 * Automation Assertion Helper:
 * Validates and compares PDF against baseline template and throws an informative Error
 * if comparison fails or errors. Designed specifically for Playwright test specs.
 *
 * @param {string | Buffer | any} actualInput - Downloaded PDF, string path, or Buffer
 * @param {string | Buffer} templateInput - Baseline template name in "File Uploads" or path
 * @param {Object} [options={}] - Comparison options
 * @throws {Error} Throws descriptive error if overallStatus is not PASS
 */
async function assertPdfMatch(actualInput, templateInput, options = {}) {
  const result = await comparePdf(actualInput, templateInput, options);

  if (result.overallStatus === 'ERROR') {
    throw new Error(`[PdfCompare Error] Pipeline failed to process PDF: ${result.summary.message}`);
  }

  if (result.overallStatus === 'FAIL') {
    const diffList = result.differences
      .map((d) => {
        let line = `  • [${d.method.toUpperCase()} | ${d.severity}] ${d.description}`;
        if (d.expected !== undefined) line += ` | Expected: ${JSON.stringify(d.expected)}`;
        if (d.actual !== undefined) line += ` | Actual: ${JSON.stringify(d.actual)}`;
        return line;
      })
      .slice(0, 15)
      .join('\n');

    const extra = result.differences.length > 15 ? `\n  ... and ${result.differences.length - 15} more` : '';

    throw new Error(
      `[PdfCompare Assertion Failed] Overall Status: FAIL\n${result.summary.message}\nDiscrepancies:\n${diffList}${extra}`
    );
  }

  return result;
}

/**
 * Helper specifically for Playwright browser download events.
 *
 * @param {import('@playwright/test').Download | string} downloadOrPath
 * @param {string} templateFileName - File name in "File Uploads" folder
 * @param {Object} [options={}]
 * @returns {Promise<import('./pdf/types').PdfComparisonResult>}
 */
async function compareDownloadedPdf(downloadOrPath, templateFileName, options = {}) {
  return comparePdf(downloadOrPath, templateFileName, options);
}

/**
 * Helper to construct an ERROR result schema.
 */
function createErrorResult(scope, errorMessage, errorCode, startTime, timestamp, activeMethods) {
  return {
    overallStatus: /** @type {import('./pdf/types').ComparisonStatus} */ ('ERROR'),
    matched: false,
    executionTimeMs: Date.now() - startTime,
    timestamp,
    actualDocument: { fileName: scope === 'actual' ? 'unknown' : 'actual.pdf', fileSizeBytes: 0, pageCount: 0 },
    templateDocument: { fileName: scope === 'template' ? 'unknown' : 'template.pdf', fileSizeBytes: 0, pageCount: 0 },
    optionsApplied: {
      activeMethods,
      failFast: false,
      pageAlignmentEnabled: false,
      ocrEnabled: false,
    },
    pageAlignment: {
      alignedPairs: [],
      insertedPages: [],
      deletedPages: [],
      reorderedPages: [],
      modifiedPages: [],
    },
    methodResults: {},
    differences: [
      {
        id: `DIFF_ERR_${errorCode}`,
        method: 'system',
        severity: 'CRITICAL',
        category: 'Pipeline Processing Error',
        description: errorMessage,
        expected: 'Valid PDF document',
        actual: errorCode,
      },
    ],
    summary: {
      totalDifferences: 1,
      criticalCount: 1,
      majorCount: 0,
      warningCount: 0,
      infoCount: 0,
      message: `PDF Processing Error (${errorCode}): ${errorMessage}`,
    },
  };
}

module.exports = {
  comparePdf,
  assertPdfMatch,
  compareDownloadedPdf,
  comparePdfText,
  comparePdfVisual,
  comparePdfStructure,
  comparePdfMetadata,
  alignDocumentPages,
  resolveOverallStatus,
  FILE_UPLOADS_DIR,
};
