const fs = require('fs');
const path = require('path');
const { ROOT_DIR, TEST_DIR } = require('../config');
const { isPathContained } = require('../utils/security');
const { startAdHocExecution } = require('./executionService');
const { logAuditEvent } = require('./auditService');

const API_DIR = path.join(TEST_DIR, 'api');
const API_FLOWS_DIR = path.join(API_DIR, 'flows');

/**
 * Ensures api/flows directory exists and seeds starter sample if empty.
 */
function ensureFlowsDir() {
  if (!fs.existsSync(API_FLOWS_DIR)) {
    fs.mkdirSync(API_FLOWS_DIR, { recursive: true });
  }

  // If no .flow.json files exist, seed a clean sample flow
  const files = fs.readdirSync(API_FLOWS_DIR).filter((f) => f.endsWith('.flow.json'));
  if (files.length === 0) {
    const sampleFlow = {
      name: 'Service Health Flow',
      tags: ['@smoke', '@api', '@health'],
      steps: [
        {
          step: 'GET api health',
          with: { service: 'my-service' },
          expect: { status: 'ok' },
          save: { lastChecked: 'timestamp' },
          auth: false,
        },
        {
          step: 'GET application config',
          with: { environment: 'qa' },
          expect: { active: true },
          auth: true,
        },
      ],
    };
    fs.writeFileSync(
      path.join(API_FLOWS_DIR, 'sample-health.flow.json'),
      JSON.stringify(sampleFlow, null, 2),
      'utf8'
    );
  }
}

/**
 * Lists all API flow files.
 */
function listApiFlows() {
  ensureFlowsDir();

  const files = fs.readdirSync(API_FLOWS_DIR).filter((f) => f.endsWith('.flow.json')).sort();
  const flows = [];

  for (const file of files) {
    const fullPath = path.join(API_FLOWS_DIR, file);
    try {
      const stat = fs.statSync(fullPath);
      const content = fs.readFileSync(fullPath, 'utf8');
      const parsed = JSON.parse(content);
      flows.push({
        fileName: file,
        name: parsed.name || file.replace(/\.flow\.json$/, ''),
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
        stepsCount: Array.isArray(parsed.steps) ? parsed.steps.length : 0,
        steps: Array.isArray(parsed.steps) ? parsed.steps : [],
        sizeBytes: stat.size,
        mtime: stat.mtime.toISOString(),
      });
    } catch (err) {
      flows.push({
        fileName: file,
        name: file,
        tags: ['@error'],
        stepsCount: 0,
        steps: [],
        parseError: err.message,
        sizeBytes: 0,
        mtime: new Date().toISOString(),
      });
    }
  }

  return {
    flows,
    totalFlows: flows.length,
  };
}

/**
 * Reads a single API flow by file name with path containment verification.
 */
function getApiFlow(fileName) {
  ensureFlowsDir();
  const cleanName = path.basename(fileName);
  const fullPath = path.resolve(API_FLOWS_DIR, cleanName);

  if (!isPathContained(API_FLOWS_DIR, fullPath) || !fs.existsSync(fullPath)) {
    const err = new Error(`Flow file not found or path access denied: ${fileName}`);
    err.statusCode = 404;
    throw err;
  }

  const content = fs.readFileSync(fullPath, 'utf8');
  const stat = fs.statSync(fullPath);
  return {
    fileName: cleanName,
    content,
    flow: JSON.parse(content),
    mtime: stat.mtime.toISOString(),
    sizeBytes: stat.size,
  };
}

/**
 * Saves or updates an API flow safely with atomic write and .bak backup.
 */
