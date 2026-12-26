const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { TEST_DIR } = require('../config');
const { isPathContained } = require('../utils/security');
const { discoverAllTests } = require('./testDiscovery');
const { logAuditEvent } = require('./auditService');

/**
 * Normalizes backslashes to forward slashes.
 */
const normalize = (p) => p.replace(/\\/g, '/');

/**
 * Computes a SHA-256 hash of a string.
 */
function computeHash(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Validates that a relative or absolute file path is safe and strictly inside TEST_DIR.
 */
function resolveAndValidateTestPath(relPath) {
  if (!relPath || typeof relPath !== 'string') {
    throw new Error('File path is required');
  }

  // Strip leading / or \
  const cleaned = relPath.replace(/^[/\\]+/, '');
  const fullPath = path.resolve(TEST_DIR, cleaned);

  if (!isPathContained(TEST_DIR, fullPath)) {
    throw new Error('Access denied: Target file is outside the tests directory');
  }

  const ext = path.extname(fullPath).toLowerCase();
  const validExtensions = ['.js', '.ts', '.mjs'];
  if (!validExtensions.includes(ext) || !/\.(spec|test)\.(js|ts|mjs)$/i.test(fullPath)) {
    throw new Error('Access denied: Only Playwright test files (.spec.js, .test.js) are permitted');
  }

  const relative = normalize(path.relative(TEST_DIR, fullPath));
  return { fullPath, relative };
}

/**
 * Starter templates that follow the framework conventions.
 */
const TEMPLATES = [
  {
    id: 'ui-standard',
    name: 'Standard UI Spec',
    description: 'Playwright test using globalElements, globalConstants, and loginAs helper.',
    content: `import { test, expect } from '@playwright/test';
import { ELEMENTS } from '../utilities/globalElements';
import { CONSTANTS } from '../utilities/globalConstants';
import { loginAs } from '../utilities/globalActions';

test.use({ timezoneId: 'UTC' });

test.describe('Feature Workflow', () => {
  test('User logs in and validates dashboard profile', async ({ page }) => {
    test.setTimeout(60 * 1000);
    await loginAs(page, 'USER');

    await expect(page).toHaveTitle(CONSTANTS.dashboardPageTitle, { timeout: 15000 });
    await expect(ELEMENTS.signedInAs(page)).toBeVisible({ timeout: 15000 });
  });
});
`,
  },
  {
    id: 'ui-document-upload',
    name: 'Document Upload Spec',
    description: 'Playwright test that uploads a file from "File Uploads" using the uploadFile helper.',
    content: `import { test, expect } from '@playwright/test';
import { ELEMENTS } from '../utilities/globalElements';
import { CONSTANTS } from '../utilities/globalConstants';
import { loginAs, uploadFile } from '../utilities/globalActions';

test.use({ timezoneId: 'UTC' });

test('Uploads a document', async ({ page }) => {
  await loginAs(page, 'ADMIN');

  await ELEMENTS.addUserButton(page).click();
  await uploadFile(page, ELEMENTS.browseButton(page), CONSTANTS.sampleDocumentFile);

  await expect(ELEMENTS.uploadedFileName(page)).toContainText(CONSTANTS.sampleDocumentFile);
});
`,
  },
  {
    id: 'blank-spec',
    name: 'Blank Playwright Spec',
    description: 'Minimal blank Playwright test specification template.',
    content: `import { test, expect } from '@playwright/test';

test.describe('New Test Suite', () => {
  test('sample test scenario', async ({ page }) => {
    await page.goto('/');
    await expect(page).toBeDefined();
  });
});
`,
  },
];

/**
 * Reads an existing test file from tests/.
 */
function readTestFile(relPath) {
  const { fullPath, relative } = resolveAndValidateTestPath(relPath);

  if (!fs.existsSync(fullPath)) {
    const err = new Error(`Test file not found: tests/${relative}`);
    err.statusCode = 404;
    throw err;
  }

  const stat = fs.statSync(fullPath);
  if (!stat.isFile()) {
    const err = new Error(`Path is not a file: tests/${relative}`);
    err.statusCode = 400;
    throw err;
  }

  const content = fs.readFileSync(fullPath, 'utf8');
  const hash = computeHash(content);
  const lines = content.split(/\r?\n/).length;

  return {
    file: relative,
    fullPath,
    content,
    hash,
    mtime: stat.mtime.toISOString(),
    sizeBytes: stat.size,
    lines,
  };
}

/**
 * Saves modifications to an existing test file atomically with optimistic concurrency conflict detection.
 */
function saveTestFile(relPath, newContent, expectedHash) {
  if (typeof newContent !== 'string') {
    throw new Error('New content string is required');
  }

  const { fullPath, relative } = resolveAndValidateTestPath(relPath);

  if (!fs.existsSync(fullPath)) {
    const err = new Error(`Cannot save: Test file not found: tests/${relative}`);
    err.statusCode = 404;
    throw err;
  }

  const currentContent = fs.readFileSync(fullPath, 'utf8');
  const currentHash = computeHash(currentContent);

  // Optimistic concurrency check
  if (expectedHash && currentHash !== expectedHash) {
    const err = new Error('Conflict detected: File has been modified on disk by another process or external editor');
    err.statusCode = 409;
    err.currentContent = currentContent;
    err.currentHash = currentHash;
    throw err;
  }

  // Detect existing line ending style
  const isCrlf = currentContent.includes('\r\n');
  let normalizedContent = newContent;
  if (isCrlf && !normalizedContent.includes('\r\n')) {
    normalizedContent = normalizedContent.replace(/\n/g, '\r\n');
  }

  // Atomic write via temp file
  const tmpPath = `${fullPath}.tmp.${Date.now()}`;
  fs.writeFileSync(tmpPath, normalizedContent, 'utf8');
  fs.renameSync(tmpPath, fullPath);

  const updatedStat = fs.statSync(fullPath);
  const newHash = computeHash(normalizedContent);
  const lineCount = normalizedContent.split(/\r?\n/).length;

  // Record audit log
  try {
    logAuditEvent({
      action: 'UPDATE',
      file: `tests/${relative}`,
      category: 'test',
      summary: `Updated tests/${relative} (${lineCount} lines)`,
      previousContent: currentContent,
      currentContent: normalizedContent,
      details: {
        lines: lineCount,
        sizeBytes: updatedStat.size,
      },
    });
  } catch (auditErr) {
    console.warn('Audit log write error:', auditErr.message);
  }

  // Asynchronously trigger discovery refresh
  try {
    discoverAllTests();
  } catch (discErr) {
    console.warn('Discovery refresh notice after save:', discErr.message);
  }

  return {
    success: true,
    file: relative,
    hash: newHash,
    mtime: updatedStat.mtime.toISOString(),
    sizeBytes: updatedStat.size,
    lines: lineCount,
  };
}

/**
 * Creates a new test file within tests/ from a starter template.
 */
function createTestFile(fileName, destinationSubdir = '', templateId = 'ui-standard') {
  if (!fileName || typeof fileName !== 'string') {
    throw new Error('File name is required');
  }

  let cleanName = fileName.trim();
  if (!cleanName.endsWith('.spec.js') && !cleanName.endsWith('.test.js')) {
    cleanName = `${cleanName}.spec.js`;
  }

  // Validate filename characters
  if (!/^[a-zA-Z0-9_\-.]+$/.test(cleanName)) {
    throw new Error('Invalid file name. Use only letters, numbers, hyphens, underscores, and dots');
  }

  // Determine target directory
  let targetDir = TEST_DIR;
  if (destinationSubdir && typeof destinationSubdir === 'string') {
    const cleanSubdir = destinationSubdir.replace(/^[/\\]+/, '');
    targetDir = path.resolve(TEST_DIR, cleanSubdir);
  }

  if (!isPathContained(TEST_DIR, targetDir)) {
    throw new Error('Access denied: Destination directory is outside the tests folder');
  }

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const targetPath = path.join(targetDir, cleanName);
  if (!isPathContained(TEST_DIR, targetPath)) {
    throw new Error('Access denied: Resolved file path is outside tests directory');
  }

  if (fs.existsSync(targetPath)) {
    const err = new Error(`File already exists: tests/${normalize(path.relative(TEST_DIR, targetPath))}`);
    err.statusCode = 409;
    throw err;
  }

  // Pick starter template
  const tmpl = TEMPLATES.find((t) => t.id === templateId) || TEMPLATES[0];
  const initialContent = tmpl.content;

  // Atomic write
  const tmpPath = `${targetPath}.tmp.${Date.now()}`;
  fs.writeFileSync(tmpPath, initialContent, 'utf8');
  fs.renameSync(tmpPath, targetPath);

  const relative = normalize(path.relative(TEST_DIR, targetPath));

  try {
    discoverAllTests();
  } catch (discErr) {
    console.warn('Discovery refresh notice after create:', discErr.message);
  }

  const hash = computeHash(initialContent);
  const lineCount = initialContent.split(/\r?\n/).length;

  // Record audit log
  try {
    logAuditEvent({
      action: 'CREATE',
      file: `tests/${relative}`,
      category: 'test',
      summary: `Created test spec tests/${relative} (${tmpl.name})`,
      previousContent: '',
      currentContent: initialContent,
      details: {
        lines: lineCount,
        template: tmpl.id,
      },
    });
  } catch (auditErr) {
    console.warn('Audit log write error:', auditErr.message);
  }

  return {
    success: true,
    file: relative,
    fullPath: targetPath,
    templateId: tmpl.id,
    content: initialContent,
    hash,
    lines: initialContent.split(/\r?\n/).length,
  };
}

function getTestTemplates() {
  return TEMPLATES.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
  }));
}

module.exports = {
  readTestFile,
  saveTestFile,
  createTestFile,
  getTestTemplates,
  computeHash,
  resolveAndValidateTestPath,
};
