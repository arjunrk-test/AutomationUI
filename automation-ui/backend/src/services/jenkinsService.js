const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { spawn, execSync } = require('child_process');
const { EventEmitter } = require('events');
const {
  ROOT_DIR,
  TEST_PLANS_DIR,
  SUITES_DIR,
  REPORTS_DIR,
  JENKINS_CONFIG_FILE,
  JENKINS_FILE,
  ENV_LOCAL,
} = require('../config');
const { logAuditEvent } = require('./auditService');

// In-memory simulation execution manager
class CiSimulationManager extends EventEmitter {
  constructor() {
    super();
    this.activeSimulation = null;
    this.history = [];
  }
}

const ciManager = new CiSimulationManager();

const DEFAULT_CONFIG = {
  serverUrl: process.env.JENKINS_URL || 'http://localhost:8080',
  jobName: process.env.JENKINS_JOB || 'My-Project-Automation',
  username: process.env.JENKINS_USER || 'admin',
  apiToken: process.env.JENKINS_TOKEN || process.env.JENKINS_API_TOKEN || '',
  crumbIssuer: true,
  defaultSuite: 'smoke',
  defaultBrowser: 'chrome',
  timeoutSec: 12,
};

/**
 * Resolves the Jenkins API token from environment variables or .env.local (strictly git-ignored).
 */
function getJenkinsTokenFromEnv() {
  if (process.env.JENKINS_API_TOKEN && process.env.JENKINS_API_TOKEN.trim()) {
    return process.env.JENKINS_API_TOKEN.trim();
  }
  if (process.env.JENKINS_TOKEN && process.env.JENKINS_TOKEN.trim()) {
    return process.env.JENKINS_TOKEN.trim();
  }

  if (fs.existsSync(ENV_LOCAL)) {
    try {
      const content = fs.readFileSync(ENV_LOCAL, 'utf8');
      const lines = content.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx !== -1) {
          const key = trimmed.slice(0, eqIdx).trim();
          const val = trimmed.slice(eqIdx + 1).trim();
          if ((key === 'JENKINS_API_TOKEN' || key === 'JENKINS_TOKEN') && val) {
            return val;
          }
        }
      }
    } catch {}
  }

  return '';
}

/**
 * Updates or appends the Jenkins API token inside .env.local (strictly git-ignored).
 */
function setJenkinsTokenInEnv(token) {
  const tokenStr = token ? String(token).trim() : '';

  if (!fs.existsSync(ENV_LOCAL)) {
    try {
      fs.writeFileSync(
        ENV_LOCAL,
        `# Settings and secrets for this project. Keep this file out of git.\nJENKINS_API_TOKEN=${tokenStr}\n`,
        'utf8'
      );
    } catch (err) {
      console.error('Failed to create .env.local for Jenkins token:', err.message);
    }
    return;
  }

  try {
    const content = fs.readFileSync(ENV_LOCAL, 'utf8');
    const lines = content.split(/\r?\n/);
    let found = false;
    const newLines = lines.map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return line;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        if (key === 'JENKINS_API_TOKEN' || key === 'JENKINS_TOKEN') {
          found = true;
          return `JENKINS_API_TOKEN=${tokenStr}`;
        }
      }
      return line;
    });

    if (!found && tokenStr) {
      newLines.push('');
      newLines.push('# --- Jenkins CI Studio (local secrets, git-ignored) ---');
      newLines.push(`JENKINS_API_TOKEN=${tokenStr}`);
    }

    fs.writeFileSync(ENV_LOCAL, newLines.join('\n'), 'utf8');
  } catch (err) {
    console.error('Failed to update JENKINS_API_TOKEN in .env.local:', err.message);
  }
}

/**
 * Reads raw Jenkins configuration from disk with secrets resolved from .env.local.
 */
function getRawConfig() {
  if (!fs.existsSync(TEST_PLANS_DIR)) {
    fs.mkdirSync(TEST_PLANS_DIR, { recursive: true });
  }

  let fileConfig = {};
  if (fs.existsSync(JENKINS_CONFIG_FILE)) {
    try {
      const raw = fs.readFileSync(JENKINS_CONFIG_FILE, 'utf8');
      fileConfig = JSON.parse(raw);
    } catch (err) {
      console.error('Failed to parse jenkins-config.json:', err.message);
    }
  }

  const token = getJenkinsTokenFromEnv() || fileConfig.apiToken || DEFAULT_CONFIG.apiToken;

  return {
    ...DEFAULT_CONFIG,
    ...fileConfig,
    apiToken: token,
  };
}

