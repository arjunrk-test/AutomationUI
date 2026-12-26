// @ts-check
const fs = require('fs');
const path = require('path');
const mammoth = require('mammoth');
const JSZip = require('jszip');
const diff = require('diff');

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

const SUPPORTED_WORD_EXTS = ['.docx', '.doc', '.dotx', '.docm'];

/**
 * Resolves a Word document input (buffer, file path, download object) into a Buffer and metadata.
 *
 * @param {string | Buffer | any} input
 * @param {string} [identifier='wordDocument']
 * @returns {Promise<{ buffer: Buffer, fileName: string, fileSizeBytes: number, fullPath?: string, format: string }>}
 */
async function resolveWordBuffer(input, identifier = 'wordDocument') {
  if (!input) {
    throw new Error(`[Word Loader] Target ${identifier} input is null or undefined`);
  }

  // 1. Direct Buffer
  if (Buffer.isBuffer(input)) {
    return {
      buffer: input,
      fileName: `${identifier}.docx`,
      fileSizeBytes: input.length,
      format: 'docx',
    };
  }

  // 2. Playwright Download object
  if (typeof input === 'object' && typeof input.path === 'function') {
    try {
      const downloadPath = await input.path();
      if (!downloadPath || !fs.existsSync(downloadPath)) {
        throw new Error(`Downloaded Word document does not exist: "${downloadPath}"`);
      }
      const buffer = fs.readFileSync(downloadPath);
      const fileName = typeof input.suggestedFilename === 'function'
        ? input.suggestedFilename()
        : path.basename(downloadPath);
      const ext = path.extname(fileName).toLowerCase().replace('.', '') || 'docx';
      return {
        buffer,
        fileName,
        fileSizeBytes: buffer.length,
        fullPath: downloadPath,
        format: ext,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`[Word Loader] Failed to resolve Playwright Download object: ${msg}`);
    }
  }

  // 3. File Path or Filename in "File Uploads"
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) {
      throw new Error(`[Word Loader] Target ${identifier} path is empty`);
    }

    // A. Check in "File Uploads/"
    const sanitizedName = path.basename(trimmed);
    const inUploads = path.resolve(FILE_UPLOADS_DIR, sanitizedName);
    if (fs.existsSync(inUploads) && fs.statSync(inUploads).isFile()) {
      const buffer = fs.readFileSync(inUploads);
      const ext = path.extname(sanitizedName).toLowerCase().replace('.', '') || 'docx';
      return {
        buffer,
        fileName: sanitizedName,
        fileSizeBytes: buffer.length,
        fullPath: inUploads,
        format: ext,
      };
    }

    // B. Check as absolute or relative path
    const resolvedPath = path.isAbsolute(trimmed)
      ? path.normalize(trimmed)
      : path.resolve(ROOT_DIR, trimmed);

    if (fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile()) {
      const buffer = fs.readFileSync(resolvedPath);
      const baseName = path.basename(resolvedPath);
      const ext = path.extname(baseName).toLowerCase().replace('.', '') || 'docx';
      return {
        buffer,
        fileName: baseName,
        fileSizeBytes: buffer.length,
        fullPath: resolvedPath,
        format: ext,
      };
    }

    throw new Error(
      `[Word Loader] Word document not found: "${trimmed}". Searched in "${FILE_UPLOADS_DIR}" and "${ROOT_DIR}".`
    );
  }

  throw new Error(`[Word Loader] Unsupported input type for ${identifier}: ${typeof input}`);
}

/**
 * Extracts structured document content (paragraphs, tables, metadata) from a DOCX buffer.
 *
 * @param {Buffer} buffer
 * @returns {Promise<{
 *   rawText: string,
 *   html: string,
 *   paragraphs: string[],
 *   tables: string[][][],
 *   metadata: Record<string, string>,
 *   mediaCount: number
 * }>}
 */
