// @ts-check
import fs from 'fs';
import path from 'path';

/**
 * Root directory and "File Uploads" directory path.
 */
const ROOT_DIR = typeof __dirname !== 'undefined'
  ? path.resolve(__dirname, '..')
  : path.resolve(process.cwd());
const FILE_UPLOADS_DIR = path.resolve(ROOT_DIR, 'File Uploads');

/**
 * @typedef {'keys-only' | 'keys-and-values'} ComparisonMode
 *
 * @typedef {Object} ComparisonOptions
 * @property {ComparisonMode} [mode='keys-only'] - 'keys-only' (structure/keys match) or 'keys-and-values' (full exact match)
 * @property {boolean} [allowExtraKeys=false] - If true, actual JSON can contain extra keys not in template
 * @property {boolean} [checkTypes=true] - In keys-only mode, whether to verify value data types match
 * @property {boolean} [ignoreCase=false] - In keys-and-values mode, compare strings case-insensitively
 * @property {boolean} [ignoreArrayOrder=false] - In keys-and-values mode, compare arrays irrespective of item order
 * @property {number} [numberTolerance=0] - In keys-and-values mode, allowable numeric floating point difference
 * @property {string[]} [ignoredPaths=[]] - Dot-notated paths or wildcard patterns to ignore (e.g. ['id', '*.timestamp', 'items[*].createdAt'])
 *
 * @typedef {Object} JsonValidationResult
 * @property {boolean} isValid - Whether the JSON syntax and structure is valid
 * @property {string | null} error - Syntax or read error message if invalid
 * @property {number | null} [line] - Error line number if syntax error
 * @property {number | null} [column] - Error column number if syntax error
 * @property {any} [data] - Parsed JavaScript object/array
 * @property {string} [raw] - Raw JSON string
 *
 * @typedef {Object} JsonDifference
 * @property {string} path - Dot-notated object path (e.g. "user.address.zipCode" or "items[0].id")
 * @property {'missing_key' | 'extra_key' | 'type_mismatch' | 'value_mismatch' | 'syntax_error'} type
 * @property {any} [expected] - Expected key, type, or value
 * @property {any} [actual] - Actual key, type, or value
 * @property {string} message - Human-readable explanation
 *
 * @typedef {Object} JsonComparisonResult
 * @property {boolean} isValidJson - Whether actual JSON parsed without syntax errors
 * @property {boolean} isValidTemplate - Whether template JSON parsed without syntax errors
 * @property {boolean} matched - Overall comparison pass/fail status
 * @property {ComparisonMode} mode - Comparison mode used
 * @property {string[]} missingKeys - List of keys present in template but missing in actual
 * @property {string[]} extraKeys - List of keys present in actual but not in template
 * @property {Array<{ path: string, expectedType: string, actualType: string }>} typeMismatches - Data type mismatches
 * @property {Array<{ path: string, expected: any, actual: any, message: string }>} valueMismatches - Value mismatches
 * @property {JsonDifference[]} differences - Consolidated list of all discrepancies found
 * @property {string} summary - Formatted diagnostic summary report
 * @property {any} [actualData] - Parsed actual data
 * @property {any} [templateData] - Parsed template data
 */

/**
 * Returns the exact runtime type of a value (e.g. 'object', 'array', 'string', 'number', 'boolean', 'null', 'undefined').
 * @param {any} val
 * @returns {string}
 */
export function getDetailedType(val) {
  if (val === null) return 'null';
  if (val === undefined) return 'undefined';
  if (Array.isArray(val)) return 'array';
  return typeof val;
}

/**
 * Checks whether a dot-notated path matches any wildcard pattern in ignoredPaths.
 * Supported patterns: 'id', 'user.token', '*.timestamp', 'items[*].createdAt', 'items[*]'
 * @param {string} currentPath
 * @param {string[]} ignoredPatterns
 * @returns {boolean}
 */
