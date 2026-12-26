// @ts-check
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

/**
 * @typedef {'claude' | 'antigravity' | 'copilot' | 'ollama'} AgentCliId
 * @typedef {'Authenticated' | 'Not Authenticated' | 'Unknown'} AgentAuthStatus
 *
 * @typedef {Object} AgentCliInfo
 * @property {AgentCliId} id
 * @property {string} name
 * @property {string} executable
 * @property {string} executableName
 * @property {boolean} installed
 * @property {string | null} executablePath
 * @property {string | null} [resolvedPath]
 * @property {string | null} version
 * @property {AgentAuthStatus} authStatus
 * @property {boolean} canLaunch
 * @property {string} mcpConfigPath
 * @property {string} lastCheckedAt
 * @property {string | null} [error]
 * @property {string | null} [details]
 */

class CliDetectionService {
  constructor() {
    /** @type {Map<AgentCliId, { data: AgentCliInfo, timestamp: number }>} */
    this.cache = new Map();
    this.cacheTtlMs = 30000; // 30 second default cache TTL
  }

  /**
   * Resolves an executable on Windows using `where.exe` first, then checking known standard directories.
   * @param {string} executableName
   * @param {string[]} [knownCandidates=[]]
   * @returns {Promise<string | null>}
   */
  async findExecutable(executableName, knownCandidates = []) {
    // 1. Try Windows PATH search using `where.exe`
    try {
      const stdout = await this._execAsync('where.exe', [executableName], 3000);
      const lines = stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      // On Windows, prioritize executable binaries (.exe, .cmd, .bat) over extensionless unix scripts
      /** @param {string} ext */
      const rank = (ext) => (ext === '.exe' ? 1 : ext === '.cmd' ? 2 : ext === '.bat' ? 3 : ext ? 4 : 5);
      const sortedLines = [...lines].sort((a, b) => {
        const extA = path.extname(a).toLowerCase();
        const extB = path.extname(b).toLowerCase();
        return rank(extA) - rank(extB);
      });
      for (const line of sortedLines) {
        if (fs.existsSync(line)) {
          return line;
        }
      }
    } catch {
      // where.exe exits with code 1 if not in PATH, proceed to fallback candidates
    }

    // 2. Check known user-level and machine-level installation paths
    for (const candidate of knownCandidates) {
      if (candidate && fs.existsSync(candidate)) {
        try {
          const stat = fs.statSync(candidate);
          if (stat.isFile()) {
            return path.resolve(candidate);
          }
        } catch {}
      }
    }

    return null;
  }

  /**
   * Prompts the executable with `--version` to extract its version string.
   * @param {string} executablePath
   * @returns {Promise<string | null>}
   */
  async getVersion(executablePath) {
    try {
      const stdout = await this._execAsync(executablePath, ['--version'], 4000);
      const trimmed = stdout.trim();
      // Extract version: e.g. "2.1.319 (Claude Code)" -> "2.1.319", or "1.5.0" -> "1.5.0"
      const match = trimmed.match(/(\d+\.\d+\.\d+(?:-[\w.]+)?)/);
      if (match) {
        return match[1];
      }
      return trimmed.split(/\r?\n/)[0] || null;
    } catch {
      return null;
    }
  }