async function extractDocxData(buffer) {
  // 1. Text & HTML extraction via mammoth
  const rawTextResult = await mammoth.extractRawText({ buffer });
  const htmlResult = await mammoth.convertToHtml({ buffer });

  const rawText = rawTextResult.value || '';
  const html = htmlResult.value || '';

  // Extract paragraphs from HTML (<p>...</p>)
  const pMatches = html.match(/<p[^>]*>(.*?)<\/p>/gis) || [];
  const paragraphs = pMatches
    .map((p) => p.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim())
    .filter((p) => p.length > 0);

  // Extract tables from HTML (<table>...</table>)
  const tables = [];
  const tableMatches = html.match(/<table[^>]*>(.*?)<\/table>/gis) || [];

  for (const tblHtml of tableMatches) {
    const rows = [];
    const trMatches = tblHtml.match(/<tr[^>]*>(.*?)<\/tr>/gis) || [];

    for (const trHtml of trMatches) {
      const cells = [];
      const tdMatches = trHtml.match(/<(td|th)[^>]*>(.*?)<\/(td|th)>/gis) || [];

      for (const tdHtml of tdMatches) {
        const text = tdHtml.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
        cells.push(text);
      }
      if (cells.length > 0) {
        rows.push(cells);
      }
    }
    if (rows.length > 0) {
      tables.push(rows);
    }
  }

  // 2. Metadata extraction from docProps/core.xml via JSZip
  const metadata = {};
  let mediaCount = 0;

  try {
    const zip = await JSZip.loadAsync(buffer);

    // Count media files in word/media/
    for (const fileName of Object.keys(zip.files)) {
      if (fileName.startsWith('word/media/')) {
        mediaCount++;
      }
    }

    const coreXml = await zip.file('docProps/core.xml')?.async('string');
    if (coreXml) {
      const titleMatch = coreXml.match(/<dc:title[^>]*>(.*?)<\/dc:title>/is);
      const creatorMatch = coreXml.match(/<dc:creator[^>]*>(.*?)<\/dc:creator>/is);
      const revisionMatch = coreXml.match(/<cp:revision[^>]*>(.*?)<\/cp:revision>/is);
      const lastModMatch = coreXml.match(/<cp:lastModifiedBy[^>]*>(.*?)<\/cp:lastModifiedBy>/is);
      const categoryMatch = coreXml.match(/<cp:category[^>]*>(.*?)<\/cp:category>/is);
      const descriptionMatch = coreXml.match(/<dc:description[^>]*>(.*?)<\/dc:description>/is);

      if (titleMatch) metadata.title = titleMatch[1].trim();
      if (creatorMatch) metadata.creator = creatorMatch[1].trim();
      if (revisionMatch) metadata.revision = revisionMatch[1].trim();
      if (lastModMatch) metadata.lastModifiedBy = lastModMatch[1].trim();
      if (categoryMatch) metadata.category = categoryMatch[1].trim();
      if (descriptionMatch) metadata.description = descriptionMatch[1].trim();
    }
  } catch {
    // Non-fatal if metadata archive is absent
  }

  return {
    rawText,
    html,
    paragraphs,
    tables,
    metadata,
    mediaCount,
  };
}

/**
 * Normalizes text content with whitespace collapsing and regex token masking.
 *
 * @param {string} text
 * @param {Object} options
 * @returns {string}
 */
function normalizeText(text, options = {}) {
  let result = text || '';

  // Mask ignored regex patterns
  if (options.ignoredPatterns && Array.isArray(options.ignoredPatterns)) {
    for (let i = 0; i < options.ignoredPatterns.length; i++) {
      const patternStr = options.ignoredPatterns[i];
      if (!patternStr) continue;
      try {
        const regex = new RegExp(patternStr, 'g');
        result = result.replace(regex, `[MASKED_PATTERN_${i + 1}]`);
      } catch {
        // Ignore invalid regexes
      }
    }
  }

  if (options.normalizeWhitespace) {
    result = result.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n\n').trim();
  }

  if (options.ignoreCase) {
    result = result.toLowerCase();
  }

  return result;
}

/**
 * Compares two Word documents (.docx, .doc) using multi-method comparison.
 *
 * @param {string | Buffer | any} actualInput
 * @param {string | Buffer | any} templateInput
 * @param {Object} [options={}]
 * @param {string[]} [options.methods=['text', 'structure', 'tables', 'metadata']]
 * @param {boolean} [options.failFast=false]
 * @param {Object} [options.textOptions]
 * @param {boolean} [options.textOptions.normalizeWhitespace=true]
 * @param {boolean} [options.textOptions.ignoreCase=false]
 * @param {string[]} [options.textOptions.ignoredPatterns=[]]
 * @param {Object} [options.structureOptions]
 * @param {number} [options.structureOptions.maxParagraphCountTolerance=0]
 * @param {Object} [options.tableOptions]
 * @param {boolean} [options.tableOptions.trimWhitespace=true]
 * @param {number} [options.tableOptions.numberTolerance=0]
 * @param {boolean} [options.tableOptions.ignoreCase=false]
 * @param {Object} [options.metadataOptions]
 * @param {string[]} [options.metadataOptions.ignoredFields=['created', 'modified']]
 * @returns {Promise<any>}
 */
