const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { LOGS_DIR } = require('../config');
const { redactSecrets } = require('./mcpSecurity');

class McpLogger extends EventEmitter {
  constructor(maxBufferPerServer = 500) {
    super();
    this.maxBufferPerServer = maxBufferPerServer;
    /** @type {Map<string, Array<{ timestamp: string; level: string; message: string }>>} */
    this.buffers = new Map();

    // Ensure logs directory exists
    try {
      if (!fs.existsSync(LOGS_DIR)) {
        fs.mkdirSync(LOGS_DIR, { recursive: true });
      }
    } catch {}
  }

  /**
   * Returns disk log file path for a given server.
   * @param {string} serverId
   * @returns {string}
   */
  getLogFilePath(serverId) {
    const safeId = String(serverId).replace(/[^a-zA-Z0-9_\-]/g, '_');
    return path.join(LOGS_DIR, `mcp-${safeId}.log`);
  }

  /**
   * Appends a log line for a specific MCP server.
   * @param {string} serverId
   * @param {string} message
   * @param {'info' | 'warn' | 'error' | 'debug'} [level='info']
   * @param {string[]} [secretsToRedact=[]]
   */
  log(serverId, message, level = 'info', secretsToRedact = []) {
    if (!serverId || !message) return;

    const timestamp = new Date().toISOString();
    const sanitizedMsg = redactSecrets(String(message), secretsToRedact);
    const entry = { timestamp, level, message: sanitizedMsg };

    // 1. In-memory circular buffer
    if (!this.buffers.has(serverId)) {
      this.buffers.set(serverId, []);
    }
    const buffer = this.buffers.get(serverId);
    buffer.push(entry);
    if (buffer.length > this.maxBufferPerServer) {
      buffer.shift();
    }

    // 2. Append to disk log
    try {
      const line = `[${timestamp}] [${level.toUpperCase()}] ${sanitizedMsg}\n`;
      fs.appendFileSync(this.getLogFilePath(serverId), line, 'utf8');
    } catch (err) {
      // Ignore disk write errors to avoid crashing during rapid logs
    }

    // 3. Emit real-time event
    this.emit('log', { serverId, entry });
  }

  /**
   * Retrieves recent logs for a server.
   * @param {string} serverId
   * @param {number} [limit=100]
   * @returns {Array<{ timestamp: string; level: string; message: string }>}
   */
  getLogs(serverId, limit = 100) {
    const memoryBuffer = this.buffers.get(serverId);
    if (memoryBuffer && memoryBuffer.length > 0) {
      return memoryBuffer.slice(-Math.min(limit, memoryBuffer.length));
    }

    // Fallback: Read from disk if memory buffer is empty (e.g. after server restart)
    const filePath = this.getLogFilePath(serverId);
    if (fs.existsSync(filePath)) {
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        const lines = content.split('\n').filter((l) => l.trim().length > 0);
        const parsed = lines.slice(-limit).map((line) => {
          const match = line.match(/^\[(.*?)\] \[(.*?)\] (.*)$/);
          if (match) {
            return {
              timestamp: match[1],
              level: match[2].toLowerCase(),
              message: match[3],
            };
          }
          return {
            timestamp: new Date().toISOString(),
            level: 'info',
            message: line,
          };
        });
        return parsed;
      } catch {
        return [];
      }
    }

    return [];
  }

  /**
   * Clears logs for a server.
   * @param {string} serverId
   */
  clearLogs(serverId) {
    this.buffers.delete(serverId);
    const filePath = this.getLogFilePath(serverId);
    if (fs.existsSync(filePath)) {
      try {
        fs.writeFileSync(filePath, '', 'utf8');
      } catch {}
    }
    this.emit('clear', { serverId });
  }
}

const mcpLogger = new McpLogger();

module.exports = {
  mcpLogger,
  McpLogger,
};