export function isPathIgnored(currentPath, ignoredPatterns = []) {
  if (!currentPath || !ignoredPatterns || !Array.isArray(ignoredPatterns) || ignoredPatterns.length === 0) {
    return false;
  }

  return ignoredPatterns.some((pattern) => {
    if (!pattern || typeof pattern !== 'string') return false;

    // Direct exact match
    if (pattern === currentPath) return true;

    // If ignoring a parent prefix (e.g. pattern = 'account', currentPath = 'account.user')
    if (currentPath.startsWith(`${pattern}.`) || currentPath.startsWith(`${pattern}[`)) {
      return true;
    }

    // Escape regex special chars except *
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    const regexPattern = '^' + escaped
      .replace(/\*\*/g, '.*')
      .replace(/\\\[\*\\\]/g, '\\[\\d+\\]')
      .replace(/\*/g, '.*?') + '$';

    try {
      if (new RegExp(regexPattern).test(currentPath)) return true;
    } catch {
      // Fallback if regex compilation fails
    }

    // Wildcard suffix (e.g. '*.timestamp' matches root 'timestamp' and nested 'account.timestamp')
    if (pattern.startsWith('*.')) {
      const prop = pattern.slice(2);
      if (currentPath === prop || currentPath.endsWith(`.${prop}`)) return true;
    }

    return false;
  });
}

/**
 * Parses and validates raw JSON input (string, buffer, file path, or object).
 * If input is a file path, reads and validates the file.
 * Returns syntax error line & column if malformed.
 *
 * @param {string | Buffer | object} input - JSON string, file path, Buffer, or JS Object
 * @returns {JsonValidationResult}
 */
export function validateJsonStructure(input) {
  if (input === null || input === undefined) {
    return { isValid: false, error: 'Input is null or undefined', raw: '' };
  }

  // If already a parsed object/array
  if (typeof input === 'object' && !Buffer.isBuffer(input)) {
    try {
      const raw = JSON.stringify(input, null, 2);
      return { isValid: true, error: null, data: input, raw };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      return { isValid: false, error: `Circular or non-serializable object: ${errMsg}`, raw: '' };
    }
  }

  // Primitive number or boolean
  if (typeof input === 'number' || typeof input === 'boolean') {
    return { isValid: true, error: null, data: input, raw: String(input) };
  }

  let rawString = '';

  // If buffer
  if (Buffer.isBuffer(input)) {
    rawString = input.toString('utf8');
  } else if (typeof input === 'string') {
    const trimmed = input.trim();
    // Check if input is a file path on disk (must be a file, not directory)
    let isDirectFile = false;
    try {
      if (fs.existsSync(input) && fs.statSync(input).isFile()) {
        isDirectFile = true;
      }
    } catch {
      isDirectFile = false;
    }

    if (isDirectFile) {
      try {
        rawString = fs.readFileSync(input, 'utf8');
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        return { isValid: false, error: `Failed to read file "${input}": ${errMsg}`, raw: '' };
      }
    } else if (
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
      trimmed.startsWith('"') ||
      trimmed === 'true' ||
      trimmed === 'false' ||
      trimmed === 'null' ||
      (!isNaN(Number(trimmed)) && trimmed !== '')
    ) {
      rawString = trimmed;
    } else {
      // Could be relative file path inside File Uploads or workspace
      const uploadsCandidate = path.resolve(FILE_UPLOADS_DIR, input);
      let isUploadsFile = false;
      try {
        if (fs.existsSync(uploadsCandidate) && fs.statSync(uploadsCandidate).isFile()) {
          isUploadsFile = true;
        }
      } catch {
        isUploadsFile = false;
      }

      if (isUploadsFile) {
        try {
          rawString = fs.readFileSync(uploadsCandidate, 'utf8');
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          return { isValid: false, error: `Failed to read file from File Uploads "${input}": ${errMsg}`, raw: '' };
        }
      } else {
        rawString = input;
      }
    }
  }

  if (!rawString.trim()) {
    return { isValid: false, error: 'JSON string is empty', raw: rawString };
  }

  try {
    const data = JSON.parse(rawString);
    return {
      isValid: true,
      error: null,
      data,
      raw: rawString,
    };
  } catch (syntaxErr) {
    const errMsg = syntaxErr instanceof Error ? syntaxErr.message : String(syntaxErr);
    let line = null;
    let column = null;
    const match =
      errMsg.match(/(?:at\s+)?line\s+(\d+)\s+column\s+(\d+)/i) ||
      errMsg.match(/position\s+(\d+)/i);

    if (match && match[2]) {
      line = parseInt(match[1], 10);
      column = parseInt(match[2], 10);
    } else if (match && match[1]) {
      const pos = parseInt(match[1], 10);
      const linesUpToPos = rawString.slice(0, pos).split('\n');
      line = linesUpToPos.length;
      column = linesUpToPos[linesUpToPos.length - 1].length + 1;
    }

    return {
      isValid: false,
      error: `Malformed JSON Syntax: ${errMsg}`,
      line,
      column,
      raw: rawString,
    };
  }
}

