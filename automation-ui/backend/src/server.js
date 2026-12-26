const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const { PORT, HOST, ROOT_DIR, REPORTS_DIR, PLAYWRIGHT_REPORT_DIR } = require('./config');
const { hostAndOriginValidator, isPathContained } = require('./utils/security');
const { discoverAllTests } = require('./services/testDiscovery');
const { loadBrowserConfig, saveBrowserConfig } = require('./services/browserConfig');
const { listSuites, getSuite, saveSuite, deleteSuite } = require('./services/suiteService');
const {
  getActiveExecution,
  getRecentExecutions,
  getExecutionById,
  startExecution,
  startAdHocExecution,
  cancelExecution,
  executionEmitter,
} = require('./services/executionService');
const { listReports, resolveReportPath } = require('./services/reportService');
const { getExecutionHistory, getRunLogs } = require('./services/historyService');
const {
  getEnvSecretsStatus,
  getProjectSettings,
  updateProjectSettings,
  getEnvVariables,
  saveEnvVariable,
  deleteEnvVariable,
} = require('./services/settingsService');
const {
  readTestFile,
  saveTestFile,
  createTestFile,
  getTestTemplates,
} = require('./services/testFileService');
const {
  getInstalledEditors,
  launchEditor,
  setSavedDefaultEditor,
} = require('./services/editorDiscoveryService');
const {
  getCodeServerStatus,
  startCodeServer,
  stopCodeServer,
} = require('./services/codeServerService');
const {
  getGitStatus,
  getGitDiff,
  commitFiles,
} = require('./services/gitService');
const {
  listUtilities,
  readUtilityFile,
  saveUtilityFile,
  addUtilityItem,
} = require('./services/utilityService');
const {
  launchCodeGen,
  getCodeGenStatus,
  stopCodeGen,
} = require('./services/codegenService');
const {
  listApiFlows,
  getApiFlow,
  saveApiFlow,
  getAvailableSteps,
  runApiFlow,
} = require('./services/apiFlowService');
const { getAuditLogs, clearAuditLogs } = require('./services/auditService');
const {
  getJenkinsConfig,
  saveJenkinsConfig,
  testJenkinsConnection,
  getJenkinsJobs,
  getJenkinsBuilds,
  triggerJenkinsBuild,
  getJenkinsConsoleLog,
  getJenkinsfileData,
  saveJenkinsfile,
  runLocalCiSimulation,
  getSimulationStatus,
  ciManager,
} = require('./services/jenkinsService');
const {
  listUploadedFiles,
  getParsedFileContent,
  resolveSafeFilePath,
  deleteUploadedFile,
  openInDesktopApp,
  upload,
} = require('./services/fileUploadService');
const {
  listPdfTemplates,
  runPdfComparison,
  getCachedDiffImage,
  getCachedPdfPageImage,
} = require('./services/pdfComparisonService');
const {
  listExcelTemplates,
  runExcelComparison,
} = require('./services/excelComparisonService');
const {
  listWordTemplates,
  runWordComparison,
} = require('./services/wordComparisonService');
const {
  listImageTemplates,
  runImageComparison,
  getCachedImageDiff,
} = require('./services/imageComparisonService');
const { terminalService } = require('./services/terminalService');
const { setupTerminalWebSocket } = require('./services/terminalWebSocket');
const mcpService = require('./services/mcpService');
const multer = require('multer');
const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 2 },
});
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 2 },
});
const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 2 },
});
const wordUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 2 },
});

const app = express();

// Security middlewares
app.use(express.json());
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON payload' });
  }
  next(err);
});
app.use(
  cors({
    origin: [/^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/],
    credentials: true,
  })
);
app.use(hostAndOriginValidator);

/** The installed Playwright version, or '' when dependencies are missing. */
function getPlaywrightVersion() {
  try {
    return require(require.resolve('@playwright/test/package.json', { paths: [ROOT_DIR] })).version;
  } catch {
    return '';
  }
}

// 1. Health
app.get('/api/health', (req, res) => {
  let projectName = 'Automation';
  try {
    const proj = getProjectSettings();
    if (proj && proj.projectName) projectName = proj.projectName;
  } catch {}

  let username = 'User';
  try {
    username = os.userInfo().username;
  } catch {}

  res.json({
    status: 'ok',
    app: 'Automation Studio',
    projectName,
    version: '1.0.0',
    nodeVersion: process.version,
    platform: process.platform,
    hostname: os.hostname(),
    machineName: os.hostname(),
    username,
    frameworkRoot: ROOT_DIR,
    timestamp: new Date().toISOString(),
  });
});

