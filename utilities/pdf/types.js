// @ts-check
/**
 * @typedef {'PASS' | 'FAIL' | 'WARNING' | 'ERROR' | 'SKIPPED'} ComparisonStatus
 * @typedef {'CRITICAL' | 'MAJOR' | 'WARNING' | 'INFO'} DifferenceSeverity
 *
 * @typedef {Object} ComparisonDifference
 * @property {string} id - Unique identifier for the difference
 * @property {string} method - Comparison method identifier ('text', 'visual', 'structure', 'metadata', etc.)
 * @property {DifferenceSeverity} severity - Discrepancy severity level
 * @property {{ actual?: number, template?: number }} [pageNumber] - Aligned page numbers
 * @property {string} category - Discrepancy category (e.g. 'Text Mismatch', 'Pixel Diff', 'Dimension Shift')
 * @property {string} description - Human-readable diagnostic description
 * @property {any} [expected] - Baseline template value
 * @property {any} [actual] - Actual document value
 * @property {{ x: number, y: number, width: number, height: number }} [location] - Spatial coordinates if visual
 * @property {Record<string, any>} [context] - Additional module-specific metadata
 *
 * @typedef {Object} MethodComparisonResult
 * @property {string} method - Unique method identifier
 * @property {ComparisonStatus} status - Method-level outcome status
 * @property {number} executionTimeMs - Execution duration in milliseconds
 * @property {string} summary - Concise human-readable outcome summary
 * @property {Record<string, any>} metrics - Quantitative metrics (e.g. match %, diff count)
 * @property {ComparisonDifference[]} differences - List of detected discrepancies
 * @property {any} [details] - Deep visual, structural, or line-by-line artifacts
 *
 * @typedef {Object} DocumentSummary
 * @property {string} fileName - File name or identifier
 * @property {number} fileSizeBytes - File size in bytes
 * @property {number} pageCount - Total number of pages
 * @property {string} [title] - Document title if available
 *
 * @typedef {Object} PageAlignmentEntry
 * @property {number} actualPage - 1-based page index in actual document
 * @property {number} templatePage - 1-based page index in template document
 * @property {number} similarity - Alignment confidence score (0 to 1)
 * @property {'MATCHED_IDENTICAL' | 'MATCHED_MODIFIED' | 'REORDERED'} state - Alignment state
 *
 * @typedef {Object} PageAlignmentResult
 * @property {PageAlignmentEntry[]} alignedPairs - Mapped page pairs
 * @property {number[]} insertedPages - Actual pages with no template counterpart
 * @property {number[]} deletedPages - Template pages removed from actual
 * @property {Array<{ actualPage: number, templatePage: number }>} reorderedPages - Shifted pages
 * @property {number[]} modifiedPages - Aligned pages with detected differences
 *
 * @typedef {Object} PdfComparisonResult
 * @property {ComparisonStatus} overallStatus - Resolved status based on precedence
 * @property {boolean} matched - True if and only if overallStatus === 'PASS'
 * @property {number} executionTimeMs - Total pipeline execution time
 * @property {string} timestamp - ISO execution timestamp
 * @property {DocumentSummary} actualDocument - Actual document profile
 * @property {DocumentSummary} templateDocument - Baseline template profile
 * @property {Object} optionsApplied - Options used during comparison
 * @property {string[]} optionsApplied.activeMethods - Active comparison methods
 * @property {boolean} optionsApplied.failFast - Fail-fast setting
 * @property {boolean} optionsApplied.pageAlignmentEnabled - Page alignment setting
 * @property {PageAlignmentResult} pageAlignment - Page alignment mapping
 * @property {Record<string, MethodComparisonResult>} methodResults - Results per method
 * @property {Record<string, any>} [supportingResults] - Supporting validation results
 * @property {ComparisonDifference[]} differences - Consolidated flat list of all differences
 * @property {Object} summary - Quantitative summary
 * @property {number} summary.totalDifferences - Total difference count
 * @property {number} summary.criticalCount - Critical count
 * @property {number} summary.majorCount - Major count
 * @property {number} summary.warningCount - Warning count
 * @property {number} summary.infoCount - Info count
 * @property {string} summary.message - Overall diagnostic summary message
 */

/**
 * Status precedence values for deterministic resolution:
 * ERROR (5) > FAIL (4) > WARNING (3) > PASS (2) > SKIPPED (1)
 * @type {Record<ComparisonStatus, number>}
 */
const STATUS_PRECEDENCE = {
  ERROR: 5,
  FAIL: 4,
  WARNING: 3,
  PASS: 2,
  SKIPPED: 1,
};

/**
 * Resolves the overall document status from an array of method statuses using strict precedence:
 * ERROR > FAIL > WARNING > PASS > SKIPPED
 *
 * @param {ComparisonStatus[]} statuses
 * @returns {ComparisonStatus}
 */
function resolveOverallStatus(statuses) {
  if (!statuses || statuses.length === 0) return 'SKIPPED';

  let highestPriority = 0;
  /** @type {ComparisonStatus} */
  let resolvedStatus = 'SKIPPED';

  for (const status of statuses) {
    const priority = STATUS_PRECEDENCE[status] || 0;
    if (priority > highestPriority) {
      highestPriority = priority;
      resolvedStatus = status;
    }
  }

  return resolvedStatus;
}

/**
 * Helper to build an empty/initial MethodComparisonResult
 * @param {string} method
 * @returns {MethodComparisonResult}
 */
function createEmptyMethodResult(method) {
  return {
    method,
    status: 'PASS',
    executionTimeMs: 0,
    summary: `${method} comparison passed with zero discrepancies.`,
    metrics: {},
    differences: [],
  };
}

module.exports = {
  STATUS_PRECEDENCE,
  resolveOverallStatus,
  createEmptyMethodResult,
};