/**
 * Loads a template JSON from the "File Uploads" folder (or full path / object).
 *
 * @param {string | object} templateInput - File name inside "File Uploads", absolute path, or parsed JSON
 * @returns {JsonValidationResult}
 */
export function loadTemplateJson(templateInput) {
  if (typeof templateInput === 'object' && templateInput !== null && !Buffer.isBuffer(templateInput)) {
    return { isValid: true, error: null, data: templateInput, raw: JSON.stringify(templateInput, null, 2) };
  }

  if (typeof templateInput !== 'string') {
    return { isValid: false, error: 'Template parameter must be a file name string or JSON object' };
  }

  const trimmed = templateInput.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Template input is empty or invalid' };
  }

  // 1. Try resolving strictly in "File Uploads" folder
  const inUploads = path.resolve(FILE_UPLOADS_DIR, templateInput);
  try {
    if (fs.existsSync(inUploads) && fs.statSync(inUploads).isFile()) {
      return validateJsonStructure(inUploads);
    }
  } catch {
    // Continue
  }

  // 2. Try direct path
  try {
    if (fs.existsSync(templateInput) && fs.statSync(templateInput).isFile()) {
      return validateJsonStructure(templateInput);
    }
  } catch {
    // Continue
  }

  // 3. Fallback: maybe the string itself is raw JSON
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return validateJsonStructure(templateInput);
  }

  return {
    isValid: false,
    error: `Template JSON not found in "File Uploads" folder (${inUploads}) or local path`,
  };
}

/**
 * Mode 1: Compares ONLY the keys and structural hierarchy between actual JSON and template JSON.
 * Ignores actual primitive values, verifying structure, nested objects, and optional type consistency.
 *
 * @param {any} actual - Parsed actual data
 * @param {any} template - Parsed template data
 * @param {ComparisonOptions} [options={}]
 * @returns {Omit<JsonComparisonResult, 'isValidJson' | 'isValidTemplate' | 'actualData' | 'templateData'>}
 */
