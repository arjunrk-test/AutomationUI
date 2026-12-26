// @ts-check
const fs = require('fs');
const path = require('path');
const pty = require('node-pty');
const { ROOT_DIR } = require('../config');

/**
 * Resolves the primary Windows shell executable.
 * Defaults to powershell.exe, with fallback to cmd.exe.
 */
function resolveWindowsShell() {
  const winDir = process.env.WINDIR || process.env.SYSTEMROOT || 'C:\\Windows';
  const defaultPwsh = path.join(winDir, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

  if (fs.existsSync(defaultPwsh)) {
    return defaultPwsh;
  }

  // Fallback to powershell in PATH
  return 'powershell.exe';
}

/**
 * Validates and resolves the starting working directory.
 * @param {string} [requestedCwd]
 * @returns {string}
 */
function resolveSafeCwd(requestedCwd) {
  if (requestedCwd && typeof requestedCwd === 'string') {
    const trimmed = requestedCwd.trim();
    if (trimmed && fs.existsSync(trimmed)) {
      try {
        const stat = fs.statSync(trimmed);
        if (stat.isDirectory()) {
          return path.resolve(trimmed);
        }
      } catch {
        // Fallback to ROOT_DIR on permission or access errors
      }
    }
  }
  return ROOT_DIR;
}

/**
 * High-performance, bounded FIFO ring buffer for terminal outputs.
 * Prevents unbounded memory growth while ensuring complete replay upon reconnection.
 */
class TerminalOutputBuffer {
  /**
   * @param {number} [maxBytes=2097152] Maximum memory buffer in bytes (default 2 MB)
   */
  constructor(maxBytes = 2 * 1024 * 1024) {
    this.maxBytes = Math.max(262144, Math.min(10485760, maxBytes)); // 256KB to 10MB
    /** @type {string[]} */
    this.chunks = [];
    this.totalBytes = 0;
  }

  /**
   * Appends output data to the buffer, evicting oldest chunks if capacity exceeded.
   * @param {string} data
   */
  append(data) {
    if (!data) return;
    const dataBytes = Buffer.byteLength(data, 'utf8');
    this.chunks.push(data);
    this.totalBytes += dataBytes;

    // Evict oldest chunks when memory limit is exceeded
    while (this.totalBytes > this.maxBytes && this.chunks.length > 1) {
      const removed = this.chunks.shift();
      if (removed) {
        this.totalBytes -= Buffer.byteLength(removed, 'utf8');
      }
    }
  }

  /**
   * Retrieves the full buffered output.
   * @returns {string}
   */
  getBuffer() {
    return this.chunks.join('');
  }

  /**
   * Resets the buffer contents.
   */
  clear() {
    this.chunks = [];
    this.totalBytes = 0;
  }
}

/**
 * @typedef {Object} SessionRecord
 * @property {string} id Unique session ID
 * @property {any} ptyProcess node-pty process instance
 * @property {number} pid Operating System Process ID
 * @property {string} shell Shell name
 * @property {string} cwd Working directory
 * @property {string} title Display title
 * @property {string} [agentType] Optional agent type identifier
 * @property {Record<string, any>} [metadata] Arbitrary session metadata
 * @property {string} createdAt ISO creation timestamp
 * @property {number} lastActivity Epoch timestamp of last I/O
 * @property {'running' | 'exited'} status Current status
 * @property {number | null} exitCode Exit code if completed
 * @property {TerminalOutputBuffer} outputBuffer Bounded output buffer
 * @property {Set<(data: string) => void>} subscribers Active socket listeners
 * @property {Set<(exitCode: number) => void>} exitCallbacks Active exit listeners
 */

class TerminalSessionManager {
  constructor() {
    /** @type {Map<string, SessionRecord>} */
    this.sessions = new Map();
    this.sessionCounter = 0;

    // Periodic cleanup of stale exited sessions older than 2 hours
    this.cleanupTimer = setInterval(() => {
      this.pruneStaleSessions();
    }, 15 * 60 * 1000); // Check every 15 minutes
    if (this.cleanupTimer.unref) {
      this.cleanupTimer.unref();
    }
  }

  /**
   * Spawns a new persistent Windows PowerShell session.
   * The process stays alive across browser disconnects until explicitly killed.
   *
   * @param {Object} [options]
   * @param {string} [options.sessionId] Custom session identifier
   * @param {string} [options.executable] Custom executable path
   * @param {string[]} [options.args] Arguments for the executable
   * @param {string} [options.shellName] Name of the shell or tool
   * @param {Record<string, string>} [options.env] Additional environment variables
   * @param {string} [options.agentType] Agent type identifier
   * @param {Record<string, any>} [options.metadata] Metadata associated with the session
   * @param {string} [options.cwd] Initial working directory
   * @param {number} [options.cols=100] Terminal columns
   * @param {number} [options.rows=30] Terminal rows
   * @param {string} [options.title] Custom tab title
   * @param {function(string): void} [onData] Initial output data callback
   * @param {function(number): void} [onExit] Initial exit code callback
   * @returns {{ id: string, pid: number, shell: string, cwd: string, title: string, status: string }}
   */
  createSession(options = {}, onData, onExit) {
    this.sessionCounter += 1;
    const sessionId = options.sessionId || `term_${Date.now()}_${this.sessionCounter}`;
    const targetCwd = resolveSafeCwd(options.cwd);
    let shell = options.executable || resolveWindowsShell();
    let args = Array.isArray(options.args) ? [...options.args] : (options.executable ? [] : ['-NoLogo']);

    // On Windows, node-pty / CreateProcessW cannot directly spawn .cmd or .bat or extensionless scripts (error 193).
    // Wrap with cmd.exe /c to launch batch scripts properly inside ConPTY.
    if (process.platform === 'win32' && options.executable) {
      let targetExe = options.executable;
      let ext = path.extname(targetExe).toLowerCase();
      if (!ext) {
        if (fs.existsSync(targetExe + '.cmd')) {
          targetExe = targetExe + '.cmd';
          ext = '.cmd';
        } else if (fs.existsSync(targetExe + '.exe')) {
          targetExe = targetExe + '.exe';
          ext = '.exe';
        }
      }
      if (ext === '.cmd' || ext === '.bat') {
        const comSpec = process.env.ComSpec || 'cmd.exe';
        args = ['/c', targetExe, ...args];
        shell = comSpec;
      }
    }
    const cols = Math.max(20, Math.min(500, Number(options.cols) || 100));
    const rows = Math.max(5, Math.min(200, Number(options.rows) || 30));
    const shellName = options.shellName || (options.executable ? path.basename(options.executable, '.exe') : 'PowerShell');
    const title = options.title || (options.executable ? shellName : `PowerShell ${this.sessionCounter}`);
    const agentType = options.agentType || 'powershell';

    // Inherit system environment while setting terminal capabilities
    const env = {
      ...process.env,
      TERM: 'xterm-256color',
      COLORTERM: 'truecolor',
      ...(options.env || {}),
    };

    let ptyProcess;
    try {
      ptyProcess = pty.spawn(shell, args, {
        name: 'xterm-256color',
        cols,
        rows,
        cwd: targetCwd,
        env,
        useConpty: true, // Native Windows ConPTY
      });
    } catch (err) {
      console.error(`[TerminalService] Failed to spawn ${shellName} with ConPTY:`, err);
      // Fallback
      ptyProcess = pty.spawn(shell, args, {
        name: 'xterm-256color',
        cols,
        rows,
        cwd: targetCwd,
        env,
      });
    }

    /** @type {SessionRecord & { agentType?: string, metadata?: any }} */
    const sessionData = {
      id: sessionId,
      ptyProcess,
      pid: ptyProcess.pid,
      shell: shellName,
      cwd: targetCwd,
      title,
      agentType,
      metadata: options.metadata || {},
      createdAt: new Date().toISOString(),
      lastActivity: Date.now(),
      status: 'running',
      exitCode: null,
      outputBuffer: new TerminalOutputBuffer(2 * 1024 * 1024),
      subscribers: new Set(),
      exitCallbacks: new Set(),
    };

    if (onData) {
      sessionData.subscribers.add(onData);
    }
    if (onExit) {
      sessionData.exitCallbacks.add(onExit);
    }

    this.sessions.set(sessionId, sessionData);

    // Continuous output capture: buffers even when no browser is connected!
    ptyProcess.onData((data) => {
      sessionData.lastActivity = Date.now();
      sessionData.outputBuffer.append(data);

      for (const listener of sessionData.subscribers) {
        try {
          listener(data);
        } catch (err) {
          console.error(`[TerminalService] Error dispatching output on ${sessionId}:`, err);
        }
      }
    });

    ptyProcess.onExit(({ exitCode }) => {
      console.log(`[TerminalService] Session ${sessionId} (PID ${sessionData.pid}) exited with code ${exitCode}`);
      sessionData.status = 'exited';
      sessionData.exitCode = exitCode;
      sessionData.lastActivity = Date.now();

      for (const listener of sessionData.exitCallbacks) {
        try {
          listener(exitCode);
        } catch (err) {
          console.error(`[TerminalService] Error dispatching exit on ${sessionId}:`, err);
        }
      }
    });

    return {
      id: sessionId,
      pid: sessionData.pid,
      shell: sessionData.shell,
      cwd: sessionData.cwd,
      title: sessionData.title,
      status: sessionData.status,
    };
  }

  /**
   * Subscribes a client socket to an existing session and returns its buffered history.
   *
   * @param {string} sessionId
   * @param {function(string): void} onData
   * @param {function(number): void} [onExit]
   * @returns {{ session: SessionRecord, buffer: string } | null}
   */
  subscribe(sessionId, onData, onExit) {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return null;
    }

    if (onData) {
      session.subscribers.add(onData);
    }
    if (onExit) {
      session.exitCallbacks.add(onExit);
    }

    return {
      session,
      buffer: session.outputBuffer.getBuffer(),
    };
  }

  /**
   * Unsubscribes a client socket from a session without terminating the PTY process.
   *
   * @param {string} sessionId
   * @param {function(string): void} onData
   * @param {function(number): void} [onExit]
   */
  unsubscribe(sessionId, onData, onExit) {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    if (onData) {
      session.subscribers.delete(onData);
    }
    if (onExit) {
      session.exitCallbacks.delete(onExit);
    }
  }

  /**
   * Writes raw input keystrokes or text to a session.
   * @param {string} sessionId
   * @param {string} data
   * @returns {boolean}
   */
  writeToSession(sessionId, data) {
    const session = this.sessions.get(sessionId);
    if (!session || !session.ptyProcess || session.status === 'exited') {
      return false;
    }
    try {
      session.lastActivity = Date.now();
      session.ptyProcess.write(data);
      return true;
    } catch (err) {
      console.error(`[TerminalService] Failed to write data to session ${sessionId}:`, err);
      return false;
    }
  }

  /**
   * Resizes the terminal PTY dimensions.
   * @param {string} sessionId
   * @param {number} cols
   * @param {number} rows
   * @returns {boolean}
   */
  resizeSession(sessionId, cols, rows) {
    const session = this.sessions.get(sessionId);
    if (!session || !session.ptyProcess || session.status === 'exited') {
      return false;
    }
    try {
      const validCols = Math.max(10, Math.min(500, Number(cols) || 80));
      const validRows = Math.max(3, Math.min(200, Number(rows) || 24));
      session.ptyProcess.resize(validCols, validRows);
      return true;
    } catch (err) {
      console.error(`[TerminalService] Failed to resize session ${sessionId}:`, err);
      return false;
    }
  }

  /**
   * Clears the session output buffer (e.g. on user clear command).
   * @param {string} sessionId
   */
  clearBuffer(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.outputBuffer.clear();
    }
  }

  /**
   * Explicitly terminates and cleans up an active terminal session.
   * Called only when the user deliberately closes or deletes the terminal.
   * @param {string} sessionId
   * @returns {boolean}
   */
  killSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return false;
    }
    try {
      session.subscribers.clear();
      session.exitCallbacks.clear();
      session.outputBuffer.clear();
      if (session.pid) {
        try {
          require('child_process').execSync(`taskkill /F /T /PID ${session.pid}`, { stdio: 'ignore', windowsHide: true });
        } catch {
          if (session.ptyProcess) {
            try { session.ptyProcess.kill(); } catch {}
          }
        }
      } else if (session.ptyProcess) {
        try {
          session.ptyProcess.kill();
        } catch {}
      }
    } catch (err) {
      console.warn(`[TerminalService] Error killing process for session ${sessionId}:`, err);
    } finally {
      this.sessions.delete(sessionId);
    }
    return true;
  }

  /**
   * Returns metadata for a single session.
   * @param {string} sessionId
   */
  getSession(sessionId) {
    const s = this.sessions.get(sessionId);
    if (!s) return null;
    return {
      id: s.id,
      pid: s.pid,
      shell: s.shell,
      cwd: s.cwd,
      title: s.title,
      agentType: s.agentType || 'powershell',
      metadata: s.metadata || {},
      createdAt: s.createdAt,
      lastActivity: s.lastActivity,
      status: s.status,
      exitCode: s.exitCode,
    };
  }

  /**
   * Returns list of metadata for all currently running or active sessions.
   */
  listSessions() {
    return Array.from(this.sessions.values()).map((s) => ({
      id: s.id,
      pid: s.pid,
      shell: s.shell,
      cwd: s.cwd,
      title: s.title,
      agentType: s.agentType || 'powershell',
      metadata: s.metadata || {},
      createdAt: s.createdAt,
      lastActivity: s.lastActivity,
      status: s.status,
      exitCode: s.exitCode,
    }));
  }

  /**
   * Removes stale exited sessions that have had no activity for over 2 hours.
   */
  pruneStaleSessions() {
    const now = Date.now();
    const twoHours = 2 * 60 * 60 * 1000;
    for (const [id, session] of this.sessions.entries()) {
      if (session.status === 'exited' && session.subscribers.size === 0 && now - session.lastActivity > twoHours) {
        console.log(`[TerminalService] Pruning stale exited session ${id}`);
        this.sessions.delete(id);
      }
    }
  }

  /**
   * Terminates all running terminal processes on server shutdown.
   */
  killAllSessions() {
    console.log(`[TerminalService] Terminating all ${this.sessions.size} terminal session(s)...`);
    clearInterval(this.cleanupTimer);
    for (const [, session] of this.sessions.entries()) {
      try {
        session.subscribers.clear();
        session.exitCallbacks.clear();
        session.outputBuffer.clear();
        if (session.ptyProcess) {
          session.ptyProcess.kill();
        }
      } catch (err) {
        // Ignore kill errors on shutdown
      }
    }
    this.sessions.clear();
  }
}

const terminalService = new TerminalSessionManager();

module.exports = {
  terminalService,
  TerminalOutputBuffer,
  resolveSafeCwd,
  resolveWindowsShell,
};
