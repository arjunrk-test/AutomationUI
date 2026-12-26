const fs = require('fs');
const path = require('path');
const { PROJECT_JSON, ENV_LOCAL } = require('../config');
const { logAuditEvent } = require('./auditService');

/**
 * Parses .env.local safely and returns key presence status without revealing values.
 */
function getEnvSecretsStatus() {
  if (!fs.existsSync(ENV_LOCAL)) {
    return {
      exists: false,
      variables: {},
    };
  }

  const variables = {};
  try {
    const lines = fs.readFileSync(ENV_LOCAL, 'utf-8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        const value = trimmed.slice(eqIdx + 1).trim();
        variables[key] = {
          isConfigured: value.length > 0,
        };
      }
    }
  } catch (err) {
    return { exists: true, error: err.message, variables: {} };
  }

  return {
    exists: true,
    variables,
  };
}

/**
 * Loads project configuration from project.json safely.
 */
function getProjectSettings() {
  if (!fs.existsSync(PROJECT_JSON)) {
    return {
      projectName: 'My Project',
      environment: 'QA',
      applicationUrl: '',
    };
  }

  try {
    const content = JSON.parse(fs.readFileSync(PROJECT_JSON, 'utf-8'));
    return content;
  } catch (err) {
    throw new Error(`Failed to read project.json: ${err.message}`);
  }
}

/**
 * Updates safe project settings in project.json.
 * Validates fields and prevents modifying or injecting secrets.
 */