  /**
   * Detects Claude Code installation, version, and authentication status.
   * Uses native non-blocking inspection without reading user credentials.
   * @param {boolean} [forceRefresh=false]
   * @returns {Promise<AgentCliInfo>}
   */
  async detectClaude(forceRefresh = false) {
    const cached = this.cache.get('claude');
    if (!forceRefresh && this._isCached('claude') && cached) {
      return cached.data;
    }

    const userProfile = process.env.USERPROFILE || '';
    const appData = process.env.APPDATA || '';
    const localAppData = process.env.LOCALAPPDATA || '';

    const candidates = [
      path.join(userProfile, '.local', 'bin', 'claude.exe'),
      path.join(appData, 'npm', 'claude.cmd'),
      path.join(appData, 'npm', 'claude.ps1'),
      path.join(localAppData, 'Programs', 'Claude', 'claude.exe'),
    ];

    const executablePath = await this.findExecutable('claude', candidates);
    const installed = !!executablePath;
    let version = null;
    /** @type {AgentAuthStatus} */
    let authStatus = 'Unknown';
    let details = null;
    let error = null;

    if (installed && executablePath) {
      version = await this.getVersion(executablePath);

      // Probe authentication via non-blocking `claude doctor`
      try {
        const doctorOut = await this._execAsync(executablePath, ['doctor'], 5000);
        if (doctorOut.includes('No installation issues found') || doctorOut.includes('Running: native')) {
          authStatus = 'Authenticated';
          details = 'Claude Code CLI is healthy and ready to launch.';
        } else if (doctorOut.toLowerCase().includes('not logged in') || doctorOut.toLowerCase().includes('unauthenticated')) {
          authStatus = 'Not Authenticated';
          details = 'Native authentication prompt will appear upon first launch.';
        } else {
          authStatus = 'Unknown';
          details = 'Authentication status could not be verified automatically; ready to launch.';
        }
      } catch (err) {
        // Fallback: Check if ~/.claude.json exists without reading sensitive contents
        const claudeJson = path.join(userProfile, '.claude.json');
        if (fs.existsSync(claudeJson)) {
          authStatus = 'Authenticated';
          details = 'Detected existing Claude configuration profile.';
        } else {
          authStatus = 'Unknown';
          details = 'Ready to launch with interactive native authentication.';
        }
      }
    } else {
      authStatus = 'Not Authenticated';
      error = 'Claude Code executable (claude) not found in PATH or standard directories.';
    }

    /** @type {AgentCliInfo} */
    const result = {
      id: 'claude',
      name: 'Claude Code',
      executable: 'claude',
      executableName: 'claude',
      installed,
      executablePath,
      resolvedPath: executablePath,
      version,
      authStatus,
      canLaunch: installed, // Auth status NEVER blocks launching
      mcpConfigPath: '.mcp.json',
      lastCheckedAt: new Date().toISOString(),
      details,
      error,
    };

    this._setCache('claude', result);
    return result;
  }

  /**
   * Detects Google Antigravity installation, version, and authentication status.
   * Uses native non-blocking inspection without reading user credentials.
   * @param {boolean} [forceRefresh=false]
   * @returns {Promise<AgentCliInfo>}
   */
  async detectAntigravity(forceRefresh = false) {
    const cached = this.cache.get('antigravity');
    if (!forceRefresh && this._isCached('antigravity') && cached) {
      return cached.data;
    }

    const userProfile = process.env.USERPROFILE || '';
    const localAppData = process.env.LOCALAPPDATA || '';
    const programFiles = process.env.PROGRAMFILES || '';

    const candidates = [
      path.join(localAppData, 'agy', 'bin', 'agy.exe'),
      path.join(userProfile, '.gemini', 'bin', 'agy.exe'),
      path.join(programFiles, 'Antigravity', 'agy.exe'),
      path.join(userProfile, 'AppData', 'Local', 'agy', 'bin', 'agy.exe'),
    ];

    const executablePath = await this.findExecutable('agy', candidates);
    const installed = !!executablePath;
    let version = null;
    /** @type {AgentAuthStatus} */
    let authStatus = 'Unknown';
    let details = null;
    let error = null;

    if (installed && executablePath) {
      version = await this.getVersion(executablePath);

      // Probe authentication via non-blocking `agy models` check
      try {
        const modelsOut = await this._execAsync(executablePath, ['models'], 6000);
        if (modelsOut.includes('Gemini') || modelsOut.includes('Claude') || modelsOut.includes('available models')) {
          authStatus = 'Authenticated';
          details = 'Antigravity CLI authenticated with native Google session.';
        } else if (modelsOut.toLowerCase().includes('not logged in') || modelsOut.toLowerCase().includes('login required')) {
          authStatus = 'Not Authenticated';
          details = 'Interactive Google login will be prompted inside the terminal upon launch.';
        } else {
          authStatus = 'Unknown';
          details = 'Authentication status undetermined; ready to launch.';
        }
      } catch (err) {
        // Check if ~/.gemini/ configuration directory exists
        const geminiDir = path.join(userProfile, '.gemini');
        if (fs.existsSync(geminiDir)) {
          authStatus = 'Authenticated';
          details = 'Detected existing Antigravity user profile.';
        } else {
          authStatus = 'Unknown';
          details = 'Ready to launch with interactive native authentication.';
        }
      }
    } else {
      authStatus = 'Not Authenticated';
      error = 'Antigravity executable (agy) not found in PATH or standard directories.';
    }

    /** @type {AgentCliInfo} */
    const result = {
      id: 'antigravity',
      name: 'Google Antigravity',
      executable: 'agy',
      executableName: 'agy',
      installed,
      executablePath,
      resolvedPath: executablePath,
      version,
      authStatus,
      canLaunch: installed, // Auth status NEVER blocks launching
      mcpConfigPath: '.agents/mcp_config.json',
      lastCheckedAt: new Date().toISOString(),
      details,
      error,
    };

    this._setCache('antigravity', result);
    return result;
  }