async function compareWord(actualInput, templateInput, options = {}) {
  const startTime = Date.now();

  const {
    methods = ['text', 'structure', 'tables', 'metadata'],
    failFast = false,
    textOptions = {},
    structureOptions = {},
    tableOptions = {},
    metadataOptions = {},
  } = options;

  // 1. Resolve inputs
  const actualMeta = await resolveWordBuffer(actualInput, 'actual');
  const templateMeta = await resolveWordBuffer(templateInput, 'template');

  // 2. Extract structured content
  const actualData = await extractDocxData(actualMeta.buffer);
  const templateData = await extractDocxData(templateMeta.buffer);

  const differences = [];
  let criticalCount = 0;
  let warningCount = 0;

  const pushDiff = (diffItem) => {
    differences.push(diffItem);
    if (diffItem.severity === 'CRITICAL') {
      criticalCount++;
    } else {
      warningCount++;
    }
  };

  const methodResults = {
    text: { active: methods.includes('text'), status: 'PASS', diffCount: 0 },
    structure: { active: methods.includes('structure'), status: 'PASS', diffCount: 0 },
    tables: { active: methods.includes('tables'), status: 'PASS', diffCount: 0 },
    metadata: { active: methods.includes('metadata'), status: 'PASS', diffCount: 0 },
  };

  // ==========================================
  // Method 1: Text & Content Comparison
  // ==========================================
  let textDiffBlocks = [];
  if (methods.includes('text')) {
    const normActual = normalizeText(actualData.rawText, {
      normalizeWhitespace: textOptions.normalizeWhitespace !== false,
      ignoreCase: !!textOptions.ignoreCase,
      ignoredPatterns: textOptions.ignoredPatterns || [],
    });

    const normTemplate = normalizeText(templateData.rawText, {
      normalizeWhitespace: textOptions.normalizeWhitespace !== false,
      ignoreCase: !!textOptions.ignoreCase,
      ignoredPatterns: textOptions.ignoredPatterns || [],
    });

    const textDiffs = diff.diffLines(normTemplate, normActual);
    textDiffBlocks = textDiffs.map((part) => ({
      value: part.value,
      added: !!part.added,
      removed: !!part.removed,
      count: part.count || 0,
    }));

    const hasTextDifferences = textDiffs.some((p) => p.added || p.removed);

    if (hasTextDifferences) {
      methodResults.text.status = 'FAIL';
      const addedCount = textDiffs.filter((p) => p.added).reduce((sum, p) => sum + (p.count || 0), 0);
      const removedCount = textDiffs.filter((p) => p.removed).reduce((sum, p) => sum + (p.count || 0), 0);

      pushDiff({
        method: 'text',
        category: 'TEXT_CONTENT_MISMATCH',
        severity: 'CRITICAL',
        location: 'Document Body Text',
        description: `Text content differs: ${addedCount} line(s) added, ${removedCount} line(s) removed/modified compared to baseline.`,
      });
      methodResults.text.diffCount = addedCount + removedCount;
    }
  }

  // ==========================================
  // Method 2: Structural & Layout Comparison
  // ==========================================
  if (methods.includes('structure')) {
    const pTol = structureOptions.maxParagraphCountTolerance || 0;
    const pDiff = Math.abs(actualData.paragraphs.length - templateData.paragraphs.length);

    if (pDiff > pTol) {
      methodResults.structure.status = 'FAIL';
      pushDiff({
        method: 'structure',
        category: 'PARAGRAPH_COUNT_MISMATCH',
        severity: 'CRITICAL',
        location: 'Document Architecture',
        expected: templateData.paragraphs.length,
        actual: actualData.paragraphs.length,
        description: `Paragraph count mismatch: baseline has ${templateData.paragraphs.length} paragraph(s), actual has ${actualData.paragraphs.length}.`,
      });
      methodResults.structure.diffCount++;
    }

    if (actualData.tables.length !== templateData.tables.length) {
      methodResults.structure.status = 'FAIL';
      pushDiff({
        method: 'structure',
        category: 'TABLE_COUNT_MISMATCH',
        severity: 'CRITICAL',
        location: 'Document Tables',
        expected: templateData.tables.length,
        actual: actualData.tables.length,
        description: `Table count mismatch: baseline contains ${templateData.tables.length} table(s), actual contains ${actualData.tables.length}.`,
      });
      methodResults.structure.diffCount++;
    }

    if (actualData.mediaCount !== templateData.mediaCount) {
      pushDiff({
        method: 'structure',
        category: 'MEDIA_COUNT_VARIANCE',
        severity: 'WARNING',
        location: 'Embedded Media',
        expected: templateData.mediaCount,
        actual: actualData.mediaCount,
        description: `Embedded media count differs: baseline has ${templateData.mediaCount} asset(s), actual has ${actualData.mediaCount}.`,
      });
      methodResults.structure.diffCount++;
    }
  }

  // ==========================================
  // Method 3: Table-by-Table Data Comparison
  // ==========================================
  if (methods.includes('tables')) {
    const commonTableCount = Math.min(actualData.tables.length, templateData.tables.length);

    for (let tIdx = 0; tIdx < commonTableCount; tIdx++) {
      const aTbl = actualData.tables[tIdx];
      const tTbl = templateData.tables[tIdx];

      if (aTbl.length !== tTbl.length) {
        methodResults.tables.status = 'FAIL';
        pushDiff({
          method: 'tables',
          category: 'TABLE_ROW_COUNT_MISMATCH',
          severity: 'CRITICAL',
          location: `Table #${tIdx + 1}`,
          expected: tTbl.length,
          actual: aTbl.length,
          description: `Table #${tIdx + 1} row count differs: expected ${tTbl.length} rows, got ${aTbl.length}.`,
        });
        methodResults.tables.diffCount++;
      }

      const rowCount = Math.min(aTbl.length, tTbl.length);

      for (let r = 0; r < rowCount; r++) {
        const aRow = aTbl[r];
        const tRow = tTbl[r];

        const colCount = Math.min(aRow.length, tRow.length);

        for (let c = 0; c < colCount; c++) {
          let aCell = aRow[c] || '';
          let tCell = tRow[c] || '';

          if (tableOptions.trimWhitespace !== false) {
            aCell = aCell.trim();
            tCell = tCell.trim();
          }

          if (tableOptions.ignoreCase) {
            aCell = aCell.toLowerCase();
            tCell = tCell.toLowerCase();
          }

          if (aCell !== tCell) {
            // Check numeric tolerance
            const numA = Number(aCell.replace(/[^0-9.-]/g, ''));
            const numT = Number(tCell.replace(/[^0-9.-]/g, ''));
            const tol = tableOptions.numberTolerance || 0;

            if (!isNaN(numA) && !isNaN(numT) && tol > 0 && Math.abs(numA - numT) <= tol) {
              pushDiff({
                method: 'tables',
                category: 'NUMERIC_TOLERANCE',
                severity: 'WARNING',
                location: `Table #${tIdx + 1}, Row ${r + 1}, Col ${c + 1}`,
                expected: tRow[c],
                actual: aRow[c],
                description: `Table #${tIdx + 1} cell (${r + 1}, ${c + 1}) numeric variance within tolerance: delta ${Math.abs(numA - numT)} <= ${tol}.`,
              });
              methodResults.tables.diffCount++;
            } else {
              methodResults.tables.status = 'FAIL';
              pushDiff({
                method: 'tables',
                category: 'TABLE_CELL_MISMATCH',
                severity: 'CRITICAL',
                location: `Table #${tIdx + 1}, Row ${r + 1}, Col ${c + 1}`,
                expected: tRow[c],
                actual: aRow[c],
                description: `Table #${tIdx + 1} cell (${r + 1}, ${c + 1}) mismatch: expected "${tRow[c]}", got "${aRow[c]}".`,
              });
              methodResults.tables.diffCount++;
            }
          }
        }
      }
    }
  }

  // ==========================================
  // Method 4: Metadata & Core Properties
  // ==========================================
  if (methods.includes('metadata')) {
    const ignoredFields = (metadataOptions.ignoredFields || ['created', 'modified']).map((f) => f.toLowerCase());

    const keysToCheck = ['title', 'creator', 'revision', 'lastModifiedBy', 'category', 'description'];

    for (const key of keysToCheck) {
      if (ignoredFields.includes(key.toLowerCase())) continue;

      const expVal = templateData.metadata[key];
      const actVal = actualData.metadata[key];

      if (expVal && actVal && expVal !== actVal) {
        methodResults.metadata.status = 'FAIL';
        pushDiff({
          method: 'metadata',
          category: 'METADATA_MISMATCH',
          severity: 'CRITICAL',
          location: `Core Properties: ${key}`,
          expected: expVal,
          actual: actVal,
          description: `Document metadata "${key}" differs: expected "${expVal}", got "${actVal}".`,
        });
        methodResults.metadata.diffCount++;
      }
    }
  }

  // Precedence Rollup: ERROR > FAIL > WARNING > PASS > SKIPPED
  let overallStatus = 'PASS';
  if (criticalCount > 0) {
    overallStatus = 'FAIL';
  } else if (warningCount > 0) {
    overallStatus = 'WARNING';
  }

  const durationMs = Date.now() - startTime;
  const matched = overallStatus === 'PASS' || (overallStatus === 'WARNING' && criticalCount === 0);

  let summaryMessage = '';
  if (overallStatus === 'PASS') {
    summaryMessage = `Word document comparison PASSED: Text content, ${actualData.paragraphs.length} paragraphs, ${actualData.tables.length} tables, and core properties match baseline.`;
  } else if (overallStatus === 'WARNING') {
    summaryMessage = `Word document comparison completed with ${warningCount} non-critical warning(s). All core text and data match.`;
  } else {
    summaryMessage = `Word document comparison FAILED: Found ${criticalCount} critical discrepancy(ies) across active methods.`;
  }

  return {
    overallStatus,
    matched,
    actualDocument: {
      fileName: actualMeta.fileName,
      fileSizeBytes: actualMeta.fileSizeBytes,
      format: actualMeta.format,
      paragraphCount: actualData.paragraphs.length,
      tableCount: actualData.tables.length,
      mediaCount: actualData.mediaCount,
      metadata: actualData.metadata,
    },
    templateDocument: {
      fileName: templateMeta.fileName,
      fileSizeBytes: templateMeta.fileSizeBytes,
      format: templateMeta.format,
      paragraphCount: templateData.paragraphs.length,
      tableCount: templateData.tables.length,
      mediaCount: templateData.mediaCount,
      metadata: templateData.metadata,
    },
    metrics: {
      paragraphCountActual: actualData.paragraphs.length,
      paragraphCountTemplate: templateData.paragraphs.length,
      tableCountActual: actualData.tables.length,
      tableCountTemplate: templateData.tables.length,
      criticalCount,
      warningCount,
      durationMs,
    },
    methods: methodResults,
    differences,
    textDiffBlocks,
    tables: {
      actual: actualData.tables,
      template: templateData.tables,
    },
    summary: {
      totalDifferences: differences.length,
      criticalCount,
      warningCount,
      message: summaryMessage,
    },
  };
}

