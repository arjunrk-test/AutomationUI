// @ts-check
const fs = require('fs');
const path = require('path');
const xlsx = require('xlsx');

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
 * Converts a 0-based column index to an Excel column letter (0 -> A, 1 -> B, 26 -> AA).
 * @param {number} colIndex
 * @returns {string}
 */
function getColumnLetter(colIndex) {
  let letter = '';
  let temp = colIndex;
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

/**
 * Supported spreadsheet file extensions.
 */
const SUPPORTED_SPREADSHEET_EXTS = ['.xlsx', '.xls', '.csv', '.tsv', '.ods'];

/**
 * Resolves a spreadsheet input (buffer, file path, download object) into a Buffer and metadata.
 *
 * @param {string | Buffer | any} input
 * @param {string} [identifier='spreadsheet']
 * @returns {Promise<{ buffer: Buffer, fileName: string, fileSizeBytes: number, fullPath?: string, format: string }>}
 */
async function resolveSpreadsheetBuffer(input, identifier = 'spreadsheet') {
  if (!input) {
    throw new Error(`[Spreadsheet Loader] Target ${identifier} input is null or undefined`);
  }

  // 1. Direct Buffer
  if (Buffer.isBuffer(input)) {
    return {
      buffer: input,
      fileName: `${identifier}.xlsx`,
      fileSizeBytes: input.length,
      format: 'xlsx',
    };
  }

  // 2. Playwright Download object
  if (typeof input === 'object' && typeof input.path === 'function') {
    try {
      const downloadPath = await input.path();
      if (!downloadPath || !fs.existsSync(downloadPath)) {
        throw new Error(`Downloaded spreadsheet does not exist: "${downloadPath}"`);
      }
      const buffer = fs.readFileSync(downloadPath);
      const fileName = typeof input.suggestedFilename === 'function'
        ? input.suggestedFilename()
        : path.basename(downloadPath);
      const ext = path.extname(fileName).toLowerCase().replace('.', '') || 'xlsx';
      return {
        buffer,
        fileName,
        fileSizeBytes: buffer.length,
        fullPath: downloadPath,
        format: ext,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`[Spreadsheet Loader] Failed to resolve Playwright Download object: ${msg}`);
    }
  }

  // 3. File Path or Filename in "File Uploads"
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) {
      throw new Error(`[Spreadsheet Loader] Target ${identifier} path is empty`);
    }

    // A. Check in "File Uploads/"
    const sanitizedName = path.basename(trimmed);
    const inUploads = path.resolve(FILE_UPLOADS_DIR, sanitizedName);
    if (fs.existsSync(inUploads) && fs.statSync(inUploads).isFile()) {
      const buffer = fs.readFileSync(inUploads);
      const ext = path.extname(sanitizedName).toLowerCase().replace('.', '') || 'xlsx';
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
      const ext = path.extname(baseName).toLowerCase().replace('.', '') || 'xlsx';
      return {
        buffer,
        fileName: baseName,
        fileSizeBytes: buffer.length,
        fullPath: resolvedPath,
        format: ext,
      };
    }

    throw new Error(
      `[Spreadsheet Loader] Spreadsheet file not found: "${trimmed}". Searched in "${FILE_UPLOADS_DIR}" and "${ROOT_DIR}".`
    );
  }

  throw new Error(
    `[Spreadsheet Loader] Unsupported input type for ${identifier}: ${typeof input}`
  );
}

/**
 * Parses a spreadsheet buffer into a SheetJS workbook with normalized sheets.
 *
 * @param {Buffer} buffer
 * @returns {import('xlsx').WorkBook}
 */
