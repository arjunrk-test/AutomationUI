// @ts-check
const { PDFDocument } = require('pdf-lib');

/**
 * Method 7: Audits and compares PDF Document Information dictionary.
 * Filters out dynamic timestamps (CreationDate, ModDate) by default.
 *
 * @param {Buffer} actualBuffer - Actual PDF raw bytes
 * @param {Buffer} templateBuffer - Template PDF raw bytes
 * @param {Object} [options={}] - Configuration options
 * @param {string[]} [options.ignoredFields=['CreationDate', 'ModDate']] - Metadata fields to ignore
 * @param {boolean} [options.failFast=false]
 * @returns {Promise<import('./types').MethodComparisonResult>}
 */
async function comparePdfMetadata(actualBuffer, templateBuffer, options = {}) {
  const startTime = Date.now();
  const {
    ignoredFields = ['CreationDate', 'ModDate'],
    failFast = false,
  } = options;

  /** @type {import('./types').ComparisonDifference[]} */
  const differences = [];

  const [actualPdf, templatePdf] = await Promise.all([
    PDFDocument.load(actualBuffer, { ignoreEncryption: true, updateMetadata: false }),
    PDFDocument.load(templateBuffer, { ignoreEncryption: true, updateMetadata: false }),
  ]);

  const fieldsToCheck = [
    { key: 'Title', get: (doc) => doc.getTitle() },
    { key: 'Author', get: (doc) => doc.getAuthor() },
    { key: 'Subject', get: (doc) => doc.getSubject() },
    { key: 'Keywords', get: (doc) => doc.getKeywords() },
    { key: 'Creator', get: (doc) => doc.getCreator() },
    { key: 'Producer', get: (doc) => doc.getProducer() },
    { key: 'CreationDate', get: (doc) => (doc.getCreationDate() ? doc.getCreationDate().toISOString() : undefined) },
    { key: 'ModDate', get: (doc) => (doc.getModificationDate() ? doc.getModificationDate().toISOString() : undefined) },
  ];

  /** @type {Record<string, any>} */
  const actualMetadata = {};
  /** @type {Record<string, any>} */
  const templateMetadata = {};

  for (const field of fieldsToCheck) {
    const actVal = field.get(actualPdf) || undefined;
    const tplVal = field.get(templatePdf) || undefined;

    actualMetadata[field.key] = actVal;
    templateMetadata[field.key] = tplVal;

    if (ignoredFields.includes(field.key)) {
      continue;
    }

    if (actVal !== tplVal) {
      const isCritical = ['Title', 'Author', 'Subject'].includes(field.key);
      /** @type {import('./types').DifferenceSeverity} */
      const severity = isCritical ? 'CRITICAL' : 'WARNING';

      differences.push({
        id: `DIFF_META_${field.key.toUpperCase()}`,
        method: 'metadata',
        severity,
        category: 'Metadata Property Mismatch',
        description: `Metadata property "${field.key}" differs: expected "${tplVal ?? '<empty>'}", got "${actVal ?? '<empty>'}".`,
        expected: tplVal,
        actual: actVal,
      });

      if (failFast && isCritical) break;
    }
  }

  const executionTimeMs = Date.now() - startTime;
  /** @type {import('./types').ComparisonStatus} */
  let status = 'PASS';
  if (differences.some((d) => d.severity === 'CRITICAL')) {
    status = 'FAIL';
  } else if (differences.some((d) => d.severity === 'WARNING')) {
    status = 'WARNING';
  }

  const summary = status === 'PASS'
    ? `Metadata comparison PASSED: Audited document properties match template baseline.`
    : `Metadata comparison ${status}: Detected ${differences.length} metadata discrepancy(ies).`;

  return {
    method: 'metadata',
    status,
    executionTimeMs,
    summary,
    metrics: {
      auditedFields: fieldsToCheck.length - ignoredFields.length,
      discrepancyCount: differences.length,
      ignoredFields,
    },
    differences,
    details: {
      actualMetadata,
      templateMetadata,
      ignoredFields,
    },
  };
}

module.exports = {
  comparePdfMetadata,
};
