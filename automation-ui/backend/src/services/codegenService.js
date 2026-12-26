const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { ROOT_DIR, PROJECT_JSON } = require('../config');

const PLAYWRIGHT_CLI = require.resolve('@playwright/test/cli');

let activeCodeGen = null;

/**
 * Reads default application URL from project.json or fallback.
 */
function getDefaultAppUrl() {
  try {
    if (fs.existsSync(PROJECT_JSON)) {
      const data = JSON.parse(fs.readFileSync(PROJECT_JSON, 'utf8'));
      if (data.applicationUrl) return data.applicationUrl;
    }
  } catch {}
  return process.env.BASE_URL || 'http://localhost:3000';
}

/**
 * Launches Playwright CodeGen as an interactive desktop window.
 */
function launchCodeGen(options = {}) {
  if (activeCodeGen && activeCodeGen.running) {
    return {
      success: true,
      alreadyRunning: true,
      message: 'Playwright CodeGen is already running',
      ...activeCodeGen,
    };
  }

  const { url, browser = 'chrome' } = options;
  const targetUrl = (url && typeof url === 'string' && url.trim().length > 0) ? url.trim() : getDefaultAppUrl();

  const args = [PLAYWRIGHT_CLI, 'codegen', targetUrl];
  if (browser === 'edge') {
    args.push('--channel=msedge');
  } else if (browser === 'chrome') {
    args.push('--channel=chrome');
  }

  const child = spawn(process.execPath, args, {
    cwd: ROOT_DIR,
    detached: true,
    stdio: 'ignore',
  });

  child.unref();

  activeCodeGen = {
    running: true,
    pid: child.pid,
    url: targetUrl,
    browser,
    startTime: new Date().toISOString(),
    process: child,
  };

  child.on('close', () => {
    activeCodeGen = null;
  });

  child.on('exit', () => {
    activeCodeGen = null;
  });

  child.on('error', () => {
    activeCodeGen = null;
  });

  return {
    success: true,
    pid: child.pid,
    url: targetUrl,
    browser,
    startTime: activeCodeGen.startTime,
  };
}

/**
 * Returns active CodeGen recording process status.
 */
function getCodeGenStatus() {
  if (!activeCodeGen) {
    return { running: false, pid: null, url: null, browser: null, startTime: null };
  }
  return {
    running: true,
    pid: activeCodeGen.pid,
    url: activeCodeGen.url,
    browser: activeCodeGen.browser,
    startTime: activeCodeGen.startTime,
  };
}

/**
 * Stops active CodeGen process safely.
 */
function stopCodeGen() {
  if (!activeCodeGen) {
    return { success: true, message: 'No CodeGen process is currently running' };
  }

  const pid = activeCodeGen.pid;
  if (pid) {
    if (process.platform === 'win32') {
      try {
        spawn('taskkill', ['/pid', String(pid), '/T', '/F']);
      } catch (err) {
        if (activeCodeGen.process) activeCodeGen.process.kill('SIGKILL');
      }
    } else {
      if (activeCodeGen.process) activeCodeGen.process.kill('SIGTERM');
    }
  }

  activeCodeGen = null;
  return { success: true, message: 'CodeGen process stopped' };
}

module.exports = {
  launchCodeGen,
  getCodeGenStatus,
  stopCodeGen,
};