function updateProjectSettings(updates) {
  if (!updates || typeof updates !== 'object') {
    throw new Error('Settings update must be an object');
  }

  const current = getProjectSettings();

  // Allow updating only safe metadata fields
  const safeKeys = ['projectName', 'description', 'team', 'environment', 'applicationUrl'];
  for (const key of safeKeys) {
    if (updates[key] !== undefined && typeof updates[key] === 'string') {
      current[key] = updates[key].trim();
    }
  }

  // Safe email updates
  if (updates.email && typeof updates.email === 'object') {
    current.email = current.email || {};
    if (typeof updates.email.enabled === 'boolean') current.email.enabled = updates.email.enabled;
    if (typeof updates.email.sendOn === 'string') current.email.sendOn = updates.email.sendOn;
    if (Array.isArray(updates.email.to)) {
      current.email.to = updates.email.to.map((e) => String(e).trim()).filter(Boolean);
    }
  }

  // Safe teams updates
  if (updates.teams && typeof updates.teams === 'object') {
    current.teams = current.teams || {};
    if (typeof updates.teams.enabled === 'boolean') current.teams.enabled = updates.teams.enabled;
  }

  let previousContent = '';
  if (fs.existsSync(PROJECT_JSON)) {
    try { previousContent = fs.readFileSync(PROJECT_JSON, 'utf8'); } catch {}
  }
  const currentContent = JSON.stringify(current, null, 2) + '\n';

  // Atomic write
  const tempFile = `${PROJECT_JSON}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tempFile, currentContent, 'utf-8');
    fs.renameSync(tempFile, PROJECT_JSON);
  } catch (err) {
    if (fs.existsSync(tempFile)) {
      try { fs.unlinkSync(tempFile); } catch {}
    }
    throw new Error(`Failed to save project settings: ${err.message}`);
  }

  // Record audit log
  try {
    logAuditEvent({
      action: 'UPDATE',
      file: 'project.json',
      category: 'settings',
      summary: `Updated project configuration (${current.projectName || 'My Project'})`,
      previousContent,
      currentContent,
      details: {
        projectName: current.projectName,
        environment: current.environment,
        team: current.team,
      },
    });
  } catch (auditErr) {
    console.warn('Audit log write error:', auditErr.message);
  }

  return current;
}

/**
 * Reads all environment variables from .env.local with their keys, values, and comments.
 */
function getEnvVariables() {
  if (!fs.existsSync(ENV_LOCAL)) {
    return {
      exists: false,
      variables: [],
    };
  }

  const variables = [];
  try {
    const lines = fs.readFileSync(ENV_LOCAL, 'utf-8').split(/\r?\n/);
    let currentComment = '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        currentComment = '';
        continue;
      }
      if (trimmed.startsWith('#')) {
        const commentText = trimmed.replace(/^#+\s*/, '');
        currentComment = currentComment ? `${currentComment} | ${commentText}` : commentText;
        continue;
      }
      const eqIdx = line.indexOf('=');
      if (eqIdx !== -1) {
        const key = line.slice(0, eqIdx).trim();
        const value = line.slice(eqIdx + 1);
        variables.push({
          key,
          value,
          isConfigured: value.trim().length > 0,
          comment: currentComment || undefined,
        });
        currentComment = '';
      }
    }
  } catch (err) {
    return { exists: true, error: err.message, variables: [] };
  }

  return {
    exists: true,
    variables,
  };
}

/**
 * Saves (adds or edits) an environment variable in .env.local and logs an audit event.
 */
function saveEnvVariable({ key, value, originalKey }) {
  const keyRegex = /^[A-Za-z_][A-Za-z0-9_]*$/;
  if (!key || typeof key !== 'string' || !keyRegex.test(key.trim())) {
    throw new Error('Variable name must start with a letter or underscore and contain only alphanumeric characters and underscores (e.g. API_KEY).');
  }

  const cleanKey = key.trim();
  const cleanOriginalKey = originalKey && typeof originalKey === 'string' ? originalKey.trim() : null;
  const cleanValue = typeof value === 'string' ? value.replace(/[\r\n]+/g, ' ') : String(value ?? '');

  let rawContent = '';
  if (fs.existsSync(ENV_LOCAL)) {
    try {
      rawContent = fs.readFileSync(ENV_LOCAL, 'utf-8');
    } catch (err) {
      throw new Error(`Failed to read .env.local: ${err.message}`);
    }
  }

  const lines = rawContent.length > 0 ? rawContent.split(/\r?\n/) : [];

  // Check if renaming and target key already exists
  if (cleanOriginalKey && cleanOriginalKey !== cleanKey) {
    const keyExists = lines.some((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return false;
      const eqIdx = line.indexOf('=');
      return eqIdx !== -1 && line.slice(0, eqIdx).trim() === cleanKey;
    });
    if (keyExists) {
      throw new Error(`Cannot rename to "${cleanKey}" because a variable with that name already exists in .env.local.`);
    }
  }

  const targetKey = cleanOriginalKey || cleanKey;
  let replaced = false;
  let prevVal = null;

  const updatedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return line;
    const eqIdx = line.indexOf('=');
    if (eqIdx !== -1) {
      const k = line.slice(0, eqIdx).trim();
      if (k === targetKey) {
        replaced = true;
        prevVal = line.slice(eqIdx + 1);
        return `${cleanKey}=${cleanValue}`;
      }
    }
    return line;
  });

  if (!replaced) {
    if (updatedLines.length > 0 && updatedLines[updatedLines.length - 1].trim() !== '') {
      updatedLines.push('');
    }
    updatedLines.push(`${cleanKey}=${cleanValue}`);
  }

  const newRawContent = updatedLines.join('\n') + (updatedLines[updatedLines.length - 1] === '' ? '' : '\n');

  // Atomic write to .env.local
  const tempFile = `${ENV_LOCAL}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tempFile, newRawContent, 'utf-8');
    fs.renameSync(tempFile, ENV_LOCAL);
  } catch (err) {
    if (fs.existsSync(tempFile)) {
      try { fs.unlinkSync(tempFile); } catch {}
    }
    throw new Error(`Failed to save .env.local: ${err.message}`);
  }

  // Update runtime environment
  process.env[cleanKey] = cleanValue;
  if (cleanOriginalKey && cleanOriginalKey !== cleanKey) {
    delete process.env[cleanOriginalKey];
  }

  // Masked audit content generation
  const isUpdate = replaced && (cleanOriginalKey || prevVal !== null);
  const action = isUpdate ? 'UPDATE' : 'CREATE';

  const makeMaskedEnv = (linesList, modifiedKey, isBefore) => {
    return linesList
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return line;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) return line;
        const k = line.slice(0, eqIdx).trim();
        const v = line.slice(eqIdx + 1).trim();
        if (isUpdate && k === targetKey && isBefore) {
          return `${k}=${v ? '•••••••• (previous)' : '(empty)'}`;
        }
        if (isUpdate && k === cleanKey && !isBefore) {
          return `${cleanKey}=${cleanValue.trim() ? '•••••••• (updated)' : '(empty)'}`;
        }
        return `${k}=${v ? '••••••••' : ''}`;
      })
      .join('\n');
  };

  const maskedPrev = isUpdate ? makeMaskedEnv(lines, targetKey, true) : rawContent ? makeMaskedEnv(lines, targetKey, false) : '';
  const maskedCurr = makeMaskedEnv(updatedLines, cleanKey, false);

  const summary = isUpdate
    ? (cleanOriginalKey && cleanOriginalKey !== cleanKey
        ? `Renamed environment variable ${cleanOriginalKey} to ${cleanKey} in .env.local`
        : `Updated environment variable ${cleanKey} in .env.local`)
    : `Added new environment variable ${cleanKey} to .env.local`;

  try {
    logAuditEvent({
      action,
      file: '.env.local',
      category: 'settings',
      summary,
      previousContent: maskedPrev,
      currentContent: maskedCurr,
      details: {
        key: cleanKey,
        originalKey: cleanOriginalKey || null,
        action,
        isConfigured: cleanValue.trim().length > 0,
      },
    });
  } catch (auditErr) {
    console.warn('Audit log write error for .env.local:', auditErr.message);
  }

  return {
    key: cleanKey,
    value: cleanValue,
    isConfigured: cleanValue.trim().length > 0,
  };
}

