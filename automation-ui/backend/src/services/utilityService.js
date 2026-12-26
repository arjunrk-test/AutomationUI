const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { UTILITIES_DIR } = require('../config');
const { isPathContained } = require('../utils/security');
const { logAuditEvent } = require('./auditService');

/**
 * Normalizes slashes to forward slashes.
 */
const normalize = (p) => p.replace(/\\/g, '/');

/**
 * Computes a SHA-256 hash of a string.
 */
function computeHash(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Strictly validates that a utility file is safely contained inside UTILITIES_DIR.
 */
function resolveAndValidateUtilityPath(fileName) {
  if (!fileName || typeof fileName !== 'string') {
    throw new Error('Utility file name is required');
  }

  const cleaned = fileName.replace(/^[/\\]+/, '');
  const fullPath = path.resolve(UTILITIES_DIR, cleaned);

  if (!isPathContained(UTILITIES_DIR, fullPath)) {
    throw new Error('Access denied: Target file is outside the utilities directory');
  }

  const ext = path.extname(fullPath).toLowerCase();
  if (ext !== '.js' && ext !== '.ts' && ext !== '.mjs') {
    throw new Error('Access denied: Only JavaScript/TypeScript utility files are permitted');
  }

  const relative = normalize(path.relative(UTILITIES_DIR, fullPath));
  return { fullPath, relative };
}

/**
 * Parses utility files into structured items (locators, actions, constants, URLs) for instant lookup & copy.
 */
function parseUtilityItems(fileName, content) {
  const items = [];
  const lines = content.split(/\r?\n/);

  if (fileName.includes('globalElements')) {
    let currentCategory = 'General Locators';
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Check for section comments e.g. // Login page or // Dashboard
      const commentMatch = line.match(/^\s*\/\/\s*([A-Za-z0-9\s\-_/()]+)$/);
      if (commentMatch && !commentMatch[1].startsWith('@') && !commentMatch[1].includes('Central place')) {
        currentCategory = commentMatch[1].trim();
      }

      // Check for locator property e.g. usernameInput: (page) => ...
      const locatorMatch = line.match(/^\s*([a-zA-Z0-9_$]+)\s*:\s*\((?:page)?\)\s*=>\s*(.+),?$/);
      if (locatorMatch) {
        const name = locatorMatch[1];
        const expr = locatorMatch[2].replace(/,\s*$/, '');
        items.push({
          name,
          type: 'locator',
          file: fileName,
          line: i + 1,
          category: currentCategory,
          expression: expr,
          snippet: `await ELEMENTS.${name}(page).click();`,
          fillSnippet: `await ELEMENTS.${name}(page).fill('value');`,
        });
      }
    }
  } else if (fileName.includes('globalActions')) {
    let currentDoc = '';
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.includes('/**')) {
        currentDoc = '';
      } else if (line.includes('*')) {
        const docLine = line.replace(/^\s*\*\s?/, '').trim();
        if (docLine && !docLine.startsWith('@')) {
          currentDoc = currentDoc ? `${currentDoc} ${docLine}` : docLine;
        }
      }

      const fnMatch = line.match(/^export\s+(?:async\s+)?function\s+([a-zA-Z0-9_$]+)\s*\(([^)]*)\)/);
      if (fnMatch) {
        const name = fnMatch[1];
        const params = fnMatch[2].trim();
        items.push({
          name,
          type: 'action',
          file: fileName,
          line: i + 1,
          category: 'Shared Actions',
          signature: `${name}(${params})`,
          description: currentDoc || 'Shared helper action',
          snippet: `await ${name}(${params ? params.split(',').map((p) => p.trim().split(' ')[0]).join(', ') : ''});`,
        });
        currentDoc = '';
      }
    }
  } else if (fileName.includes('globalConstants')) {
    let currentCategory = 'Constants';
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const commentMatch = line.match(/^\s*\/\/\s*([A-Za-z0-9\s\-_/()]+)$/);
      if (commentMatch && !commentMatch[1].startsWith('@') && !commentMatch[1].includes('Central place')) {
        currentCategory = commentMatch[1].trim();
      }

      const constMatch = line.match(/^\s*([a-zA-Z0-9_$]+)\s*:\s*(['"`].*?['"`]|\d+),?$/);
      if (constMatch) {
        const name = constMatch[1];
        let val = constMatch[2];
        if (val.endsWith(',')) val = val.slice(0, -1);
        items.push({
          name,
          type: 'constant',
          file: fileName,
          line: i + 1,
          category: currentCategory,
          value: val.replace(/^['"`]|['"`]$/g, ''),
          snippet: `CONSTANTS.${name}`,
        });
      }
    }
  } else if (fileName.includes('globalUrl')) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const urlMatch = line.match(/^\s*([a-zA-Z0-9_$]+)\s*:\s*(.+),?$/);
      if (urlMatch && !line.includes('export const URLS')) {
        const name = urlMatch[1];
        items.push({
          name,
          type: 'url',
          file: fileName,
          line: i + 1,
          category: 'Application URLs',
          expression: urlMatch[2].replace(/,\s*$/, ''),
          snippet: `await page.goto(URLS.${name});`,
        });
      }
    }
  }

  return items;
}

/**
 * Lists all utility files and structured catalog data.
 */
function listUtilities() {
  if (!fs.existsSync(UTILITIES_DIR)) {
    return { files: [], totalLocators: 0, totalActions: 0, totalConstants: 0 };
  }

  const entries = fs.readdirSync(UTILITIES_DIR);
  const files = [];
  let totalLocators = 0;
  let totalActions = 0;
  let totalConstants = 0;

  const categoryMap = {
    'globalElements.js': 'Elements & Locators',
    'globalActions.js': 'Shared Helper Actions',
    'globalConstants.js': 'Central Constants & Data',
    'globalUrl.js': 'Application URLs & Navigation',
    'globalApi.js': 'REST API Helpers',
    'browserPlan.js': 'Browser Execution Plan',
    'jsonCompare.js': 'JSON Comparison Utility',
    'pdfCompare.js': 'PDF Comparison Engine',
    'imageCompare.js': 'Screenshot & Image Comparison Engine',
  };

  for (const entry of entries) {
    const fullPath = path.join(UTILITIES_DIR, entry);
    const stat = fs.statSync(fullPath);
    if (!stat.isFile() || (!entry.endsWith('.js') && !entry.endsWith('.ts'))) continue;

    const content = fs.readFileSync(fullPath, 'utf8');
    const items = parseUtilityItems(entry, content);

    const locators = items.filter((i) => i.type === 'locator').length;
    const actions = items.filter((i) => i.type === 'action').length;
    const constants = items.filter((i) => i.type === 'constant' || i.type === 'url').length;

    totalLocators += locators;
    totalActions += actions;
    totalConstants += constants;

    files.push({
      file: entry,
      name: entry,
      sizeBytes: stat.size,
      lines: content.split(/\r?\n/).length,
      category: categoryMap[entry] || 'Utility Module',
      mtime: stat.mtime.toISOString(),
      itemsCount: items.length,
      items,
    });
  }

  // Sort files with primary files first
  const order = ['globalElements.js', 'globalActions.js', 'globalConstants.js', 'globalUrl.js', 'globalApi.js', 'browserPlan.js', 'jsonCompare.js', 'pdfCompare.js', 'imageCompare.js'];
  files.sort((a, b) => {
    const idxA = order.indexOf(a.file);
    const idxB = order.indexOf(b.file);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.file.localeCompare(b.file);
  });

  return {
    files,
    totalFiles: files.length,
    totalLocators,
    totalActions,
    totalConstants,
  };
}

/**
 * Reads a single utility file.
 */
function readUtilityFile(fileName) {
  const { fullPath, relative } = resolveAndValidateUtilityPath(fileName);

  if (!fs.existsSync(fullPath)) {
    const err = new Error(`Utility file not found: utilities/${relative}`);
    err.statusCode = 404;
    throw err;
  }

  const stat = fs.statSync(fullPath);
  const content = fs.readFileSync(fullPath, 'utf8');
  const hash = computeHash(content);

  return {
    file: relative,
    fullPath,
    content,
    hash,
    mtime: stat.mtime.toISOString(),
    sizeBytes: stat.size,
    lines: content.split(/\r?\n/).length,
  };
}

/**
 * Saves modifications to a utility file atomically with hash conflict protection.
 */
function saveUtilityFile(fileName, newContent, expectedHash) {
  if (typeof newContent !== 'string') {
    throw new Error('New content string is required');
  }

  const { fullPath, relative } = resolveAndValidateUtilityPath(fileName);

  if (!fs.existsSync(fullPath)) {
    const err = new Error(`Utility file not found: utilities/${relative}`);
    err.statusCode = 404;
    throw err;
  }

  const currentContent = fs.readFileSync(fullPath, 'utf8');
  const currentHash = computeHash(currentContent);

  // Optimistic concurrency check
  if (expectedHash && currentHash !== expectedHash) {
    const err = new Error('Conflict detected: Utility file has been modified on disk by another process');
    err.statusCode = 409;
    err.currentContent = currentContent;
    err.currentHash = currentHash;
    throw err;
  }

  // Atomic write
  const tmpPath = `${fullPath}.tmp.${Date.now()}`;
  fs.writeFileSync(tmpPath, newContent, 'utf8');
  fs.renameSync(tmpPath, fullPath);

  const updatedStat = fs.statSync(fullPath);
  const newHash = computeHash(newContent);
  const lineCount = newContent.split(/\r?\n/).length;

  // Record audit log
  try {
    logAuditEvent({
      action: 'UPDATE',
      file: `utilities/${relative}`,
      category: 'utility',
      summary: `Updated utilities/${relative} (${lineCount} lines)`,
      previousContent: currentContent,
      currentContent: newContent,
      details: {
        lines: lineCount,
        sizeBytes: updatedStat.size,
      },
    });
  } catch (auditErr) {
    console.warn('Audit log write error:', auditErr.message);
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
 * Appends a new locator, action, constant, or URL to the appropriate utility file safely.
 */
function addUtilityItem(payload) {
  const { itemType, name } = payload;
  if (!name || typeof name !== 'string') {
    throw new Error('Item name is required');
  }

  const cleanName = name.trim();
  if (!/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(cleanName)) {
    throw new Error('Invalid identifier name. Use only letters, numbers, underscores, and dollar signs, starting with a letter.');
  }

  if (itemType === 'locator') {
    const { expression, category } = payload;
    if (!expression || typeof expression !== 'string') {
      throw new Error('Locator expression is required (e.g. page.getByRole(...))');
    }

    const { fullPath } = resolveAndValidateUtilityPath('globalElements.js');
    const content = fs.readFileSync(fullPath, 'utf8');

    // Check if locator already exists
    const regex = new RegExp(`^\\s*${cleanName}\\s*:`, 'm');
    if (regex.test(content)) {
      const err = new Error(`Locator "${cleanName}" already exists in globalElements.js`);
      err.statusCode = 409;
      throw err;
    }

    // Find the closing brace of export const ELEMENTS = { ... };
    const closeIndex = content.lastIndexOf('};');
    if (closeIndex === -1) {
      throw new Error('Could not locate closing "};" in globalElements.js');
    }

    const cleanCategory = (category && category.trim()) || 'Custom Locators';
    const newEntry = `  // ${cleanCategory}\n  /** @param {Page} page */\n  ${cleanName}: (page) => ${expression.trim().replace(/;$/, '').replace(/,$/, '')},\n\n`;

    const updatedContent = content.slice(0, closeIndex) + newEntry + content.slice(closeIndex);
    saveUtilityFile('globalElements.js', updatedContent);

    return {
      success: true,
      file: 'globalElements.js',
      itemType: 'locator',
      name: cleanName,
      category: cleanCategory,
      snippet: `await ELEMENTS.${cleanName}(page).click();`,
    };
  }

  if (itemType === 'action') {
    const { params = ['page'], description, body } = payload;
    const { fullPath } = resolveAndValidateUtilityPath('globalActions.js');
    const content = fs.readFileSync(fullPath, 'utf8');

    // Check if action already exists
    const fnRegex = new RegExp(`export\\s+(?:async\\s+)?function\\s+${cleanName}\\s*\\(`, 'm');
    if (fnRegex.test(content)) {
      const err = new Error(`Action function "${cleanName}" already exists in globalActions.js`);
      err.statusCode = 409;
      throw err;
    }

    const paramList = Array.isArray(params)
      ? params
      : String(params)
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean);
    const paramStr = paramList.join(', ');
    const descText = description ? description.trim() : `Helper action: ${cleanName}`;
    const jsDocParams = paramList.map((p) => ` * @param {any} ${p}`).join('\n');

    const defaultBody = body && body.trim() ? body.trim() : `  // Add action steps\n  // e.g. await ELEMENTS.exampleButton(page).click();`;

    const newFunction = `\n/**\n * ${descText}\n${jsDocParams}\n */\nexport async function ${cleanName}(${paramStr}) {\n${defaultBody}\n}\n`;

    const updatedContent = content.trimEnd() + '\n' + newFunction;
    saveUtilityFile('globalActions.js', updatedContent);

    return {
      success: true,
      file: 'globalActions.js',
      itemType: 'action',
      name: cleanName,
      signature: `${cleanName}(${paramStr})`,
      snippet: `await ${cleanName}(${paramStr});`,
    };
  }

  if (itemType === 'constant') {
    const { value, category } = payload;
    if (value === undefined || value === null) {
      throw new Error('Constant value is required');
    }

    const { fullPath } = resolveAndValidateUtilityPath('globalConstants.js');
    const content = fs.readFileSync(fullPath, 'utf8');

    const regex = new RegExp(`^\\s*${cleanName}\\s*:`, 'm');
    if (regex.test(content)) {
      const err = new Error(`Constant "${cleanName}" already exists in globalConstants.js`);
      err.statusCode = 409;
      throw err;
    }

    const closeIndex = content.lastIndexOf('};');
    if (closeIndex === -1) {
      throw new Error('Could not locate closing "};" in globalConstants.js');
    }

    const cleanCategory = (category && category.trim()) || 'Custom Constants';
    const formattedValue = typeof value === 'number' || typeof value === 'boolean' ? String(value) : JSON.stringify(value);
    const newEntry = `  // ${cleanCategory}\n  ${cleanName}: ${formattedValue},\n\n`;

    const updatedContent = content.slice(0, closeIndex) + newEntry + content.slice(closeIndex);
    saveUtilityFile('globalConstants.js', updatedContent);

    return {
      success: true,
      file: 'globalConstants.js',
      itemType: 'constant',
      name: cleanName,
      category: cleanCategory,
      value,
      snippet: `CONSTANTS.${cleanName}`,
    };
  }

  if (itemType === 'url') {
    const { pathValue } = payload;
    if (!pathValue || typeof pathValue !== 'string') {
      throw new Error('URL path value is required (e.g. /p/Dashboard or ${BASE_URL}/...)');
    }

    const { fullPath } = resolveAndValidateUtilityPath('globalUrl.js');
    const content = fs.readFileSync(fullPath, 'utf8');

    const regex = new RegExp(`^\\s*${cleanName}\\s*:`, 'm');
    if (regex.test(content)) {
      const err = new Error(`URL key "${cleanName}" already exists in globalUrl.js`);
      err.statusCode = 409;
      throw err;
    }

    const closeIndex = content.lastIndexOf('};');
    if (closeIndex === -1) {
      throw new Error('Could not locate closing "};" in globalUrl.js');
    }

    let formattedUrl = pathValue.trim();
    if (!formattedUrl.startsWith('`') && !formattedUrl.startsWith("'") && !formattedUrl.startsWith('"')) {
      if (formattedUrl.includes('${')) {
        formattedUrl = `\`${formattedUrl}\``;
      } else {
        formattedUrl = `'${formattedUrl}'`;
      }
    }

    const newEntry = `  ${cleanName}: ${formattedUrl},\n`;
    const updatedContent = content.slice(0, closeIndex) + newEntry + content.slice(closeIndex);
    saveUtilityFile('globalUrl.js', updatedContent);

    return {
      success: true,
      file: 'globalUrl.js',
      itemType: 'url',
      name: cleanName,
      snippet: `await page.goto(URLS.${cleanName});`,
    };
  }

  throw new Error(`Unsupported item type: ${itemType}. Must be locator, action, constant, or url.`);
}

module.exports = {
  resolveAndValidateUtilityPath,
  listUtilities,
  readUtilityFile,
  saveUtilityFile,
  parseUtilityItems,
  addUtilityItem,
};