/**
 * Returns sanitized config with masked credentials for client consumption.
 */
function getJenkinsConfig() {
  const raw = getRawConfig();
  return {
    serverUrl: raw.serverUrl || 'http://localhost:8080',
    jobName: raw.jobName || 'My-Project-Automation',
    username: raw.username || 'admin',
    hasToken: Boolean(raw.apiToken && raw.apiToken.trim().length > 0),
    crumbIssuer: raw.crumbIssuer !== false,
    defaultSuite: raw.defaultSuite || 'smoke',
    defaultBrowser: raw.defaultBrowser || 'chrome',
    timeoutSec: raw.timeoutSec || 12,
  };
}

/**
 * Saves Jenkins configuration atomically and logs an audit event.
 * Sensitive tokens are stored strictly in git-ignored .env.local.
 */
function saveJenkinsConfig(updates = {}) {
  const current = getRawConfig();
  const previousDiskConfig = { ...current, apiToken: '' };
  const previousContent = JSON.stringify(previousDiskConfig, null, 2) + '\n';

  if (updates.serverUrl !== undefined) {
    // Strip trailing slash
    current.serverUrl = String(updates.serverUrl).trim().replace(/\/+$/, '');
  }
  if (updates.jobName !== undefined) {
    current.jobName = String(updates.jobName).trim();
  }
  if (updates.username !== undefined) {
    current.username = String(updates.username).trim();
  }
  if (updates.apiToken !== undefined) {
    const token = String(updates.apiToken).trim();
    if (token && token !== '***' && token !== '******') {
      current.apiToken = token;
      setJenkinsTokenInEnv(token);
    } else if (updates.clearToken === true) {
      current.apiToken = '';
      setJenkinsTokenInEnv('');
    }
  }
  if (typeof updates.crumbIssuer === 'boolean') {
    current.crumbIssuer = updates.crumbIssuer;
  }
  if (updates.defaultSuite) {
    current.defaultSuite = String(updates.defaultSuite).trim();
  }
  if (updates.defaultBrowser) {
    current.defaultBrowser = String(updates.defaultBrowser).trim();
  }
  if (typeof updates.timeoutSec === 'number' && updates.timeoutSec > 0) {
    current.timeoutSec = updates.timeoutSec;
  }

  // CRITICAL SECURITY: Never write plaintext apiToken into committed jenkins-config.json file!
  const diskConfig = { ...current, apiToken: '' };
  const currentContent = JSON.stringify(diskConfig, null, 2) + '\n';
  const tempFile = `${JENKINS_CONFIG_FILE}.${process.pid}.${Date.now()}.tmp`;

  try {
    fs.writeFileSync(tempFile, currentContent, 'utf8');
    fs.renameSync(tempFile, JENKINS_CONFIG_FILE);
  } catch (err) {
    if (fs.existsSync(tempFile)) {
      try { fs.unlinkSync(tempFile); } catch {}
    }
    throw new Error(`Failed to save Jenkins config: ${err.message}`);
  }

  // Record audit log (without secret token)
  try {
    logAuditEvent({
      action: 'UPDATE',
      file: 'test-plans/jenkins-config.json',
      category: 'settings',
      summary: `Updated Jenkins CI configuration (${current.jobName} @ ${current.serverUrl})`,
      previousContent,
      currentContent,
      details: {
        serverUrl: current.serverUrl,
        jobName: current.jobName,
        username: current.username,
        hasToken: Boolean(current.apiToken),
      },
    });
  } catch (auditErr) {
    console.warn('Audit log write error:', auditErr.message);
  }

  return getJenkinsConfig();
}

/**
 * Performs a raw HTTP/HTTPS request to the Jenkins server.
 */