export function compareJsonKeys(actual, template, options = {}) {
  const {
    allowExtraKeys = false,
    checkTypes = true,
    ignoredPaths = [],
  } = options;

  /** @type {string[]} */
  const missingKeys = [];
  /** @type {string[]} */
  const extraKeys = [];
  /** @type {Array<{ path: string, expectedType: string, actualType: string }>} */
  const typeMismatches = [];
  /** @type {JsonDifference[]} */
  const differences = [];

  /**
   * @param {any} actualNode
   * @param {any} templateNode
   * @param {string} currentPath
   */
  function traverse(actualNode, templateNode, currentPath) {
    if (isPathIgnored(currentPath, ignoredPaths)) return;

    const actualType = getDetailedType(actualNode);
    const templateType = getDetailedType(templateNode);

    // Structural mismatch check (always enforced even if checkTypes is false)
    const isStructuralMismatch =
      (templateType === 'object' || templateType === 'array' || actualType === 'object' || actualType === 'array') &&
      actualType !== templateType;

    if (templateType !== 'undefined' && actualType !== templateType && (checkTypes || isStructuralMismatch)) {
      typeMismatches.push({ path: currentPath || 'root', expectedType: templateType, actualType });
      differences.push({
        path: currentPath || 'root',
        type: 'type_mismatch',
        expected: templateType,
        actual: actualType,
        message: `Type mismatch at "${currentPath || 'root'}": expected "${templateType}", got "${actualType}"`,
      });
      return;
    }

    // Traverse Objects
    if (templateType === 'object' && actualType === 'object') {
      const templateKeys = Object.keys(templateNode || {});
      const actualKeys = Object.keys(actualNode || {});

      // 1. Check for missing keys
      for (const key of templateKeys) {
        const nextPath = currentPath ? `${currentPath}.${key}` : key;
        if (isPathIgnored(nextPath, ignoredPaths)) continue;

        if (!Object.prototype.hasOwnProperty.call(actualNode, key)) {
          missingKeys.push(nextPath);
          differences.push({
            path: nextPath,
            type: 'missing_key',
            expected: `key "${key}"`,
            actual: undefined,
            message: `Missing required key: "${nextPath}"`,
          });
        } else {
          traverse(actualNode[key], templateNode[key], nextPath);
        }
      }

      // 2. Check for unexpected / extra keys (if allowExtraKeys is false)
      if (!allowExtraKeys) {
        for (const key of actualKeys) {
          const nextPath = currentPath ? `${currentPath}.${key}` : key;
          if (isPathIgnored(nextPath, ignoredPaths)) continue;

          if (!templateKeys.includes(key)) {
            extraKeys.push(nextPath);
            differences.push({
              path: nextPath,
              type: 'extra_key',
              expected: undefined,
              actual: `key "${key}"`,
              message: `Unexpected extra key found: "${nextPath}"`,
            });
          }
        }
      }
      return;
    }

    // Traverse Arrays
    if (templateType === 'array' && actualType === 'array') {
      // If template provides a sample item schema (e.g. template[0]), validate actual array items against that schema
      if (templateNode.length > 0) {
        const itemSchema = templateNode[0];
        actualNode.forEach(
          /**
           * @param {any} item
           * @param {number} index
           */
          (item, index) => {
            const itemPath = currentPath ? `${currentPath}[${index}]` : `[${index}]`;
            if (isPathIgnored(itemPath, ignoredPaths)) return;
            traverse(item, itemSchema, itemPath);
          }
        );
      }
    }
  }

  traverse(actual, template, '');

  const matched =
    missingKeys.length === 0 &&
    extraKeys.length === 0 &&
    typeMismatches.length === 0 &&
    differences.length === 0;

  // Build summary message
  let summary = '';
  if (matched) {
    summary = 'Keys comparison PASSED: JSON structure strictly matches the template.';
  } else {
    const parts = [];
    if (missingKeys.length > 0) parts.push(`${missingKeys.length} missing key(s)`);
    if (extraKeys.length > 0) parts.push(`${extraKeys.length} unexpected key(s)`);
    if (typeMismatches.length > 0) parts.push(`${typeMismatches.length} type mismatch(es)`);
    if (parts.length === 0 && differences.length > 0) parts.push(`${differences.length} difference(s)`);
    summary = `Keys comparison FAILED: ${parts.join(', ')}.`;
  }

  return {
    matched,
    mode: 'keys-only',
    missingKeys,
    extraKeys,
    typeMismatches,
    valueMismatches: [],
    differences,
    summary,
  };
}

/**
 * Checks whether two individual values match in keys-and-values mode.
 * @param {any} actualVal
 * @param {any} templateVal
 * @param {ComparisonOptions} options
 * @returns {boolean}
 */
function areValuesEqual(actualVal, templateVal, options = {}) {
  const { ignoreCase = false, numberTolerance = 0 } = options;
  const actualType = getDetailedType(actualVal);
  const templateType = getDetailedType(templateVal);

  if (actualType !== templateType) return false;

  if (templateType === 'string') {
    return ignoreCase
      ? String(actualVal).toLowerCase() === String(templateVal).toLowerCase()
      : actualVal === templateVal;
  }

  if (templateType === 'number') {
    if (Number.isNaN(actualVal) && Number.isNaN(templateVal)) return true;
    if (numberTolerance > 0) {
      return Math.abs(actualVal - templateVal) <= numberTolerance;
    }
    return actualVal === templateVal;
  }

  if (templateType !== 'object' && templateType !== 'array') {
    return actualVal === templateVal;
  }

  // Recursive deep equality for objects and arrays
  const subResult = compareJsonKeysAndValues(actualVal, templateVal, options);
  return subResult.matched;
}

