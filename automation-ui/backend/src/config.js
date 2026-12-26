const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..', '..', '..');
const TEST_DIR = path.join(ROOT_DIR, 'tests');
const UTILITIES_DIR = path.join(ROOT_DIR, 'utilities');
const TEST_PLANS_DIR = path.join(ROOT_DIR, 'test-plans');
const BROWSERS_FILE = path.join(TEST_PLANS_DIR, 'browsers.json');
const SUITES_DIR = path.join(TEST_PLANS_DIR, 'suites');
const REPORTS_DIR = path.join(ROOT_DIR, 'reports');
const HISTORY_DIR = path.join(REPORTS_DIR, 'history');
const PLAYWRIGHT_REPORT_DIR = path.join(ROOT_DIR, 'playwright-report');
const FILE_UPLOADS_DIR = path.join(ROOT_DIR, 'File Uploads');
const PROJECT_JSON = path.join(ROOT_DIR, 'project.json');
const ENV_LOCAL = path.join(ROOT_DIR, '.env.local');

const SUPPORTED_BROWSERS = ['chrome', 'edge'];

module.exports = {
  PORT: process.env.PORT || 20000,
  HOST: '127.0.0.1',
  ROOT_DIR,
  TEST_DIR,
  UTILITIES_DIR,
  TEST_PLANS_DIR,
  BROWSERS_FILE,
  SUITES_DIR,
  REPORTS_DIR,
  HISTORY_DIR,
  LOGS_DIR: path.join(REPORTS_DIR, 'logs'),
  PLAYWRIGHT_REPORT_DIR,
  FILE_UPLOADS_DIR,
  PROJECT_JSON,
  ENV_LOCAL,
  AUDIT_LOG_FILE: path.join(ROOT_DIR, 'audit-log.json'),
  JENKINS_CONFIG_FILE: path.join(TEST_PLANS_DIR, 'jenkins-config.json'),
  JENKINS_FILE: path.join(ROOT_DIR, 'Jenkinsfile'),
  MCP_SERVERS_FILE: path.join(TEST_PLANS_DIR, 'mcp-servers.json'),
  SUPPORTED_BROWSERS,
  CODE_SERVER_PORT: parseInt(process.env.CODE_SERVER_PORT || '4050', 10),
  CODE_SERVER_HOST: '127.0.0.1',
};
