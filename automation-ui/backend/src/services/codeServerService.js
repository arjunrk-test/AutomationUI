// @ts-check
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { spawn, execSync } = require('child_process');
const { PORT, ROOT_DIR, CODE_SERVER_PORT, CODE_SERVER_HOST } = require('../config');

const PID_FILE = path.join(os.tmpdir(), 'AutomationStudio', 'code-server.pid');
const LOG_FILE = path.join(os.tmpdir(), 'AutomationStudio', 'code-server.log');

/**
 * Searches common Windows paths and PATH for the code-server binary.
 * @returns {string | null}
 */
function findCodeServerBinary() {
  const candidates = [
    // 1. LocalAppData Programs
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'code-server', 'bin', 'code-server.cmd'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'code-server', 'bin', 'code-server.exe'),
    // 2. User profile .code-server
    path.join(os.homedir(), '.code-server', 'bin', 'code-server.cmd'),
    // 3. Project tools folder
    path.join(ROOT_DIR, 'tools', 'code-server', 'bin', 'code-server.cmd'),
  ];

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  // 4. Try PATH using 'where'
  try {
    const res = execSync('where code-server.cmd', { encoding: 'utf8', windowsHide: true });
    const firstLine = res.split(/\r?\n/)[0].trim();
    if (firstLine && fs.existsSync(firstLine)) {
      return firstLine;
    }
  } catch {}

  try {
    const res = execSync('where code-server.exe', { encoding: 'utf8', windowsHide: true });
    const firstLine = res.split(/\r?\n/)[0].trim();
    if (firstLine && fs.existsSync(firstLine)) {
      return firstLine;
    }
  } catch {}

  return null;
}

/**
 * Checks whether code-server is responding on the configured host and port.
 * @param {number} [port]
 * @param {string} [host]
 * @returns {Promise<boolean>}
 */
function isCodeServerRunning(port = CODE_SERVER_PORT, host = CODE_SERVER_HOST) {
  return new Promise((resolve) => {
    const req = http.request(
      {
        host,
        port,
        path: '/healthz',
        method: 'GET',
        timeout: 1500,
        headers: {
          Host: `${host}:${port}`,
        },
      },
      (res) => {
        resolve(res.statusCode === 200 || res.statusCode === 302 || res.statusCode === 204);
      }
    );

    req.on('error', () => {
      // Also try root path if /healthz didn't respond
      const rootReq = http.request(
        {
          host,
          port,
          path: '/',
          method: 'GET',
          timeout: 1000,
          headers: {
            Host: `${host}:${port}`,
          },
        },
        (r) => {
          resolve(Boolean(r.statusCode && r.statusCode >= 200 && r.statusCode < 500));
        }
      );
      rootReq.on('error', () => resolve(false));
      rootReq.on('timeout', () => {
        rootReq.destroy();
        resolve(false);
      });
      rootReq.end();
    });

    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });

    req.end();
  });
}

/**
 * Formats a valid web URI for VS Code Web / code-server workspace folder parameter.
 * On Windows, converts backslashes to forward slashes, ensures a leading slash
 * required for VS Code Web's remote authority check (r.startsWith(sep) -> vscode-remote://remote/...),
 * and formats drive letter to match code-server's native redirect convention
 * (e.g. "/c%3A/Projects/My%20Project"), preventing "Unable to resolve resource" error.
 * @param {string} [host]
 * @param {number} [port]
 * @param {string} [rootDir]
 * @returns {string}
 */
function formatIdeFolderUrl(host, port, rootDir) {
  const targetHost = host || CODE_SERVER_HOST;
  const targetPort = port || CODE_SERVER_PORT;
  const targetRoot = (rootDir || ROOT_DIR).replace(/\\/g, '/').replace(/\/+$/, '');

  let normalized = targetRoot;
  if (!normalized.startsWith('/')) {
    normalized = '/' + normalized;
  }

  const folderParam = normalized
    .split('/')
    .map((seg, idx) => {
      if (idx === 1 && /^[a-zA-Z]:$/.test(seg)) {
        return seg.toLowerCase().replace(':', '%3A');
      }
      return encodeURIComponent(seg);
    })
    .join('/');

  return `http://${targetHost}:${targetPort}/?folder=${folderParam}`;
}

