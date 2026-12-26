const fs = require('fs');
const path = require('path');
const { BROWSERS_FILE, SUPPORTED_BROWSERS } = require('../config');
const { logAuditEvent } = require('./auditService');

/**
 * Loads and returns the browser plan from test-plans/browsers.json.
 */
function loadBrowserConfig() {
  if (!fs.existsSync(BROWSERS_FILE)) {
    return {
      defaultBrowsers: ['chrome'],
      tests: {},
    };
  }

  try {
    const raw = fs.readFileSync(BROWSERS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      defaultBrowsers: Array.isArray(parsed.defaultBrowsers) ? parsed.defaultBrowsers : ['chrome'],
      tests: typeof parsed.tests === 'object' && parsed.tests !== null ? parsed.tests : {},
    };
  } catch (err) {
    throw new Error(`Failed to parse ${BROWSERS_FILE}: ${err.message}`);
  }
}

/**
 * Validates a browser configuration object against schema and supported browsers.
 */
function validateBrowserConfig(config) {
  if (!config || typeof config !== 'object') {
    return { valid: false, error: 'Configuration must be a JSON object' };
  }

  // defaultBrowsers validation
  if (!Array.isArray(config.defaultBrowsers)) {
    return { valid: false, error: 'defaultBrowsers must be an array' };
  }

  for (const b of config.defaultBrowsers) {
    if (!SUPPORTED_BROWSERS.includes(b)) {
      return {
        valid: false,
        error: `Invalid browser "${b}" in defaultBrowsers. Supported: ${SUPPORTED_BROWSERS.join(', ')}`,
      };
    }
  }

  // tests mapping validation
  if (config.tests !== undefined) {
    if (typeof config.tests !== 'object' || config.tests === null || Array.isArray(config.tests)) {
      return { valid: false, error: 'tests must be an object of title -> browser array' };
    }

    for (const [title, browsers] of Object.entries(config.tests)) {
      if (!title || typeof title !== 'string' || title.trim().length === 0) {
        return { valid: false, error: 'Test title keys must be non-empty strings' };
      }
      if (!Array.isArray(browsers) || browsers.length === 0) {
        return { valid: false, error: `Test "${title}" must specify a non-empty array of browsers` };
      }
      for (const b of browsers) {
        if (!SUPPORTED_BROWSERS.includes(b)) {
          return {
            valid: false,
            error: `Invalid browser "${b}" for test "${title}". Supported: ${SUPPORTED_BROWSERS.join(', ')}`,
          };
        }
      }
    }
  }

  return { valid: true };
}

/**
 * Safely saves browser configuration with schema validation, backup, and atomic write.
 */
function saveBrowserConfig(config) {
  const validation = validateBrowserConfig(config);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const cleanConfig = {
    defaultBrowsers: config.defaultBrowsers,
    tests: config.tests || {},
  };

  const jsonString = JSON.stringify(cleanConfig, null, 2) + '\n';
  const dir = path.dirname(BROWSERS_FILE);
  fs.mkdirSync(dir, { recursive: true });

  let previousContent = '';
  if (fs.existsSync(BROWSERS_FILE)) {
    try { previousContent = fs.readFileSync(BROWSERS_FILE, 'utf8'); } catch {}
  }

  // Write to temp file atomically
  const tempFile = `${BROWSERS_FILE}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tempFile, jsonString, 'utf-8');
    fs.renameSync(tempFile, BROWSERS_FILE);
  } catch (err) {
    if (fs.existsSync(tempFile)) {
      try { fs.unlinkSync(tempFile); } catch {}
    }
    throw new Error(`Failed to atomically save browser configuration: ${err.message}`);
  }

  // Record audit log
  try {
    logAuditEvent({
      action: 'UPDATE',
      file: 'test-plans/browsers.json',
      category: 'browser-config',
      summary: `Updated browser configuration (${cleanConfig.defaultBrowsers.join(', ')})`,
      previousContent,
      currentContent: jsonString,
      details: {
        defaultBrowsers: cleanConfig.defaultBrowsers,
        overridesCount: Object.keys(cleanConfig.tests).length,
      },
    });
  } catch (auditErr) {
    console.warn('Audit log write error:', auditErr.message);
  }

  return cleanConfig;
}

module.exports = {
  loadBrowserConfig,
  validateBrowserConfig,
  saveBrowserConfig,
  SUPPORTED_BROWSERS,
};
