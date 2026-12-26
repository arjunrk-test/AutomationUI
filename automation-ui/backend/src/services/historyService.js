const fs = require('fs');
const path = require('path');
const { HISTORY_DIR, REPORTS_DIR, LOGS_DIR } = require('../config');
const { getExecutionById, getRecentExecutions } = require('./executionService');

/**
 * Loads execution history records from reports/history/, execution logs, and memory.
 */
function getExecutionHistory() {
  const allRuns = [];

  // 1. Read from reports/history/*.json
  if (fs.existsSync(HISTORY_DIR)) {
    const files = fs.readdirSync(HISTORY_DIR).filter((f) => f.endsWith('.json'));
    for (const f of files) {
      try {
        const content = JSON.parse(fs.readFileSync(path.join(HISTORY_DIR, f), 'utf-8'));
        if (Array.isArray(content.runs)) {
          allRuns.push(...content.runs);
        }
      } catch {}
    }
  }

  // 2. Read from reports/logs/*.json to capture any studio runs or standalone executions
  if (fs.existsSync(LOGS_DIR)) {
    try {
      const logFiles = fs.readdirSync(LOGS_DIR).filter((f) => f.endsWith('.json'));
      for (const f of logFiles) {
        try {
          const logData = JSON.parse(fs.readFileSync(path.join(LOGS_DIR, f), 'utf-8'));
          if (logData && (logData.id || logData.runId)) {
            const hasRunIdInHistory = allRuns.some(
              (r) => (logData.runId && r.runId === logData.runId) || (logData.id && (r.runId === logData.id || r.executionId === logData.id))
            );
            if (!hasRunIdInHistory) {
              allRuns.push({
                runId: logData.runId || logData.id,
                executionId: logData.id,
                runNumber: 0,
                status: logData.status || 'passed',
                totals: logData.totals || { total: 0, passed: 0, failed: 0, flaky: 0, skipped: 0 },
                suites: (logData.suites || []).map((s) =>
                  typeof s === 'string'
                    ? { name: s, status: logData.status || 'passed', total: 0, passed: 0, failed: 0, flaky: 0, skipped: 0, durationMs: logData.durationMs || 0 }
                    : s
                ),
                startTime: logData.startTime || new Date().toISOString(),
                endTime: logData.endTime || logData.startTime || new Date().toISOString(),
                durationMs: logData.durationMs || 0,
                environment: logData.environment || 'QA',
                exitCodes: { [logData.suites?.[0] || 'suite']: logData.exitCode ?? 0 },
                notifications: { email: 'n/a', teams: 'n/a' },
              });
            }
          }
        } catch {}
      }
    } catch {}
  }

  // 3. Include any in-memory active/recent executions
  try {
    const recents = getRecentExecutions ? getRecentExecutions() : [];
    for (const rec of recents) {
      const exists = allRuns.some(
        (r) => (rec.runId && r.runId === rec.runId) || (rec.id && (r.runId === rec.id || r.executionId === rec.id))
      );
      if (!exists) {
        allRuns.push({
          runId: rec.runId || rec.id,
          executionId: rec.id,
          runNumber: 0,
          status: rec.status || 'passed',
          totals: { total: 0, passed: 0, failed: 0, flaky: 0, skipped: 0 },
          suites: (rec.suites || []).map((s) =>
            typeof s === 'string'
              ? { name: s, status: rec.status || 'passed', total: 0, passed: 0, failed: 0, flaky: 0, skipped: 0, durationMs: rec.durationMs || 0 }
              : s
          ),
          startTime: rec.startTime || new Date().toISOString(),
          endTime: rec.endTime || rec.startTime || new Date().toISOString(),
          durationMs: rec.durationMs || 0,
          environment: 'QA',
          exitCodes: { [rec.suites?.[0] || 'suite']: rec.exitCode ?? 0 },
          notifications: { email: 'n/a', teams: 'n/a' },
        });
      }
    }
  } catch {}

  // Deduplicate runs by runId or startTime
  const seen = new Set();
  const uniqueRuns = [];
  for (const run of allRuns) {
    const key = run.runId || `${run.startTime}-${run.runNumber}`;
    if (!seen.has(key)) {
      seen.add(key);
      if (run.executionId) seen.add(run.executionId);

      // Check if execution log stream exists on disk
      const logJson = path.join(LOGS_DIR, `${run.runId}.json`);
      const logTxt = path.join(LOGS_DIR, `${run.runId}.log`);
      const execJson = run.executionId ? path.join(LOGS_DIR, `${run.executionId}.json`) : null;
      run.hasLogs = fs.existsSync(logJson) || fs.existsSync(logTxt) || (execJson && fs.existsSync(execJson));

      uniqueRuns.push(run);
    }
  }

  // Sort newest first
  uniqueRuns.sort((a, b) => new Date(b.startTime || 0).getTime() - new Date(a.startTime || 0).getTime());

  // Aggregate stats
  const totalRuns = uniqueRuns.length;
  const passedRuns = uniqueRuns.filter((r) => r.status === 'passed').length;
  const failedRuns = uniqueRuns.filter((r) => r.status === 'failed').length;
  const latestRun = uniqueRuns[0] || null;

  // Extract unique suites across all runs
  const suitesSet = new Set();
  for (const r of uniqueRuns) {
    for (const s of r.suites || []) {
      if (s && s.name) {
        suitesSet.add(s.name);
      }
    }
  }

  return {
    runs: uniqueRuns,
    totalRuns,
    passedRuns,
    failedRuns,
    passRate: totalRuns > 0 ? Math.round((passedRuns / totalRuns) * 100) : null,
    latestRun,
    availableSuites: Array.from(suitesSet).sort(),
  };
}

