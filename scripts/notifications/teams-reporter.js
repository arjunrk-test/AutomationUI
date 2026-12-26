// Posts a run's result to a Microsoft Teams channel as an Adaptive Card, through a
// Teams Workflows webhook ("Send webhook alerts to a channel" / trigger "When a Teams
// webhook request is received"). Office 365 Connector webhooks were retired in May 2026.
//
// What the webhook can and can't do (Microsoft docs, 2026):
//   - it can only ADD a message; it can't read, edit or delete earlier ones
//   - message size limit about 28 KB; throttled above ~4 requests per second
//   - it answers 202 Accepted: the workflow then posts the card asynchronously, so a
//     card the workflow can't render shows up as a failed run in the workflow's history
//
// The webhook URL is a secret (its sig= part authorises posting): it is read from an
// environment variable and never logged.

const STATUS = {
  passed: { emoji: '✅', label: 'PASSED', style: 'good', color: 'Good' },
  failed: { emoji: '❌', label: 'FAILED', style: 'attention', color: 'Attention' },
  partial: { emoji: '⚠️', label: 'PARTIAL', style: 'warning', color: 'Warning' },
  error: { emoji: '🚨', label: 'EXECUTION ERROR', style: 'attention', color: 'Attention' },
};
const MAX_PAYLOAD_BYTES = 27 * 1024; // stay under Teams' ~28 KB limit
const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504]);

/** 05-Oct-2026 11:30 AM (GMT+5:30) */
function formatDate(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  const month = d.toLocaleString('en-US', { month: 'short' });
  const h = d.getHours() % 12 || 12;
  const zone = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(d).find((x) => x.type === 'timeZoneName')?.value ?? '';
  return `${p(d.getDate())}-${month}-${d.getFullYear()} ${p(h)}:${p(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}${zone ? ` (${zone})` : ''}`;
}