/**
 * Mode 2: Compares BOTH keys AND values between actual JSON and template JSON.
 * Validates structural equality and checks exact data value matches for primitives.
 *
 * @param {any} actual - Parsed actual data
 * @param {any} template - Parsed template data
 * @param {ComparisonOptions} [options={}]
 * @returns {Omit<JsonComparisonResult, 'isValidJson' | 'isValidTemplate' | 'actualData' | 'templateData'>}
 */
export function compareJsonKeysAndValues(actual, template, options = {}) {
  const {
    allowExtraKeys = false,
    ignoreCase = false,
    ignoreArrayOrder = false,
    numberTolerance = 0,
    ignoredPaths = [],
  } = options;

  /** @type {string[]} */
  const missingKeys = [];
  /** @type {string[]} */
  const extraKeys = [];
  /** @type {Array<{ path: string, expectedType: string, actualType: string }>} */
  const typeMismatches = [];
  /** @type {Array<{ path: string, expected: any, actual: any, message: string }>} */
  const valueMismatches = [];
  /** @type {JsonDifference[]} */
  const differences = [];

  /**
   * @param {any} actualNode
   * @param {any} templateNode
   * @param {string} currentPath
   */
  function traverse(actualNode, templateNode, currentPath) {
    if (isPathIgnored(currentPath, ignoredPaths)) return;

    const actualType = getDetailedType(actualNode);
    const templateType = getDetailedType(templateNode);

    // Type Check
    if (actualType !== templateType) {
      typeMismatches.push({ path: currentPath || 'root', expectedType: templateType, actualType });
      differences.push({
        path: currentPath || 'root',
        type: 'type_mismatch',
        expected: templateType,
        actual: actualType,
        message: `Type mismatch at "${currentPath || 'root'}": expected type "${templateType}", got "${actualType}"`,
      });
      return;
    }

    // Object Comparison
    if (templateType === 'object') {
      const templateKeys = Object.keys(templateNode || {});
      const actualKeys = Object.keys(actualNode || {});

      for (const key of templateKeys) {
        const nextPath = currentPath ? `${currentPath}.${key}` : key;
        if (isPathIgnored(nextPath, ignoredPaths)) continue;

        if (!Object.prototype.hasOwnProperty.call(actualNode, key)) {
          missingKeys.push(nextPath);
          differences.push({
            path: nextPath,
            type: 'missing_key',
            expected: `key "${key}"`,
            actual: undefined,
            message: `Missing required key: "${nextPath}"`,
          });
        } else {
          traverse(actualNode[key], templateNode[key], nextPath);
        }
      }

      if (!allowExtraKeys) {
        for (const key of actualKeys) {
          const nextPath = currentPath ? `${currentPath}.${key}` : key;
          if (isPathIgnored(nextPath, ignoredPaths)) continue;

          if (!templateKeys.includes(key)) {
            extraKeys.push(nextPath);
            differences.push({
              path: nextPath,
              type: 'extra_key',
              expected: undefined,
              actual: `key "${key}"`,
              message: `Unexpected extra key found: "${nextPath}"`,
            });
          }
        }
      }
      return;
    }

    // Array Comparison
    if (templateType === 'array') {
      // Order-insensitive comparison
      if (ignoreArrayOrder) {
        if (!allowExtraKeys && actualNode.length !== templateNode.length) {
          valueMismatches.push({
            path: currentPath || 'root',
            expected: `${templateNode.length} items`,
            actual: `${actualNode.length} items`,
            message: `Array length mismatch at "${currentPath || 'root'}": expected ${templateNode.length} elements, got ${actualNode.length}`,
          });
          differences.push({
            path: currentPath || 'root',
            type: 'value_mismatch',
            expected: templateNode.length,
            actual: actualNode.length,
            message: `Array length mismatch at "${currentPath || 'root'}"`,
          });
        }

        const matchedActualIndices = new Set();

        // Find match for each template element
        for (let t = 0; t < templateNode.length; t++) {
          const tItem = templateNode[t];
          const tPath = currentPath ? `${currentPath}[${t}]` : `[${t}]`;
          if (isPathIgnored(tPath, ignoredPaths)) continue;

          let foundIndex = -1;
          for (let a = 0; a < actualNode.length; a++) {
            if (matchedActualIndices.has(a)) continue;
            if (areValuesEqual(actualNode[a], tItem, options)) {
              foundIndex = a;
              break;
            }
          }

          if (foundIndex !== -1) {
            matchedActualIndices.add(foundIndex);
          } else {
            missingKeys.push(tPath);
            differences.push({
              path: tPath,
              type: 'missing_key',
              expected: tItem,
              actual: undefined,
              message: `Array element missing or unmatched in actual array: ${JSON.stringify(tItem)}`,
            });
          }
        }

        // Check for unexpected extra items
        if (!allowExtraKeys) {
          for (let a = 0; a < actualNode.length; a++) {
            if (matchedActualIndices.has(a)) continue;
            const aPath = currentPath ? `${currentPath}[${a}]` : `[${a}]`;
            if (isPathIgnored(aPath, ignoredPaths)) continue;

            extraKeys.push(aPath);
            differences.push({
              path: aPath,
              type: 'extra_key',
              expected: undefined,
              actual: actualNode[a],
              message: `Unexpected extra array element at index ${a}: ${JSON.stringify(actualNode[a])}`,
            });
          }
        }
        return;
      }

      // Order-sensitive comparison
      if (actualNode.length !== templateNode.length) {
        valueMismatches.push({
          path: currentPath || 'root',
          expected: `${templateNode.length} items`,
          actual: `${actualNode.length} items`,
          message: `Array length mismatch at "${currentPath || 'root'}": expected ${templateNode.length} elements, got ${actualNode.length}`,
        });
        differences.push({
          path: currentPath || 'root',
          type: 'value_mismatch',
          expected: templateNode.length,
          actual: actualNode.length,
          message: `Array length mismatch at "${currentPath || 'root'}"`,
        });
      }

      const loopLen = Math.max(actualNode.length, templateNode.length);
      for (let i = 0; i < loopLen; i++) {
        const itemPath = currentPath ? `${currentPath}[${i}]` : `[${i}]`;
        if (isPathIgnored(itemPath, ignoredPaths)) continue;

        if (i >= actualNode.length) {
          missingKeys.push(itemPath);
          differences.push({
            path: itemPath,
            type: 'missing_key',
            expected: templateNode[i],
            actual: undefined,
            message: `Array element missing at index ${i}`,
          });
        } else if (i >= templateNode.length) {
          if (!allowExtraKeys) {
            extraKeys.push(itemPath);
            differences.push({
              path: itemPath,
              type: 'extra_key',
              expected: undefined,
              actual: actualNode[i],
              message: `Unexpected array element at index ${i}`,
            });
          }
        } else {
          traverse(actualNode[i], templateNode[i], itemPath);
        }
      }
      return;
    }

    // Primitive Value Comparisons (string, number, boolean, null)
    let isValueEqual = false;

    if (templateType === 'string') {
      if (ignoreCase) {
        isValueEqual = String(actualNode).toLowerCase() === String(templateNode).toLowerCase();
      } else {
        isValueEqual = actualNode === templateNode;
      }
    } else if (templateType === 'number') {
      if (Number.isNaN(actualNode) && Number.isNaN(templateNode)) {
        isValueEqual = true;
      } else if (numberTolerance > 0) {
        isValueEqual = Math.abs(actualNode - templateNode) <= numberTolerance;
      } else {
        isValueEqual = actualNode === templateNode;
      }
    } else {
      isValueEqual = actualNode === templateNode;
    }

    if (!isValueEqual) {
      valueMismatches.push({
        path: currentPath || 'root',
        expected: templateNode,
        actual: actualNode,
        message: `Value mismatch at "${currentPath || 'root'}": expected ${JSON.stringify(templateNode)}, got ${JSON.stringify(actualNode)}`,
      });
      differences.push({
        path: currentPath || 'root',
        type: 'value_mismatch',
        expected: templateNode,
        actual: actualNode,
        message: `Value mismatch at "${currentPath || 'root'}": expected ${JSON.stringify(templateNode)}, got ${JSON.stringify(actualNode)}`,
      });
    }
  }

  traverse(actual, template, '');

  const matched =
    missingKeys.length === 0 &&
    extraKeys.length === 0 &&
    typeMismatches.length === 0 &&
    valueMismatches.length === 0 &&
    differences.length === 0;

  let summary = '';
  if (matched) {
    summary = 'Keys & Values comparison PASSED: JSON data completely matches template.';
  } else {
    const parts = [];
    if (missingKeys.length > 0) parts.push(`${missingKeys.length} missing key(s)`);
    if (extraKeys.length > 0) parts.push(`${extraKeys.length} unexpected key(s)`);
    if (typeMismatches.length > 0) parts.push(`${typeMismatches.length} type mismatch(es)`);
    if (valueMismatches.length > 0) parts.push(`${valueMismatches.length} value mismatch(es)`);
    if (parts.length === 0 && differences.length > 0) parts.push(`${differences.length} difference(s)`);
    summary = `Keys & Values comparison FAILED: ${parts.join(', ')}.`;
  }

  return {
    matched,
    mode: 'keys-and-values',
    missingKeys,
    extraKeys,
    typeMismatches,
    valueMismatches,
    differences,
    summary,
  };
}

