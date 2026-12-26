// Emails suite results to the people listed in project.json: one suite's results
// (sendReport), or one combined email for several suites (sendCombinedReport).
// Called automatically by run-suite.js after a suite run; can also be run on its own
// to (re)send the last results of a suite:
//   node scripts/send-report.js smoke
//   node scripts/send-report.js smoke --dry-run   (build the email, don't send it)
//
// The email body is also saved to reports/<suite>/email.html so you can preview it.
// SMTP login comes from SMTP_USER / SMTP_PASS (environment variables or .env.local).

const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const { renderCharts, renderCombinedCharts } = require('./report-charts');
const { buildCombinedDashboard } = require('./combine-dashboards');

const ROOT = path.resolve(__dirname, '..');
const PROJECT_FILE = path.join(ROOT, 'project.json');

function loadProject() {
  const project = JSON.parse(fs.readFileSync(PROJECT_FILE, 'utf-8'));
  const email = project.email ?? {};
  if (email.enabled && !(email.to ?? []).length) {
    throw new Error(`${PROJECT_FILE}: "email.to" needs at least one address`);
  }
  if (!['always', 'failure'].includes(email.sendOn ?? 'always')) {
    throw new Error(`${PROJECT_FILE}: "email.sendOn" must be "always" or "failure"`);
  }
  return project;
}