/**
 * Ensures code-server user settings have the normalized remote folder path
 * so that any bare redirects or reloads resolve cleanly to the remote workspace
 * rather than Windows backslash paths that cause "Unable to resolve resource".
 * @param {string} rootDir
 */
function ensureCoderSettings(rootDir) {
  const normalized = (rootDir || ROOT_DIR).replace(/\\/g, '/').replace(/\/+$/, '');
  const withLeading = normalized.startsWith('/') ? normalized : '/' + normalized;
  const folderVal = withLeading.replace(/^\/([a-zA-Z]):/, (_, d) => `/${d.toLowerCase()}:`);

  const possibleDataDirs = [
    path.join(process.env.LOCALAPPDATA || '', 'code-server', 'Data'),
    path.join(os.homedir(), '.local', 'share', 'code-server'),
  ];

  for (const dataDir of possibleDataDirs) {
    try {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      const coderJsonPath = path.join(dataDir, 'coder.json');
      fs.writeFileSync(coderJsonPath, JSON.stringify({ query: { folder: folderVal } }, null, 2), 'utf8');
    } catch {}
  }
}

/**
 * Spawns code-server if it is not already running.
 * Guarantees idempotency: multiple calls will not spawn duplicate processes.
 * @param {Object} [options]
 * @param {number} [options.port]
 * @param {string} [options.host]
 * @param {string} [options.rootDir]
 * @returns {Promise<{
 *   success: boolean;
 *   running: boolean;
 *   port: number;
 *   host: string;
 *   url: string;
 *   rootDir: string;
 *   pid?: number;
 *   alreadyRunning?: boolean;
 *   error?: string;
 * }>}
 */
async function startCodeServer(options = {}) {
  const port = options.port || CODE_SERVER_PORT;
  const host = options.host || CODE_SERVER_HOST;
  const rootDir = options.rootDir || ROOT_DIR;
  const normalizedRootDir = rootDir.replace(/\\/g, '/');
  const ideUrl = formatIdeFolderUrl(host, port, rootDir);

  // 1. Idempotency Check: Already running?
  const alreadyActive = await isCodeServerRunning(port, host);
  if (alreadyActive) {
    let recordedPid;
    try {
      if (fs.existsSync(PID_FILE)) {
        recordedPid = parseInt(fs.readFileSync(PID_FILE, 'utf8').trim(), 10) || undefined;
      }
    } catch {}

    return {
      success: true,
      running: true,
      alreadyRunning: true,
      port,
      host,
      url: ideUrl,
      rootDir,
      pid: recordedPid,
    };
  }

  // 2. Discover Binary
  const binPath = findCodeServerBinary();
  if (!binPath) {
    return {
      success: false,
      running: false,
      port,
      host,
      url: ideUrl,
      rootDir,
      error: 'code-server binary could not be found. Please ensure code-server is installed on the host machine.',
    };
  }

  // Ensure state directory exists
  const stateDir = path.dirname(PID_FILE);
  if (!fs.existsSync(stateDir)) {
    fs.mkdirSync(stateDir, { recursive: true });
  }

  // Pre-seed code-server user settings with forward-slash remote folder path
  // to prevent code-server's native route handler from converting Windows paths into backslashes
  ensureCoderSettings(rootDir);

  // 3. Launch code-server process as a background service daemon
  // We do NOT pass normalizedRootDir as a positional CLI argument because on Windows:
  // 1) shell: true with spaces ("My Project") splits arguments into separate tokens,
  // 2) code-server runs path.resolve() on positional arguments producing Windows backslashes
  // which causes "Unable to resolve resource C:%5CUsers...".
  // The folder is passed directly via the iframe URL parameter: ?folder=/c%3A/...
  const args = [
    '--bind-addr', `${host}:${port}`,
    '--auth', 'none',
    '--disable-telemetry',
    '--disable-update-check',
    '--disable-workspace-trust',
    '--trusted-origins', `http://127.0.0.1:${PORT},http://localhost:${PORT}`,
  ];

  let logFd;
  try {
    logFd = fs.openSync(LOG_FILE, 'a');
    fs.writeSync(logFd, `\n[${new Date().toISOString()}] Launching code-server: ${binPath} ${args.join(' ')}\n`);
  } catch {}

  let execPath = binPath;
  let execArgs = args;
  let useShell = binPath.endsWith('.cmd') || binPath.endsWith('.bat');

  // If using standalone code-server bundle on Windows, prefer running bundled node.exe directly
  // to avoid cmd.exe shell wrapper, token splitting on spaces, and DEP0190 warnings.
  if (binPath.endsWith('.cmd')) {
    const candidateNode = path.join(path.dirname(binPath), '..', 'lib', 'node.exe');
    const candidateRoot = path.resolve(path.join(path.dirname(binPath), '..'));
    if (fs.existsSync(candidateNode)) {
      execPath = candidateNode;
      execArgs = [candidateRoot, ...args];
      useShell = false;
    }
  }

  // code-server lets a PORT variable override --bind-addr, and ours is the Studio port
  const env = { ...process.env };
  delete env.PORT;

  let child;
  try {
    child = spawn(execPath, execArgs, {
      cwd: rootDir,
      env,
      detached: true,
      stdio: logFd !== undefined ? ['ignore', logFd, logFd] : 'ignore',
      windowsHide: true,
      shell: useShell,
    });
    child.unref();

    if (child.pid) {
      fs.writeFileSync(PID_FILE, String(child.pid), 'utf8');
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      running: false,
      port,
      host,
      url: ideUrl,
      rootDir,
      error: `Failed to launch code-server process: ${errMsg}`,
    };
  }

  // 4. Poll until the service is active (up to 30 seconds)
  const maxAttempts = 30;
  for (let i = 1; i <= maxAttempts; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const active = await isCodeServerRunning(port, host);
    if (active) {
      return {
        success: true,
        running: true,
        port,
        host,
        url: ideUrl,
        rootDir,
        pid: child.pid,
      };
    }
  }

  return {
    success: false,
    running: false,
    port,
    host,
    url: ideUrl,
    rootDir,
    pid: child.pid,
    error: `code-server was launched (PID: ${child.pid}) but did not become responsive within timeout. Check log at: ${LOG_FILE}`,
  };
}

