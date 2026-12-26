const fs = require('fs');
const path = require('path');
const os = require('os');
const { AUDIT_LOG_FILE } = require('../config');

/**
 * Reads all recorded file audit log entries.
 */
function getAuditLogs() {
  const machineName = os.hostname();
  const currentUser = process.env.USERNAME || process.env.USER || (os.userInfo && os.userInfo().username) || 'localhost';

  if (!fs.existsSync(AUDIT_LOG_FILE)) {
    return {
      machineName,
      currentUser,
      totalLogs: 0,
      logs: [],
    };
  }

  try {
    const raw = fs.readFileSync(AUDIT_LOG_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    const logs = Array.isArray(parsed) ? parsed : [];
    // Sort newest first
    logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return {
      machineName,
      currentUser,
      totalLogs: logs.length,
      logs,
    };
  } catch (err) {
    console.error('Failed to parse audit-log.json:', err.message);
    return {
      machineName,
      currentUser,
      totalLogs: 0,
      logs: [],
    };
  }
}

/**
 * Computes a line-by-line diff comparing previous and current content.
 * Generates additions/deletions counts, unified patch, and previous vs current text.
 */
function generateDiff(prevText = '', currText = '') {
  const pStr = prevText != null ? String(prevText) : '';
  const cStr = currText != null ? String(currText) : '';

  if (pStr === cStr) {
    return {
      patch: 'No textual changes detected.',
      additions: 0,
      deletions: 0,
      previous: pStr,
      current: cStr,
    };
  }

  const prevLines = pStr ? pStr.split(/\r?\n/) : [];
  const currLines = cStr ? cStr.split(/\r?\n/) : [];

  if (prevLines.length === 0 && currLines.length > 0) {
    return {
      patch: `@@ -0,0 +1,${currLines.length} @@\n${currLines.map((l) => `+ ${l}`).join('\n')}`,
      additions: currLines.length,
      deletions: 0,
      previous: '',
      current: cStr,
    };
  }

  if (prevLines.length > 0 && currLines.length === 0) {
    return {
      patch: `@@ -1,${prevLines.length} +0,0 @@\n${prevLines.map((l) => `- ${l}`).join('\n')}`,
      additions: 0,
      deletions: prevLines.length,
      previous: pStr,
      current: '',
    };
  }

  // Fast prefix / suffix line match
  let start = 0;
  while (start < prevLines.length && start < currLines.length && prevLines[start] === currLines[start]) {
    start++;
  }

  let endPrev = prevLines.length - 1;
  let endCurr = currLines.length - 1;
  while (endPrev >= start && endCurr >= start && prevLines[endPrev] === currLines[endCurr]) {
    endPrev--;
    endCurr--;
  }

  const pSlice = prevLines.slice(start, endPrev + 1);
  const cSlice = currLines.slice(start, endCurr + 1);

  // Run LCS on trimmed region
  const dp = Array.from({ length: pSlice.length + 1 }, () => new Int32Array(cSlice.length + 1));
  for (let i = 0; i < pSlice.length; i++) {
    for (let j = 0; j < cSlice.length; j++) {
      if (pSlice[i] === cSlice[j]) {
        dp[i + 1][j + 1] = dp[i][j] + 1;
      } else {
        dp[i + 1][j + 1] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  let i = pSlice.length;
  let j = cSlice.length;
  const ops = [];
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && pSlice[i - 1] === cSlice[j - 1]) {
      ops.push({ type: 'same', line: pSlice[i - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      ops.push({ type: 'add', line: cSlice[j - 1] });
      j--;
    } else {
      ops.push({ type: 'del', line: pSlice[i - 1] });
      i--;
    }
  }
  ops.reverse();

  let additions = 0;
  let deletions = 0;
  const patchLines = [];
  const ctxStart = Math.max(0, start - 2);
  for (let k = ctxStart; k < start; k++) patchLines.push(`  ${prevLines[k]}`);
  for (const op of ops) {
    if (op.type === 'add') {
      additions++;
      patchLines.push(`+ ${op.line}`);
    } else if (op.type === 'del') {
      deletions++;
      patchLines.push(`- ${op.line}`);
    } else {
      patchLines.push(`  ${op.line}`);
    }
  }
  const ctxEnd = Math.min(prevLines.length, endPrev + 1 + 2);
  for (let k = endPrev + 1; k < ctxEnd; k++) patchLines.push(`  ${prevLines[k]}`);

  const patch = `@@ -${ctxStart + 1} +${ctxStart + 1} @@\n${patchLines.join('\n')}`;

  // Cap stored content to 100KB to prevent bloated audit files
  const maxStoredChars = 100000;
  const safePrev =
    pStr.length > maxStoredChars ? pStr.slice(0, maxStoredChars) + '\n[...truncated for storage]' : pStr;
  const safeCurr =
    cStr.length > maxStoredChars ? cStr.slice(0, maxStoredChars) + '\n[...truncated for storage]' : cStr;

  return {
    patch,
    additions,
    deletions,
    previous: safePrev,
    current: safeCurr,
  };
}

/**
 * Appends an audit log event to audit-log.json atomically.
 *
 * @param {Object} event
 * @param {'UPDATE'|'CREATE'|'DELETE'} event.action
 * @param {string} event.file
 * @param {'test'|'utility'|'suite'|'browser-config'|'settings'|'api-flow'} event.category
 * @param {string} event.summary
 * @param {string} [event.previousContent]
 * @param {string} [event.currentContent]
 * @param {Object} [event.diff]
 * @param {Object} [event.details]
 */
function logAuditEvent({
  action = 'UPDATE',
  file,
  category = 'test',
  summary,
  previousContent,
  currentContent,
  diff,
  details = {},
}) {
  const machineName = os.hostname();
  const author = process.env.USERNAME || process.env.USER || (os.userInfo && os.userInfo().username) || 'localhost';
  const now = new Date();

  let computedDiff = null;
  if (diff) {
    computedDiff = diff;
  } else if (previousContent !== undefined || currentContent !== undefined) {
    computedDiff = generateDiff(previousContent || '', currentContent || '');
  }

  const finalDetails = { ...(details || {}) };
  if (computedDiff) {
    finalDetails.additions = computedDiff.additions;
    finalDetails.deletions = computedDiff.deletions;
  }

  const entry = {
    id: `audit_${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: now.toISOString(),
    formattedDate: now.toLocaleString(),
    machineName,
    author,
    action: String(action).toUpperCase(),
    file: String(file).replace(/\\/g, '/'),
    category,
    summary: summary || `${action} ${file}`,
    diff: computedDiff,
    details: finalDetails,
  };

  let existing = [];
  if (fs.existsSync(AUDIT_LOG_FILE)) {
    try {
      const raw = fs.readFileSync(AUDIT_LOG_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) existing = parsed;
    } catch {}
  }

  // Prepend newest entry, cap to 1000 items
  existing.unshift(entry);
  if (existing.length > 1000) {
    existing = existing.slice(0, 1000);
  }

  // Atomic write
  const tempFile = `${AUDIT_LOG_FILE}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tempFile, JSON.stringify(existing, null, 2) + '\n', 'utf-8');
    fs.renameSync(tempFile, AUDIT_LOG_FILE);
  } catch (err) {
    if (fs.existsSync(tempFile)) {
      try { fs.unlinkSync(tempFile); } catch {}
    }
    console.error('Failed to write audit log:', err.message);
  }

  return entry;
}

/**
 * Clears audit logs (used for resets or testing).
 */
function clearAuditLogs() {
  if (fs.existsSync(AUDIT_LOG_FILE)) {
    try {
      fs.unlinkSync(AUDIT_LOG_FILE);
    } catch (err) {
      console.error('Failed to remove audit-log.json:', err.message);
    }
  }
  return { success: true };
}

module.exports = {
  getAuditLogs,
  generateDiff,
  logAuditEvent,
  clearAuditLogs,
};
