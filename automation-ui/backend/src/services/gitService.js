const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const { ROOT_DIR, TEST_DIR } = require('../config');
const { isPathContained } = require('../utils/security');

/**
 * Checks if ROOT_DIR is a valid git repository.
 */
function isGitRepo() {
  const gitDir = path.join(ROOT_DIR, '.git');
  return fs.existsSync(gitDir);
}

/**
 * Executes a git command safely in ROOT_DIR without shell.
 */
function runGit(args) {
  if (!isGitRepo()) {
    return { ok: false, error: 'Not a Git repository' };
  }

  try {
    const res = spawnSync('git', args, {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024,
    });

    if (res.status === 0) {
      return { ok: true, stdout: res.stdout || '' };
    }
    return { ok: false, error: res.stderr || 'Git command failed' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Gets the current git status (branch, modified files, untracked files).
 */
function getGitStatus() {
  if (!isGitRepo()) {
    return { isRepo: false, branch: '', files: [], clean: true };
  }

  const res = runGit(['status', '--porcelain', '-b']);
  if (!res.ok) {
    return { isRepo: false, branch: '', files: [], clean: true, error: res.error };
  }

  const lines = res.stdout.split(/\r?\n/).filter(Boolean);
  let branch = '';
  const files = [];

  for (const line of lines) {
    if (line.startsWith('## ')) {
      // Branch header e.g. ## feature/automation-ui...origin/feature/automation-ui
      branch = line.slice(3).split('...')[0].trim();
      continue;
    }

    const statusCode = line.slice(0, 2);
    const filePath = line.slice(3).trim();
    const isTestFile = filePath.startsWith('tests/') || filePath.startsWith('tests\\');

    files.push({
      status: statusCode.trim(),
      file: filePath.replace(/\\/g, '/'),
      isTestFile,
    });
  }

  return {
    isRepo: true,
    branch,
    files,
    clean: files.length === 0,
  };
}

/**
 * Gets the working directory git diff for a specific file.
 */
function getGitDiff(relPath) {
  if (!isGitRepo()) {
    return { isRepo: false, diff: '', hasChanges: false };
  }

  const fullPath = path.resolve(ROOT_DIR, relPath);
  if (!isPathContained(ROOT_DIR, fullPath)) {
    throw new Error('Access denied: File is outside project repository');
  }

  const normalized = path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');
  const res = runGit(['diff', 'HEAD', '--', normalized]);

  if (!res.ok) {
    // If HEAD diff fails (e.g. untracked new file), try plain diff
    const plain = runGit(['diff', '--', normalized]);
    return {
      isRepo: true,
      file: normalized,
      diff: plain.stdout || '',
      hasChanges: (plain.stdout || '').trim().length > 0,
    };
  }

  const diffText = res.stdout || '';
  return {
    isRepo: true,
    file: normalized,
    diff: diffText,
    hasChanges: diffText.trim().length > 0,
  };
}

/**
 * Safely stages and commits specified files with a message.
 */
function commitFiles(files, message) {
  if (!isGitRepo()) {
    throw new Error('Cannot commit: Root project is not a Git repository');
  }

  if (!Array.isArray(files) || files.length === 0) {
    throw new Error('At least one file must be specified to commit');
  }

  if (!message || typeof message !== 'string' || !message.trim()) {
    throw new Error('Commit message is required');
  }

  // Validate each file path
  const sanitizedFiles = [];
  for (const file of files) {
    const full = path.resolve(ROOT_DIR, file);
    if (!isPathContained(ROOT_DIR, full)) {
      throw new Error(`Access denied: Invalid file path "${file}" outside project`);
    }
    sanitizedFiles.push(path.relative(ROOT_DIR, full));
  }

  // Stage files
  const addRes = runGit(['add', ...sanitizedFiles]);
  if (!addRes.ok) {
    throw new Error(`Git add failed: ${addRes.error}`);
  }

  // Commit
  const commitRes = runGit(['commit', '-m', message.trim()]);
  if (!commitRes.ok) {
    throw new Error(`Git commit failed: ${commitRes.error}`);
  }

  return {
    success: true,
    message: message.trim(),
    files: sanitizedFiles,
    output: commitRes.stdout,
  };
}

module.exports = {
  isGitRepo,
  getGitStatus,
  getGitDiff,
  commitFiles,
};
