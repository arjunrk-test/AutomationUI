const fs = require('fs');
const path = require('path');
const { REPORTS_DIR, PLAYWRIGHT_REPORT_DIR } = require('../config');
const { isPathContained } = require('../utils/security');

/**
 * Lists all available test reports across suites.
 */
function listReports() {
  if (!fs.existsSync(REPORTS_DIR)) {
    return [];
  }

  const entries = fs.readdirSync(REPORTS_DIR, { withFileTypes: true });
  const reports = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === 'history') continue;

    const suiteDir = path.join(REPORTS_DIR, entry.name);
    const dashboardHtml = path.join(suiteDir, 'dashboard.html');
    const htmlReport = path.join(suiteDir, 'html', 'index.html');
    const resultsXml = path.join(suiteDir, 'results.xml');
    const resultsJson = path.join(suiteDir, 'results.json');
    const emailHtml = path.join(suiteDir, 'email.html');

    let modifiedTime = null;
    try {
      const stat = fs.statSync(suiteDir);
      modifiedTime = stat.mtime.toISOString();
    } catch {}

    reports.push({
      id: entry.name,
      name: entry.name === 'all-suites' ? 'Consolidated All-Suites' : `${entry.name.toUpperCase()} Suite`,
      suiteName: entry.name,
      modifiedTime,
      hasDashboard: fs.existsSync(dashboardHtml),
      hasHtmlReport: fs.existsSync(htmlReport),
      hasResultsXml: fs.existsSync(resultsXml),
      hasResultsJson: fs.existsSync(resultsJson),
      hasEmailHtml: fs.existsSync(emailHtml),
    });
  }

  // Also check playwright-report/ (plain runs)
  if (fs.existsSync(PLAYWRIGHT_REPORT_DIR)) {
    const defaultHtml = path.join(PLAYWRIGHT_REPORT_DIR, 'index.html');
    if (fs.existsSync(defaultHtml)) {
      reports.push({
        id: 'playwright-report',
        name: 'Default Playwright Run',
        suiteName: 'local',
        modifiedTime: fs.statSync(defaultHtml).mtime.toISOString(),
        hasDashboard: false,
        hasHtmlReport: true,
        hasResultsXml: false,
        hasResultsJson: false,
        hasEmailHtml: false,
      });
    }
  }

  return reports.sort((a, b) => new Date(b.modifiedTime || 0).getTime() - new Date(a.modifiedTime || 0).getTime());
}

/**
 * Safely resolves a report file for static serving.
 * Prevents path traversal and symlink escapes.
 */
function resolveReportPath(subpath) {
  if (typeof subpath !== 'string') return null;

  // Normalize path
  const normalized = path.normalize(subpath).replace(/^(\.\.[\/\\])+/, '');
  const candidate = path.resolve(REPORTS_DIR, normalized);

  // 1. Check if file exists within REPORTS_DIR
  if (isPathContained(REPORTS_DIR, candidate) && fs.existsSync(candidate)) {
    return candidate;
  }

  // 2. Check if file exists within PLAYWRIGHT_REPORT_DIR
  const pwCandidates = [
    path.resolve(PLAYWRIGHT_REPORT_DIR, normalized),
    path.resolve(PLAYWRIGHT_REPORT_DIR, normalized.replace(/^(playwright-report|local)[\/\\]?/, '')),
  ];

  for (const pwCandidate of pwCandidates) {
    if (isPathContained(PLAYWRIGHT_REPORT_DIR, pwCandidate) && fs.existsSync(pwCandidate)) {
      return pwCandidate;
    }
  }

  return null;
}

module.exports = {
  listReports,
  resolveReportPath,
};