  /**
   * Detects GitHub Copilot CLI installation, version, and authentication status.
   * @param {boolean} [forceRefresh=false]
   * @returns {Promise<AgentCliInfo>}
   */
  async detectCopilot(forceRefresh = false) {
    const cached = this.cache.get('copilot');
    if (!forceRefresh && this._isCached('copilot') && cached) {
      return cached.data;
    }

    const userProfile = process.env.USERPROFILE || '';
    const appData = process.env.APPDATA || '';
    const localAppData = process.env.LOCALAPPDATA || '';
    const programFiles = process.env.PROGRAMFILES || '';

    const candidates = [
      path.join(appData, 'npm', 'copilot.cmd'),
      path.join(appData, 'npm', 'copilot.exe'),
      path.join(appData, 'npm', 'copilot'),
      path.join(userProfile, '.local', 'bin', 'copilot.exe'),
      path.join(localAppData, 'Programs', 'GitHub Copilot', 'copilot.exe'),
      path.join(programFiles, 'GitHub Copilot', 'copilot.exe'),
    ];

    const executablePath = await this.findExecutable('copilot', candidates);
    const installed = !!executablePath;
    let version = null;
    /** @type {AgentAuthStatus} */
    let authStatus = 'Unknown';
    let details = null;
    let error = null;

    if (installed && executablePath) {
      version = await this.getVersion(executablePath);

      // Probe authentication via non-blocking check
      try {
        const out = await this._execAsync(executablePath, ['-p', 'echo check'], 3500);
        if (out.toLowerCase().includes('no authentication') || out.toLowerCase().includes('not logged in')) {
          authStatus = 'Not Authenticated';
          details = 'GitHub authentication required. Run /login inside interactive terminal session.';
        } else {
          authStatus = 'Authenticated';
          details = 'GitHub Copilot CLI is authenticated and ready to launch.';
        }
      } catch (err) {
        const errAny = /** @type {any} */ (err);
        const errStr = (errAny && (errAny.message || errAny.stdout || errAny.stderr || '')).toLowerCase();
        if (errStr.includes('no authentication') || errStr.includes('not logged in')) {
          authStatus = 'Not Authenticated';
          details = 'GitHub authentication required. Run /login inside interactive terminal session.';
        } else {
          // If ~/.copilot config exists, assume ready
          const copilotConfig = path.join(userProfile, '.copilot', 'config.json');
          if (fs.existsSync(copilotConfig)) {
            authStatus = 'Authenticated';
            details = 'Detected existing Copilot configuration profile.';
          } else {
            authStatus = 'Unknown';
            details = 'Ready to launch with interactive native authentication.';
          }
        }
      }
    } else {
      authStatus = 'Not Authenticated';
      error = 'GitHub Copilot CLI (copilot) not found in PATH or npm global directory.';
    }

    /** @type {AgentCliInfo} */
    const result = {
      id: 'copilot',
      name: 'GitHub Copilot',
      executable: 'copilot',
      executableName: 'copilot',
      installed,
      executablePath,
      resolvedPath: executablePath,
      version,
      authStatus,
      canLaunch: installed,
      mcpConfigPath: '.mcp.json',
      lastCheckedAt: new Date().toISOString(),
      details,
      error,
    };

    this._setCache('copilot', result);
    return result;
  }