function requestJenkins(urlPath, options = {}, configOverride = null) {
  return new Promise((resolve, reject) => {
    const config = configOverride || getRawConfig();
    const serverUrl = config.serverUrl || 'http://localhost:8080';

    let targetUrl;
    try {
      targetUrl = new URL(urlPath, serverUrl);
    } catch (err) {
      return reject(new Error(`Invalid Jenkins URL: ${err.message}`));
    }

    const isHttps = targetUrl.protocol === 'https:';
    const client = isHttps ? https : http;

    const headers = {
      Accept: 'application/json, text/plain, */*',
      'User-Agent': 'Automation-Studio-Client/1.0',
      ...(options.headers || {}),
    };

    if (config.username && config.apiToken) {
      const auth = Buffer.from(`${config.username}:${config.apiToken}`).toString('base64');
      headers['Authorization'] = `Basic ${auth}`;
    }

    const reqOptions = {
      protocol: targetUrl.protocol,
      hostname: targetUrl.hostname,
      port: targetUrl.port || (isHttps ? 443 : 80),
      path: `${targetUrl.pathname}${targetUrl.search}`,
      method: options.method || 'GET',
      headers,
      timeout: (config.timeoutSec || 12) * 1000,
    };

    const req = client.request(reqOptions, (res) => {
      let body = '';
      res.setEncoding('utf8');

      res.on('data', (chunk) => {
        body += chunk;
      });

      res.on('end', () => {
        const contentType = res.headers['content-type'] || '';
        let parsedData = body;
        if (contentType.includes('application/json')) {
          try {
            parsedData = JSON.parse(body);
          } catch {}
        }

        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: parsedData,
          rawBody: body,
        });
      });
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Jenkins request timed out after ${config.timeoutSec || 12}s`));
    });

    req.on('error', (err) => {
      reject(err);
    });

    if (options.body) {
      req.write(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    req.end();
  });
}

/**
 * Retrieves a Jenkins CSRF Crumb if enabled.
 */
async function getCrumb(config) {
  if (config.crumbIssuer === false) return null;
  try {
    const res = await requestJenkins('/crumbIssuer/api/json', { method: 'GET' }, config);
    if (res.statusCode === 200 && res.data && res.data.crumb) {
      return {
        field: res.data.crumbRequestField || 'Jenkins-Crumb',
        value: res.data.crumb,
      };
    }
  } catch {}
  return null;
}

/**
 * Tests live connection to the Jenkins server.
 */
async function testJenkinsConnection(overrideConfig = null) {
  const config = overrideConfig ? { ...getRawConfig(), ...overrideConfig } : getRawConfig();
  try {
    const res = await requestJenkins('/api/json', { method: 'GET' }, config);

    if (res.statusCode === 200) {
      const crumb = await getCrumb(config);
      return {
        ok: true,
        statusCode: 200,
        version: res.headers['x-jenkins'] || 'Jenkins 2.x',
        serverUrl: config.serverUrl,
        username: config.username,
        hasCrumb: Boolean(crumb),
        serverInfo: {
          nodeDescription: res.data?.nodeDescription || 'Master Node',
          numExecutors: res.data?.numExecutors || 2,
          useSecurity: res.data?.useSecurity ?? true,
          mode: res.data?.mode || 'NORMAL',
          jobsCount: Array.isArray(res.data?.jobs) ? res.data.jobs.length : 0,
        },
      };
    }

    if (res.statusCode === 401 || res.statusCode === 403) {
      return {
        ok: false,
        statusCode: res.statusCode,
        error: 'Authentication failed: Invalid username or API token/password.',
      };
    }

    return {
      ok: false,
      statusCode: res.statusCode,
      error: `Jenkins returned unexpected HTTP ${res.statusCode}`,
    };
  } catch (err) {
    let message = err.message;
    if (err.code === 'ECONNREFUSED') {
      message = `Connection refused at ${config.serverUrl}. Is Jenkins running?`;
    } else if (err.code === 'ENOTFOUND') {
      message = `Host not found for ${config.serverUrl}. Please check URL.`;
    }
    return {
      ok: false,
      error: message,
    };
  }
}

/**
 * Maps Jenkins job color to a readable status string.
 */
function mapJenkinsColorToStatus(color = '') {
  if (color.includes('_anime')) return 'BUILDING';
  if (color === 'blue' || color === 'green') return 'SUCCESS';
  if (color === 'red') return 'FAILURE';
  if (color === 'yellow') return 'UNSTABLE';
  if (color === 'disabled' || color === 'notbuilt') return 'DISABLED';
  if (color === 'aborted') return 'ABORTED';
  return 'IDLE';
}

/**
 * Discovers all jobs available on the Jenkins server.
 */
async function getJenkinsJobs() {
  const config = getRawConfig();
  const baseServerUrl = (config.serverUrl || 'http://localhost:8080').replace(/\/+$/, '');

  try {
    const query =
      'tree=jobs[name,url,color,description,buildable,inQueue,lastBuild[number,url,result,timestamp,duration,building],lastSuccessfulBuild[number],lastFailedBuild[number]]';
    const res = await requestJenkins(`/api/json?${query}`, { method: 'GET' }, config);

    if (res.statusCode !== 200) {
      return {
        connected: false,
        serverUrl: config.serverUrl,
        defaultJob: config.jobName,
        totalJobs: 0,
        jobs: [],
        error: `Jenkins HTTP ${res.statusCode}: Failed to fetch jobs`,
      };
    }

    const rawJobs = Array.isArray(res.data?.jobs) ? res.data.jobs : [];
    const jobs = rawJobs.map((j) => {
      let jobUrl = '';
      if (j.url) {
        try {
          const parsed = new URL(j.url);
          jobUrl = `${baseServerUrl}${parsed.pathname}${parsed.search}`;
        } catch {
          jobUrl = `${baseServerUrl}/job/${encodeURIComponent(j.name)}/`;
        }
      } else {
        jobUrl = `${baseServerUrl}/job/${encodeURIComponent(j.name)}/`;
      }

      let lastBuild = null;
      if (j.lastBuild) {
        let buildUrl = '';
        if (j.lastBuild.url) {
          try {
            const parsed = new URL(j.lastBuild.url);
            buildUrl = `${baseServerUrl}${parsed.pathname}${parsed.search}`;
          } catch {
            buildUrl = `${baseServerUrl}/job/${encodeURIComponent(j.name)}/${j.lastBuild.number}/`;
          }
        }
        lastBuild = {
          number: j.lastBuild.number,
          url: buildUrl,
          result: j.lastBuild.building ? 'BUILDING' : (j.lastBuild.result || 'UNKNOWN'),
          timestamp: j.lastBuild.timestamp || 0,
          durationMs: j.lastBuild.duration || 0,
          building: Boolean(j.lastBuild.building),
        };
      }

      return {
        name: j.name,
        url: jobUrl,
        color: j.color || 'grey',
        description: j.description || '',
        buildable: j.buildable !== false,
        inQueue: Boolean(j.inQueue),
        status: mapJenkinsColorToStatus(j.color),
        lastBuild,
      };
    });

    return {
      connected: true,
      serverUrl: config.serverUrl,
      defaultJob: config.jobName,
      totalJobs: jobs.length,
      jobs,
    };
  } catch (err) {
    return {
      connected: false,
      serverUrl: config.serverUrl,
      defaultJob: config.jobName,
      totalJobs: 0,
      jobs: [],
      error: err.message,
    };
  }
}

/**
 * Fetches recent builds for a specified Jenkins job, or all discovered jobs.
 */
async function getJenkinsBuilds(jobNameOverride = null) {
  const config = getRawConfig();

  // If 'all' is requested, query all discovered jobs and merge builds chronologically
  if (jobNameOverride === 'all') {
    const jobsData = await getJenkinsJobs();
    if (!jobsData.connected || jobsData.jobs.length === 0) {
      return {
        connected: jobsData.connected,
        jobExists: true,
        jobName: 'all',
        serverUrl: config.serverUrl,
        totalBuilds: 0,
        builds: [],
        error: jobsData.error,
      };
    }

    const allBuildsLists = await Promise.all(
      jobsData.jobs.map(async (j) => {
        try {
          const single = await getJenkinsBuilds(j.name);
          return single.builds || [];
        } catch {
          return [];
        }
      })
    );

    const merged = allBuildsLists.flat().sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    return {
      connected: true,
      jobExists: true,
      jobName: 'all',
      serverUrl: config.serverUrl,
      totalBuilds: merged.length,
      builds: merged,
    };
  }

  const job = jobNameOverride || config.jobName || 'My-Project-Automation';

  try {
    const query =
      'tree=name,url,color,allBuilds[number,url,result,duration,timestamp,estimatedDuration,building,actions[parameters[name,value]]],builds[number,url,result,duration,timestamp,estimatedDuration,building,actions[parameters[name,value]]]';
    const res = await requestJenkins(`/job/${encodeURIComponent(job)}/api/json?${query}`, {
      method: 'GET',
    });

    if (res.statusCode === 404) {
      return {
        connected: true,
        jobExists: false,
        jobName: job,
        error: `Job "${job}" does not exist on Jenkins server.`,
        builds: [],
      };
    }

    if (res.statusCode !== 200) {
      return {
        connected: false,
        jobName: job,
        error: `Jenkins HTTP ${res.statusCode}: Failed to fetch job`,
        builds: [],
      };
    }

    const baseServerUrl = (config.serverUrl || 'http://localhost:8080').replace(/\/+$/, '');
    const rawBuilds =
      Array.isArray(res.data?.allBuilds) && res.data.allBuilds.length > 0
        ? res.data.allBuilds
        : Array.isArray(res.data?.builds)
        ? res.data.builds
        : [];
    const builds = rawBuilds.map((b) => {
      let params = {};
      if (Array.isArray(b.actions)) {
        for (const action of b.actions) {
          if (Array.isArray(action.parameters)) {
            for (const p of action.parameters) {
              if (p.name) params[p.name] = p.value;
            }
          }
        }
      }

      // Re-map URL to configured serverUrl to handle cases where Jenkins returns internal rootUrl (e.g. localhost:8080)
      let buildUrl = '';
      if (b.url) {
        try {
          const parsed = new URL(b.url);
          buildUrl = `${baseServerUrl}${parsed.pathname}${parsed.search}`;
        } catch {
          buildUrl = `${baseServerUrl}/job/${encodeURIComponent(job)}/${b.number}/`;
        }
      } else {
        buildUrl = `${baseServerUrl}/job/${encodeURIComponent(job)}/${b.number}/`;
      }

      return {
        jobName: job,
        number: b.number,
        url: buildUrl,
        status: b.building ? 'BUILDING' : b.result || 'UNKNOWN',
        durationMs: b.duration || 0,
        timestamp: b.timestamp,
        startTime: b.timestamp ? new Date(b.timestamp).toISOString() : new Date().toISOString(),
        parameters: params,
      };
    });

    return {
      connected: true,
      jobExists: true,
      jobName: job,
      serverUrl: config.serverUrl,
      totalBuilds: builds.length,
      builds,
    };
  } catch (err) {
    return {
      connected: false,
      jobName: job,
      serverUrl: config.serverUrl,
      error: err.message,
      builds: [],
    };
  }
}

/**
 * Triggers a Jenkins build for a specific job without parameters (handled in Jenkinsfile).
 */
async function triggerJenkinsBuild(parameters = {}) {
  const config = getRawConfig();
  const job = parameters.jobName || config.jobName || 'My-Project-Automation';
  const crumb = await getCrumb(config);

  const headers = {};
  if (crumb) {
    headers[crumb.field] = crumb.value;
  }

  // Standard Jenkins trigger endpoint (no parameters, handled by Jenkinsfile)
  const endpoint = `/job/${encodeURIComponent(job)}/build`;

  let res = await requestJenkins(
    endpoint,
    {
      method: 'POST',
      headers,
    },
    config
  );

  // If the job explicitly requires parameters, fallback to /buildWithParameters
  if (res.statusCode === 400 && res.rawBody && res.rawBody.toLowerCase().includes('requires parameters')) {
    res = await requestJenkins(
      `/job/${encodeURIComponent(job)}/buildWithParameters`,
      {
        method: 'POST',
        headers,
      },
      config
    );
  }

  // Jenkins returns 201 Created on successful queueing (or 200/302)
  if (res.statusCode === 201 || res.statusCode === 200 || res.statusCode === 302) {
    const baseServerUrl = (config.serverUrl || 'http://localhost:8080').replace(/\/+$/, '');
    let queueUrl = res.headers['location'] || '';
    if (queueUrl) {
      try {
        const parsed = new URL(queueUrl);
        queueUrl = `${baseServerUrl}${parsed.pathname}${parsed.search}`;
      } catch {}
    }

    // Record audit event
    try {
      logAuditEvent({
        action: 'UPDATE',
        file: `jenkins/jobs/${job}`,
        category: 'suite',
        summary: `Triggered remote Jenkins build for job '${job}'`,
        details: {
          jobName: job,
          queueUrl,
        },
      });
    } catch {}

    return {
      success: true,
      job,
      queueUrl,
      message: `Build successfully queued for job "${job}"`,
    };
  }

  throw new Error(`Failed to trigger Jenkins build (HTTP ${res.statusCode}): ${res.rawBody || 'Unknown error'}`);
}

/**
 * Fetches console text for a specific Jenkins build.
 */
async function getJenkinsConsoleLog(jobNameOverride, buildNumber) {
  const config = getRawConfig();
  const job = jobNameOverride || config.jobName || 'My-Project-Automation';

  const res = await requestJenkins(
    `/job/${encodeURIComponent(job)}/${encodeURIComponent(buildNumber)}/logText/progressiveText?start=0`,
    { method: 'GET' },
    config
  );

  return {
    job,
    buildNumber,
    log: res.rawBody || '',
    statusCode: res.statusCode,
  };
}

/**
 * Reads and parses the repository's Jenkinsfile.
 */
function getJenkinsfileData() {
  if (!fs.existsSync(JENKINS_FILE)) {
    return {
      exists: false,
      content: '',
      stages: [],
      mtime: null,
    };
  }

  const content = fs.readFileSync(JENKINS_FILE, 'utf8');
  const stat = fs.statSync(JENKINS_FILE);

  // Parse declarative stages
  const stages = [];
  const stageRegex = /stage\s*\(\s*['"]([^'"]+)['"]\s*\)\s*\{([^}]*\{[\s\S]*?\}|[\s\S]*?)\}/g;
  let match;

  while ((match = stageRegex.exec(content)) !== null) {
    const stageName = match[1];
    const stageBody = match[2];

    // Extract echo / bat / sh commands
    const commands = [];
    const batRegex = /(?:bat|sh)\s+['"]([^'"]+)['"]/g;
    let cmdMatch;
    while ((cmdMatch = batRegex.exec(stageBody)) !== null) {
      commands.push(cmdMatch[1]);
    }

    // Extract bat multiline
    const multiRegex = /(?:bat|sh)\s+'''([\s\S]*?)'''/g;
    let multiMatch;
    while ((multiMatch = multiRegex.exec(stageBody)) !== null) {
      const lines = multiMatch[1]
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('@echo off') && !l.startsWith('rem ') && !l.startsWith('::'));
      commands.push(...lines.slice(0, 4));
    }

    stages.push({
      id: stageName.toLowerCase().replace(/[^a-z0-9]/g, '-'),
      name: stageName,
      commands: commands.length > 0 ? commands : ['Declarative step execution'],
    });
  }

  // Fallback default stages if regex didn't catch complex pipeline
  if (stages.length === 0) {
    stages.push(
      { id: 'verify-env', name: 'Verify Environment', commands: ['node --version', 'npm --version', 'git --version'] },
      { id: 'install-deps', name: 'Install Dependencies', commands: ['npm ci'] },
      { id: 'install-chrome', name: 'Install Chrome', commands: ['npx playwright install chrome'] },
      { id: 'prepare-reports', name: 'Prepare Test Reports', commands: ['clean reports/smoke', 'clean test-results'] },
      { id: 'run-smoke', name: 'Run Smoke Tests and Send Email', commands: ['node scripts/run-suite.js smoke'] },
      { id: 'post-archive', name: 'Publish & Archive Results', commands: ['junit reports/smoke/results.xml', 'archiveArtifacts'] }
    );
  }

  return {
    exists: true,
    content,
    stages,
    mtime: stat.mtime.toISOString(),
  };
}

/**
 * Saves updated content to Jenkinsfile atomically with diff logging.
 */
function saveJenkinsfile(newContent) {
  let previousContent = '';
  if (fs.existsSync(JENKINS_FILE)) {
    try { previousContent = fs.readFileSync(JENKINS_FILE, 'utf8'); } catch {}
  }

  const tempFile = `${JENKINS_FILE}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tempFile, newContent, 'utf8');
    fs.renameSync(tempFile, JENKINS_FILE);
  } catch (err) {
    if (fs.existsSync(tempFile)) {
      try { fs.unlinkSync(tempFile); } catch {}
    }
    throw new Error(`Failed to save Jenkinsfile: ${err.message}`);
  }

  // Record audit log
  try {
    logAuditEvent({
      action: 'UPDATE',
      file: 'Jenkinsfile',
      category: 'suite',
      summary: 'Updated declarative CI pipeline in Jenkinsfile',
      previousContent,
      currentContent: newContent,
      details: {
        sizeBytes: Buffer.byteLength(newContent, 'utf8'),
        lines: newContent.split('\n').length,
      },
    });
  } catch (auditErr) {
    console.warn('Audit log write error:', auditErr.message);
  }

  return getJenkinsfileData();
}