/**
 * Deletes an environment variable from .env.local and logs an audit event.
 */
function deleteEnvVariable(key) {
  if (!key || typeof key !== 'string') {
    throw new Error('Key parameter is required.');
  }

  const cleanKey = key.trim();
  if (!fs.existsSync(ENV_LOCAL)) {
    throw new Error('.env.local file does not exist.');
  }

  const rawContent = fs.readFileSync(ENV_LOCAL, 'utf-8');
  const lines = rawContent.split(/\r?\n/);

  let found = false;
  const updatedLines = lines.filter((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return true;
    const eqIdx = line.indexOf('=');
    if (eqIdx !== -1) {
      const k = line.slice(0, eqIdx).trim();
      if (k === cleanKey) {
        found = true;
        return false;
      }
    }
    return true;
  });

  if (!found) {
    throw new Error(`Variable "${cleanKey}" not found in .env.local.`);
  }

  const newRawContent = updatedLines.join('\n');

  // Atomic write
  const tempFile = `${ENV_LOCAL}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tempFile, newRawContent, 'utf-8');
    fs.renameSync(tempFile, ENV_LOCAL);
  } catch (err) {
    if (fs.existsSync(tempFile)) {
      try { fs.unlinkSync(tempFile); } catch {}
    }
    throw new Error(`Failed to update .env.local: ${err.message}`);
  }

  delete process.env[cleanKey];

  // Masked audit content
  const maskLines = (lList) =>
    lList
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return line;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) return line;
        const k = line.slice(0, eqIdx).trim();
        const v = line.slice(eqIdx + 1).trim();
        return `${k}=${v ? '••••••••' : ''}`;
      })
      .join('\n');

  try {
    logAuditEvent({
      action: 'DELETE',
      file: '.env.local',
      category: 'settings',
      summary: `Deleted environment variable ${cleanKey} from .env.local`,
      previousContent: maskLines(lines),
      currentContent: maskLines(updatedLines),
      details: {
        key: cleanKey,
        action: 'DELETE',
      },
    });
  } catch (auditErr) {
    console.warn('Audit log write error for delete .env.local:', auditErr.message);
  }

  return { success: true, key: cleanKey };
}

module.exports = {
  getEnvSecretsStatus,
  getProjectSettings,
  updateProjectSettings,
  getEnvVariables,
  saveEnvVariable,
  deleteEnvVariable,
};