  /**
   * Detects Ollama Local AI runner installation, version, and model status.
   * @param {boolean} [forceRefresh=false]
   * @returns {Promise<AgentCliInfo>}
   */
  async detectOllama(forceRefresh = false) {
    const cached = this.cache.get('ollama');
    if (!forceRefresh && this._isCached('ollama') && cached) {
      return cached.data;
    }

    const userProfile = process.env.USERPROFILE || '';
    const localAppData = process.env.LOCALAPPDATA || '';
    const programFiles = process.env.PROGRAMFILES || '';
    const programFilesX86 = process.env['ProgramFiles(x86)'] || '';

    const candidates = [
      path.join(localAppData, 'Programs', 'Ollama', 'ollama.exe'),
      path.join(programFiles, 'Ollama', 'ollama.exe'),
      path.join(programFilesX86, 'Ollama', 'ollama.exe'),
      path.join(userProfile, 'AppData', 'Local', 'Programs', 'Ollama', 'ollama.exe'),
    ];

    const executablePath = await this.findExecutable('ollama', candidates);
    const installed = !!executablePath;
    let version = null;
    /** @type {AgentAuthStatus} */
    let authStatus = 'Unknown';
    let details = null;
    let error = null;

    if (installed && executablePath) {
      version = await this.getVersion(executablePath);
      authStatus = 'Authenticated'; // Ollama is local, does not require cloud login
      details = 'Local offline AI model runner. Ready to launch with local models.';
    } else {
      authStatus = 'Not Authenticated';
      error = 'Ollama executable (ollama) not found in PATH or standard installation directories.';
    }

    /** @type {AgentCliInfo} */
    const result = {
      id: 'ollama',
      name: 'Ollama (Local AI)',
      executable: 'ollama',
      executableName: 'ollama',
      installed,
      executablePath,
      resolvedPath: executablePath,
      version,
      authStatus,
      canLaunch: installed,
      mcpConfigPath: 'Local Model Runtime',
      lastCheckedAt: new Date().toISOString(),
      details,
      error,
    };

    this._setCache('ollama', result);
    return result;
  }

  /**
   * Detects all supported AI CLIs.
   * @param {boolean} [forceRefresh=false]
   * @returns {Promise<AgentCliInfo[]>}
   */
  async detectAll(forceRefresh = false) {
    const [claude, antigravity, copilot, ollama] = await Promise.all([
      this.detectClaude(forceRefresh),
      this.detectAntigravity(forceRefresh),
      this.detectCopilot(forceRefresh),
      this.detectOllama(forceRefresh),
    ]);
    return [claude, antigravity, copilot, ollama];
  }

  /**
   * Detects a specific agent by ID.
   * @param {AgentCliId} agentId
   * @param {boolean} [forceRefresh=false]
   * @returns {Promise<AgentCliInfo>}
   */
  async detectAgent(agentId, forceRefresh = false) {
    if (agentId === 'claude') {
      return this.detectClaude(forceRefresh);
    }
    if (agentId === 'antigravity') {
      return this.detectAntigravity(forceRefresh);
    }
    if (agentId === 'copilot') {
      return this.detectCopilot(forceRefresh);
    }
    if (agentId === 'ollama') {
      return this.detectOllama(forceRefresh);
    }
    throw new Error(`Unsupported agent CLI ID: ${agentId}. Supported: 'claude', 'antigravity', 'copilot', 'ollama'`);
  }

  /**
   * Checks whether cached detection result is still fresh.
   * @private
   * @param {AgentCliId} id
   * @returns {boolean}
   */
  _isCached(id) {
    const entry = this.cache.get(id);
    if (!entry) return false;
    return Date.now() - entry.timestamp < this.cacheTtlMs;
  }

  /**
   * Updates cached entry.
   * @private
   * @param {AgentCliId} id
   * @param {AgentCliInfo} data
   */
  _setCache(id, data) {
    this.cache.set(id, { data, timestamp: Date.now() });
  }

  /**
   * Executes a command with timeout and returns stdout.
   * @private
   * @param {string} file
   * @param {string[]} args
   * @param {number} timeoutMs
   * @returns {Promise<string>}
   */
  _execAsync(file, args, timeoutMs) {
    return new Promise((resolve, reject) => {
      let execPath = file;
      let execArgs = args;

      // On Windows, execute batch scripts (.cmd/.bat) via cmd.exe directly to avoid DEP0190
      if (
        process.platform === 'win32' &&
        (file.toLowerCase().endsWith('.cmd') || file.toLowerCase().endsWith('.bat'))
      ) {
        execPath = process.env.ComSpec || 'cmd.exe';
        execArgs = ['/c', file, ...args];
      }

      execFile(
        execPath,
        execArgs,
        {
          timeout: timeoutMs,
          windowsHide: true,
          env: {
            ...process.env,
            NO_COLOR: '1',
            CI: '1',
          },
        },
        /** @type {(error: Error | null, stdout: string, stderr: string) => void} */
        (error, stdout, stderr) => {
          if (error) {
            reject(error);
          } else {
            resolve(stdout || stderr || '');
          }
        }
      );
    });
  }
}

const cliDetectionService = new CliDetectionService();

module.exports = {
  cliDetectionService,
  CliDetectionService,
};