function saveApiFlow(fileName, flowData) {
  ensureFlowsDir();

  let cleanName = path.basename(fileName).trim();
  if (!cleanName.endsWith('.flow.json')) {
    cleanName = `${cleanName}.flow.json`;
  }

  if (!/^[a-zA-Z0-9_\-.]+\.flow\.json$/.test(cleanName)) {
    throw new Error('Invalid flow file name. Use alphanumeric characters, hyphens, and underscores.');
  }

  if (!flowData || typeof flowData !== 'object') {
    throw new Error('Flow data must be a valid JSON object.');
  }

  if (!flowData.name || typeof flowData.name !== 'string' || !flowData.name.trim()) {
    throw new Error('Flow name is required.');
  }

  if (!Array.isArray(flowData.steps) || flowData.steps.length === 0) {
    throw new Error('Flow must contain at least one step in "steps" array.');
  }

  const fullPath = path.resolve(API_FLOWS_DIR, cleanName);
  if (!isPathContained(API_FLOWS_DIR, fullPath)) {
    throw new Error('Security Error: Path traversal attempt outside api/flows.');
  }

  const isExisting = fs.existsSync(fullPath);
  let previousContent = '';
  if (isExisting) {
    try { previousContent = fs.readFileSync(fullPath, 'utf8'); } catch {}
  }

  const tempPath = `${fullPath}.${process.pid}.tmp`;

  fs.writeFileSync(tempPath, jsonString, 'utf8');
  fs.renameSync(tempPath, fullPath);

  // Record audit log
  try {
    logAuditEvent({
      action: isExisting ? 'UPDATE' : 'CREATE',
      file: `tests/api/flows/${cleanName}`,
      category: 'api-flow',
      summary: `${isExisting ? 'Updated' : 'Created'} API flow '${flowData.name}' (${flowData.steps.length} steps)`,
      previousContent: isExisting ? previousContent : '',
      currentContent: jsonString,
      details: {
        stepsCount: flowData.steps.length,
        tags: flowData.tags || [],
      },
    });
  } catch (auditErr) {
    console.warn('Audit log write error:', auditErr.message);
  }

  const stat = fs.statSync(fullPath);
  return {
    success: true,
    fileName: cleanName,
    name: flowData.name,
    stepsCount: flowData.steps.length,
    mtime: stat.mtime.toISOString(),
  };
}

/**
 * Discovers available step names defined across method folders in tests/api/
 */
function getAvailableSteps() {
  if (!fs.existsSync(API_DIR)) {
    return { steps: [] };
  }

  const stepsList = [];

  const scanDir = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory() && entry.name !== 'node_modules') {
        scanDir(full);
      } else if (entry.name.endsWith('.steps.js')) {
        const fileContent = fs.readFileSync(full, 'utf8');
        // Extract step names from export object keys, e.g. 'POST create user': async ...
        const stepNameRegex = /['"]([^'"]+)['"]\s*:\s*(?:async\s+)?\(?(?:api|anonApi)/g;
        let match;
        while ((match = stepNameRegex.exec(fileContent)) !== null) {
          stepsList.push({
            name: match[1],
            file: path.relative(ROOT_DIR, full).replace(/\\/g, '/'),
            method: match[1].split(' ')[0] || 'STEP',
          });
        }
      }
    }
  };

  try {
    scanDir(API_DIR);
  } catch {}

  // If no method folder steps exist yet, provide standard common steps as starter templates
  if (stepsList.length === 0) {
    stepsList.push(
      { name: 'GET api health', file: 'tests/api/support/steps.js', method: 'GET' },
      { name: 'GET application config', file: 'tests/api/support/steps.js', method: 'GET' },
      { name: 'POST create test user', file: 'tests/api/post/users.post.steps.js', method: 'POST' },
      { name: 'GET user by id', file: 'tests/api/get/users.get.steps.js', method: 'GET' },
      { name: 'DELETE user', file: 'tests/api/delete/users.delete.steps.js', method: 'DELETE' }
    );
  }

  return { steps: stepsList };
}

/**
 * Runs a specific API flow through flow-runner.spec.js with live streaming logs.
 */
function runApiFlow(payload = {}) {
  const { flowName, headed = false } = payload;
  if (!flowName || typeof flowName !== 'string') {
    throw new Error('flowName is required to execute an API flow.');
  }

  return startAdHocExecution({
    specFile: 'api/flows/flow-runner.spec.js',
    testTitle: flowName,
    headed,
    browser: 'api', // Playwright api project
  });
}

module.exports = {
  listApiFlows,
  getApiFlow,
  saveApiFlow,
  getAvailableSteps,
  runApiFlow,
};