/** Reads reports/<suite>/results.json (Playwright JSON reporter) into a summary. */
function summarize(resultsFile) {
  const report = JSON.parse(fs.readFileSync(resultsFile, 'utf-8'));
  const tests = [];
  const collect = (node, titlePath) => {
    for (const spec of node.specs ?? []) {
      for (const test of spec.tests) {
        const error = test.results.at(-1)?.error?.message ?? '';
        tests.push({
          title: [...titlePath, spec.title].join(' › '),
          file: spec.file,
          browser: test.projectName,
          status: test.status, // expected | unexpected | flaky | skipped
          durationMs: test.results.at(-1)?.duration ?? 0,
          error: error.replace(/\u001b\[[0-9;]*m/g, '').split('\n')[0],
        });
      }
    }
    for (const child of node.suites ?? []) {
      collect(child, child.type === 'describe' ? [...titlePath, child.title] : titlePath);
    }
  };
  for (const fileSuite of report.suites ?? []) collect(fileSuite, []);

  const count = (status, browser) =>
    tests.filter((t) => t.status === status && (!browser || t.browser === browser)).length;
  const browsers = [...new Set(tests.map((t) => t.browser))].map((name) => ({
    name,
    total: tests.filter((t) => t.browser === name).length,
    passed: count('expected', name),
    failed: count('unexpected', name),
    flaky: count('flaky', name),
    skipped: count('skipped', name),
  }));

  // API tests, grouped by their method folder (tests/api/<get|post|...|flows>/).
  const apiTests = tests.filter((t) => t.browser === 'api');
  const groupOf = (t) => t.file.replace(/\\/g, '/').split('/')[1] ?? 'other';
  const order = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'flows'];
  const api = [...new Set(apiTests.map(groupOf))]
    .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))
    .map((group) => {
      const list = apiTests.filter((t) => groupOf(t) === group);
      const n = (status) => list.filter((t) => t.status === status).length;
      return {
        name: group === 'flows' ? 'Flows' : group.toUpperCase(),
        total: list.length, passed: n('expected'), failed: n('unexpected'), flaky: n('flaky'), skipped: n('skipped'),
      };
    });

  return {
    startTime: new Date(report.stats.startTime),
    durationMs: report.stats.duration,
    total: tests.length,
    passed: count('expected'),
    failed: count('unexpected'),
    flaky: count('flaky'),
    skipped: count('skipped'),
    browsers,
    api,
    tests,
    failures: tests.filter((t) => t.status === 'unexpected'),
  };
}

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function formatDuration(ms) {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

/**
 * @param {{ cid: string, alt: string, width: number }[]} charts
 * @param {(chart: { cid: string }) => string} chartSrc image URL for a chart (cid: in the email, a file in the preview)
 */
function buildHtml(project, suiteName, summary, notes, charts, chartSrc) {
  const passed = summary.failed === 0;
  const passRate = summary.total > 0 ? Math.round((summary.passed / summary.total) * 100) : 0;
  const statusColor = passed ? '#10b981' : '#ef4444';
  const statusText = passed ? 'PASSED' : 'FAILED';
  const hasApi = summary.api && summary.api.length > 0;
  const projectName = project.projectName || 'My Project';
  const environment = project.environment || 'QA';
  const formattedDate = summary.startTime.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const durationText = formatDuration(summary.durationMs);

  const preheader = `${projectName} QA • ${suiteName} ${statusText}: ${summary.passed}/${summary.total} passed (${passRate}% pass rate) • ${environment} • ${durationText}`;

  // Styles
  const thStyle = 'style="padding:10px 14px;background-color:#f8fafc;border-bottom:2px solid #e2e8f0;color:#475569;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;text-align:left;"';
  const thCenter = 'style="padding:10px 12px;background-color:#f8fafc;border-bottom:2px solid #e2e8f0;color:#475569;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;text-align:center;"';
  const tdStyle = 'style="padding:10px 14px;border-bottom:1px solid #f1f5f9;color:#0f172a;font-size:13px;"';
  const tdCenter = 'style="padding:10px 12px;border-bottom:1px solid #f1f5f9;color:#0f172a;font-size:13px;text-align:center;"';

  const countRows = (rows) => rows
    .map((b) => `<tr>
      <td ${tdStyle}><strong>${escapeHtml(b.name)}</strong></td>
      <td ${tdCenter}><strong>${b.total}</strong></td>
      <td ${tdCenter}><span style="color:#10b981;font-weight:700;">${b.passed}</span></td>
      <td ${tdCenter}><span style="color:${b.failed > 0 ? '#ef4444' : '#94a3b8'};font-weight:${b.failed > 0 ? '700' : '500'};">${b.failed}</span></td>
      <td ${tdCenter}><span style="color:${b.flaky > 0 ? '#f59e0b' : '#94a3b8'};font-weight:${b.flaky > 0 ? '700' : '500'};">${b.flaky}</span></td>
      <td ${tdCenter}><span style="color:#94a3b8;">${b.skipped}</span></td>
    </tr>`)
    .join('');

  const countHead = (label) => `<tr>
    <th ${thStyle}>${label}</th>
    <th ${thCenter}>Total</th>
    <th ${thCenter}>Passed</th>
    <th ${thCenter}>Failed</th>
    <th ${thCenter}>Flaky</th>
    <th ${thCenter}>Skipped</th>
  </tr>`;

  const failureCards = summary.failures.map((f) => `
    <div style="padding:14px 16px;border-bottom:1px solid #fee2e2;">
      <div style="font-weight:700;color:#0f172a;font-size:13px;margin-bottom:3px;">${escapeHtml(f.title)}</div>
      <div style="font-size:11px;color:#64748b;margin-bottom:8px;font-family:'SFMono-Regular',Consolas,monospace;">
        ${escapeHtml(f.file)} &bull; <span style="background-color:#fee2e2;color:#991b1b;padding:1px 6px;border-radius:4px;font-weight:600;">${escapeHtml(f.browser || 'test')}</span>
      </div>
      <div style="background-color:#0f172a;color:#fca5a5;padding:10px 14px;border-radius:6px;font-family:'SFMono-Regular',Consolas,monospace;font-size:11px;line-height:1.45;word-break:break-all;">
        ${escapeHtml(f.error || 'Test failed without explicit error message')}
      </div>
    </div>
  `).join('');

  const notesHtml = notes.length ? `
    <div style="margin-top:24px;padding:14px 16px;background-color:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #6366f1;border-radius:6px;font-size:12px;color:#475569;line-height:1.5;">
      <strong style="color:#0f172a;display:block;margin-bottom:4px;">📎 Attached Reports & Artifacts:</strong>
      ${notes.map((n) => `<div style="margin-top:3px;">&bull; ${escapeHtml(n)}</div>`).join('')}
    </div>
  ` : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(projectName)}: ${escapeHtml(suiteName)} suite ${statusText}</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, p, a, th, span { font-family: Segoe UI, Arial, sans-serif !important; }
  </style>
  <![endif]-->
</head>
<body style="margin:0;padding:28px 12px;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;color:#1e293b;">
  <!-- Preheader -->
  <div style="display:none;font-size:1px;color:#ffffff;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">
    ${escapeHtml(preheader)}
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
    <tr>
      <td align="center">
        <!-- Main Container Card -->
        <table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;width:100%;background-color:#ffffff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,0.06);">
          
          <!-- Obsidian Brand Header -->
          <tr>
            <td style="padding:22px 28px;background-color:#0f172a;border-bottom:1px solid #1e293b;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <div style="display:inline-block;padding:3px 8px;border-radius:4px;background-color:#38bdf8;color:#0f172a;font-size:11px;font-weight:800;letter-spacing:0.5px;margin-right:8px;vertical-align:middle;">QA</div>
                    <span style="font-size:16px;font-weight:700;color:#ffffff;letter-spacing:-0.2px;vertical-align:middle;">${escapeHtml(projectName)}</span>
                    <span style="font-size:12px;color:#94a3b8;margin-left:6px;vertical-align:middle;">QA Automation</span>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="background-color:rgba(255,255,255,0.1);color:#93c5fd;padding:4px 12px;border-radius:9999px;font-size:11px;font-family:monospace;font-weight:600;border:1px solid rgba(255,255,255,0.2);text-transform:uppercase;">
                      ${escapeHtml(environment)}
                    </span>
                  </td>
                </tr>
              </table>
              <div style="margin-top:14px;">
                <h1 style="margin:0 0 4px;font-size:20px;font-weight:700;color:#ffffff;letter-spacing:-0.4px;">
                  ${escapeHtml(suiteName.toUpperCase())} Suite Results
                </h1>
                <p style="margin:0;font-size:12px;color:#94a3b8;">
                  Automated Test Execution &bull; ${formattedDate}
                </p>
              </div>
            </td>
          </tr>

          <!-- Main Body Padding -->
          <tr>
            <td style="padding:24px 28px;">

              <!-- Status Banner -->
              <div style="background-color:${passed ? '#ecfdf5' : '#fff1f2'};border:1px solid ${passed ? '#a7f3d0' : '#fecdd3'};border-radius:8px;padding:16px 20px;margin-bottom:20px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      <span style="display:inline-block;background-color:${statusColor};color:#ffffff;font-size:11px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;padding:3px 10px;border-radius:9999px;margin-bottom:6px;">
                        ${statusText}
                      </span>
                      <div style="font-size:16px;font-weight:700;color:${passed ? '#065f46' : '#9f1239'};line-height:1.3;">
                        ${passed ? `All ${summary.passed} Tests Passed Successfully` : `${summary.failed} of ${summary.total} Tests Failed`}
                      </div>
                      <div style="font-size:12px;color:${passed ? '#047857' : '#be123c'};margin-top:3px;">
                        ${summary.passed} passed${summary.failed ? `, ${summary.failed} failed` : ''}${summary.flaky ? `, ${summary.flaky} flaky` : ''}${summary.skipped ? `, ${summary.skipped} skipped` : ''} &bull; ${passRate}% pass rate
                      </div>
                    </td>
                    <td align="right" style="vertical-align:middle;width:56px;">
                      <div style="width:42px;height:42px;line-height:42px;border-radius:50%;background-color:${statusColor};color:#ffffff;font-size:20px;font-weight:700;text-align:center;">
                        ${passed ? '✓' : '✕'}
                      </div>
                    </td>
                  </tr>
                </table>
              </div>

              <!-- KPI Metric Summary Tiles -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:20px;">
                <tr>
                  <td align="center" style="padding:12px 6px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;width:20%;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:4px;">PASS RATE</div>
                    <div style="font-size:20px;font-weight:800;color:${passed ? '#10b981' : '#ef4444'};line-height:1.2;">${passRate}%</div>
                  </td>
                  <td style="width:8px;"></td>
                  <td align="center" style="padding:12px 6px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;width:20%;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:4px;">TOTAL</div>
                    <div style="font-size:20px;font-weight:800;color:#0f172a;line-height:1.2;">${summary.total}</div>
                  </td>
                  <td style="width:8px;"></td>
                  <td align="center" style="padding:12px 6px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;width:20%;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:4px;">PASSED</div>
                    <div style="font-size:20px;font-weight:800;color:#10b981;line-height:1.2;">${summary.passed}</div>
                  </td>
                  <td style="width:8px;"></td>
                  <td align="center" style="padding:12px 6px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;width:20%;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:4px;">FAILED</div>
                    <div style="font-size:20px;font-weight:800;color:${summary.failed > 0 ? '#ef4444' : '#94a3b8'};line-height:1.2;">${summary.failed}</div>
                  </td>
                  <td style="width:8px;"></td>
                  <td align="center" style="padding:12px 6px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;width:20%;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:4px;">DURATION</div>
                    <div style="font-size:18px;font-weight:800;color:#0f172a;line-height:1.2;">${durationText}</div>
                  </td>
                </tr>
              </table>

              <!-- Execution Details Card -->
              <div style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:14px 18px;margin-bottom:24px;">
                <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:10px;border-bottom:1px solid #f1f5f9;padding-bottom:6px;">
                  Execution Parameters
                </div>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="padding:5px 0;color:#64748b;font-size:12px;font-weight:600;width:110px;">Environment:</td>
                    <td style="padding:5px 0;color:#0f172a;font-size:13px;font-weight:600;">${escapeHtml(environment)}</td>
                  </tr>
                  <tr>
                    <td style="padding:5px 0;color:#64748b;font-size:12px;font-weight:600;">Application:</td>
                    <td style="padding:5px 0;color:#0f172a;font-size:13px;">
                      ${project.applicationUrl ? `<a href="${escapeHtml(project.applicationUrl)}" style="color:#2563eb;text-decoration:none;font-weight:500;">${escapeHtml(project.applicationUrl)}</a>` : '-'}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:5px 0;color:#64748b;font-size:12px;font-weight:600;">Started:</td>
                    <td style="padding:5px 0;color:#0f172a;font-size:13px;">${formattedDate}</td>
                  </tr>
                  <tr>
                    <td style="padding:5px 0;color:#64748b;font-size:12px;font-weight:600;">Duration:</td>
                    <td style="padding:5px 0;color:#0f172a;font-size:13px;font-weight:600;">${durationText}</td>
                  </tr>
                  ${summary.runId ? `<tr>
                    <td style="padding:5px 0;color:#64748b;font-size:12px;font-weight:600;">Run ID:</td>
                    <td style="padding:5px 0;">
                      <code style="font-family:'SFMono-Regular',Consolas,monospace;background-color:#f1f5f9;border:1px solid #e2e8f0;padding:2px 8px;border-radius:4px;color:#0f172a;font-weight:600;font-size:11px;">${escapeHtml(summary.runId)}</code>
                    </td>
                  </tr>` : ''}
                </table>
              </div>

              <!-- High-Resolution Charts -->
              ${charts.length ? `
                <div style="margin-bottom:24px;">
                  <div style="font-size:12px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:10px;">
                    Analytics &amp; Duration Charts
                  </div>
                  ${charts.map((c) => `
                    <div style="margin-bottom:16px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:14px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,0.03);">
                      <img src="${chartSrc(c)}" width="${c.width}" alt="${escapeHtml(c.alt)}" style="display:block;max-width:100%;height:auto;margin:0 auto;border:0;">
                    </div>
                  `).join('')}
                </div>
              ` : ''}

              <!-- Results By Browser Table -->
              <div style="margin-bottom:24px;">
                <div style="font-size:12px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;">
                  ${hasApi ? 'Results by Browser / API' : 'Results by Browser'}
                </div>
                <div style="border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                    ${countHead(hasApi ? 'Target' : 'Browser')}
                    ${countRows(summary.browsers)}
                  </table>
                </div>
              </div>

              <!-- API Tests by Method Table (if present) -->
              ${hasApi ? `
                <div style="margin-bottom:24px;">
                  <div style="font-size:12px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;">
                    API Endpoints by Method
                  </div>
                  <div style="border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                      ${countHead('HTTP Method')}
                      ${countRows(summary.api)}
                    </table>
                  </div>
                </div>
              ` : ''}

              <!-- Failed Tests Box (if any) -->
              ${summary.failures.length ? `
                <div style="margin-top:24px;border:1px solid #fecaca;border-radius:8px;background-color:#fff5f5;overflow:hidden;margin-bottom:24px;">
                  <div style="background-color:#fee2e2;padding:12px 16px;border-bottom:1px solid #fecaca;color:#991b1b;font-weight:700;font-size:13px;">
                    ✕ Failed Tests (${summary.failures.length})
                  </div>
                  ${failureCards}
                </div>
              ` : ''}

              <!-- Online Report CTA Button (if reportUrl configured) -->
              ${project.email.reportUrl ? `
                <div style="text-align:center;margin:24px 0 16px;">
                  <a href="${escapeHtml(project.email.reportUrl)}" style="display:inline-block;background-color:#4f46e5;color:#ffffff;font-size:13px;font-weight:600;padding:11px 26px;border-radius:6px;text-decoration:none;box-shadow:0 2px 4px rgba(79,70,229,0.25);">
                    Open Interactive Smart Dashboard &rarr;
                  </a>
                </div>
              ` : ''}

              <!-- Artifacts & Attachment Guidance -->
              ${notesHtml}

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:22px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;text-align:center;font-size:11px;color:#94a3b8;line-height:1.6;">
              Sent automatically by the <strong style="color:#64748b;">${escapeHtml(project.team ?? 'QA Automation')}</strong> framework.<br>
              Automation Studio &bull; Full test timeline and trace recorded to execution history.
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** Picks the report files to attach, skipping any over the size limit. */
function collectAttachments(project, reportDir, suiteName, notes) {
  if (!project.email.attachReports) return [];
  const limit = (project.email.maxAttachmentMB ?? 10) * 1024 * 1024;
  const candidates = [
    { filename: `${suiteName}-dashboard.html`, path: path.join(reportDir, 'dashboard.html') },
    { filename: `${suiteName}-playwright-report.html`, path: path.join(reportDir, 'html', 'index.html') },
    { filename: `${suiteName}-results.xml`, path: path.join(reportDir, 'results.xml') },
  ];
  const attachments = [];
  for (const file of candidates) {
    if (!fs.existsSync(file.path)) continue;
    if (fs.statSync(file.path).size > limit) {
      notes.push(`${file.filename} was not attached because it is larger than ${project.email.maxAttachmentMB ?? 10} MB.`);
      continue;
    }
    attachments.push(file);
  }
  if (attachments.some((a) => a.filename.endsWith('-dashboard.html'))) {
    notes.push(`Open the attached ${suiteName}-dashboard.html in a browser for charts, the execution timeline, and every test's steps, errors and screenshots. Traces stay in reports/ on the machine that ran the suite.`);
  } else if (attachments.some((a) => a.filename.endsWith('.html'))) {
    notes.push('Open the attached HTML report in a browser for full details. Traces stay in reports/ on the machine that ran the suite.');
  }
  return attachments;
}

/**
 * @param {string} suiteName
 * @param {{ dryRun?: boolean, runId?: string }} [options]
 * @returns {Promise<boolean>} true if sent (or skipped on purpose), false on error
 */
async function sendReport(suiteName, { dryRun = false, runId } = {}) {
  try {
    const project = loadProject();
    const email = project.email ?? {};
    if (!email.enabled) {
      console.log('Email: disabled in project.json, not sending.');
      return true;
    }

    const reportDir = path.join(ROOT, 'reports', suiteName);
    const resultsFile = path.join(reportDir, 'results.json');
    if (!fs.existsSync(resultsFile)) {
      throw new Error(`No results found at ${resultsFile}. Run the suite first: suite.bat ${suiteName}`);
    }

    const summary = summarize(resultsFile);
    summary.runId = runId;
    if (email.sendOn === 'failure' && summary.failed === 0) {
      console.log('Email: all tests passed and sendOn is "failure", not sending.');
      return true;
    }

    const notes = [];
    const attachments = collectAttachments(project, reportDir, suiteName, notes);

    /** @type {{ cid: string, file: string, alt: string, width: number }[]} */
    let charts = [];
    if (email.charts !== false) {
      try {
        charts = await renderCharts(summary, path.join(reportDir, 'charts'));
      } catch (error) {
        // Charts are a nice-to-have; the email still goes out with the tables.
        console.error(`Email: charts could not be drawn, sending without them. ${String(error.message).split('\n')[0]}`);
      }
    }
    const html = buildHtml(project, suiteName, summary, notes, charts, (c) => `cid:${c.cid}`);
    const status = summary.failed === 0 ? 'PASSED' : 'FAILED';
    const subject = `${email.subjectPrefix ? `${email.subjectPrefix} ` : ''}${suiteName} suite ${status}: ` +
      `${summary.passed}/${summary.total} passed${summary.failed ? `, ${summary.failed} failed` : ''}`;

    fs.writeFileSync(
      path.join(reportDir, 'email.html'),
      buildHtml(project, suiteName, summary, notes, charts, (c) => `charts/${c.cid}.png`),
    );

    if (dryRun) {
      console.log(`Email (dry run, not sent): "${subject}"`);
      console.log(`  to: ${email.to.join(', ')}`);
      console.log(`  attachments: ${attachments.map((a) => a.filename).join(', ') || '(none)'}`);
      console.log(`  preview: reports/${suiteName}/email.html`);
      return true;
    }

    await deliver(email, { subject, html, attachments, charts });
    return true;
  } catch (error) {
    console.error(`Email: NOT sent. ${error.message}`);
    return false;
  }
}

/** Sends an email through the SMTP server in project.json, with the charts as inline images. */
async function deliver(email, { subject, html, attachments, charts }) {
  if (fs.existsSync(path.join(ROOT, '.env.local'))) process.loadEnvFile(path.join(ROOT, '.env.local'));
  const { SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_USER || !SMTP_PASS) {
    throw new Error('SMTP_USER and SMTP_PASS are not set. Fill them in in .env.local.');
  }

  const transport = nodemailer.createTransport({
    host: email.smtp.host,
    port: email.smtp.port,
    secure: email.smtp.secure,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  await transport.sendMail({
    from: email.from ?? SMTP_USER,
    to: email.to,
    cc: email.cc,
    bcc: email.bcc,
    subject,
    html,
    attachments: [
      ...attachments,
      // Inline images, shown in the body via <img src="cid:...">.
      ...charts.map((c) => ({ filename: `${c.cid}.png`, path: c.file, cid: c.cid, contentDisposition: 'inline' })),
    ],
  });
  console.log(`Email: sent "${subject}" to ${[...email.to, ...(email.cc ?? [])].join(', ')}`);
}

// ---------- combined email for several suites ----------

const COMBINED_DIR = path.join(ROOT, 'reports', 'all-suites');

function buildCombinedHtml(project, combined, notes, charts, chartSrc) {
  const passed = combined.failed === 0 && combined.missing.length === 0;
  const passRate = combined.total > 0 ? Math.round((combined.passed / combined.total) * 100) : 0;
  const statusColor = passed ? '#10b981' : '#ef4444';
  const statusText = passed ? 'PASSED' : 'FAILED';
  const projectName = project.projectName || 'My Project';
  const environment = project.environment || 'QA';
  const formattedDate = combined.startTime.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const durationText = formatDuration(combined.durationMs);

  const preheader = `${projectName} QA • ${combined.suites.length} Suites ${statusText}: ${combined.passed}/${combined.total} passed (${passRate}% pass rate) • ${environment} • ${durationText}`;

  // Styles
  const thStyle = 'style="padding:10px 14px;background-color:#f8fafc;border-bottom:2px solid #e2e8f0;color:#475569;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;text-align:left;"';
  const thCenter = 'style="padding:10px 12px;background-color:#f8fafc;border-bottom:2px solid #e2e8f0;color:#475569;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;text-align:center;"';
  const tdStyle = 'style="padding:10px 14px;border-bottom:1px solid #f1f5f9;color:#0f172a;font-size:13px;"';
  const tdCenter = 'style="padding:10px 12px;border-bottom:1px solid #f1f5f9;color:#0f172a;font-size:13px;text-align:center;"';

  const suiteRows = combined.suites.map((s) => {
    const sPassed = s.failed === 0;
    return `
      <tr>
        <td ${tdStyle}><strong>${escapeHtml(s.name)}</strong></td>
        <td ${tdCenter}>
          <span style="display:inline-block;padding:2px 8px;border-radius:9999px;font-size:10px;font-weight:700;background-color:${sPassed ? '#ecfdf5' : '#fef2f2'};color:${sPassed ? '#059669' : '#e11d48'};border:1px solid ${sPassed ? '#a7f3d0' : '#fecaca'};">
            ${sPassed ? 'PASSED' : 'FAILED'}
          </span>
        </td>
        <td ${tdCenter}><strong>${s.total}</strong></td>
        <td ${tdCenter}><span style="color:#10b981;font-weight:700;">${s.passed}</span></td>
        <td ${tdCenter}><span style="color:${s.failed > 0 ? '#ef4444' : '#94a3b8'};font-weight:${s.failed > 0 ? '700' : '500'};">${s.failed}</span></td>
        <td ${tdCenter}><span style="color:${s.flaky > 0 ? '#f59e0b' : '#94a3b8'};font-weight:${s.flaky > 0 ? '700' : '500'};">${s.flaky}</span></td>
        <td ${tdCenter}><span style="color:#94a3b8;">${s.skipped}</span></td>
        <td ${tdCenter}><span style="color:#64748b;font-size:12px;">${formatDuration(s.durationMs)}</span></td>
      </tr>
    `;
  }).join('');

  const failureCards = combined.failures.map((f) => `
    <div style="padding:14px 16px;border-bottom:1px solid #fee2e2;">
      <div style="font-weight:700;color:#0f172a;font-size:13px;margin-bottom:3px;">${escapeHtml(f.title)}</div>
      <div style="font-size:11px;color:#64748b;margin-bottom:8px;font-family:'SFMono-Regular',Consolas,monospace;">
        Suite: <span style="color:#4f46e5;font-weight:600;">${escapeHtml(f.suite)}</span> &bull; ${escapeHtml(f.file)} &bull; <span style="background-color:#fee2e2;color:#991b1b;padding:1px 6px;border-radius:4px;font-weight:600;">${escapeHtml(f.browser || 'test')}</span>
      </div>
      <div style="background-color:#0f172a;color:#fca5a5;padding:10px 14px;border-radius:6px;font-family:'SFMono-Regular',Consolas,monospace;font-size:11px;line-height:1.45;word-break:break-all;">
        ${escapeHtml(f.error || 'Test failed without explicit error message')}
      </div>
    </div>
  `).join('');

  const notesHtml = notes.length ? `
    <div style="margin-top:24px;padding:14px 16px;background-color:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #6366f1;border-radius:6px;font-size:12px;color:#475569;line-height:1.5;">
      <strong style="color:#0f172a;display:block;margin-bottom:4px;">📎 Consolidated Artifacts &amp; Attachments:</strong>
      ${notes.map((n) => `<div style="margin-top:3px;">&bull; ${escapeHtml(n)}</div>`).join('')}
    </div>
  ` : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(projectName)}: ${combined.suites.length} Suites ${statusText}</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td, p, a, th, span { font-family: Segoe UI, Arial, sans-serif !important; }
  </style>
  <![endif]-->
</head>
<body style="margin:0;padding:28px 12px;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;color:#1e293b;">
  <!-- Preheader -->
  <div style="display:none;font-size:1px;color:#ffffff;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">
    ${escapeHtml(preheader)}
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
    <tr>
      <td align="center">
        <!-- Main Container Card -->
        <table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;width:100%;background-color:#ffffff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,0.06);">
          
          <!-- Obsidian Brand Header -->
          <tr>
            <td style="padding:22px 28px;background-color:#0f172a;border-bottom:1px solid #1e293b;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <div style="display:inline-block;padding:3px 8px;border-radius:4px;background-color:#38bdf8;color:#0f172a;font-size:11px;font-weight:800;letter-spacing:0.5px;margin-right:8px;vertical-align:middle;">QA</div>
                    <span style="font-size:16px;font-weight:700;color:#ffffff;letter-spacing:-0.2px;vertical-align:middle;">${escapeHtml(projectName)}</span>
                    <span style="font-size:12px;color:#94a3b8;margin-left:6px;vertical-align:middle;">QA Automation</span>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="background-color:rgba(255,255,255,0.1);color:#93c5fd;padding:4px 12px;border-radius:9999px;font-size:11px;font-family:monospace;font-weight:600;border:1px solid rgba(255,255,255,0.2);text-transform:uppercase;">
                      ${escapeHtml(environment)}
                    </span>
                  </td>
                </tr>
              </table>
              <div style="margin-top:14px;">
                <h1 style="margin:0 0 4px;font-size:20px;font-weight:700;color:#ffffff;letter-spacing:-0.4px;">
                  ${combined.suites.length} Suites Consolidated Execution
                </h1>
                <p style="margin:0;font-size:12px;color:#94a3b8;">
                  Suites: ${escapeHtml(combined.suites.map((s) => s.name).join(', '))} &bull; ${formattedDate}
                </p>
              </div>
            </td>
          </tr>

          <!-- Main Body Padding -->
          <tr>
            <td style="padding:24px 28px;">

              <!-- Status Banner -->
              <div style="background-color:${passed ? '#ecfdf5' : '#fff1f2'};border:1px solid ${passed ? '#a7f3d0' : '#fecdd3'};border-radius:8px;padding:16px 20px;margin-bottom:20px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      <span style="display:inline-block;background-color:${statusColor};color:#ffffff;font-size:11px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;padding:3px 10px;border-radius:9999px;margin-bottom:6px;">
                        ${statusText}
                      </span>
                      <div style="font-size:16px;font-weight:700;color:${passed ? '#065f46' : '#9f1239'};line-height:1.3;">
                        ${passed ? `All ${combined.passed} Tests Passed Across ${combined.suites.length} Suites` : `${combined.failed} of ${combined.total} Tests Failed`}
                      </div>
                      <div style="font-size:12px;color:${passed ? '#047857' : '#be123c'};margin-top:3px;">
                        ${combined.passed} passed${combined.failed ? `, ${combined.failed} failed` : ''}${combined.flaky ? `, ${combined.flaky} flaky` : ''}${combined.skipped ? `, ${combined.skipped} skipped` : ''} &bull; ${passRate}% pass rate
                      </div>
                    </td>
                    <td align="right" style="vertical-align:middle;width:56px;">
                      <div style="width:42px;height:42px;line-height:42px;border-radius:50%;background-color:${statusColor};color:#ffffff;font-size:20px;font-weight:700;text-align:center;">
                        ${passed ? '✓' : '✕'}
                      </div>
                    </td>
                  </tr>
                </table>
              </div>

              <!-- KPI Metric Summary Tiles -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:20px;">
                <tr>
                  <td align="center" style="padding:12px 6px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;width:20%;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:4px;">PASS RATE</div>
                    <div style="font-size:20px;font-weight:800;color:${passed ? '#10b981' : '#ef4444'};line-height:1.2;">${passRate}%</div>
                  </td>
                  <td style="width:8px;"></td>
                  <td align="center" style="padding:12px 6px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;width:20%;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:4px;">TOTAL</div>
                    <div style="font-size:20px;font-weight:800;color:#0f172a;line-height:1.2;">${combined.total}</div>
                  </td>
                  <td style="width:8px;"></td>
                  <td align="center" style="padding:12px 6px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;width:20%;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:4px;">PASSED</div>
                    <div style="font-size:20px;font-weight:800;color:#10b981;line-height:1.2;">${combined.passed}</div>
                  </td>
                  <td style="width:8px;"></td>
                  <td align="center" style="padding:12px 6px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;width:20%;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:4px;">FAILED</div>
                    <div style="font-size:20px;font-weight:800;color:${combined.failed > 0 ? '#ef4444' : '#94a3b8'};line-height:1.2;">${combined.failed}</div>
                  </td>
                  <td style="width:8px;"></td>
                  <td align="center" style="padding:12px 6px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;width:20%;">
                    <div style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:4px;">DURATION</div>
                    <div style="font-size:18px;font-weight:800;color:#0f172a;line-height:1.2;">${durationText}</div>
                  </td>
                </tr>
              </table>

              <!-- Execution Details Card -->
              <div style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:14px 18px;margin-bottom:24px;">
                <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:10px;border-bottom:1px solid #f1f5f9;padding-bottom:6px;">
                  Execution Parameters
                </div>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="padding:5px 0;color:#64748b;font-size:12px;font-weight:600;width:120px;">Suites:</td>
                    <td style="padding:5px 0;color:#0f172a;font-size:13px;font-weight:600;">${escapeHtml(combined.suites.map((s) => s.name).join(', '))}</td>
                  </tr>
                  <tr>
                    <td style="padding:5px 0;color:#64748b;font-size:12px;font-weight:600;">Environment:</td>
                    <td style="padding:5px 0;color:#0f172a;font-size:13px;font-weight:600;">${escapeHtml(environment)}</td>
                  </tr>
                  <tr>
                    <td style="padding:5px 0;color:#64748b;font-size:12px;font-weight:600;">Application:</td>
                    <td style="padding:5px 0;color:#0f172a;font-size:13px;">
                      ${project.applicationUrl ? `<a href="${escapeHtml(project.applicationUrl)}" style="color:#2563eb;text-decoration:none;font-weight:500;">${escapeHtml(project.applicationUrl)}</a>` : '-'}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:5px 0;color:#64748b;font-size:12px;font-weight:600;">Started:</td>
                    <td style="padding:5px 0;color:#0f172a;font-size:13px;">${formattedDate}</td>
                  </tr>
                  <tr>
                    <td style="padding:5px 0;color:#64748b;font-size:12px;font-weight:600;">Total Duration:</td>
                    <td style="padding:5px 0;color:#0f172a;font-size:13px;font-weight:600;">${durationText}</td>
                  </tr>
                  ${combined.runId ? `<tr>
                    <td style="padding:5px 0;color:#64748b;font-size:12px;font-weight:600;">Run ID:</td>
                    <td style="padding:5px 0;">
                      <code style="font-family:'SFMono-Regular',Consolas,monospace;background-color:#f1f5f9;border:1px solid #e2e8f0;padding:2px 8px;border-radius:4px;color:#0f172a;font-weight:600;font-size:11px;">${escapeHtml(combined.runId)}</code>
                    </td>
                  </tr>` : ''}
                </table>
              </div>

              <!-- High-Resolution Charts -->
              ${charts.length ? `
                <div style="margin-bottom:24px;">
                  <div style="font-size:12px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:10px;">
                    Consolidated Charts
                  </div>
                  ${charts.map((c) => `
                    <div style="margin-bottom:16px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:14px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,0.03);">
                      <img src="${chartSrc(c)}" width="${c.width}" alt="${escapeHtml(c.alt)}" style="display:block;max-width:100%;height:auto;margin:0 auto;border:0;">
                    </div>
                  `).join('')}
                </div>
              ` : ''}

              <!-- Results By Suite Table -->
              <div style="margin-bottom:24px;">
                <div style="font-size:12px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px;">
                  Results by Suite
                </div>
                <div style="border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                    <tr>
                      <th ${thStyle}>Suite</th>
                      <th ${thCenter}>Result</th>
                      <th ${thCenter}>Total</th>
                      <th ${thCenter}>Passed</th>
                      <th ${thCenter}>Failed</th>
                      <th ${thCenter}>Flaky</th>
                      <th ${thCenter}>Skipped</th>
                      <th ${thCenter}>Duration</th>
                    </tr>
                    ${suiteRows}
                  </table>
                </div>
              </div>

              <!-- Missing Suites Alert (if any) -->
              ${combined.missing.length ? `
                <div style="margin:16px 0;padding:12px 16px;background-color:#fff1f2;border:1px solid #fecdd3;border-radius:6px;color:#e11d48;font-size:12px;font-weight:600;">
                  &#9888; Missing results for: ${escapeHtml(combined.missing.join(', '))} (check execution output).
                </div>
              ` : ''}

              <!-- Failed Tests Box (if any) -->
              ${combined.failures.length ? `
                <div style="margin-top:24px;border:1px solid #fecaca;border-radius:8px;background-color:#fff5f5;overflow:hidden;margin-bottom:24px;">
                  <div style="background-color:#fee2e2;padding:12px 16px;border-bottom:1px solid #fecaca;color:#991b1b;font-weight:700;font-size:13px;">
                    ✕ Failed Tests (${combined.failures.length})
                  </div>
                  ${failureCards}
                </div>
              ` : ''}

              <!-- Online Report CTA Button (if reportUrl configured) -->
              ${project.email.reportUrl ? `
                <div style="text-align:center;margin:24px 0 16px;">
                  <a href="${escapeHtml(project.email.reportUrl)}" style="display:inline-block;background-color:#4f46e5;color:#ffffff;font-size:13px;font-weight:600;padding:11px 26px;border-radius:6px;text-decoration:none;box-shadow:0 2px 4px rgba(79,70,229,0.25);">
                    Open Consolidated Interactive Dashboard &rarr;
                  </a>
                </div>
              ` : ''}

              <!-- Artifacts & Attachment Guidance -->
              ${notesHtml}

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:22px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;text-align:center;font-size:11px;color:#94a3b8;line-height:1.6;">
              Sent automatically by the <strong style="color:#64748b;">${escapeHtml(project.team ?? 'QA Automation')}</strong> framework.<br>
              Automation Studio &bull; Full multi-suite execution logged to central history.
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Reads the results of several suites and adds them up. Used by the combined email
 * and by the Teams reporter, so both always show the same numbers.
 * Suites without a results.json are listed in `missing`.
 * @param {string[]} suiteNames
 */
function combineSummaries(suiteNames) {
  const suites = [];
  const missing = [];
  for (const name of suiteNames) {
    const resultsFile = path.join(ROOT, 'reports', name, 'results.json');
    if (!fs.existsSync(resultsFile)) { missing.push(name); continue; }
    suites.push({ name, summary: summarize(resultsFile) });
  }
  const sum = (key) => suites.reduce((n, s) => n + s.summary[key], 0);
  const combined = {
    total: sum('total'), passed: sum('passed'), failed: sum('failed'), flaky: sum('flaky'), skipped: sum('skipped'),
    startTime: new Date(suites.length ? Math.min(...suites.map((s) => s.summary.startTime.getTime())) : Date.now()),
    durationMs: sum('durationMs'),
    suites: suites.map(({ name, summary: s }) => ({
      name, total: s.total, passed: s.passed, failed: s.failed, flaky: s.flaky, skipped: s.skipped, durationMs: s.durationMs,
    })),
    failures: suites.flatMap(({ name, summary }) => summary.failures.map((f) => ({ ...f, suite: name }))),
    missing,
  };
  return { suites, missing, combined };
}

/**
 * Sends ONE email covering several suites that ran one after another.
 * @param {string[]} suiteNames
 * @param {{ dryRun?: boolean, runId?: string }} [options]
 * @returns {Promise<boolean>}
 */
async function sendCombinedReport(suiteNames, { dryRun = false, runId } = {}) {
  try {
    const project = loadProject();
    const email = project.email ?? {};
    if (!email.enabled) {
      console.log('Email: disabled in project.json, not sending.');
      return true;
    }

    const { suites, missing, combined } = combineSummaries(suiteNames);
    if (!suites.length) throw new Error(`No results found for any of: ${suiteNames.join(', ')}. Run the suites first.`);
    combined.runId = runId;

    if (email.sendOn === 'failure' && combined.failed === 0 && missing.length === 0) {
      console.log('Email: all tests passed and sendOn is "failure", not sending.');
      return true;
    }

    // Attach ONE consolidated dashboard covering every suite.
    const notes = [];
    const attachments = [];
    if (email.attachReports) {
      const dashboard = buildCombinedDashboard(suites.map((s) => s.name));
      const limit = (email.maxAttachmentMB ?? 10) * 1024 * 1024;
      if (dashboard && fs.statSync(dashboard.file).size > limit) {
        notes.push(`all-suites-dashboard.html was not attached because it is larger than ${email.maxAttachmentMB ?? 10} MB. It is in reports/all-suites/ on the machine that ran the suites.`);
      } else if (dashboard) {
        attachments.push({ filename: 'all-suites-dashboard.html', path: dashboard.file });
        notes.push('Open the attached all-suites-dashboard.html in a browser for one consolidated report of every suite: charts by suite, browser and API method, the timeline, and every test\'s steps and errors (filter by suite at the top of the test list). Per-suite reports, JUnit XML and traces stay in reports/<suite>/ on the machine that ran the suites.');
      }
    }

    /** @type {{ cid: string, file: string, alt: string, width: number }[]} */
    let charts = [];
    if (email.charts !== false) {
      try {
        charts = await renderCombinedCharts(combined, path.join(COMBINED_DIR, 'charts'));
      } catch (error) {
        console.error(`Email: charts could not be drawn, sending without them. ${String(error.message).split('\n')[0]}`);
      }
    }

    const status = combined.failed === 0 && missing.length === 0 ? 'PASSED' : 'FAILED';
    const subject = `${email.subjectPrefix ? `${email.subjectPrefix} ` : ''}${suites.length} suites ${status} ` +
      `(${combined.suites.map((s) => s.name).join(', ')}): ${combined.passed}/${combined.total} passed` +
      `${combined.failed ? `, ${combined.failed} failed` : ''}`;
    const html = buildCombinedHtml(project, combined, notes, charts, (c) => `cid:${c.cid}`);

    fs.mkdirSync(COMBINED_DIR, { recursive: true });
    fs.writeFileSync(path.join(COMBINED_DIR, 'email.html'), buildCombinedHtml(project, combined, notes, charts, (c) => `charts/${c.cid}.png`));

    if (dryRun) {
      console.log(`Email (dry run, not sent): "${subject}"`);
      console.log(`  to: ${email.to.join(', ')}`);
      console.log(`  attachments: ${attachments.map((a) => a.filename).join(', ') || '(none)'}`);
      console.log('  preview: reports/all-suites/email.html');
      return true;
    }

    await deliver(email, { subject, html, attachments, charts });
    return true;
  } catch (error) {
    console.error(`Email: NOT sent. ${error.message}`);
    return false;
  }
}

module.exports = { sendReport, sendCombinedReport, combineSummaries, loadProject };

if (require.main === module) {
  const args = process.argv.slice(2);
  const names = args.filter((a) => !a.startsWith('-'));
  const dryRun = args.includes('--dry-run');
  if (!names.length) {
    console.error('Usage: node scripts/send-report.js <suite> [<suite> ...] [--dry-run]');
    process.exit(1);
  }
  const action = names.length === 1 ? sendReport(names[0], { dryRun }) : sendCombinedReport(names, { dryRun });
  action.then((ok) => process.exit(ok ? 0 : 1));
}