/**
 * Main JSON Comparison Utility function.
 * Automated flow:
 * 1. Validates actual JSON structure (syntax error check).
 * 2. Loads template from "File Uploads" folder (or template object).
 * 3. Compares based on selected mode ('keys-only' or 'keys-and-values').
 *
 * @param {string | Buffer | object} actualInput - Downloaded JSON content, raw string, or file path
 * @param {string | object} templateInput - Template file name in "File Uploads", absolute path, or JSON object
 * @param {ComparisonOptions} [options={}] - Comparison options
 * @returns {JsonComparisonResult}
 */
export function compareJson(actualInput, templateInput, options = {}) {
  const mode = options.mode || 'keys-only';

  // 1. Validate actual JSON
  const actualValidation = validateJsonStructure(actualInput);
  if (!actualValidation.isValid) {
    return {
      isValidJson: false,
      isValidTemplate: true,
      matched: false,
      mode,
      missingKeys: [],
      extraKeys: [],
      typeMismatches: [],
      valueMismatches: [],
      differences: [
        {
          path: 'root',
          type: 'syntax_error',
          expected: 'Valid JSON',
          actual: actualValidation.error,
          message: actualValidation.error || 'Invalid JSON format',
        },
      ],
      summary: `Validation FAILED: Received JSON contains syntax/structure errors: ${actualValidation.error}`,
    };
  }

  // 2. Load & Validate Template JSON
  const templateValidation = loadTemplateJson(templateInput);
  if (!templateValidation.isValid) {
    return {
      isValidJson: true,
      isValidTemplate: false,
      matched: false,
      mode,
      missingKeys: [],
      extraKeys: [],
      typeMismatches: [],
      valueMismatches: [],
      differences: [
        {
          path: 'template',
          type: 'syntax_error',
          expected: 'Valid Template JSON',
          actual: templateValidation.error,
          message: templateValidation.error || 'Invalid Template JSON',
        },
      ],
      summary: `Template Error: ${templateValidation.error}`,
      actualData: actualValidation.data,
    };
  }

  // 3. Perform Comparison
  let result;
  if (mode === 'keys-and-values') {
    result = compareJsonKeysAndValues(actualValidation.data, templateValidation.data, options);
  } else {
    result = compareJsonKeys(actualValidation.data, templateValidation.data, options);
  }

  return {
    ...result,
    isValidJson: true,
    isValidTemplate: true,
    actualData: actualValidation.data,
    templateData: templateValidation.data,
  };
}