function parseWorkbook(buffer) {
  try {
    return xlsx.read(buffer, {
      type: 'buffer',
      cellDates: true,
      raw: true,
      dense: false,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`[Spreadsheet Parser] Failed to parse workbook: ${msg}`);
  }
}

/**
 * Extracts raw 2D row array for a worksheet.
 * @param {import('xlsx').WorkSheet} sheet
 * @returns {any[][]}
 */
function extractSheet2DArray(sheet) {
  if (!sheet) return [];
  return xlsx.utils.sheet_to_json(sheet, {
    header: 1,
    defval: null,
    blankrows: false,
  });
}

/**
 * Compares two cell values based on user configuration options.
 *
 * @param {any} actualVal
 * @param {any} expectedVal
 * @param {Object} options
 * @returns {{ matched: boolean, isWarning?: boolean, reason?: string }}
 */
function compareCellValues(actualVal, expectedVal, options = {}) {
  const {
    checkTypes = false,
    numberTolerance = 0,
    ignoreCase = false,
    trimWhitespace = true,
    treatEmptyAsNull = true,
  } = options;

  let a = actualVal;
  let e = expectedVal;

  // Normalize empty/null/undefined
  if (treatEmptyAsNull) {
    if (a === '' || a === undefined) a = null;
    if (e === '' || e === undefined) e = null;
  }

  // Exact reference equality
  if (a === e) {
    return { matched: true };
  }

  // If one is null and other is not
  if (a === null || e === null) {
    return {
      matched: false,
      reason: `Expected ${e === null ? '<null/empty>' : JSON.stringify(e)}, got ${a === null ? '<null/empty>' : JSON.stringify(a)}`,
    };
  }

  // Date comparison
  if (a instanceof Date || e instanceof Date) {
    const timeA = a instanceof Date ? a.getTime() : new Date(a).getTime();
    const timeE = e instanceof Date ? e.getTime() : new Date(e).getTime();
    if (!isNaN(timeA) && !isNaN(timeE)) {
      if (timeA === timeE) return { matched: true };
      return {
        matched: false,
        reason: `Date mismatch: expected "${new Date(timeE).toISOString()}", got "${new Date(timeA).toISOString()}"`,
      };
    }
  }

  // Numeric comparison
  const isANum = typeof a === 'number' || (typeof a === 'string' && a.trim() !== '' && !isNaN(Number(a)));
  const isENum = typeof e === 'number' || (typeof e === 'string' && e.trim() !== '' && !isNaN(Number(e)));

  if (isANum && isENum) {
    const numA = Number(a);
    const numE = Number(e);

    // If checkTypes is true, enforce same primitive type
    if (checkTypes && typeof a !== typeof e) {
      return {
        matched: false,
        reason: `Type mismatch for numeric value: expected ${typeof e} (${e}), got ${typeof a} (${a})`,
      };
    }

    const delta = Math.abs(numA - numE);
    if (delta === 0) {
      return { matched: true };
    }

    if (numberTolerance > 0 && delta <= numberTolerance) {
      return {
        matched: true,
        isWarning: true,
        reason: `Value variance within tolerance (delta ${delta} <= ${numberTolerance})`,
      };
    }

    return {
      matched: false,
      reason: `Numeric mismatch: expected ${numE}, got ${numA} (difference: ${delta})`,
    };
  }

  // Type check if not both numeric
  if (checkTypes && typeof a !== typeof e) {
    return {
      matched: false,
      reason: `Type mismatch: expected ${typeof e} (${JSON.stringify(e)}), got ${typeof a} (${JSON.stringify(a)})`,
    };
  }

  // String comparison
  let strA = String(a);
  let strE = String(e);

  if (trimWhitespace) {
    strA = strA.trim();
    strE = strE.trim();
  }

  if (ignoreCase) {
    strA = strA.toLowerCase();
    strE = strE.toLowerCase();
  }

  if (strA === strE) {
    return { matched: true };
  }

  return {
    matched: false,
    reason: `Value mismatch: expected "${strE}", got "${strA}"`,
  };
}

/**
 * Performs a comprehensive comparison between two Excel/CSV spreadsheets.
 *
 * @param {string | Buffer | any} actualInput
 * @param {string | Buffer | any} templateInput
 * @param {Object} [options={}]
 * @param {string} [options.mode='data'] - 'data' (full content) or 'headers-only' (column schema)
 * @param {string[]} [options.sheets=null] - Specific sheet names to compare (defaults to all)
 * @param {boolean} [options.allowExtraSheets=false] - Allow actual to have additional sheets
 * @param {boolean} [options.allowExtraColumns=false] - Allow actual to have additional columns
 * @param {boolean} [options.allowExtraRows=false] - Allow actual to have additional rows
 * @param {string[]} [options.keyColumns=null] - Primary key column(s) for row matching
 * @param {boolean} [options.ignoreRowOrder=false] - Compare rows regardless of position
 * @param {boolean} [options.checkTypes=false] - Enforce exact data types
 * @param {number} [options.numberTolerance=0] - Acceptable numeric difference
 * @param {boolean} [options.ignoreCase=false] - Ignore casing on text comparison
 * @param {boolean} [options.trimWhitespace=true] - Trim whitespace on text values
 * @param {boolean} [options.treatEmptyAsNull=true] - Treat empty string, null, and undefined as equivalent
 * @param {string[]} [options.ignoredColumns=[]] - Column names to exclude from comparison
 * @param {number} [options.maxDifferences=500] - Cap on recorded differences
 * @returns {Promise<any>}
 */
async function compareExcel(actualInput, templateInput, options = {}) {
  const startTime = Date.now();

  const {
    mode = 'data',
    sheets: targetSheets = null,
    allowExtraSheets = false,
    allowExtraColumns = false,
    allowExtraRows = false,
    keyColumns = null,
    ignoreRowOrder = false,
    checkTypes = false,
    numberTolerance = 0,
    ignoreCase = false,
    trimWhitespace = true,
    treatEmptyAsNull = true,
    ignoredColumns = [],
    maxDifferences = 500,
  } = options;

  // 1. Resolve inputs
  const actualMeta = await resolveSpreadsheetBuffer(actualInput, 'actual');
  const templateMeta = await resolveSpreadsheetBuffer(templateInput, 'template');

  // 2. Parse workbooks
  const actualWb = parseWorkbook(actualMeta.buffer);
  const templateWb = parseWorkbook(templateMeta.buffer);

  const actualSheetNames = actualWb.SheetNames || [];
  const templateSheetNames = templateWb.SheetNames || [];

  /** @type {Array<any>} */
  const differences = [];
  let criticalCount = 0;
  let warningCount = 0;

  const pushDiff = (diff) => {
    if (differences.length < maxDifferences) {
      differences.push(diff);
    }
    if (diff.severity === 'CRITICAL') {
      criticalCount++;
    } else {
      warningCount++;
    }
  };

  // 3. Sheet Architecture Comparison
  const missingSheets = templateSheetNames.filter((s) => !actualSheetNames.includes(s));
  const extraSheets = actualSheetNames.filter((s) => !templateSheetNames.includes(s));

  for (const s of missingSheets) {
    pushDiff({
      category: 'MISSING_SHEET',
      severity: 'CRITICAL',
      sheet: s,
      description: `Baseline sheet "${s}" is missing from actual workbook`,
    });
  }

  for (const s of extraSheets) {
    pushDiff({
      category: 'EXTRA_SHEET',
      severity: allowExtraSheets ? 'WARNING' : 'CRITICAL',
      sheet: s,
      description: `Actual workbook contains extra sheet "${s}" not declared in baseline`,
    });
  }

  // Determine sheets to compare
  let sheetsToCompare = templateSheetNames.filter((s) => actualSheetNames.includes(s));

  // If one is CSV (only 1 sheet) and the other is Excel with 1 sheet, allow cross-format comparison
  if (sheetsToCompare.length === 0 && actualSheetNames.length === 1 && templateSheetNames.length === 1) {
    sheetsToCompare = [templateSheetNames[0]];
  }

  if (targetSheets && Array.isArray(targetSheets) && targetSheets.length > 0) {
    sheetsToCompare = sheetsToCompare.filter((s) => targetSheets.includes(s));
  }

  const sheetReports = [];
  let totalCellsChecked = 0;
  let mismatchedCellsCount = 0;
  let totalRowsActual = 0;
  let totalRowsTemplate = 0;

  // 4. Compare Each Common Sheet
  for (const sheetName of sheetsToCompare) {
    const actualSheet = actualWb.Sheets[actualSheetNames.includes(sheetName) ? sheetName : actualSheetNames[0]];
    const templateSheet = templateWb.Sheets[templateSheetNames.includes(sheetName) ? sheetName : templateSheetNames[0]];

    const actualRows = extractSheet2DArray(actualSheet);
    const templateRows = extractSheet2DArray(templateSheet);

    totalRowsActual += Math.max(0, actualRows.length - 1);
    totalRowsTemplate += Math.max(0, templateRows.length - 1);

    const actualHeadersRaw = actualRows.length > 0 ? actualRows[0].map((h) => String(h || '').trim()) : [];
    const templateHeadersRaw = templateRows.length > 0 ? templateRows[0].map((h) => String(h || '').trim()) : [];

    const normIgnoredCols = (ignoredColumns || []).map((c) => String(c).trim().toLowerCase());

    const actualHeaders = actualHeadersRaw.filter((h) => !normIgnoredCols.includes(h.toLowerCase()));
    const templateHeaders = templateHeadersRaw.filter((h) => !normIgnoredCols.includes(h.toLowerCase()));

    // Header Column Checks
    const missingColumns = templateHeaders.filter((c) => !actualHeaders.includes(c));
    const extraColumns = actualHeaders.filter((c) => !templateHeaders.includes(c));

    for (const col of missingColumns) {
      pushDiff({
        category: 'MISSING_COLUMN',
        severity: 'CRITICAL',
        sheet: sheetName,
        column: col,
        description: `Column "${col}" is missing from actual sheet "${sheetName}"`,
      });
    }

    for (const col of extraColumns) {
      pushDiff({
        category: 'EXTRA_COLUMN',
        severity: allowExtraColumns ? 'WARNING' : 'CRITICAL',
        sheet: sheetName,
        column: col,
        description: `Actual sheet "${sheetName}" contains unexpected column "${col}"`,
      });
    }

    const commonColumns = templateHeaders.filter((c) => actualHeaders.includes(c));
    let sheetMismatches = 0;
    let sheetCellsChecked = 0;

    // If headers-only mode, skip row data comparison
    if (mode === 'headers-only') {
      sheetReports.push({
        sheetName,
        status: missingColumns.length > 0 || (!allowExtraColumns && extraColumns.length > 0) ? 'FAIL' : 'PASS',
        headersActual: actualHeaders,
        headersTemplate: templateHeaders,
        missingColumns,
        extraColumns,
        commonColumns,
        actualRowCount: actualRows.length > 0 ? actualRows.length - 1 : 0,
        templateRowCount: templateRows.length > 0 ? templateRows.length - 1 : 0,
        dataDifferencesCount: 0,
      });
      continue;
    }

    // 5. Data Comparison (Row-by-Row or Key-Based)
    const actualDataRows = actualRows.slice(1);
    const templateDataRows = templateRows.slice(1);

    // Map column names to indices
    const actualColIndexMap = new Map();
    actualHeadersRaw.forEach((h, idx) => actualColIndexMap.set(h, idx));

    const templateColIndexMap = new Map();
    templateHeadersRaw.forEach((h, idx) => templateColIndexMap.set(h, idx));

    // A. Key-Based Row Matching
    if (keyColumns && Array.isArray(keyColumns) && keyColumns.length > 0) {
      const buildKey = (row, headerMap) => {
        return keyColumns
          .map((k) => {
            const idx = headerMap.get(k);
            const val = idx !== undefined && row ? row[idx] : null;
            return val !== null && val !== undefined ? String(val).trim() : '';
          })
          .join('__||__');
      };

      const actualRowMap = new Map();
      actualDataRows.forEach((row, idx) => {
        const k = buildKey(row, actualColIndexMap);
        if (k && !actualRowMap.has(k)) {
          actualRowMap.set(k, { row, index: idx });
        }
      });

      const templateRowMap = new Map();
      templateDataRows.forEach((row, idx) => {
        const k = buildKey(row, templateColIndexMap);
        if (k && !templateRowMap.has(k)) {
          templateRowMap.set(k, { row, index: idx });
        }
      });

      // Check for template rows missing in actual
      for (const [key, tData] of templateRowMap.entries()) {
        if (!actualRowMap.has(key)) {
          pushDiff({
            category: 'MISSING_ROW',
            severity: 'CRITICAL',
            sheet: sheetName,
            row: tData.index + 2,
            key,
            description: `Row with key [${key}] is missing from actual sheet "${sheetName}"`,
          });
          sheetMismatches++;
        }
      }

      // Check for extra rows in actual
      for (const [key, aData] of actualRowMap.entries()) {
        if (!templateRowMap.has(key)) {
          pushDiff({
            category: 'EXTRA_ROW',
            severity: allowExtraRows ? 'WARNING' : 'CRITICAL',
            sheet: sheetName,
            row: aData.index + 2,
            key,
            description: `Actual sheet "${sheetName}" contains unexpected row with key [${key}]`,
          });
          if (!allowExtraRows) sheetMismatches++;
        }
      }

      // Compare cell values for paired rows
      for (const [key, tData] of templateRowMap.entries()) {
        if (!actualRowMap.has(key)) continue;
        const aData = actualRowMap.get(key);

        for (const colName of commonColumns) {
          sheetCellsChecked++;
          totalCellsChecked++;

          const aIdx = actualColIndexMap.get(colName);
          const tIdx = templateColIndexMap.get(colName);

          const actualVal = aIdx !== undefined ? aData.row[aIdx] : null;
          const templateVal = tIdx !== undefined ? tData.row[tIdx] : null;

          const cmp = compareCellValues(actualVal, templateVal, {
            checkTypes,
            numberTolerance,
            ignoreCase,
            trimWhitespace,
            treatEmptyAsNull,
          });

          if (!cmp.matched) {
            sheetMismatches++;
            mismatchedCellsCount++;
            const colLetter = getColumnLetter(aIdx !== undefined ? aIdx : 0);
            const cellAddr = `${colLetter}${aData.index + 2}`;

            pushDiff({
              category: 'VALUE_MISMATCH',
              severity: 'CRITICAL',
              sheet: sheetName,
              row: aData.index + 2,
              column: colName,
              cellAddress: cellAddr,
              key,
              expected: templateVal,
              actual: actualVal,
              description: `Cell ${cellAddr} (${colName}) mismatch for key [${key}]: ${cmp.reason}`,
            });
          } else if (cmp.isWarning) {
            const colLetter = getColumnLetter(aIdx !== undefined ? aIdx : 0);
            const cellAddr = `${colLetter}${aData.index + 2}`;
            pushDiff({
              category: 'NUMERIC_TOLERANCE',
              severity: 'WARNING',
              sheet: sheetName,
              row: aData.index + 2,
              column: colName,
              cellAddress: cellAddr,
              key,
              expected: templateVal,
              actual: actualVal,
              description: `Cell ${cellAddr} (${colName}) numeric variance: ${cmp.reason}`,
            });
          }
        }
      }
    } else {
      // B. Positional Row Matching
      const maxRows = Math.max(actualDataRows.length, templateDataRows.length);

      if (actualDataRows.length < templateDataRows.length) {
        pushDiff({
          category: 'ROW_COUNT_MISMATCH',
          severity: 'CRITICAL',
          sheet: sheetName,
          description: `Actual sheet has fewer rows (${actualDataRows.length}) than baseline (${templateDataRows.length})`,
        });
      } else if (actualDataRows.length > templateDataRows.length) {
        pushDiff({
          category: 'ROW_COUNT_MISMATCH',
          severity: allowExtraRows ? 'WARNING' : 'CRITICAL',
          sheet: sheetName,
          description: `Actual sheet has extra rows (${actualDataRows.length}) compared to baseline (${templateDataRows.length})`,
        });
      }

      for (let r = 0; r < maxRows; r++) {
        const aRow = actualDataRows[r];
        const tRow = templateDataRows[r];

        if (!aRow && tRow) {
          pushDiff({
            category: 'MISSING_ROW',
            severity: 'CRITICAL',
            sheet: sheetName,
            row: r + 2,
            description: `Row ${r + 2} is missing from actual sheet "${sheetName}"`,
          });
          sheetMismatches++;
          continue;
        }

        if (aRow && !tRow) {
          pushDiff({
            category: 'EXTRA_ROW',
            severity: allowExtraRows ? 'WARNING' : 'CRITICAL',
            sheet: sheetName,
            row: r + 2,
            description: `Actual sheet "${sheetName}" has extra row ${r + 2}`,
          });
          if (!allowExtraRows) sheetMismatches++;
          continue;
        }

        // Compare cell by cell for common columns
        for (const colName of commonColumns) {
          sheetCellsChecked++;
          totalCellsChecked++;

          const aIdx = actualColIndexMap.get(colName);
          const tIdx = templateColIndexMap.get(colName);

          const actualVal = aIdx !== undefined ? aRow[aIdx] : null;
          const templateVal = tIdx !== undefined ? tRow[tIdx] : null;

          const cmp = compareCellValues(actualVal, templateVal, {
            checkTypes,
            numberTolerance,
            ignoreCase,
            trimWhitespace,
            treatEmptyAsNull,
          });

          if (!cmp.matched) {
            sheetMismatches++;
            mismatchedCellsCount++;
            const colLetter = getColumnLetter(aIdx !== undefined ? aIdx : 0);
            const cellAddr = `${colLetter}${r + 2}`;

            pushDiff({
              category: 'VALUE_MISMATCH',
              severity: 'CRITICAL',
              sheet: sheetName,
              row: r + 2,
              column: colName,
              cellAddress: cellAddr,
              expected: templateVal,
              actual: actualVal,
              description: `Cell ${cellAddr} (${colName}) mismatch: ${cmp.reason}`,
            });
          } else if (cmp.isWarning) {
            const colLetter = getColumnLetter(aIdx !== undefined ? aIdx : 0);
            const cellAddr = `${colLetter}${r + 2}`;
            pushDiff({
              category: 'NUMERIC_TOLERANCE',
              severity: 'WARNING',
              sheet: sheetName,
              row: r + 2,
              column: colName,
              cellAddress: cellAddr,
              expected: templateVal,
              actual: actualVal,
              description: `Cell ${cellAddr} (${colName}) variance: ${cmp.reason}`,
            });
          }
        }
      }
    }

    // Prepare row preview for UI grid (first 50 rows)
    const previewRows = [];
    const previewCount = Math.min(Math.max(actualDataRows.length, templateDataRows.length), 50);

    for (let r = 0; r < previewCount; r++) {
      const aRow = actualDataRows[r] || [];
      const tRow = templateDataRows[r] || [];

      const cells = commonColumns.map((colName) => {
        const aIdx = actualColIndexMap.get(colName);
        const tIdx = templateColIndexMap.get(colName);

        const aVal = aIdx !== undefined ? aRow[aIdx] : null;
        const tVal = tIdx !== undefined ? tRow[tIdx] : null;

        const cmp = compareCellValues(aVal, tVal, {
          checkTypes,
          numberTolerance,
          ignoreCase,
          trimWhitespace,
          treatEmptyAsNull,
        });

        return {
          column: colName,
          actualValue: aVal,
          expectedValue: tVal,
          status: cmp.matched ? (cmp.isWarning ? 'warning' : 'matched') : 'mismatched',
          reason: cmp.reason || null,
        };
      });

      previewRows.push({
        rowNumber: r + 2,
        cells,
      });
    }

    sheetReports.push({
      sheetName,
      status: sheetMismatches === 0 ? 'PASS' : 'FAIL',
      headersActual: actualHeaders,
      headersTemplate: templateHeaders,
      missingColumns,
      extraColumns,
      commonColumns,
      actualRowCount: actualDataRows.length,
      templateRowCount: templateDataRows.length,
      cellsChecked: sheetCellsChecked,
      mismatchedCellsCount: sheetMismatches,
      previewRows,
    });
  }

  // 6. Precedence Rollup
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
    summaryMessage = `Spreadsheet comparison PASSED: All sheets, headers, and ${totalCellsChecked.toLocaleString()} cells match baseline.`;
  } else if (overallStatus === 'WARNING') {
    summaryMessage = `Spreadsheet comparison completed with ${warningCount} non-critical warning(s). All critical data matches.`;
  } else {
    summaryMessage = `Spreadsheet comparison FAILED with ${criticalCount} critical discrepancy(ies) across compared sheets.`;
  }

  return {
    overallStatus,
    matched,
    actualDocument: {
      fileName: actualMeta.fileName,
      fileSizeBytes: actualMeta.fileSizeBytes,
      format: actualMeta.format,
      sheetNames: actualSheetNames,
      totalSheets: actualSheetNames.length,
      totalRows: totalRowsActual,
    },
    templateDocument: {
      fileName: templateMeta.fileName,
      fileSizeBytes: templateMeta.fileSizeBytes,
      format: templateMeta.format,
      sheetNames: templateSheetNames,
      totalSheets: templateSheetNames.length,
      totalRows: totalRowsTemplate,
    },
    metrics: {
      totalCellsChecked,
      mismatchedCellsCount,
      criticalCount,
      warningCount,
      durationMs,
    },
    optionsApplied: {
      mode,
      allowExtraSheets,
      allowExtraColumns,
      allowExtraRows,
      keyColumns,
      ignoreRowOrder,
      checkTypes,
      numberTolerance,
      ignoreCase,
      trimWhitespace,
      ignoredColumns,
    },
    sheets: sheetReports,
    differences,
    summary: {
      totalDifferences: differences.length,
      criticalCount,
      warningCount,
      message: summaryMessage,
      sheetsCheckedCount: sheetsToCompare.length,
    },
  };
}

