const fs = require('fs');
const path = require('path');
const { SUITES_DIR, TEST_DIR } = require('../config');
const { isPathContained } = require('../utils/security');
const { logAuditEvent } = require('./auditService');

/**
 * Validates suite name for alphanumeric characters, dashes, and underscores.
 */
function isValidSuiteName(name) {
  return typeof name === 'string' && /^[a-zA-Z0-9_-]+$/.test(name.trim());
}

/**
 * Lists all test suites in test-plans/suites/*.json.
 */
function listSuites() {
  if (!fs.existsSync(SUITES_DIR)) {
    return [];
  }

  const files = fs.readdirSync(SUITES_DIR).filter((f) => f.endsWith('.json'));
  const suites = [];

  for (const file of files) {
    const id = path.basename(file, '.json');
    const fullPath = path.join(SUITES_DIR, file);
    try {
      const content = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      suites.push({
        id,
        name: content.name || id,
        workers: content.workers ?? null,
        retries: content.retries ?? null,
        files: Array.isArray(content.files) ? content.files : [],
        tests: Array.isArray(content.tests) ? content.tests : [],
        teamsProject: content.teamsProject || null,
        fileCount: Array.isArray(content.files) ? content.files.length : 0,
        testCount: Array.isArray(content.tests) ? content.tests.length : 0,
      });
    } catch (err) {
      suites.push({
        id,
        name: id,
        error: `Malformed JSON: ${err.message}`,
        files: [],
        tests: [],
      });
    }
  }

  return suites.sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Gets a single suite by ID/name.
 */
function getSuite(suiteName) {
  if (!isValidSuiteName(suiteName)) {
    throw new Error('Invalid suite name format');
  }

  const filePath = path.join(SUITES_DIR, `${suiteName}.json`);
  if (!isPathContained(SUITES_DIR, filePath) || !fs.existsSync(filePath)) {
    throw new Error(`Suite "${suiteName}" not found`);
  }

  try {
    const content = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    return {
      id: suiteName,
      name: content.name || suiteName,
      workers: content.workers ?? null,
      retries: content.retries ?? null,
      files: Array.isArray(content.files) ? content.files : [],
      tests: Array.isArray(content.tests) ? content.tests : [],
      teamsProject: content.teamsProject || null,
    };
  } catch (err) {
    throw new Error(`Failed to read suite "${suiteName}": ${err.message}`);
  }
}

/**
 * Validates suite configuration schema and file references.
 */
function validateSuite(suiteName, data) {
  if (!isValidSuiteName(suiteName)) {
    return { valid: false, error: 'Suite ID must contain only letters, numbers, hyphens, and underscores' };
  }

  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Suite data must be an object' };
  }

  const files = Array.isArray(data.files) ? data.files : [];
  const tests = Array.isArray(data.tests) ? data.tests : [];

  if (files.length === 0 && tests.length === 0) {
    return { valid: false, error: 'A suite needs at least one entry in "files" or "tests"' };
  }

  // Validate files exist relative to TEST_DIR
  for (const f of files) {
    if (typeof f !== 'string' || f.trim().length === 0) {
      return { valid: false, error: 'File paths in files must be non-empty strings' };
    }
    const resolved = path.resolve(TEST_DIR, f);
    if (!isPathContained(TEST_DIR, resolved) || !fs.existsSync(resolved)) {
      return { valid: false, error: `File or folder "${f}" not found under tests directory` };
    }
  }

  // Validate workers
  if (data.workers !== undefined && data.workers !== null) {
    if (!Number.isInteger(data.workers) || data.workers <= 0) {
      return { valid: false, error: 'workers must be a positive integer' };
    }
  }

  // Validate retries
  if (data.retries !== undefined && data.retries !== null) {
    if (!Number.isInteger(data.retries) || data.retries < 0) {
      return { valid: false, error: 'retries must be a non-negative integer' };
    }
  }

  return { valid: true };
}

/**
 * Saves a suite with schema validation, backup, and atomic write.
 */
function saveSuite(suiteName, data) {
  const validation = validateSuite(suiteName, data);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  fs.mkdirSync(SUITES_DIR, { recursive: true });
  const suiteFile = path.join(SUITES_DIR, `${suiteName}.json`);

  if (!isPathContained(SUITES_DIR, suiteFile)) {
    throw new Error('Path traversal detected');
  }

  const payload = {
    name: data.name || suiteName,
  };
  if (data.workers !== undefined && data.workers !== null) {
    payload.workers = data.workers;
  }
  if (data.retries !== undefined && data.retries !== null) {
    payload.retries = data.retries;
  }
  payload.files = Array.isArray(data.files) ? data.files : [];
  payload.tests = Array.isArray(data.tests) ? data.tests : [];
  if (data.teamsProject) {
    payload.teamsProject = data.teamsProject;
  }

  const isExisting = fs.existsSync(suiteFile);
  let previousContent = '';
  if (isExisting) {
    try { previousContent = fs.readFileSync(suiteFile, 'utf8'); } catch {}
  }
  const currentContent = JSON.stringify(payload, null, 2) + '\n';

  // 1. Atomic write
  const tempFile = `${suiteFile}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tempFile, currentContent, 'utf-8');
    fs.renameSync(tempFile, suiteFile);
  } catch (err) {
    if (fs.existsSync(tempFile)) {
      try { fs.unlinkSync(tempFile); } catch {}
    }
    throw new Error(`Failed to atomically save suite: ${err.message}`);
  }

  // Record audit log
  try {
    logAuditEvent({
      action: isExisting ? 'UPDATE' : 'CREATE',
      file: `test-plans/suites/${suiteName}.json`,
      category: 'suite',
      summary: `${isExisting ? 'Updated' : 'Created'} test suite '${suiteName}' with ${payload.files.length} test specs`,
      previousContent: isExisting ? previousContent : '',
      currentContent,
      details: {
        filesCount: payload.files.length,
        workers: payload.workers,
        retries: payload.retries,
      },
    });
  } catch (auditErr) {
    console.warn('Audit log write error:', auditErr.message);
  }

  return { id: suiteName, ...payload };
}

/**
 * Deletes a suite and logs audit record.
 */
function deleteSuite(suiteName) {
  if (!isValidSuiteName(suiteName)) {
    throw new Error('Invalid suite name');
  }

  const suiteFile = path.join(SUITES_DIR, `${suiteName}.json`);
  if (!isPathContained(SUITES_DIR, suiteFile) || !fs.existsSync(suiteFile)) {
    throw new Error(`Suite "${suiteName}" does not exist`);
  }

  let previousContent = '';
  try { previousContent = fs.readFileSync(suiteFile, 'utf8'); } catch {}

  // Remove file directly without .bak
  fs.unlinkSync(suiteFile);

  // Record audit log
  try {
    logAuditEvent({
      action: 'DELETE',
      file: `test-plans/suites/${suiteName}.json`,
      category: 'suite',
      summary: `Deleted test suite '${suiteName}'`,
      previousContent,
      currentContent: '',
      details: { suiteName },
    });
  } catch (auditErr) {
    console.warn('Audit log write error:', auditErr.message);
  }

  return { success: true, deleted: suiteName };
}

module.exports = {
  isValidSuiteName,
  listSuites,
  getSuite,
  validateSuite,
  saveSuite,
  deleteSuite,
};