/**
 * Automation Assertion Helper:
 * Validates and compares JSON against template and throws an informative Error if comparison fails.
 * Designed specifically for Playwright test specs.
 *
 * @param {string | Buffer | object} actualInput - Downloaded JSON, string, or file path
 * @param {string | object} templateInput - Template name in "File Uploads" or JSON object
 * @param {ComparisonOptions} [options={}]
 * @throws {Error} Throws if syntax is invalid or keys/values do not match
 */
export function assertJsonMatch(actualInput, templateInput, options = {}) {
  const result = compareJson(actualInput, templateInput, options);

  if (!result.isValidJson) {
    throw new Error(`[JsonCompare Error] Downloaded JSON structure is invalid: ${result.summary}`);
  }

  if (!result.isValidTemplate) {
    throw new Error(`[JsonCompare Error] Template resolution failed: ${result.summary}`);
  }

  if (!result.matched) {
    const errorDetails = result.differences
      .map((d) => `  • [${d.type.toUpperCase()}] ${d.message}`)
      .join('\n');

    throw new Error(
      `[JsonCompare Assertion Failed] ${result.summary}\nDifferences:\n${errorDetails}`
    );
  }

  return result;
}

/**
 * Helper specifically for Playwright download events:
 * Accepts a Playwright Download object or downloaded file path and compares with a template in "File Uploads".
 *
 * Example in test:
 *   const [download] = await Promise.all([
 *     page.waitForEvent('download'),
 *     page.click('#download-json-button')
 *   ]);
 *   const result = await compareDownloadedJson(download, 'account-template.json', { mode: 'keys-only' });
 *   expect(result.matched).toBe(true);
 *
 * @param {import('@playwright/test').Download | string} downloadOrPath
 * @param {string} templateFileName - File name located in "File Uploads" folder
 * @param {ComparisonOptions} [options={}]
 * @returns {Promise<JsonComparisonResult>}
 */