// 2. Test Discovery
app.get('/api/tests', (req, res) => {
  try {
    const data = discoverAllTests();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Browser Config
app.get('/api/config/browsers', (req, res) => {
  try {
    const config = loadBrowserConfig();
    res.json({
      ...config,
      supportedBrowsers: ['chrome', 'edge'],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/config/browsers', (req, res) => {
  try {
    const saved = saveBrowserConfig(req.body);
    res.json({ success: true, config: saved });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 4. Suites
app.get('/api/suites', (req, res) => {
  try {
    const suites = listSuites();
    res.json({ suites });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/suites/:name', (req, res) => {
  try {
    const suite = getSuite(req.params.name);
    res.json({ suite });
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

app.post('/api/suites', (req, res) => {
  try {
    const { name, data } = req.body;
    if (!name) return res.status(400).json({ error: 'Suite name is required' });
    const saved = saveSuite(name, data || {});
    res.status(201).json({ success: true, suite: saved });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/suites/:name', (req, res) => {
  try {
    const saved = saveSuite(req.params.name, req.body);
    res.json({ success: true, suite: saved });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/suites/:name', (req, res) => {
  try {
    const result = deleteSuite(req.params.name);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 5. Executions
app.get('/api/executions', (req, res) => {
  res.json({
    active: getActiveExecution(),
    recent: getRecentExecutions(),
  });
});

app.post('/api/executions', (req, res) => {
  try {
    const execution = startExecution(req.body);
    res.status(201).json(execution);
  } catch (err) {
    const status = err.statusCode || 400;
    res.status(status).json({
      error: err.message,
      activeExecutionId: err.activeExecutionId || null,
    });
  }
});

app.post('/api/executions/ad-hoc', (req, res) => {
  try {
    const execution = startAdHocExecution(req.body);
    res.status(201).json(execution);
  } catch (err) {
    const status = err.statusCode || 400;
    res.status(status).json({
      error: err.message,
      activeExecutionId: err.activeExecutionId || null,
    });
  }
});

app.get('/api/executions/:id', (req, res) => {
  const execution = getExecutionById(req.params.id);
  if (!execution) {
    return res.status(404).json({ error: 'Execution not found' });
  }
  res.json(execution);
});

app.post('/api/executions/:id/cancel', (req, res) => {
  try {
    const result = cancelExecution(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// SSE Live updates for execution
app.get('/api/executions/:id/events', (req, res) => {
  const { id } = req.params;
  const execution = getExecutionById(id);

  if (!execution) {
    return res.status(404).json({ error: 'Execution not found' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  // Send initial state & past logs
  res.write(
    `data: ${JSON.stringify({
      type: 'initial',
      status: execution.status,
      startTime: execution.startTime,
      logs: execution.logs,
    })}\n\n`
  );

  // If already finished, notify and close
  if (execution.status !== 'running') {
    res.write(
      `data: ${JSON.stringify({
        type: 'completed',
        status: execution.status,
        exitCode: execution.exitCode,
        durationMs: execution.durationMs,
        errorSummary: execution.errorSummary,
      })}\n\n`
    );
    return res.end();
  }

  // Subscribe to live log and finish events
  const onLog = (logEntry) => {
    res.write(`data: ${JSON.stringify({ type: 'log', ...logEntry })}\n\n`);
  };

  const onEnd = (endEntry) => {
    res.write(`data: ${JSON.stringify({ type: 'completed', ...endEntry })}\n\n`);
    res.end();
  };

  executionEmitter.on(`log:${id}`, onLog);
  executionEmitter.on(`end:${id}`, onEnd);

  req.on('close', () => {
    executionEmitter.removeListener(`log:${id}`, onLog);
    executionEmitter.removeListener(`end:${id}`, onEnd);
  });
});

// 6. Reports
app.get('/api/reports', (req, res) => {
  try {
    const reports = listReports();
    res.json({ reports });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Static report viewing endpoint with path traversal protection
app.get('/api/reports/view/*', (req, res) => {
  const reqPath = req.params[0];
  const resolved = resolveReportPath(reqPath);

  if (!resolved) {
    return res.status(404).send('Report file not found or path access denied.');
  }

  res.sendFile(resolved);
});

// Direct convenience endpoints for latest Playwright HTML Report
const handlePlaywrightRedirect = (req, res) => {
  const suite = req.query.suite;
  const reports = listReports();
  if (suite) {
    const matched = reports.find((r) => r.suiteName === suite && r.hasHtmlReport);
    if (matched) {
      return res.redirect(`/api/reports/view/${matched.suiteName}/html/index.html`);
    }
  }
  const latest = reports.find((r) => r.hasHtmlReport);
  if (latest) {
    if (latest.id === 'playwright-report') {
      return res.redirect('/api/reports/view/index.html');
    }
    return res.redirect(`/api/reports/view/${latest.suiteName}/html/index.html`);
  }
  res.redirect('/api/reports/view/smoke/html/index.html');
};

// Direct convenience endpoints for latest Smart Dashboard Report
const handleDashboardRedirect = (req, res) => {
  const suite = req.query.suite;
  const reports = listReports();
  if (suite) {
    const matched = reports.find((r) => r.suiteName === suite && r.hasDashboard);
    if (matched) {
      return res.redirect(`/api/reports/view/${matched.suiteName}/dashboard.html`);
    }
  }
  const latest = reports.find((r) => r.hasDashboard);
  if (latest) {
    return res.redirect(`/api/reports/view/${latest.suiteName}/dashboard.html`);
  }
  res.redirect('/api/reports/view/smoke/dashboard.html');
};

app.get('/reports/playwright', handlePlaywrightRedirect);
app.get('/api/reports/playwright', handlePlaywrightRedirect);
app.get('/reports/dashboard', handleDashboardRedirect);
app.get('/api/reports/dashboard', handleDashboardRedirect);

// 7. Execution History
app.get('/api/history', (req, res) => {
  try {
    const history = getExecutionHistory();
    res.json(history);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/history/:runId/logs', (req, res) => {
  try {
    const runLogs = getRunLogs(req.params.runId);
    if (!runLogs) {
      return res.status(404).json({ error: `Execution logs not found for run ${req.params.runId}` });
    }
    res.json(runLogs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Settings & Secrets Status
app.get('/api/settings', (req, res) => {
  try {
    const project = getProjectSettings();
    const secretsStatus = getEnvSecretsStatus();
    res.json({
      project,
      secretsStatus,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/settings', (req, res) => {
  try {
    const updated = updateProjectSettings(req.body);
    res.json({ success: true, project: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Environment Variables (.env.local) Management
app.get('/api/settings/env', (req, res) => {
  try {
    const envData = getEnvVariables();
    res.json(envData);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/settings/env', (req, res) => {
  try {
    const result = saveEnvVariable(req.body);
    res.status(200).json({ success: true, variable: result, message: 'Environment variable saved' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/settings/env/:key', (req, res) => {
  try {
    const result = deleteEnvVariable(req.params.key);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 9. Test Files (Monaco Studio & Authoring)
app.get('/api/test-files/read', (req, res) => {
  try {
    const { file } = req.query;
    if (!file) {
      return res.status(400).json({ error: 'Query parameter "file" is required' });
    }
    const data = readTestFile(file);
    res.json(data);
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});

app.post('/api/test-files/save', (req, res) => {
  try {
    const { file, content, expectedHash } = req.body;
    if (!file) return res.status(400).json({ error: 'File path is required' });
    if (typeof content !== 'string') return res.status(400).json({ error: 'Content string is required' });

    const result = saveTestFile(file, content, expectedHash);
    res.json({ success: true, ...result });
  } catch (err) {
    const status = err.statusCode || 400;
    const responsePayload = { error: err.message };
    if (status === 409) {
      responsePayload.conflict = true;
      responsePayload.currentContent = err.currentContent;
      responsePayload.currentHash = err.currentHash;
    }
    res.status(status).json(responsePayload);
  }
});

app.post('/api/test-files/create', (req, res) => {
  try {
    const { fileName, destinationSubdir, templateId } = req.body;
    if (!fileName) return res.status(400).json({ error: 'fileName is required' });

    const result = createTestFile(fileName, destinationSubdir, templateId);
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});

app.get('/api/test-files/templates', (req, res) => {
  try {
    const templates = getTestTemplates();
    res.json({ templates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 10. External Editors Discovery & Launch
app.get('/api/editors', (req, res) => {
  try {
    const list = getInstalledEditors();
    const defaultEditor = list.find((e) => e.isDefault)?.id || null;
    res.json({ editors: list, defaultEditor });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/editors/launch', (req, res) => {
  try {
    const { editorId, file, line, column, customPath } = req.body;
    if (!editorId) return res.status(400).json({ error: 'editorId is required' });
    if (!file) return res.status(400).json({ error: 'file is required' });

    const result = launchEditor(editorId, file, line, column, customPath);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/editors/default', (req, res) => {
  try {
    const { editorId } = req.body;
    if (!editorId) return res.status(400).json({ error: 'editorId is required' });

    const saved = setSavedDefaultEditor(editorId);
    res.json({ success: true, defaultEditor: saved });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 11. Git Integration
app.get('/api/git/status', (req, res) => {
  try {
    const status = getGitStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/git/diff', (req, res) => {
  try {
    const { file } = req.query;
    if (!file) return res.status(400).json({ error: 'Query parameter "file" is required' });

    const diff = getGitDiff(file);
    res.json(diff);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/git/commit', (req, res) => {
  try {
    const { files, message } = req.body;
    if (!files || !Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ error: 'files array is required' });
    }
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Commit message is required' });
    }

    const result = commitFiles(files, message);
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 12. Framework Utilities & Locators
app.get('/api/utilities', (req, res) => {
  try {
    const catalog = listUtilities();
    res.json(catalog);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/utilities/read', (req, res) => {
  try {
    const { file } = req.query;
    if (!file) return res.status(400).json({ error: 'Query parameter "file" is required' });
    const data = readUtilityFile(file);
    res.json(data);
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});

app.post('/api/utilities/save', (req, res) => {
  try {
    const { file, content, expectedHash } = req.body;
    if (!file) return res.status(400).json({ error: 'File path is required' });
    if (typeof content !== 'string') return res.status(400).json({ error: 'Content string is required' });

    const result = saveUtilityFile(file, content, expectedHash);
    res.json(result);
  } catch (err) {
    const status = err.statusCode || 400;
    const responsePayload = { error: err.message };
    if (status === 409) {
      responsePayload.conflict = true;
      responsePayload.currentContent = err.currentContent;
      responsePayload.currentHash = err.currentHash;
    }
    res.status(status).json(responsePayload);
  }
});

app.post('/api/utilities/add', (req, res) => {
  try {
    const result = addUtilityItem(req.body);
    res.status(201).json(result);
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});

// 14. Playwright CodeGen & Flow Recorder
app.post('/api/codegen/launch', (req, res) => {
  try {
    const result = launchCodeGen(req.body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/codegen/status', (req, res) => {
  res.json(getCodeGenStatus());
});

app.post('/api/codegen/stop', (req, res) => {
  try {
    const result = stopCodeGen();
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 15. API Flows Studio
app.get('/api/api-flows', (req, res) => {
  try {
    const flows = listApiFlows();
    res.json(flows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/api-flows/steps', (req, res) => {
  try {
    const steps = getAvailableSteps();
    res.json(steps);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/api-flows/:fileName', (req, res) => {
  try {
    const flow = getApiFlow(req.params.fileName);
    res.json(flow);
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});

app.post('/api/api-flows', (req, res) => {
  try {
    const { fileName, flowData } = req.body;
    const result = saveApiFlow(fileName, flowData);
    res.status(201).json(result);
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});

app.post('/api/api-flows/:fileName/run', (req, res) => {
  try {
    const flow = getApiFlow(req.params.fileName);
    const result = runApiFlow({
      flowName: flow.flow.name || req.params.fileName,
      headed: req.body.headed,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});

// 13. File Change Audit Logs API
app.get('/api/audit-logs', (req, res) => {
  try {
    const data = getAuditLogs();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/audit-logs', (req, res) => {
  try {
    const result = clearAuditLogs();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 14. CI & Jenkins Studio API
app.get('/api/jenkins/config', (req, res) => {
  try {
    const config = getJenkinsConfig();
    res.json(config);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/jenkins/config', (req, res) => {
  try {
    const config = saveJenkinsConfig(req.body);
    res.json(config);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/jenkins/test-connection', async (req, res) => {
  try {
    const result = await testJenkinsConnection(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/jenkins/jobs', async (req, res) => {
  try {
    const result = await getJenkinsJobs();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/jenkins/builds', async (req, res) => {
  try {
    const job = req.query.job ? String(req.query.job) : null;
    const result = await getJenkinsBuilds(job);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/jenkins/build', async (req, res) => {
  try {
    const result = await triggerJenkinsBuild(req.body || {});
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/jenkins/builds/:number/console', async (req, res) => {
  try {
    const job = req.query.job ? String(req.query.job) : null;
    const result = await getJenkinsConsoleLog(job, req.params.number);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/jenkins/pipeline', (req, res) => {
  try {
    const data = getJenkinsfileData();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/jenkins/pipeline', (req, res) => {
  try {
    if (typeof req.body.content !== 'string') {
      return res.status(400).json({ error: 'Payload must contain "content" string.' });
    }
    const result = saveJenkinsfile(req.body.content);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/jenkins/simulate', (req, res) => {
  try {
    const suiteName = req.body.suiteName || 'smoke';
    const simulation = runLocalCiSimulation(suiteName);
    res.status(201).json(simulation);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/jenkins/simulate/status', (req, res) => {
  try {
    const status = getSimulationStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/jenkins/simulate/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const onLog = (data) => {
    res.write(`data: ${JSON.stringify({ type: 'log', ...data })}\n\n`);
  };
  const onStage = (data) => {
    res.write(`data: ${JSON.stringify({ type: 'stage', ...data })}\n\n`);
  };
  const onComplete = (data) => {
    res.write(`data: ${JSON.stringify({ type: 'complete', ...data })}\n\n`);
  };

  ciManager.on('log', onLog);
  ciManager.on('stage', onStage);
  ciManager.on('complete', onComplete);

  req.on('close', () => {
    ciManager.off('log', onLog);
    ciManager.off('stage', onStage);
    ciManager.off('complete', onComplete);
  });
});

// 16. Comparison Tools & File Uploads Templates API
const FILE_UPLOADS_DIR = path.resolve(ROOT_DIR, 'File Uploads');

app.get('/api/comparison/templates', (req, res) => {
  try {
    if (!fs.existsSync(FILE_UPLOADS_DIR)) {
      return res.json({ templates: [] });
    }
    const files = fs.readdirSync(FILE_UPLOADS_DIR);
    const jsonTemplates = files
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        const full = path.join(FILE_UPLOADS_DIR, f);
        const stat = fs.statSync(full);
        return {
          name: f,
          sizeBytes: stat.size,
          mtime: stat.mtime.toISOString(),
        };
      });
    res.json({ templates: jsonTemplates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/comparison/templates/:fileName', (req, res) => {
  try {
    const { fileName } = req.params;
    const target = path.join(FILE_UPLOADS_DIR, path.basename(fileName));
    if (!fs.existsSync(target)) {
      return res.status(404).json({ error: 'Template file not found' });
    }
    const content = fs.readFileSync(target, 'utf8');
    res.json({ name: fileName, content });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PDF Comparison Endpoints
app.get('/api/comparison/pdf/templates', (req, res) => {
  try {
    const templates = listPdfTemplates();
    res.json({ templates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post(
  '/api/comparison/pdf/run',
  pdfUpload.fields([
    { name: 'actualFile', maxCount: 1 },
    { name: 'templateFile', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const files = req.files || {};
      const actualFile = files.actualFile ? files.actualFile[0] : null;
      const templateFile = files.templateFile ? files.templateFile[0] : null;

      const actualInput = actualFile ? actualFile.buffer : req.body.actualFileName || req.body.actualFilePath;
      const templateInput = templateFile ? templateFile.buffer : req.body.templateFileName || req.body.templateFilePath;

      if (!actualInput) {
        return res.status(400).json({ error: 'Actual PDF is required (file upload or fileName/filePath)' });
      }
      if (!templateInput) {
        return res.status(400).json({ error: 'Baseline template PDF is required (file upload or templateFileName)' });
      }

      let options = {};
      if (req.body.options) {
        try {
          options = typeof req.body.options === 'string' ? JSON.parse(req.body.options) : req.body.options;
        } catch {
          options = {};
        }
      }

      const result = await runPdfComparison({
        actualInput,
        templateInput,
        actualFileName: actualFile ? actualFile.originalname : String(req.body.actualFileName || 'actual.pdf'),
        templateFileName: templateFile ? templateFile.originalname : String(req.body.templateFileName || 'template.pdf'),
        options,
      });

      res.json(result);
    } catch (err) {
      const status = err.statusCode || 500;
      res.status(status).json({ error: err.message });
    }
  }
);

app.get('/api/comparison/pdf/diff-image/:sessionId/:page', (req, res) => {
  try {
    const { sessionId, page } = req.params;
    const imgBuffer = getCachedDiffImage(sessionId, parseInt(page, 10));
    if (!imgBuffer) {
      return res.status(404).send('Diff image not found or expired');
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(imgBuffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/comparison/pdf/page-image/:sessionId/:type/:page', (req, res) => {
  try {
    const { sessionId, type, page } = req.params;
    const imgBuffer = getCachedPdfPageImage(sessionId, type, parseInt(page, 10));
    if (!imgBuffer) {
      return res.status(404).send('Page image not found or expired');
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(imgBuffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Image / Screenshot Comparison Endpoints
app.get('/api/comparison/image/templates', (req, res) => {
  try {
    const templates = listImageTemplates();
    res.json({ templates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post(
  '/api/comparison/image/run',
  imageUpload.fields([
    { name: 'actualFile', maxCount: 1 },
    { name: 'templateFile', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const files = req.files || {};
      const actualFile = files.actualFile ? files.actualFile[0] : null;
      const templateFile = files.templateFile ? files.templateFile[0] : null;

      const actualInput = actualFile ? actualFile.buffer : req.body.actualFileName || req.body.actualFilePath;
      const templateInput = templateFile ? templateFile.buffer : req.body.templateFileName || req.body.templateFilePath;

      if (!actualInput) {
        return res.status(400).json({ error: 'Actual image is required (file upload or actualFileName)' });
      }
      if (!templateInput) {
        return res.status(400).json({ error: 'Baseline template image is required (file upload or templateFileName)' });
      }

      let options = {};
      if (req.body.options) {
        try {
          options = typeof req.body.options === 'string' ? JSON.parse(req.body.options) : req.body.options;
        } catch {
          options = {};
        }
      }

      const result = await runImageComparison({
        actualInput,
        templateInput,
        options,
      });

      res.json(result);
    } catch (err) {
      const status = err.statusCode || 500;
      res.status(status).json({ error: err.message });
    }
  }
);

app.get('/api/comparison/image/diff-image/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    const imgBuffer = getCachedImageDiff(sessionId);
    if (!imgBuffer) {
      return res.status(404).send('Diff image not found or expired');
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(imgBuffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 16. Excel & CSV Spreadsheet Comparison Endpoints
app.get('/api/comparison/excel/templates', (req, res) => {
  try {
    const templates = listExcelTemplates();
    res.json({ templates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post(
  '/api/comparison/excel/run',
  excelUpload.fields([
    { name: 'actualFile', maxCount: 1 },
    { name: 'templateFile', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const files = req.files || {};
      const actualFile = files.actualFile ? files.actualFile[0] : null;
      const templateFile = files.templateFile ? files.templateFile[0] : null;

      const actualInput = actualFile ? actualFile.buffer : req.body.actualFileName || req.body.actualFilePath;
      const templateInput = templateFile ? templateFile.buffer : req.body.templateFileName || req.body.templateFilePath;

      if (!actualInput) {
        return res.status(400).json({ error: 'Actual spreadsheet is required (file upload or actualFileName)' });
      }
      if (!templateInput) {
        return res.status(400).json({ error: 'Baseline template spreadsheet is required (file upload or templateFileName)' });
      }

      let options = {};
      if (req.body.options) {
        try {
          options = typeof req.body.options === 'string' ? JSON.parse(req.body.options) : req.body.options;
        } catch {
          options = {};
        }
      }

      const result = await runExcelComparison({
        actualInput,
        templateInput,
        actualFileName: actualFile ? actualFile.originalname : String(req.body.actualFileName || 'actual.xlsx'),
        templateFileName: templateFile ? templateFile.originalname : String(req.body.templateFileName || 'template.xlsx'),
        options,
      });

      res.json(result);
    } catch (err) {
      const status = err.statusCode || 500;
      res.status(status).json({ error: err.message });
    }
  }
);

// Word / DOCX Document Comparison Endpoints
app.get('/api/comparison/word/templates', (req, res) => {
  try {
    const templates = listWordTemplates();
    res.json({ templates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post(
  '/api/comparison/word/run',
  wordUpload.fields([
    { name: 'actualFile', maxCount: 1 },
    { name: 'templateFile', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const files = req.files || {};
      const actualFile = files.actualFile ? files.actualFile[0] : null;
      const templateFile = files.templateFile ? files.templateFile[0] : null;

      const actualInput = actualFile ? actualFile.buffer : req.body.actualFileName || req.body.actualFilePath;
      const templateInput = templateFile ? templateFile.buffer : req.body.templateFileName || req.body.templateFilePath;

      if (!actualInput) {
        return res.status(400).json({ error: 'Actual Word document is required (file upload or actualFileName)' });
      }
      if (!templateInput) {
        return res.status(400).json({ error: 'Baseline template Word document is required (file upload or templateFileName)' });
      }

      let options = {};
      if (req.body.options) {
        try {
          options = typeof req.body.options === 'string' ? JSON.parse(req.body.options) : req.body.options;
        } catch {
          options = {};
        }
      }

      const result = await runWordComparison({
        actualInput,
        templateInput,
        actualFileName: actualFile ? actualFile.originalname : String(req.body.actualFileName || 'actual.docx'),
        templateFileName: templateFile ? templateFile.originalname : String(req.body.templateFileName || 'template.docx'),
        options,
      });

      res.json(result);
    } catch (err) {
      const status = err.statusCode || 500;
      res.status(status).json({ error: err.message });
    }
  }
);

// 17. File Uploads & Asset Viewer API
app.get('/api/files', (req, res) => {
  try {
    const files = listUploadedFiles();
    res.json({ files });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/files/preview/:fileName', (req, res) => {
  try {
    const data = getParsedFileContent(req.params.fileName);
    res.json(data);
  } catch (err) {
    const status = err.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

app.get('/api/files/raw/:fileName', (req, res) => {
  try {
    const { fullPath, safeName } = resolveSafeFilePath(req.params.fileName);
    res.sendFile(fullPath, {
      headers: {
        'Content-Disposition': `inline; filename="${safeName}"`,
      },
    });
  } catch (err) {
    const status = err.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

app.get('/api/files/download/:fileName', (req, res) => {
  try {
    const { fullPath, safeName } = resolveSafeFilePath(req.params.fileName);
    res.download(fullPath, safeName);
  } catch (err) {
    const status = err.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

app.post('/api/files/upload', upload.array('files', 10), (req, res) => {
  try {
    const uploaded = (req.files || []).map((f) => ({
      name: f.filename,
      sizeBytes: f.size,
      mtime: new Date().toISOString(),
    }));
    res.json({ success: true, count: uploaded.length, files: uploaded });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/files/:fileName', (req, res) => {
  try {
    const result = deleteUploadedFile(req.params.fileName);
    res.json(result);
  } catch (err) {
    const status = err.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

app.post('/api/files/open-desktop/:fileName', (req, res) => {
  try {
    const result = openInDesktopApp(req.params.fileName);
    res.json(result);
  } catch (err) {
    const status = err.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

app.post('/api/files/open-desktop', (req, res) => {
  try {
    const fileName = req.body?.fileName || req.query?.file;
    if (!fileName) {
      return res.status(400).json({ error: 'fileName is required' });
    }
    const result = openInDesktopApp(fileName);
    res.json(result);
  } catch (err) {
    const status = err.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

// 15. Terminal API Endpoints
app.get('/api/terminal/info', (req, res) => {
  res.json({
    defaultRoot: ROOT_DIR,
    shell: 'PowerShell',
    activeSessions: terminalService.listSessions(),
  });
});

app.get('/api/terminal/sessions', (req, res) => {
  res.json({
    sessions: terminalService.listSessions(),
    defaultRoot: ROOT_DIR,
  });
});

app.post('/api/terminal/close-all', (req, res) => {
  terminalService.killAllSessions();
  res.json({ ok: true, message: 'All terminal sessions terminated' });
});

// 16. System Management (Machine Info & Shutdown Controls)
app.get('/api/system/info', (req, res) => {
  let username = 'User';
  try {
    username = os.userInfo().username;
  } catch {}

  res.json({
    machineName: os.hostname(),
    hostname: os.hostname(),
    username,
    platform: process.platform,
    arch: process.arch,
    nodeVersion: process.version,
    playwrightVersion: getPlaywrightVersion(),
    frameworkRoot: ROOT_DIR,
    uptime: os.uptime(),
  });
});

app.post(['/api/system/stop', '/api/system/shutdown'], (req, res) => {
  const batPath = path.join(ROOT_DIR, 'stop-automation.bat');
  if (!fs.existsSync(batPath)) {
    return res.status(500).json({ error: 'stop-automation.bat script not found in root directory' });
  }

  let username = 'User';
  try {
    username = os.userInfo().username;
  } catch {}

  // Respond immediately so browser client gets a clean 200 response before services are stopped
  res.json({
    success: true,
    message: 'Shutdown initiated. Automation Studio UI and Jenkins CI service are stopping...',
    machineName: os.hostname(),
    username,
    script: 'stop-automation.bat',
  });

  // Brief delay to ensure the HTTP response socket flushes before the batch script terminates the process
  setTimeout(() => {
    try {
      console.log(`[SYSTEM SHUTDOWN] Executing ${batPath} --no-pause on machine ${os.hostname()}...`);
      const child = spawn('cmd.exe', ['/c', batPath, '--no-pause'], {
        cwd: ROOT_DIR,
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    } catch (err) {
      console.error('[SYSTEM SHUTDOWN ERROR] Failed to spawn stop-automation.bat:', err);
    }
  }, 600);
});

// 17. God Mode (VS Code code-server integration)
app.get('/api/god-mode/status', async (req, res) => {
  try {
    const status = await getCodeServerStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/god-mode/start', async (req, res) => {
  try {
    const result = await startCodeServer();
    if (!result.success && !result.alreadyRunning) {
      return res.status(500).json(result);
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/god-mode/stop', async (req, res) => {
  try {
    const result = await stopCodeServer();
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 19. MCP Client Management System (Phase 1)
app.get('/api/mcp/servers', mcpService.listServersHandler);
app.post('/api/mcp/servers', mcpService.createServerHandler);
app.get('/api/mcp/servers/:id', mcpService.getServerHandler);
app.put('/api/mcp/servers/:id', mcpService.updateServerHandler);
app.delete('/api/mcp/servers/:id', mcpService.deleteServerHandler);
app.post('/api/mcp/servers/:id/connect', mcpService.connectServerHandler);
app.post('/api/mcp/servers/:id/disconnect', mcpService.disconnectServerHandler);
app.post('/api/mcp/servers/:id/reconnect', mcpService.reconnectServerHandler);
app.post('/api/mcp/servers/test', mcpService.testServerHandler);
app.get('/api/mcp/servers/:id/tools', mcpService.getToolsHandler);
app.patch('/api/mcp/servers/:id/tools/:toolName', mcpService.toggleToolHandler);
app.get('/api/mcp/servers/:id/logs', mcpService.getLogsHandler);
app.get('/api/mcp/status-stream', mcpService.sseStreamHandler);

// MCP Marketplace & Registry Endpoints
app.get('/api/mcp/marketplace/categories', mcpService.marketplaceCategoriesHandler);
app.get('/api/mcp/marketplace/search', mcpService.marketplaceSearchHandler);
app.get('/api/mcp/marketplace/servers/*serverName', mcpService.marketplaceServerDetailsHandler);
app.post('/api/mcp/marketplace/install', mcpService.marketplaceInstallHandler);

// Installed Integrations Aliases
app.get('/api/mcp/installed', mcpService.listServersHandler);
app.get('/api/mcp/installed/:id', mcpService.getServerHandler);
app.post('/api/mcp/installed/:id/connect', mcpService.connectServerHandler);
app.post('/api/mcp/installed/:id/disconnect', mcpService.disconnectServerHandler);
app.post('/api/mcp/installed/:id/reconnect', mcpService.reconnectServerHandler);
app.delete('/api/mcp/installed/:id', mcpService.deleteServerHandler);

// 20. AI Agent Workspace (Phase 3: Native Claude Code & Google Antigravity Integration)
const agentRoutes = require('./ai-runtime/routes/agentRoutes');
app.use('/api/agents', agentRoutes);

// 21. Static Frontend serving if production dist exists
const FRONTEND_DIST = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(FRONTEND_DIST)) {
  app.use(express.static(FRONTEND_DIST));
  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
}

// Start listening if run directly
if (require.main === module) {
  const server = app.listen(PORT, HOST, () => {
    console.log(`Automation Studio backend listening on http://${HOST}:${PORT}`);
  });

  // Attach interactive terminal WebSocket server
  setupTerminalWebSocket(server);

  const shutdown = () => {
    console.log('Shutting down backend server...');
    terminalService.killAllSessions();
    stopCodeServer().catch(() => {});
    mcpService.shutdownAll().catch(() => {});
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  process.on('uncaughtException', (err) => {
    console.error('[UNCAUGHT EXCEPTION]', err);
  });
  process.on('unhandledRejection', (reason) => {
    console.error('[UNHANDLED REJECTION]', reason);
  });
}

module.exports = app;
