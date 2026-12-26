const assert = require('assert');
const http = require('http');
const app = require('../server');
const { isPathContained } = require('../utils/security');
const { validateBrowserConfig } = require('../services/browserConfig');
const { validateSuite } = require('../services/suiteService');
const { ROOT_DIR, REPORTS_DIR } = require('../config');

let server;
const PORT = 4099;

function request(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const defaultHeaders = {
      Host: `127.0.0.1:${PORT}`,
      'Content-Type': 'application/json',
      ...headers,
    };
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: PORT,
        path,
        method,
        headers: defaultHeaders,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let parsed;
          try {
            parsed = JSON.parse(data);
          } catch {
            parsed = data;
          }
          resolve({ status: res.statusCode, body: parsed, raw: data });
        });
      }
    );
    req.on('error', reject);
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function runTests() {
  console.log('--- Starting Automation Studio Backend API Tests ---');
  server = app.listen(PORT, '127.0.0.1');

  try {
    // 1. Health check
    console.log('[1/9] Testing GET /api/health...');
    const health = await request('GET', '/api/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.body.status, 'ok');
    assert.strictEqual(health.body.app, 'Automation Studio');
    assert.strictEqual(typeof health.body.projectName, 'string');
    console.log('✓ Health check passed');

    // 2. Test Discovery
    console.log('[2/9] Testing GET /api/tests...');
    const tests = await request('GET', '/api/tests');
    assert.strictEqual(tests.status, 200);
    assert(Array.isArray(tests.body.testFiles), 'testFiles should be an array');
    assert(tests.body.totalFiles > 0, 'Should discover existing test files');
    assert(tests.body.totalTests > 0, 'Should discover existing tests');
    console.log(`✓ Test discovery passed: found ${tests.body.totalFiles} files and ${tests.body.totalTests} tests`);

    // 3. Browser Configuration
    console.log('[3/9] Testing GET /api/config/browsers...');
    const browsers = await request('GET', '/api/config/browsers');
    assert.strictEqual(browsers.status, 200);
    assert(Array.isArray(browsers.body.defaultBrowsers), 'defaultBrowsers should be array');
    assert.deepStrictEqual(browsers.body.supportedBrowsers, ['chrome', 'edge']);
    console.log('✓ Browser config read passed');

    // 4. Schema validation: reject unsupported browser
    console.log('[4/9] Testing browser schema validation rejection...');
    const invalidBrowserVal = validateBrowserConfig({
      defaultBrowsers: ['firefox'],
    });
    assert.strictEqual(invalidBrowserVal.valid, false);
    assert(invalidBrowserVal.error.includes('Invalid browser'));
    console.log('✓ Unsupported browser validation rejected correctly');

    // 5. Suites list
    console.log('[5/9] Testing GET /api/suites...');
    const suites = await request('GET', '/api/suites');
    assert.strictEqual(suites.status, 200);
    assert(Array.isArray(suites.body.suites), 'suites should be an array');
    assert(suites.body.suites.some((s) => s.id === 'smoke'), 'Smoke suite should exist');
    console.log(`✓ Suites list passed: found ${suites.body.suites.length} suites`);

    // 6. Path Traversal Security
    console.log('[6/9] Testing Path Traversal Protection...');
    assert.strictEqual(isPathContained(REPORTS_DIR, '../../windows/system32'), false);
    assert.strictEqual(isPathContained(REPORTS_DIR, '../.env.local'), false);
    assert.strictEqual(isPathContained(ROOT_DIR, 'package.json'), true);
    const traversalReq = await request('GET', '/api/reports/view/..%2F..%2F.env.local');
    assert.strictEqual(traversalReq.status, 404);
    console.log('✓ Path traversal protection verified');

    // 7. Host & Origin Security
    console.log('[7/9] Testing Host header restriction...');
    const badHostReq = await request('GET', '/api/health', null, { Host: 'attacker.evil.com' });
    assert.strictEqual(badHostReq.status, 403);
    console.log('✓ Host header protection verified');

    // 8. Settings & Secrets Masking (Refinement 4)
    console.log('[8/9] Testing GET /api/settings secrets masking...');
    const settings = await request('GET', '/api/settings');
    assert.strictEqual(settings.status, 200);
    assert(settings.body.project, 'project settings should be returned');
    assert(settings.body.secretsStatus, 'secretsStatus should be returned');
    // Ensure no password or token values are returned in secretsStatus
    for (const [key, val] of Object.entries(settings.body.secretsStatus.variables || {})) {
      assert(typeof val.isConfigured === 'boolean', `Key ${key} should only have boolean isConfigured`);
      assert(!val.value, `Key ${key} should NOT contain raw value`);
    }
    console.log('✓ Secrets masking verified (read-only boolean flags only)');

    // 8b. Environment Variables Management & Audit Tracking
    console.log('[8b] Testing GET /api/settings/env, POST /api/settings/env, and DELETE...');
    const envRes = await request('GET', '/api/settings/env');
    assert.strictEqual(envRes.status, 200);
    assert(Array.isArray(envRes.body.variables), 'variables should be an array');

    // Add temporary test variable
    const testKey = `TEMP_TEST_VAR_${Date.now()}`;
    const addRes = await request('POST', '/api/settings/env', {
      key: testKey,
      value: 'TemporarySecret123',
    });
    assert.strictEqual(addRes.status, 200);
    assert.strictEqual(addRes.body.variable.key, testKey);
    assert.strictEqual(addRes.body.variable.isConfigured, true);

    // Verify audit log has the new entry
    const auditAfterAdd = await request('GET', '/api/audit-logs');
    const createdAudit = auditAfterAdd.body.logs.find((l) => l.file === '.env.local' && l.details && l.details.key === testKey);
    assert(createdAudit, 'Audit log should record the newly added env variable');
    assert.strictEqual(createdAudit.action, 'CREATE');

    // Update test variable
    const updateRes = await request('POST', '/api/settings/env', {
      key: testKey,
      value: 'UpdatedSecret456',
      originalKey: testKey,
    });
    assert.strictEqual(updateRes.status, 200);
    assert.strictEqual(updateRes.body.variable.value, 'UpdatedSecret456');

    // Delete test variable
    const delRes = await request('DELETE', `/api/settings/env/${testKey}`);
    assert.strictEqual(delRes.status, 200);
    console.log('✓ Environment variables CRUD & audit trail verified');

    // 9. Single active execution rejection (Refinement 2)
    console.log('[9/14] Testing single active execution lock...');
    const startExecReq = await request('POST', '/api/executions', { suites: ['invalid-suite-name-!!!'] });
    assert.strictEqual(startExecReq.status, 400); // Invalid suite rejection
    console.log('✓ Execution input validation verified');

    // 10. Test Templates API
    console.log('[10/14] Testing GET /api/test-files/templates...');
    const templatesRes = await request('GET', '/api/test-files/templates');
    assert.strictEqual(templatesRes.status, 200);
    assert(Array.isArray(templatesRes.body.templates), 'templates should be an array');
    assert(templatesRes.body.templates.length >= 3, 'Should have at least 3 starter templates');
    assert(templatesRes.body.templates.some((t) => t.id === 'ui-standard'), 'ui-standard template should exist');
    console.log(`✓ Test templates verified: ${templatesRes.body.templates.length} templates available`);

    // 11. Read Test File & Security Traversal Rejection
    console.log('[11/14] Testing GET /api/test-files/read and path traversal...');
    const readExisting = await request('GET', '/api/test-files/read?file=login.spec.js');
    assert.strictEqual(readExisting.status, 200);
    assert(readExisting.body.content.length > 0, 'Content should be non-empty');
    assert(readExisting.body.hash, 'Hash should be computed');
    assert(readExisting.body.lines > 0, 'Lines should be > 0');

    const badTraversal = await request('GET', '/api/test-files/read?file=..%2F..%2Fpackage.json');
    assert(badTraversal.status === 400 || badTraversal.status === 403 || badTraversal.status === 404);
    console.log('✓ Test file reading and traversal protection verified');

    // 12. Create Test File, Atomic Save & Optimistic Concurrency Conflict
    console.log('[12/14] Testing Create, Save and 409 Conflict on test files...');
    const tempFileName = `temp_api_test_${Date.now()}.spec.js`;
    const createRes = await request('POST', '/api/test-files/create', {
      fileName: tempFileName,
      templateId: 'blank-spec',
    });
    assert.strictEqual(createRes.status, 201);
    assert(createRes.body.hash, 'Created file should return hash');
    const initialHash = createRes.body.hash;

    // Normal save with correct hash
    const updatedContent = `${createRes.body.content}\n// Added by test suite\n`;
    const saveRes = await request('POST', '/api/test-files/save', {
      file: tempFileName,
      content: updatedContent,
      expectedHash: initialHash,
    });
    assert.strictEqual(saveRes.status, 200);
    assert.strictEqual(saveRes.body.success, true);
    assert.notStrictEqual(saveRes.body.hash, initialHash);

    // Conflict save with stale hash (expect 409)
    const conflictRes = await request('POST', '/api/test-files/save', {
      file: tempFileName,
      content: '// Another change attempting overwrite\n',
      expectedHash: 'stale-outdated-hash-12345',
    });
    assert.strictEqual(conflictRes.status, 409);
    assert.strictEqual(conflictRes.body.conflict, true);
    assert(conflictRes.body.currentContent, 'Conflict response should include current content');

    // Clean up created temp file
    const fs = require('fs');
    const path = require('path');
    const { TEST_DIR } = require('../config');
    const tempFullPath = path.join(TEST_DIR, tempFileName);
    if (fs.existsSync(tempFullPath)) fs.unlinkSync(tempFullPath);
    if (fs.existsSync(`${tempFullPath}.bak`)) fs.unlinkSync(`${tempFullPath}.bak`);
    console.log('✓ Create, Save, and Concurrency Conflict handling verified');

    // 13. Editors Discovery API
    console.log('[13/14] Testing GET /api/editors...');
    const editorsRes = await request('GET', '/api/editors');
    assert.strictEqual(editorsRes.status, 200);
    assert(Array.isArray(editorsRes.body.editors), 'editors should be an array');
    assert(editorsRes.body.editors.length >= 3, 'Should define at least VS Code, Cursor, Antigravity');
    console.log(`✓ Editor discovery verified (${editorsRes.body.editors.filter((e) => e.available).length} available on host)`);

    // 14. Git Status API
    console.log('[14/15] Testing GET /api/git/status...');
    const gitRes = await request('GET', '/api/git/status');
    assert.strictEqual(gitRes.status, 200);
    assert.strictEqual(typeof gitRes.body.isRepo, 'boolean');
    if (gitRes.body.isRepo) assert(typeof gitRes.body.branch === 'string', 'Should return branch name');
    console.log(`✓ Git status verified (current branch: ${gitRes.body.branch})`);

    // 15. Framework Utilities Catalog & Reading API
    console.log('[15/15] Testing GET /api/utilities & /api/utilities/read...');
    const utilsRes = await request('GET', '/api/utilities');
    assert.strictEqual(utilsRes.status, 200);
    assert(utilsRes.body.totalFiles >= 6, 'Should discover all 6 utility modules');
    assert(utilsRes.body.totalLocators > 0, 'Should parse all locators from globalElements.js');
    assert(utilsRes.body.totalActions > 0, 'Should parse actions from globalActions.js');
    assert(utilsRes.body.totalConstants > 0, 'Should parse constants from globalConstants.js');

    const readUtils = await request('GET', '/api/utilities/read?file=globalElements.js');
    assert.strictEqual(readUtils.status, 200);
    assert(readUtils.body.content.includes('ELEMENTS'), 'Should return globalElements content');
    assert(readUtils.body.hash, 'Should compute content hash');

    const badUtilTraversal = await request('GET', '/api/utilities/read?file=..%2F..%2Fpackage.json');
    assert(badUtilTraversal.status === 400 || badUtilTraversal.status === 403 || badUtilTraversal.status === 404);
    console.log(`✓ Utilities catalog verified: ${utilsRes.body.totalFiles} files, ${utilsRes.body.totalLocators} locators, ${utilsRes.body.totalActions} actions`);

    // 16. Framework Utilities Add Item API
    console.log('[16/16] Testing POST /api/utilities/add...');
    const { UTILITIES_DIR } = require('../config');
    const elementsFile = path.join(UTILITIES_DIR, 'globalElements.js');
    const originalElementsContent = fs.readFileSync(elementsFile, 'utf8');

    const addLocatorRes = await request('POST', '/api/utilities/add', {
      itemType: 'locator',
      name: '__tempTestSubmitBtn',
      category: 'Unit Test',
      expression: 'page.getByRole("button", { name: "Test Submit" })',
    });
    assert.strictEqual(addLocatorRes.status, 201);
    assert.strictEqual(addLocatorRes.body.success, true);
    assert.strictEqual(addLocatorRes.body.name, '__tempTestSubmitBtn');

    // Duplicate check should return 409
    const dupRes = await request('POST', '/api/utilities/add', {
      itemType: 'locator',
      name: '__tempTestSubmitBtn',
      category: 'Unit Test',
      expression: 'page.getByRole("button", { name: "Test Submit" })',
    });
    assert.strictEqual(dupRes.status, 409);

    // Restore original content of globalElements.js
    fs.writeFileSync(elementsFile, originalElementsContent, 'utf8');
    console.log('✓ Utilities addition and duplicate prevention verified');

    // 17. Ad-Hoc Single-Test & Spec Runner API
    console.log('[17/19] Testing POST /api/executions/ad-hoc validation...');
    const adHocBadTraversal = await request('POST', '/api/executions/ad-hoc', {
      specFile: '../../package.json',
    });
    assert(adHocBadTraversal.status === 400 || adHocBadTraversal.status === 404);

    const adHocMissingFile = await request('POST', '/api/executions/ad-hoc', {
      specFile: 'nonExistentTestFile123.spec.js',
    });
    assert(adHocMissingFile.status === 400 || adHocMissingFile.status === 404);
    console.log('✓ Ad-hoc runner security and parameter validation verified');

    // 18. CodeGen Status API
    console.log('[18/19] Testing GET /api/codegen/status...');
    const codeGenStatus = await request('GET', '/api/codegen/status');
    assert.strictEqual(codeGenStatus.status, 200);
    assert(typeof codeGenStatus.body.running === 'boolean');
    console.log('✓ CodeGen status API verified');

    // 19. API Flows Discovery & Steps API
    console.log('[19/19] Testing GET /api/api-flows & /api/api-flows/steps...');
    const apiFlowsRes = await request('GET', '/api/api-flows');
    assert.strictEqual(apiFlowsRes.status, 200);
    assert(Array.isArray(apiFlowsRes.body.flows));
    assert(apiFlowsRes.body.totalFlows >= 1, 'Should discover seeded sample flow');

    const apiStepsRes = await request('GET', '/api/api-flows/steps');
    assert.strictEqual(apiStepsRes.status, 200);
    assert(Array.isArray(apiStepsRes.body.steps));
    console.log(`✓ API flows discovery verified (${apiFlowsRes.body.totalFlows} flows, ${apiStepsRes.body.steps.length} available steps)`);

    // 20. File Change Audit Logs & Diff API
    console.log('[20/20] Testing GET /api/audit-logs and diff calculation...');
    const auditRes = await request('GET', '/api/audit-logs');
    assert.strictEqual(auditRes.status, 200);
    assert(Array.isArray(auditRes.body.logs));
    assert(typeof auditRes.body.machineName === 'string');
    assert(auditRes.body.machineName.length > 0);
    // Find log with diff
    const logWithDiff = auditRes.body.logs.find((l) => l.diff && l.diff.patch);
    if (logWithDiff) {
      assert(typeof logWithDiff.diff.previous === 'string');
      assert(typeof logWithDiff.diff.current === 'string');
      assert(typeof logWithDiff.diff.patch === 'string');
      assert(typeof logWithDiff.diff.additions === 'number');
      assert(typeof logWithDiff.diff.deletions === 'number');
    }
    console.log('✓ Audit logs and diff tracking verified');

    // 21. CI & Jenkins Studio API
    console.log('[21/21] Testing GET /api/jenkins/config, /pipeline & /test-connection...');
    const jConfigRes = await request('GET', '/api/jenkins/config');
    assert.strictEqual(jConfigRes.status, 200);
    assert(typeof jConfigRes.body.serverUrl === 'string');
    assert(typeof jConfigRes.body.hasToken === 'boolean');
    assert(jConfigRes.body.apiToken === undefined, 'Raw API token must be masked and never exposed');

    const jPipelineRes = await request('GET', '/api/jenkins/pipeline');
    assert.strictEqual(jPipelineRes.status, 200);
    assert(typeof jPipelineRes.body.content === 'string');
    assert(Array.isArray(jPipelineRes.body.stages));
    assert(jPipelineRes.body.stages.length >= 4, 'Should parse declarative pipeline stages from Jenkinsfile');

    const jSimStatus = await request('GET', '/api/jenkins/simulate/status');
    assert.strictEqual(jSimStatus.status, 200);
    assert(Array.isArray(jSimStatus.body.history));

    const jJobsRes = await request('GET', '/api/jenkins/jobs');
    assert.strictEqual(jJobsRes.status, 200);
    assert(typeof jJobsRes.body.connected === 'boolean');
    assert(Array.isArray(jJobsRes.body.jobs));

    console.log(`✓ Jenkins Studio APIs verified (${jPipelineRes.body.stages.length} stages parsed, jobs API functional)`);

    // 22. File Uploads & Asset Vault API
    console.log('[22/22] Testing GET /api/files & /api/files/preview/:fileName...');
    const filesRes = await request('GET', '/api/files');
    assert.strictEqual(filesRes.status, 200);
    assert(Array.isArray(filesRes.body.files), 'files should be an array');
    assert(filesRes.body.files.length > 0, 'Should find uploaded files in File Uploads');

    // Test preview of an existing json or sample file
    const sampleFile = filesRes.body.files.find((f) => f.name.endsWith('.json')) || filesRes.body.files[0];
    const previewRes = await request('GET', `/api/files/preview/${encodeURIComponent(sampleFile.name)}`);
    assert.strictEqual(previewRes.status, 200);
    assert.strictEqual(previewRes.body.name, sampleFile.name);
    assert(previewRes.body.category, 'File should have a category');

    const badOpenRes = await request('POST', '/api/files/open-desktop/non-existent-file-123.xyz');
    assert.strictEqual(badOpenRes.status, 404);
    console.log(`✓ File Uploads Vault APIs verified (${filesRes.body.files.length} files discovered, missing file rejected)`);

    // 23. PDF Comparison Studio API
    console.log('[23/24] Testing GET /api/comparison/pdf/templates & POST /api/comparison/pdf/run...');
    const pdfTemplatesRes = await request('GET', '/api/comparison/pdf/templates');
    assert.strictEqual(pdfTemplatesRes.status, 200);
    assert(Array.isArray(pdfTemplatesRes.body.templates), 'templates should be an array');
    assert(pdfTemplatesRes.body.templates.length > 0, 'Should discover baseline PDF templates');

    // Run PDF comparison against baseline PDF in File Uploads
    const runPdfRes = await request('POST', '/api/comparison/pdf/run', {
      actualFileName: 'sample-report.pdf',
      templateFileName: 'sample-report.pdf',
      options: { methods: ['text', 'structure', 'metadata'] },
    });
    assert.strictEqual(runPdfRes.status, 200);
    assert(runPdfRes.body.sessionId, 'Should return a comparison sessionId');
    assert.strictEqual(runPdfRes.body.result.overallStatus, 'PASS', 'Self-comparison should PASS');
    assert.strictEqual(runPdfRes.body.result.matched, true);
    console.log(`✓ PDF Comparison APIs verified (${pdfTemplatesRes.body.templates.length} templates discovered, comparison execution returned PASS)`);

    // 24. Image / Screenshot Comparison Studio API
    console.log('[24/25] Testing GET /api/comparison/image/templates & POST /api/comparison/image/run...');
    const imgTemplatesRes = await request('GET', '/api/comparison/image/templates');
    assert.strictEqual(imgTemplatesRes.status, 200);
    assert(Array.isArray(imgTemplatesRes.body.templates), 'templates should be an array');
    assert(imgTemplatesRes.body.templates.length >= 2, 'Should discover baseline image templates');

    const runImgRes = await request('POST', '/api/comparison/image/run', {
      actualFileName: 'login-screen-baseline.png',
      templateFileName: 'login-screen-baseline.png',
      options: { threshold: 0.1 },
    });
    assert.strictEqual(runImgRes.status, 200);
    assert(runImgRes.body.sessionId, 'Should return an image comparison sessionId');
    assert.strictEqual(runImgRes.body.result.overallStatus, 'PASS', 'Self-comparison should PASS');
    assert.strictEqual(runImgRes.body.result.matched, true);
    assert.strictEqual(runImgRes.body.result.metrics.diffPixels, 0);
    console.log(`✓ Image Comparison APIs verified (${imgTemplatesRes.body.templates.length} templates discovered, self-comparison PASSED)`);

    // 25. God Mode (VS Code code-server) Integration APIs
    console.log('[25/25] Testing God Mode APIs (/api/god-mode/status, start, idempotency, stop)...');
    const gmStatus = await request('GET', '/api/god-mode/status');
    assert.strictEqual(gmStatus.status, 200);
    assert.strictEqual(gmStatus.body.rootDir, ROOT_DIR);

    if (gmStatus.body.available) {
    const gmStart = await request('POST', '/api/god-mode/start');
    if (gmStart.status !== 200) {
      console.error('gmStart failed with body:', gmStart.body);
    }
    assert.strictEqual(gmStart.status, 200);
    assert.strictEqual(gmStart.body.success, true);
    assert.strictEqual(gmStart.body.running, true);
    assert.strictEqual(gmStart.body.port, 4050);
    assert.strictEqual(gmStart.body.rootDir, ROOT_DIR);

    // Verify idempotency
    const gmStartAgain = await request('POST', '/api/god-mode/start');
    assert.strictEqual(gmStartAgain.status, 200);
    assert.strictEqual(gmStartAgain.body.alreadyRunning, true);

    const gmStop = await request('POST', '/api/god-mode/stop');
    assert.strictEqual(gmStop.status, 200);
    assert.strictEqual(gmStop.body.success, true);
    console.log('✓ God Mode VS Code APIs verified (status, startup, rootDir binding, idempotency, and stop)');
    } else {
      console.log('- God Mode skipped: code-server is not installed');
    }

    // 26. MCP Client Management APIs
    console.log('[26/26] Testing MCP Client Management APIs (/api/mcp/servers, connect, tools, logs, disconnect)...');
    const mcpListRes = await request('GET', '/api/mcp/servers');
    assert.strictEqual(mcpListRes.status, 200);
    assert(Array.isArray(mcpListRes.body.servers));

    const sampleServerFixture = path.join(__dirname, 'fixtures', 'sampleMcpServer.js');
    const createMcpRes = await request('POST', '/api/mcp/servers', {
      name: 'E2E Test STDIO Server',
      transport: 'stdio',
      command: 'node',
      args: [sampleServerFixture],
    });
    assert.strictEqual(createMcpRes.status, 201);
    const createdServerId = createMcpRes.body.id;

    // Connect to server via API
    const connectMcpRes = await request('POST', `/api/mcp/servers/${createdServerId}/connect`);
    assert.strictEqual(connectMcpRes.status, 200);
    assert.strictEqual(connectMcpRes.body.status, 'CONNECTED');
    assert.strictEqual(connectMcpRes.body.tools.length, 2);

    // Get discovered tools via API
    const toolsRes = await request('GET', `/api/mcp/servers/${createdServerId}/tools`);
    assert.strictEqual(toolsRes.status, 200);
    assert.strictEqual(toolsRes.body.tools.length, 2);

    // Toggle tool enabled via API
    const toggleRes = await request('PATCH', `/api/mcp/servers/${createdServerId}/tools/echo_message`, { enabled: false });
    assert.strictEqual(toggleRes.status, 200);
    assert.strictEqual(toggleRes.body.preference.enabled, false);

    // Get logs via API
    const logsRes = await request('GET', `/api/mcp/servers/${createdServerId}/logs`);
    assert.strictEqual(logsRes.status, 200);
    assert(Array.isArray(logsRes.body.logs));

    // Disconnect via API
    const disconnectMcpRes = await request('POST', `/api/mcp/servers/${createdServerId}/disconnect`);
    assert.strictEqual(disconnectMcpRes.status, 200);
    assert.strictEqual(disconnectMcpRes.body.status, 'DISCONNECTED');

    // Delete server via API
    const deleteMcpRes = await request('DELETE', `/api/mcp/servers/${createdServerId}`);
    assert.strictEqual(deleteMcpRes.status, 200);
    console.log('✓ MCP Client Management APIs verified (CRUD, connect, tool discovery, permissions, logs, disconnect)');

    // 27. MCP Marketplace APIs
    console.log('[27/27] Testing MCP Marketplace & Registry APIs (/api/mcp/marketplace/categories, search, installed)...');
    const catRes = await request('GET', '/api/mcp/marketplace/categories');
    assert.strictEqual(catRes.status, 200);
    assert.ok(Array.isArray(catRes.body.categories));
    assert.ok(catRes.body.categories.length >= 8);

    const mktSearchRes = await request('GET', '/api/mcp/marketplace/search?q=github');
    assert.strictEqual(mktSearchRes.status, 200);
    assert.ok(Array.isArray(mktSearchRes.body.servers));

    const installedRes = await request('GET', '/api/mcp/installed');
    assert.strictEqual(installedRes.status, 200);
    assert.ok(Array.isArray(installedRes.body.servers));
    console.log('✓ MCP Marketplace & Registry APIs verified (categories, live registry search, and installed list)');

    console.log('\n=========================================');
    console.log('ALL BACKEND API & SECURITY TESTS PASSED!');
    console.log('=========================================\n');
    server.close();
    process.exit(0);
  } finally {
    if (server) server.close();
  }
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  if (server) server.close();
  process.exit(1);
});