/**
 * Asserts that an actual Word document matches a baseline template document.
 * Throws a descriptive test assertion failure if the status is not 'PASS'.
 *
 * @param {string | Buffer | any} actualInput
 * @param {string | Buffer | any} templateInput
 * @param {Object} [options={}]
 * @returns {Promise<any>}
 */
async function assertWordMatch(actualInput, templateInput, options = {}) {
  const result = await compareWord(actualInput, templateInput, options);

  if (!result.matched) {
    const diffList = result.differences
      .slice(0, 15)
      .map(
        (d) =>
          `  • [${d.method.toUpperCase()} | ${d.category} | ${d.severity}] ${d.description}${
            d.expected !== undefined ? ` | Expected: ${JSON.stringify(d.expected)}` : ''
          }${d.actual !== undefined ? ` | Actual: ${JSON.stringify(d.actual)}` : ''}`
      )
      .join('\n');

    const extra = result.differences.length > 15
      ? `\n  ... and ${result.differences.length - 15} more discrepancy(ies).`
      : '';

    throw new Error(
      `[WordCompare Assertion Failed] Overall Status: ${result.overallStatus}\n${result.summary.message}\nDiscrepancies:\n${diffList}${extra}`
    );
  }

  return result;
}

/**
 * Convenience helper to compare a Word document downloaded during a Playwright test.
 *
 * @param {any} download - Playwright Download event object
 * @param {string} templateName - Baseline template in "File Uploads"
 * @param {Object} [options={}]
 * @returns {Promise<any>}
 */
async function compareDownloadedWord(download, templateName, options = {}) {
  return compareWord(download, templateName, options);
}

module.exports = {
  compareWord,
  compareDocx: compareWord, // Alias
  assertWordMatch,
  assertDocxMatch: assertWordMatch, // Alias
  compareDownloadedWord,
  compareDownloadedDocx: compareDownloadedWord, // Alias
  extractDocxData,
  resolveWordBuffer,
  FILE_UPLOADS_DIR,
  SUPPORTED_WORD_EXTS,
};