export async function compareDownloadedJson(downloadOrPath, templateFileName, options = {}) {
  let filePath = '';

  if (typeof downloadOrPath === 'string') {
    filePath = downloadOrPath;
  } else if (downloadOrPath && typeof downloadOrPath.path === 'function') {
    try {
      filePath = (await downloadOrPath.path()) || '';
    } catch {
      filePath = '';
    }
  }

  if (!filePath || !fs.existsSync(filePath)) {
    return {
      isValidJson: false,
      isValidTemplate: false,
      matched: false,
      mode: options.mode || 'keys-only',
      missingKeys: [],
      extraKeys: [],
      typeMismatches: [],
      valueMismatches: [],
      differences: [
        {
          path: 'download',
          type: 'syntax_error',
          expected: 'Valid file on disk',
          actual: filePath,
          message: `Downloaded file could not be found or retrieved at: "${filePath}"`,
        },
      ],
      summary: `Download Error: Target file path "${filePath}" does not exist.`,
    };
  }

  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      isValidJson: false,
      isValidTemplate: false,
      matched: false,
      mode: options.mode || 'keys-only',
      missingKeys: [],
      extraKeys: [],
      typeMismatches: [],
      valueMismatches: [],
      differences: [
        {
          path: 'download',
          type: 'syntax_error',
          expected: 'Readable file',
          actual: errMsg,
          message: `Failed to read downloaded file "${filePath}": ${errMsg}`,
        },
      ],
      summary: `Download Error: Failed to read downloaded file "${filePath}": ${errMsg}`,
    };
  }

  return compareJson(raw, templateFileName, options);
}

export default {
  validateJsonStructure,
  loadTemplateJson,
  compareJsonKeys,
  compareJsonKeysAndValues,
  compareJson,
  assertJsonMatch,
  compareDownloadedJson,
  getDetailedType,
  isPathIgnored,
  FILE_UPLOADS_DIR,
};