/** 19m 03s */
function formatDuration(ms) {
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  if (m) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

const truncate = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/**
 * Builds the Adaptive Card for a RunResult (see run-result.js).
 * @param {any} r
 * @param {{ compact?: boolean }} [options] compact drops the failed-test list (used if the card is too big)
 */
function buildCard(r, { compact = false } = {}) {
  const st = STATUS[r.status] ?? STATUS.error;
  const t = r.totals;
  const passRate = t.total > 0 ? Math.round((t.passed / t.total) * 100) : (r.status === 'passed' ? 100 : 0);
  const browsers = r.browsers.map((b) => (b === 'api' ? 'api (no browser)' : b)).join(', ') || '–';
  const projectName = r.project.displayName || 'My Project';
  const environment = (r.project.environment || 'QA').toUpperCase();
  const runLabel = r.runNumber ? `Run #${r.runNumber}` : (r.runId ? `Run ${r.runId}` : 'Execution');

  const count = (label, value, color) => ({
    type: 'Column',
    width: 'stretch',
    items: [
      {
        type: 'TextBlock',
        text: String(value),
        size: 'ExtraLarge',
        weight: 'Bolder',
        horizontalAlignment: 'Center',
        ...(color && value !== undefined ? { color } : {}),
      },
      {
        type: 'TextBlock',
        text: label,
        isSubtle: true,
        size: 'Small',
        weight: 'Bolder',
        horizontalAlignment: 'Center',
        spacing: 'None',
      },
    ],
  });

  /** @type {any[]} */
  const body = [
    // 1. Sleek Brand & Status Banner
    {
      type: 'Container',
      style: st.style,
      bleed: true,
      items: [
        {
          type: 'ColumnSet',
          columns: [
            {
              type: 'Column',
              width: 'stretch',
              items: [
                {
                  type: 'TextBlock',
                  text: `🧪 ${projectName} · ${environment}`,
                  size: 'Small',
                  weight: 'Bolder',
                  isSubtle: true,
                },
                {
                  type: 'TextBlock',
                  text: `${st.emoji} ${st.label}`,
                  size: 'ExtraLarge',
                  weight: 'Bolder',
                  color: st.color,
                  spacing: 'None',
                },
              ],
            },
            {
              type: 'Column',
              width: 'auto',
              verticalContentAlignment: 'Center',
              items: [
                {
                  type: 'TextBlock',
                  text: runLabel,
                  size: 'Medium',
                  weight: 'Bolder',
                  horizontalAlignment: 'Right',
                },
                {
                  type: 'TextBlock',
                  text: formatDate(r.endTime || r.startTime),
                  size: 'Small',
                  isSubtle: true,
                  horizontalAlignment: 'Right',
                  spacing: 'None',
                },
              ],
            },
          ],
        },
        {
          type: 'TextBlock',
          text: `${passRate}% Pass Rate · ${t.passed}/${t.total} tests passed · Duration: ${formatDuration(r.durationMs)}`,
          size: 'Default',
          weight: 'Bolder',
          spacing: 'Small',
          wrap: true,
        },
      ],
    },

    // 2. High-Impact KPI Stat Tiles
    {
      type: 'ColumnSet',
      spacing: 'Medium',
      separator: true,
      columns: [
        count('PASS RATE', `${passRate}%`, st.color),
        count('TOTAL', t.total),
        count('PASSED', t.passed, 'Good'),
        count('FAILED', t.failed, t.failed > 0 ? 'Attention' : undefined),
        count('DURATION', formatDuration(r.durationMs)),
      ],
    },
  ];

  // Secondary stats if flaky or skipped tests exist
  if (t.flaky > 0 || t.skipped > 0) {
    body.push({
      type: 'TextBlock',
      text: `${t.flaky > 0 ? `🔁 **${t.flaky} Flaky** test(s) passed on retry   ` : ''}${t.skipped > 0 ? `⏭ **${t.skipped} Skipped** test(s)` : ''}`,
      size: 'Small',
      isSubtle: true,
      horizontalAlignment: 'Center',
      spacing: 'Small',
    });
  }

  // 3. Execution Parameters & Metadata Card
  body.push({
    type: 'Container',
    style: 'emphasis',
    spacing: 'Medium',
    separator: true,
    items: [
      {
        type: 'TextBlock',
        text: '⚙️ Execution Parameters',
        size: 'Small',
        weight: 'Bolder',
        isSubtle: true,
      },
      {
        type: 'FactSet',
        spacing: 'Small',
        facts: [
          { title: 'Project', value: r.project.displayName },
          ...(r.project.application && r.project.application !== r.project.displayName
            ? [{ title: 'Application', value: r.project.application }]
            : []),
          ...(r.project.applicationUrl
            ? [{ title: 'Application URL', value: r.project.applicationUrl }]
            : []),
          { title: 'Environment', value: r.project.environment || '–' },
          { title: 'Browsers', value: browsers },
          { title: 'Suites', value: r.suites.map((s) => s.name).join(', ') || '–' },
          { title: 'Started', value: formatDate(r.startTime) },
          { title: 'Duration', value: `${formatDuration(r.durationMs)} (completed ${formatDate(r.endTime)})` },
          { title: 'Run ID', value: r.runId },
        ],
      },
    ],
  });

  // 4. Execution Error Container (if run itself failed)
  if (r.errorMessage) {
    body.push({
      type: 'Container',
      style: 'attention',
      spacing: 'Medium',
      items: [
        {
          type: 'TextBlock',
          text: `🚨 **Execution Error:** ${truncate(r.errorMessage, 400)}`,
          wrap: true,
        },
      ],
    });
  }

  // 5. Suite Breakdown (when multiple suites run)
  if (r.suites.length > 1) {
    body.push(
      {
        type: 'TextBlock',
        text: `📋 Suite Breakdown (${r.suites.length} Suites)`,
        weight: 'Bolder',
        spacing: 'Medium',
        separator: true,
      },
      {
        type: 'FactSet',
        spacing: 'Small',
        facts: r.suites.map((s) => {
          const sSt = STATUS[s.status] ?? STATUS.error;
          const sRate = s.total > 0 ? Math.round((s.passed / s.total) * 100) : 0;
          return {
            title: `${sSt.emoji} ${s.name}`,
            value: `${s.passed}/${s.total} passed (${sRate}%)${s.failed ? `, ${s.failed} failed` : ''}${s.skipped ? `, ${s.skipped} skipped` : ''} · ${formatDuration(s.durationMs)}`,
          };
        }),
      },
    );
  }

  // 6. Failed Tests List
  if (!compact && r.failures.length) {
    const failureContainerItems = [
      {
        type: 'TextBlock',
        text: `❌ Failed Tests (${r.failureCount > r.failures.length ? `Showing first ${r.failures.length} of ${r.failureCount}` : `${r.failures.length} failed`})`,
        weight: 'Bolder',
        color: 'Attention',
        size: 'Medium',
      },
    ];

    for (const f of r.failures) {
      failureContainerItems.push(
        {
          type: 'TextBlock',
          text: `**${truncate(f.title, 140)}**`,
          wrap: true,
          spacing: 'Small',
          weight: 'Bolder',
        },
        {
          type: 'TextBlock',
          text: `📁 ${f.suite || 'suite'} · 🌐 ${f.browser || 'target'}`,
          isSubtle: true,
          size: 'Small',
          spacing: 'None',
        },
        {
          type: 'TextBlock',
          text: truncate(f.error || 'Test failed without explicit message', 250),
          fontType: 'Monospace',
          size: 'Small',
          color: 'Attention',
          wrap: true,
          spacing: 'None',
        },
      );
    }

    body.push({
      type: 'Container',
      style: 'attention',
      spacing: 'Medium',
      separator: true,
      items: failureContainerItems,
    });
  } else if (compact && r.failureCount) {
    body.push({
      type: 'Container',
      style: 'attention',
      spacing: 'Medium',
      separator: true,
      items: [
        {
          type: 'TextBlock',
          text: `❌ **${r.failureCount} failed test(s)**. Open the detailed report to inspect logs and traces.`,
          wrap: true,
        },
      ],
    });
  }

  // 7. Actions & Report Links
  const actions = [];
  if (r.reportUrl) {
    actions.push({
      type: 'Action.OpenUrl',
      title: '📊 Open Smart Dashboard',
      style: 'positive',
      url: r.reportUrl,
    });
  }
  if (r.ciUrl) {
    actions.push({
      type: 'Action.OpenUrl',
      title: '⚡ View CI / Jenkins Run',
      url: r.ciUrl,
    });
  }
  if (r.project.applicationUrl) {
    actions.push({
      type: 'Action.OpenUrl',
      title: '🌐 Launch Application',
      url: r.project.applicationUrl,
    });
  }

  if (!actions.length) {
    body.push({
      type: 'TextBlock',
      isSubtle: true,
      size: 'Small',
      wrap: true,
      spacing: 'Medium',
      separator: true,
      text: `📊 **Detailed Artifacts:** \`${r.localReport}\` on host \`${r.host || 'local'}\`, attached to email.`,
    });
  }

  return {
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    type: 'AdaptiveCard',
    version: '1.4',
    msteams: { width: 'Full' },
    body,
    ...(actions.length ? { actions } : {}),
  };
}

/** The envelope Teams Workflows webhooks expect for Adaptive Cards. */
function buildPayload(runResult) {
  const wrap = (card) => ({
    type: 'message',
    attachments: [{ contentType: 'application/vnd.microsoft.card.adaptive', contentUrl: null, content: card }],
  });
  let payload = wrap(buildCard(runResult));
  if (Buffer.byteLength(JSON.stringify(payload)) > MAX_PAYLOAD_BYTES) payload = wrap(buildCard(runResult, { compact: true }));
  return payload;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * POSTs the payload. Retries network errors, timeouts, 408/425/429 and 5xx a few times
 * (honouring Retry-After, capped); never retries other 4xx (bad URL, bad payload,
 * disabled workflow). Never throws.
 * @returns {Promise<{ ok: boolean, status?: number, attempts: number, error?: string }>}
 */
async function postToWebhook(webhookUrl, payload, { attempts = 3, timeoutMs = 15000, log = (m) => console.log(`[Teams] ${m}`) } = {}) {
  let url;
  try {
    url = new URL(webhookUrl);
    if (url.protocol !== 'https:') throw new Error('not https');
  } catch {
    return { ok: false, attempts: 0, error: 'The webhook URL is not a valid https:// URL (check the environment variable).' };
  }

  let last = { ok: false, attempts: 0, error: 'not sent' };
  for (let attempt = 1; attempt <= attempts; attempt++) {
    let retryAfterMs = 0;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) return { ok: true, status: response.status, attempts: attempt };
      const detail = (await response.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300);
      last = { ok: false, status: response.status, attempts: attempt, error: `HTTP ${response.status} ${response.statusText}${detail ? `: ${detail}` : ''}` };
      if (!RETRYABLE.has(response.status)) return last;
      const retryAfter = Number(response.headers.get('retry-after'));
      if (retryAfter > 0) retryAfterMs = Math.min(retryAfter * 1000, 30000);
    } catch (error) {
      const name = /** @type {Error} */ (error).name;
      last = {
        ok: false, attempts: attempt,
        error: name === 'TimeoutError' ? `No response within ${timeoutMs / 1000}s` : `Network error: ${/** @type {any} */ (error).cause?.code ?? /** @type {Error} */ (error).message}`,
      };
    }
    if (attempt < attempts) {
      const wait = retryAfterMs || 2000 * 2 ** (attempt - 1);
      log(`Attempt ${attempt} failed (${last.error.split(':')[0]}); retrying in ${Math.round(wait / 1000)}s...`);
      await sleep(wait);
    }
  }
  return last;
}

module.exports = { buildPayload, postToWebhook };
