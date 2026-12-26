const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const EventEmitter = require('events');
const { ROOT_DIR, TEST_DIR, SUITES_DIR, REPORTS_DIR, LOGS_DIR, SUPPORTED_BROWSERS } = require('../config');
const { isPathContained } = require('../utils/security');
const { isValidSuiteName } = require('./suiteService');

const RUN_SUITE_SCRIPT = path.join(ROOT_DIR, 'scripts', 'run-suite.js');
const PLAYWRIGHT_CLI = require.resolve('@playwright/test/cli');

/**
 * In-memory execution state
 */
let activeExecution = null;
const recentExecutions = [];
const executionEmitter = new EventEmitter();

/**
 * Returns currently active execution or null
 */
function getActiveExecution() {
  return activeExecution;
}

/**
 * Returns list of recent executions
 */
function getRecentExecutions() {
  return [...recentExecutions].reverse().map((e) => ({
    id: e.id,
    runId: e.runId || null,
    status: e.status,
    suites: e.suites,
    options: e.options,
    startTime: e.startTime,
    endTime: e.endTime,
    durationMs: e.durationMs,
    exitCode: e.exitCode,
    errorSummary: e.errorSummary,
    logCount: e.logs ? e.logs.length : (e.logCount || 0),
  }));
}

function loadExecutionFromDisk(id) {
  try {
    const jsonPath = path.join(LOGS_DIR, `${id}.json`);
    if (fs.existsSync(jsonPath)) {
      return JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
    }
  } catch {}
  return null;
}

/**
 * Returns execution by ID or Run ID
 */
function getExecutionById(id) {
  if (activeExecution && (activeExecution.id === id || activeExecution.runId === id)) {
    return activeExecution;
  }
  const found = recentExecutions.find((e) => e.id === id || e.runId === id);
  if (found) {
    if (!found.logs || found.logs.length === 0) {
      const diskData = loadExecutionFromDisk(found.id) || (found.runId && loadExecutionFromDisk(found.runId));
      if (diskData && diskData.logs) {
        found.logs = diskData.logs;
      }
    }
    return found;
  }
  return loadExecutionFromDisk(id);
}

/**
 * Starts a new test execution with single-execution concurrency lock.
 */