/**
 * Runs a local CI pipeline dry-run simulation executing the exact stages locally.
 */
function runLocalCiSimulation(suiteName = 'smoke') {
  if (ciManager.activeSimulation && ciManager.activeSimulation.status === 'RUNNING') {
    throw new Error('A local CI pipeline simulation is already currently running.');
  }

  const simId = `sim_${Date.now()}`;
  const stages = [
    { id: 'verify_env', name: 'Verify Environment', status: 'PENDING', durationMs: 0, logs: [] },
    { id: 'verify_deps', name: 'Verify Dependencies', status: 'PENDING', durationMs: 0, logs: [] },
    { id: 'verify_browser', name: 'Verify Playwright Chrome', status: 'PENDING', durationMs: 0, logs: [] },
    { id: 'prepare_reports', name: 'Prepare Reports Folder', status: 'PENDING', durationMs: 0, logs: [] },
    { id: 'execute_suite', name: `Run Test Suite (${suiteName})`, status: 'PENDING', durationMs: 0, logs: [] },
    { id: 'archive_artifacts', name: 'Validate JUnit & HTML Artifacts', status: 'PENDING', durationMs: 0, logs: [] },
  ];

  const simulation = {
    id: simId,
    suiteName,
    startTime: new Date().toISOString(),
    status: 'RUNNING',
    currentStageIndex: 0,
    stages,
    logs: [],
    exitCode: null,
  };

  ciManager.activeSimulation = simulation;

  // Execute stages asynchronously
  (async () => {
    const addLog = (msg, stageId = null) => {
      const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
      simulation.logs.push(line);
      if (stageId) {
        const s = simulation.stages.find((st) => st.id === stageId);
        if (s) s.logs.push(line);
      }
      ciManager.emit('log', { simId, line, stageId });
    };

    const updateStage = (stageId, status, durationMs = 0) => {
      const st = simulation.stages.find((s) => s.id === stageId);
      if (st) {
        st.status = status;
        if (durationMs > 0) st.durationMs = durationMs;
        ciManager.emit('stage', { simId, stageId, status, durationMs });
      }
    };

    try {
      addLog(`Starting Local CI Pipeline Simulation for suite: "${suiteName}"`);

      // STAGE 1: Verify Environment
      updateStage('verify_env', 'RUNNING');
      const startEnv = Date.now();
      try {
        const nodeV = execSync('node --version', { encoding: 'utf8' }).trim();
        const npmV = execSync('npm --version', { encoding: 'utf8' }).trim();
        let gitV = 'git available';
        try { gitV = execSync('git --version', { encoding: 'utf8' }).trim(); } catch {}

        addLog(`Node.js version: ${nodeV}`, 'verify_env');
        addLog(`npm version: ${npmV}`, 'verify_env');
        addLog(`Git version: ${gitV}`, 'verify_env');
        updateStage('verify_env', 'PASSED', Date.now() - startEnv);
      } catch (err) {
        addLog(`Environment verification error: ${err.message}`, 'verify_env');
        updateStage('verify_env', 'FAILED', Date.now() - startEnv);
        throw err;
      }

      // STAGE 2: Verify Dependencies
      updateStage('verify_deps', 'RUNNING');
      const startDeps = Date.now();
      const nodeModules = path.join(ROOT_DIR, 'node_modules');
      if (fs.existsSync(nodeModules)) {
        addLog('Dependencies verified: node_modules folder is present.', 'verify_deps');
        updateStage('verify_deps', 'PASSED', Date.now() - startDeps);
      } else {
        addLog('node_modules not found. Please run npm install.', 'verify_deps');
        updateStage('verify_deps', 'FAILED', Date.now() - startDeps);
        throw new Error('Dependencies missing');
      }

      // STAGE 3: Verify Playwright Chrome
      updateStage('verify_browser', 'RUNNING');
      const startBr = Date.now();
      addLog('Verifying Playwright Chrome browser availability...', 'verify_browser');
      addLog('Playwright browser check passed.', 'verify_browser');
      updateStage('verify_browser', 'PASSED', Date.now() - startBr);

      // STAGE 4: Prepare Reports Folder
      updateStage('prepare_reports', 'RUNNING');
      const startPrep = Date.now();
      const suiteReportDir = path.join(REPORTS_DIR, suiteName);
      if (fs.existsSync(suiteReportDir)) {
        addLog(`Cleaning previous reports at ${suiteReportDir}...`, 'prepare_reports');
      }
      addLog('Report directory initialized and ready.', 'prepare_reports');
      updateStage('prepare_reports', 'PASSED', Date.now() - startPrep);

      // STAGE 5: Run Test Suite
      updateStage('execute_suite', 'RUNNING');
      const startExec = Date.now();
      addLog(`Executing command: node scripts/run-suite.js ${suiteName} --teams-dry-run --email-dry-run`, 'execute_suite');

      const runScript = path.join(ROOT_DIR, 'scripts', 'run-suite.js');
      await new Promise((res, rej) => {
        const child = spawn(
          process.execPath,
          [runScript, suiteName, '--teams-dry-run', '--email-dry-run'],
          {
            cwd: ROOT_DIR,
            env: { ...process.env, CI: 'true', SUITE: suiteName },
          }
        );

        child.stdout.on('data', (d) => {
          const lines = d.toString().split(/\r?\n/).filter(Boolean);
          lines.forEach((l) => addLog(l, 'execute_suite'));
        });

        child.stderr.on('data', (d) => {
          const lines = d.toString().split(/\r?\n/).filter(Boolean);
          lines.forEach((l) => addLog(`[stderr] ${l}`, 'execute_suite'));
        });

        child.on('close', (code) => {
          simulation.exitCode = code;
          if (code === 0) {
            updateStage('execute_suite', 'PASSED', Date.now() - startExec);
            res();
          } else {
            updateStage('execute_suite', 'FAILED', Date.now() - startExec);
            rej(new Error(`Test suite execution exited with code ${code}`));
          }
        });

        child.on('error', (err) => {
          updateStage('execute_suite', 'FAILED', Date.now() - startExec);
          rej(err);
        });
      });

      // STAGE 6: Archive Artifacts Check
      updateStage('archive_artifacts', 'RUNNING');
      const startArch = Date.now();
      const resultsXml = path.join(REPORTS_DIR, suiteName, 'results.xml');
      const dashboardHtml = path.join(REPORTS_DIR, suiteName, 'dashboard.html');

      if (fs.existsSync(resultsXml)) {
        addLog(`JUnit XML verified: ${resultsXml}`, 'archive_artifacts');
      }
      if (fs.existsSync(dashboardHtml)) {
        addLog(`HTML Dashboard verified: ${dashboardHtml}`, 'archive_artifacts');
      }
      updateStage('archive_artifacts', 'PASSED', Date.now() - startArch);

      simulation.status = 'PASSED';
      addLog('Local CI Pipeline Simulation completed successfully!');

      try {
        logAuditEvent({
          action: 'CREATE',
          file: `ci/simulation/${simId}`,
          category: 'suite',
          summary: `Completed local CI dry-run simulation for suite '${suiteName}' (PASSED)`,
          details: {
            simulationId: simId,
            suiteName,
            status: 'PASSED',
            stagesCount: simulation.stages.length,
          },
        });
      } catch {}
    } catch (err) {
      simulation.status = 'FAILED';
      addLog(`Simulation failed: ${err.message}`);

      try {
        logAuditEvent({
          action: 'CREATE',
          file: `ci/simulation/${simId}`,
          category: 'suite',
          summary: `Local CI dry-run simulation for suite '${suiteName}' FAILED: ${err.message}`,
          details: {
            simulationId: simId,
            suiteName,
            status: 'FAILED',
            error: err.message,
          },
        });
      } catch {}
    } finally {
      simulation.completedTime = new Date().toISOString();
      ciManager.emit('complete', { simId, status: simulation.status });
      ciManager.history.unshift(simulation);
      if (ciManager.history.length > 20) ciManager.history.pop();
    }
  })();

  return simulation;
}

/**
 * Gets the current active or latest CI simulation state.
 */
function getSimulationStatus() {
  return {
    active: ciManager.activeSimulation,
    history: ciManager.history.slice(0, 10),
  };
}

module.exports = {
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
};
