// @ts-check
const diffLib = require('diff');

/**
 * Normalizes text content according to configuration options.
 * @param {string} text
 * @param {boolean} [normalizeWhitespace=true]
 * @param {boolean} [ignoreCase=false]
 * @returns {string}
 */
function normalizeText(text, normalizeWhitespace = true, ignoreCase = false) {
  if (!text) return '';
  let res = text;

  if (normalizeWhitespace) {
    res = res
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .map((line) => line.replace(/[ \t]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  if (ignoreCase) {
    res = res.toLowerCase();
  }

  return res;
}

/**
 * Masks dynamic tokens (dates, IDs, session codes) with placeholder tokens.
 * @param {string} text
 * @param {Array<string | RegExp>} [ignoredPatterns=[]]
 * @returns {string}
 */
function maskIgnoredPatterns(text, ignoredPatterns = []) {
  if (!text || !ignoredPatterns || ignoredPatterns.length === 0) return text;

  let masked = text;
  for (const pattern of ignoredPatterns) {
    if (!pattern) continue;
    try {
      if (typeof pattern === 'string') {
        const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        masked = masked.replace(new RegExp(escaped, 'g'), '[MASKED]');
      } else if (pattern instanceof RegExp) {
        const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
        masked = masked.replace(new RegExp(pattern.source, flags), '[MASKED]');
      }
    } catch {
      // Ignore invalid regex patterns
    }
  }

  return masked;
}

/**
 * Method 1: Compares text and content between Actual and Template documents.
 *
 * @param {string[]} actualPages - Extracted text per actual page
 * @param {string[]} templatePages - Extracted text per template page
 * @param {import('./types').PageAlignmentResult} pageAlignment - Aligned page pairs
 * @param {Object} [options={}] - Configuration options
 * @param {boolean} [options.normalizeWhitespace=true]
 * @param {boolean} [options.ignoreCase=false]
 * @param {Array<string | RegExp>} [options.ignoredPatterns=[]]
 * @param {boolean} [options.failFast=false]
 * @returns {import('./types').MethodComparisonResult}
 */
function comparePdfText(actualPages, templatePages, pageAlignment, options = {}) {
  const startTime = Date.now();
  const {
    normalizeWhitespace = true,
    ignoreCase = false,
    ignoredPatterns = [],
    failFast = false,
  } = options;

  /** @type {import('./types').ComparisonDifference[]} */
  const differences = [];
  /** @type {Array<{ page: number, templatePage: number, diffCount: number, lineDiffs: any[] }>} */
  const pageDiffs = [];

  let totalCharsChecked = 0;
  let mismatchedChars = 0;

  // 1. Process Aligned Page Pairs
  for (const pair of pageAlignment.alignedPairs) {
    const aIdx = pair.actualPage - 1;
    const tIdx = pair.templatePage - 1;

    const rawActual = actualPages[aIdx] || '';
    const rawTemplate = templatePages[tIdx] || '';

    totalCharsChecked += Math.max(rawActual.length, rawTemplate.length);

    // Apply normalization and masking
    const normActual = normalizeText(maskIgnoredPatterns(rawActual, ignoredPatterns), normalizeWhitespace, ignoreCase);
    const normTemplate = normalizeText(maskIgnoredPatterns(rawTemplate, ignoredPatterns), normalizeWhitespace, ignoreCase);

    if (normActual === normTemplate) {
      continue;
    }

    // Generate line-by-line diff
    const lineDiff = diffLib.diffLines(normTemplate, normActual);
    let pageMismatchCount = 0;

    for (const part of lineDiff) {
      if (part.added || part.removed) {
        pageMismatchCount++;
        mismatchedChars += part.value.length;

        differences.push({
          id: `DIFF_TXT_P${pair.actualPage}_${differences.length + 1}`,
          method: 'text',
          severity: 'CRITICAL',
          pageNumber: { actual: pair.actualPage, template: pair.templatePage },
          category: part.added ? 'Unexpected Text Added' : 'Required Text Missing',
          description: part.added
            ? `Page ${pair.actualPage}: Unexpected text added in actual document.`
            : `Page ${pair.actualPage}: Expected text missing from actual document.`,
          expected: part.removed ? part.value.trim() : undefined,
          actual: part.added ? part.value.trim() : undefined,
          context: { lineCount: part.count },
        });

        if (failFast && differences.length > 0) {
          break;
        }
      }
    }

    pageDiffs.push({
      page: pair.actualPage,
      templatePage: pair.templatePage,
      diffCount: pageMismatchCount,
      lineDiffs: lineDiff,
    });

    if (failFast && differences.length > 0) {
      break;
    }
  }

  // 2. Process Inserted Pages
  for (const pageNum of pageAlignment.insertedPages) {
    differences.push({
      id: `DIFF_TXT_INSERTED_P${pageNum}`,
      method: 'text',
      severity: 'CRITICAL',
      pageNumber: { actual: pageNum },
      category: 'Inserted Page Content',
      description: `Page ${pageNum} was inserted in actual document and has no template counterpart.`,
      actual: (actualPages[pageNum - 1] || '').slice(0, 100) + '...',
    });
  }

  // 3. Process Deleted Pages
  for (const pageNum of pageAlignment.deletedPages) {
    differences.push({
      id: `DIFF_TXT_DELETED_P${pageNum}`,
      method: 'text',
      severity: 'CRITICAL',
      pageNumber: { template: pageNum },
      category: 'Deleted Page Content',
      description: `Template Page ${pageNum} was deleted from the actual document.`,
      expected: (templatePages[pageNum - 1] || '').slice(0, 100) + '...',
    });
  }

  const executionTimeMs = Date.now() - startTime;
  const matchPercent = totalCharsChecked > 0
    ? Math.max(0, Math.round(((totalCharsChecked - mismatchedChars) / totalCharsChecked) * 1000) / 10)
    : 100;

  /** @type {import('./types').ComparisonStatus} */
  let status = 'PASS';
  if (differences.some((d) => d.severity === 'CRITICAL')) {
    status = 'FAIL';
  } else if (differences.length > 0) {
    status = 'WARNING';
  }

  const summary = status === 'PASS'
    ? `Text comparison PASSED: 100% text content matched across ${pageAlignment.alignedPairs.length} aligned page(s).`
    : `Text comparison FAILED: Found ${differences.length} text discrepancies (${matchPercent}% match rate).`;

  return {
    method: 'text',
    status,
    executionTimeMs,
    summary,
    metrics: {
      totalCharsChecked,
      mismatchedChars,
      matchPercent,
      discrepancyCount: differences.length,
      pageDiffCount: pageDiffs.length,
    },
    differences,
    details: {
      pageDiffs,
      ignoredPatternsCount: ignoredPatterns.length,
      normalizeWhitespace,
      ignoreCase,
    },
  };
}

module.exports = {
  normalizeText,
  maskIgnoredPatterns,
  comparePdfText,
};