/**
 * Stops any active code-server process and cleans up state.
 * @returns {Promise<{ success: boolean; stopped: boolean; error?: string }>}
 */
async function stopCodeServer() {
  let pidToKill;
  if (fs.existsSync(PID_FILE)) {
    try {
      const pidStr = fs.readFileSync(PID_FILE, 'utf8').trim();
      if (/^\d+$/.test(pidStr)) {
        pidToKill = parseInt(pidStr, 10);
      }
      fs.unlinkSync(PID_FILE);
    } catch {}
  }

  if (pidToKill) {
    try {
      execSync(`taskkill /PID ${pidToKill} /F /T`, { windowsHide: true, stdio: 'ignore' });
    } catch {}
  }

  // Also query port listener to ensure no orphaned process is left
  try {
    const netstat = execSync(`netstat -ano -p tcp`, { encoding: 'utf8', windowsHide: true });
    const lines = netstat.split('\n');
    for (const line of lines) {
      if (line.includes(`:${CODE_SERVER_PORT}`) && line.includes('LISTENING')) {
        const parts = line.trim().split(/\s+/);
        const listenerPid = parts[parts.length - 1];
        if (/^\d+$/.test(listenerPid) && listenerPid !== '0') {
          execSync(`taskkill /PID ${listenerPid} /F /T`, { windowsHide: true, stdio: 'ignore' });
        }
      }
    }
  } catch {}

  const isStillRunning = await isCodeServerRunning();
  return {
    success: !isStillRunning,
    stopped: !isStillRunning,
  };
}

/**
 * Queries current status of code-server runtime.
 * @returns {Promise<{
 *   available: boolean;
 *   running: boolean;
 *   port: number;
 *   host: string;
 *   url: string;
 *   rootDir: string;
 *   binaryPath: string | null;
 * }>}
 */
async function getCodeServerStatus() {
  const binaryPath = findCodeServerBinary();
  const running = await isCodeServerRunning();
  return {
    available: !!binaryPath,
    running,
    port: CODE_SERVER_PORT,
    host: CODE_SERVER_HOST,
    url: formatIdeFolderUrl(CODE_SERVER_HOST, CODE_SERVER_PORT, ROOT_DIR),
    rootDir: ROOT_DIR,
    binaryPath,
  };
}

module.exports = {
  findCodeServerBinary,
  isCodeServerRunning,
  startCodeServer,
  stopCodeServer,
  getCodeServerStatus,
  formatIdeFolderUrl,
  ensureCoderSettings,
  CODE_SERVER_PORT,
  CODE_SERVER_HOST,
};