function startExecution(options = {}) {
  // 1. Single active execution lock
  if (activeExecution && activeExecution.status === 'running') {
    const error = new Error('Another test execution is currently running');
    error.statusCode = 409;
    error.activeExecutionId = activeExecution.id;
    throw error;
  }

  // 2. Validate suites
  const { suites = [], runAll = false, headed = false, noEmail = true, emailDryRun = false, noTeams = false, teamsDryRun = false, browser = null, grep = null } = options;

  const validSuites = [];
  if (runAll) {
    validSuites.push('--all');
  } else {
    if (!Array.isArray(suites) || suites.length === 0) {
      throw new Error('At least one valid suite must be specified (or select Run All)');
    }
    for (const s of suites) {
      if (!isValidSuiteName(s)) {
        throw new Error(`Invalid suite name format: "${s}"`);
      }
      const suitePath = path.join(SUITES_DIR, `${s}.json`);
      if (!fs.existsSync(suitePath)) {
        throw new Error(`Suite "${s}" does not exist`);
      }
      validSuites.push(s);
    }
  }

  // 3. Build arguments securely
  const args = [...validSuites];

  if (noEmail) {
    args.push('--no-email');
  } else if (emailDryRun) {
    args.push('--email-dry-run');
  }

  if (noTeams) {
    args.push('--no-teams');
  } else if (teamsDryRun) {
    args.push('--teams-dry-run');
  }

  if (headed) {
    args.push('--headed');
  }

  if (browser) {
    if (!SUPPORTED_BROWSERS.includes(browser)) {
      throw new Error(`Unsupported browser "${browser}". Supported: ${SUPPORTED_BROWSERS.join(', ')}`);
    }
    args.push(`--project=${browser}`);
  }

  if (grep && typeof grep === 'string' && grep.trim().length > 0) {
    // Sanitize grep pattern
    const sanitizedGrep = grep.replace(/["\r\n]/g, '').trim();
    if (sanitizedGrep.length > 0) {
      args.push('-g', sanitizedGrep);
    }
  }

  const executionId = `exec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const startTime = new Date().toISOString();

  const execution = {
    id: executionId,
    status: 'running',
    suites: runAll ? ['all'] : suites,
    options: { headed, noEmail, emailDryRun, noTeams, teamsDryRun, browser, grep },
    args,
    startTime,
    endTime: null,
    durationMs: null,
    exitCode: null,
    logs: [],
    process: null,
    isCancelled: false,
    errorSummary: null,
  };

  activeExecution = execution;

  // 4. Spawn child process safely
  const env = { ...process.env };
  if (headed) {
    env.PW_HEADED = '1';
  }

  const child = spawn(process.execPath, [RUN_SUITE_SCRIPT, ...args], {
    cwd: ROOT_DIR,
    env,
    windowsHide: !headed,
  });

  execution.process = child;

  const appendLog = (stream, chunk) => {
    const text = chunk.toString();
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      if (line.length === 0) continue;
      const entry = {
        stream,
        line,
        time: new Date().toISOString(),
      };
      execution.logs.push(entry);
      executionEmitter.emit(`log:${executionId}`, entry);
    }
  };

  child.stdout.on('data', (chunk) => appendLog('stdout', chunk));
  child.stderr.on('data', (chunk) => appendLog('stderr', chunk));

  child.on('error', (err) => {
    appendLog('stderr', `Process error: ${err.message}`);
    finishExecution(execution, 1, 'error', `Failed to start process: ${err.message}`);
  });

  child.on('close', (code) => {
    if (execution.isCancelled) {
      finishExecution(execution, code, 'cancelled', 'Execution was cancelled by the user');
    } else if (code === 0) {
      finishExecution(execution, 0, 'passed');
    } else {
      // Determine if startup failure or test failure
      const determinedStatus = determineFailureStatus(suites, execution.logs);
      finishExecution(execution, code, determinedStatus.status, determinedStatus.errorSummary);
    }
  });

  return {
    id: executionId,
    status: 'running',
    startTime,
    suites: execution.suites,
    args,
  };
}

/**
 * Determines whether non-zero exit was a test failure or framework startup failure.
 */
function determineFailureStatus(suites, logs) {
  // Check if any results.json was written during the run
  let hasTestResults = false;
  for (const s of suites) {
    const resFile = path.join(REPORTS_DIR, s, 'results.json');
    if (fs.existsSync(resFile)) {
      try {
        const stats = fs.statSync(resFile);
        if (Date.now() - stats.mtimeMs < 180000) {
          hasTestResults = true;
          break;
        }
      } catch {}
    }
  }

  if (hasTestResults) {
    return { status: 'failed', errorSummary: 'One or more tests failed in the suite.' };
  }

  // Check logs for pre-flight errors
  const combinedLogs = logs.map((l) => l.line).join('\n');
  if (combinedLogs.includes('lists entries that match no test') || combinedLogs.includes('could not be listed') || combinedLogs.includes('Suite(s) not found')) {
    return { status: 'startup_failed', errorSummary: 'Pre-flight suite validation failed before running tests.' };
  }

  return { status: 'error', errorSummary: 'Execution terminated with errors.' };
}

/**
 * Finalizes execution state and notifies SSE subscribers.
 */
function finishExecution(execution, exitCode, status, errorSummary = null) {
  execution.endTime = new Date().toISOString();
  execution.durationMs = new Date(execution.endTime).getTime() - new Date(execution.startTime).getTime();
  execution.exitCode = exitCode;
  execution.status = status;
  execution.errorSummary = errorSummary;
  execution.process = null;

  // Extract Run ID if present in execution logs (e.g. "Run ID: PROJECT1-20261026-00012")
  let runId = null;
  if (Array.isArray(execution.logs)) {
    for (const entry of execution.logs) {
      const match = entry && entry.line && entry.line.match(/Run ID:\s*([A-Za-z0-9_-]+)/i);
      if (match) {
        runId = match[1];
        break;
      }
    }
  }
  execution.runId = runId;

  // Add to recent executions WITH complete logs
  recentExecutions.push({
    id: execution.id,
    runId: execution.runId || null,
    status: execution.status,
    suites: execution.suites,
    options: execution.options,
    startTime: execution.startTime,
    endTime: execution.endTime,
    durationMs: execution.durationMs,
    exitCode: execution.exitCode,
    errorSummary: execution.errorSummary,
    logCount: execution.logs.length,
    logs: [...execution.logs],
  });

  // Persist execution logs to disk for durability and audit review
  try {
    if (!fs.existsSync(LOGS_DIR)) {
      fs.mkdirSync(LOGS_DIR, { recursive: true });
    }
    const logData = {
      id: execution.id,
      runId: execution.runId || null,
      status: execution.status,
      suites: execution.suites,
      options: execution.options,
      startTime: execution.startTime,
      endTime: execution.endTime,
      durationMs: execution.durationMs,
      exitCode: execution.exitCode,
      errorSummary: execution.errorSummary,
      logs: execution.logs,
    };
    fs.writeFileSync(path.join(LOGS_DIR, `${execution.id}.json`), JSON.stringify(logData, null, 2));
    if (execution.runId) {
      fs.writeFileSync(path.join(LOGS_DIR, `${execution.runId}.json`), JSON.stringify(logData, null, 2));
    }
    const textLog = execution.logs.map((l) => l.line).join('\n');
    fs.writeFileSync(path.join(LOGS_DIR, `${execution.id}.log`), textLog);
    if (execution.runId) {
      fs.writeFileSync(path.join(LOGS_DIR, `${execution.runId}.log`), textLog);
    }
  } catch (err) {
    console.error('Failed to persist execution log to disk:', err);
  }

  if (recentExecutions.length > 30) {
    recentExecutions.shift();
  }

  // Broadcast completion event
  executionEmitter.emit(`end:${execution.id}`, {
    id: execution.id,
    status: execution.status,
    exitCode: execution.exitCode,
    durationMs: execution.durationMs,
    errorSummary: execution.errorSummary,
  });

  if (activeExecution && activeExecution.id === execution.id) {
    activeExecution = null;
  }
}

/**
 * Cancels an active test execution safely using taskkill on Windows.
 */
function cancelExecution(executionId) {
  if (!activeExecution || activeExecution.id !== executionId) {
    throw new Error(`Execution "${executionId}" is not currently running`);
  }

  if (activeExecution.status !== 'running') {
    throw new Error(`Execution "${executionId}" is already finished`);
  }

  activeExecution.isCancelled = true;

  const child = activeExecution.process;
  if (child && child.pid) {
    // Windows process tree kill
    if (process.platform === 'win32') {
      try {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F']);
      } catch (err) {
        child.kill('SIGKILL');
      }
    } else {
      child.kill('SIGTERM');
    }
  }

  return { success: true, message: 'Cancellation signal dispatched' };
}

/**
 * Starts an ad-hoc test execution for a specific spec file and/or specific test title.
 */
function startAdHocExecution(options = {}) {
  // 1. Single active execution lock
  if (activeExecution && activeExecution.status === 'running') {
    const error = new Error('Another test execution is currently running');
    error.statusCode = 409;
    error.activeExecutionId = activeExecution.id;
    throw error;
  }

  const { specFile, testTitle = null, headed = false, browser = 'chrome', trace = false, debug = false } = options;

  if (!specFile || typeof specFile !== 'string') {
    throw new Error('specFile is required (e.g. "paSingleAccountUpdates.spec.js" or "tests/login.spec.js")');
  }

  // Normalize and validate path containment within TEST_DIR
  let cleanRel = specFile.trim().replace(/^tests[/\\]/, '');
  const resolvedPath = path.resolve(TEST_DIR, cleanRel);
  if (!isPathContained(TEST_DIR, resolvedPath) || !fs.existsSync(resolvedPath)) {
    throw new Error(`Spec file not found or path access denied: ${specFile}`);
  }

  const selectedBrowser = browser && SUPPORTED_BROWSERS.includes(browser) ? browser : 'chrome';
  const relFromRoot = path.relative(ROOT_DIR, resolvedPath).replace(/\\/g, '/');

  const args = [PLAYWRIGHT_CLI, 'test', relFromRoot];
  if (testTitle && typeof testTitle === 'string' && testTitle.trim().length > 0) {
    const cleanTitle = testTitle.replace(/["\r\n]/g, '').trim();
    if (cleanTitle.length > 0) {
      args.push('-g', cleanTitle);
    }
  }

  if (headed) {
    args.push('--headed');
  }

  // API tests (tests/api/) run in the "api" project, without a browser
  args.push(`--project=${relFromRoot.startsWith('tests/api/') ? 'api' : selectedBrowser}`);

  if (trace) {
    args.push('--trace=on');
  }

  if (debug) {
    args.push('--debug');
  }

  const executionId = `adhoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const startTime = new Date().toISOString();

  const execution = {
    id: executionId,
    status: 'running',
    type: 'ad-hoc',
    specFile: cleanRel,
    testTitle: testTitle || null,
    suites: [`ad-hoc:${cleanRel}`],
    options: { headed, browser: selectedBrowser, trace, debug, specFile: cleanRel, testTitle },
    args,
    startTime,
    endTime: null,
    durationMs: null,
    exitCode: null,
    logs: [],
    process: null,
    isCancelled: false,
    errorSummary: null,
  };

  activeExecution = execution;

  const env = { ...process.env };
  if (headed) {
    env.PW_HEADED = '1';
  }

  const child = spawn(process.execPath, args, {
    cwd: ROOT_DIR,
    env,
    windowsHide: !headed,
  });

  execution.process = child;

  const appendLog = (stream, chunk) => {
    const text = chunk.toString();
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      if (line.length === 0) continue;
      const entry = {
        stream,
        line,
        time: new Date().toISOString(),
      };
      execution.logs.push(entry);
      executionEmitter.emit(`log:${executionId}`, entry);
    }
  };

  child.stdout.on('data', (chunk) => appendLog('stdout', chunk));
  child.stderr.on('data', (chunk) => appendLog('stderr', chunk));

  child.on('error', (err) => {
    appendLog('stderr', `Process error: ${err.message}`);
    finishExecution(execution, 1, 'error', `Failed to start ad-hoc runner: ${err.message}`);
  });

  child.on('close', (code) => {
    if (execution.isCancelled) {
      finishExecution(execution, code, 'cancelled', 'Execution was cancelled by the user');
    } else if (code === 0) {
      finishExecution(execution, 0, 'passed');
    } else {
      finishExecution(execution, code, 'failed', 'Ad-hoc test run finished with failure(s)');
    }
  });

  return {
    id: executionId,
    status: 'running',
    type: 'ad-hoc',
    specFile: cleanRel,
    testTitle: testTitle || null,
    startTime,
    browser: selectedBrowser,
  };
}

module.exports = {
  getActiveExecution,
  getRecentExecutions,
  getExecutionById,
  startExecution,
  startAdHocExecution,
  cancelExecution,
  executionEmitter,
};