/**
 * Asserts that an actual Excel or CSV file matches a baseline template.
 * Throws a descriptive test assertion failure if the status is not 'PASS' or tolerated 'WARNING'.
 *
 * @param {string | Buffer | any} actualInput
 * @param {string | Buffer | any} templateInput
 * @param {Object} [options={}]
 * @returns {Promise<any>}
 */
async function assertExcelMatch(actualInput, templateInput, options = {}) {
  const result = await compareExcel(actualInput, templateInput, options);

  if (!result.matched) {
    const diffList = result.differences
      .slice(0, 20)
      .map(
        (d) =>
          `  • [${d.sheet || 'Workbook'} | ${d.category} | ${d.severity}] ${d.description}${
            d.expected !== undefined ? ` | Expected: ${JSON.stringify(d.expected)}` : ''
          }${d.actual !== undefined ? ` | Actual: ${JSON.stringify(d.actual)}` : ''}`
      )
      .join('\n');

    const extraNote = result.differences.length > 20
      ? `\n  ... and ${result.differences.length - 20} more difference(s).`
      : '';

    throw new Error(
      `[ExcelCompare Assertion Failed] Overall Status: ${result.overallStatus}\n${result.summary.message}\nDiscrepancies:\n${diffList}${extraNote}`
    );
  }

  return result;
}

/**
 * Convenience helper to compare an Excel or CSV file downloaded during a Playwright test.
 *
 * @param {any} download - Playwright Download event object
 * @param {string} templateName - Baseline template in "File Uploads"
 * @param {Object} [options={}]
 * @returns {Promise<any>}
 */
async function compareDownloadedExcel(download, templateName, options = {}) {
  return compareExcel(download, templateName, options);
}

module.exports = {
  compareExcel,
  compareSpreadsheet: compareExcel, // Alias
  assertExcelMatch,
  assertSpreadsheetMatch: assertExcelMatch, // Alias
  compareDownloadedExcel,
  compareDownloadedSpreadsheet: compareDownloadedExcel, // Alias
  resolveSpreadsheetBuffer,
  parseWorkbook,
  compareCellValues,
  FILE_UPLOADS_DIR,
  SUPPORTED_SPREADSHEET_EXTS,
};