/**
 * Retrieves execution stream logs for a specific runId.
 * Checks memory, disk log files, and falls back to history telemetry.
 */
function getRunLogs(runId) {
  if (!runId) return null;

  // 1. Check in-memory/disk via executionService
  const exec = getExecutionById(runId);
  if (exec && exec.logs && exec.logs.length > 0) {
    return {
      runId,
      executionId: exec.id,
      status: exec.status,
      durationMs: exec.durationMs,
      startTime: exec.startTime,
      logs: exec.logs,
      isSynthetic: false,
    };
  }

  // 2. Check reports/logs/${runId}.json
  const jsonPath = path.join(LOGS_DIR, `${runId}.json`);
  if (fs.existsSync(jsonPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
      if (data.logs && data.logs.length > 0) {
        return {
          runId,
          executionId: data.id,
          status: data.status,
          durationMs: data.durationMs,
          startTime: data.startTime,
          logs: data.logs,
          isSynthetic: false,
        };
      }
    } catch {}
  }

  // 3. Check reports/logs/${runId}.log (plain text fallback)
  const logPath = path.join(LOGS_DIR, `${runId}.log`);
  if (fs.existsSync(logPath)) {
    try {
      const text = fs.readFileSync(logPath, 'utf-8');
      const lines = text.split(/\r?\n/).map((line) => ({
        stream: 'stdout',
        line,
        time: new Date().toISOString(),
      }));
      return {
        runId,
        status: 'completed',
        logs: lines,
        isSynthetic: false,
      };
    } catch {}
  }

  // 4. Fallback: Reconstruct structured telemetry from reports/history/*.json
  const history = getExecutionHistory();
  const run = history.runs.find((r) => r.runId === runId);
  if (run) {
    const syntheticLogs = [
      { stream: 'stdout', line: `=== Playwright Execution Summary ===`, time: run.startTime },
      { stream: 'stdout', line: `Run ID: ${run.runId} (${run.status.toUpperCase()})`, time: run.startTime },
      { stream: 'stdout', line: `Environment: ${run.environment || 'QA'}`, time: run.startTime },
      { stream: 'stdout', line: `Duration: ${((run.durationMs || 0) / 1000).toFixed(1)}s`, time: run.startTime },
      { stream: 'stdout', line: `Totals: ${run.totals?.passed ?? 0} passed, ${run.totals?.failed ?? 0} failed (${run.totals?.total ?? 0} total)`, time: run.startTime },
      { stream: 'stdout', line: ``, time: run.startTime },
      { stream: 'stdout', line: `Suites Executed:`, time: run.startTime },
      ...(run.suites || []).map((s) => ({
        stream: 'stdout',
        line: `  ${s.status === 'passed' ? '✓' : '✕'} ${s.name}: ${s.passed}/${s.total} passed in ${((s.durationMs || 0) / 1000).toFixed(1)}s`,
        time: run.startTime,
      })),
      { stream: 'stdout', line: ``, time: run.startTime },
      { stream: 'stdout', line: `Notifications:`, time: run.startTime },
      { stream: 'stdout', line: `  Email: ${run.notifications?.email || 'n/a'}`, time: run.startTime },
      { stream: 'stdout', line: `  Teams: ${run.notifications?.teams || 'n/a'}`, time: run.startTime },
      { stream: 'stdout', line: ``, time: run.startTime },
      { stream: 'stdout', line: `[Note: Raw console stream was not captured for this older run; summary loaded from execution history]`, time: run.startTime },
    ];

    return {
      runId,
      status: run.status,
      durationMs: run.durationMs,
      startTime: run.startTime,
      logs: syntheticLogs,
      isSynthetic: true,
    };
  }

  return null;
}

module.exports = {
  getExecutionHistory,
  getRunLogs,
};
