const path = require('path');
const fs = require('fs');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const { mcpLogger } = require('./mcpLogger');
const { ROOT_DIR } = require('../config');

/**
 * Creates and wraps an official MCP StdioClientTransport for a local child process.
 * Captures stderr output without interfering with the JSON-RPC stdout communication channel.
 *
 * @param {Object} options
 * @param {string} options.serverId
 * @param {string} options.command
 * @param {string[]} options.args
 * @param {string} [options.cwd]
 * @param {Record<string, string>} [options.env]
 * @param {string[]} [options.secretsToRedact]
 * @param {(code: number | null, signal: string | null) => void} [options.onProcessExit]
 * @param {(err: Error) => void} [options.onProcessError]
 * @returns {Promise<{ transport: StdioClientTransport; cleanup: () => Promise<void> }>}
 */
async function createStdioTransport(options) {
  const {
    serverId,
    command,
    args = [],
    cwd,
    env = {},
    secretsToRedact = [],
    onProcessExit,
    onProcessError,
  } = options;

  const effectiveCwd = cwd && fs.existsSync(cwd) ? cwd : ROOT_DIR;

  // Build safe merged environment
  const mergedEnv = {
    ...process.env,
    ...env,
  };

  mcpLogger.log(
    serverId,
    `Spawning STDIO MCP process: ${command} ${args.join(' ')} (cwd: ${effectiveCwd})`,
    'info',
    secretsToRedact
  );

  const transport = new StdioClientTransport({
    command,
    args,
    cwd: effectiveCwd,
    env: mergedEnv,
    stderr: 'pipe',
  });

  // Tap into the child process when started
  const checkChildInterval = setInterval(() => {
    // StdioClientTransport stores the spawned process in _process or process
    const child = transport._process || transport.process;
    if (child) {
      clearInterval(checkChildInterval);

      if (child.stderr) {
        child.stderr.on('data', (chunk) => {
          const text = chunk.toString('utf8');
          const lines = text.split('\n').filter((l) => l.trim().length > 0);
          for (const line of lines) {
            mcpLogger.log(serverId, `[STDERR] ${line}`, 'warn', secretsToRedact);
          }
        });
      }

      child.on('error', (err) => {
        mcpLogger.log(serverId, `Process error: ${err.message}`, 'error', secretsToRedact);
        if (onProcessError) onProcessError(err);
      });

      child.on('exit', (code, signal) => {
        mcpLogger.log(
          serverId,
          `Process exited with code ${code} (signal: ${signal})`,
          code === 0 ? 'info' : 'error',
          secretsToRedact
        );
        if (onProcessExit) onProcessExit(code, signal);
      });
    }
  }, 50);

  // Clear check interval after 5 seconds to avoid memory leaks
  setTimeout(() => clearInterval(checkChildInterval), 5000);

  const cleanup = async () => {
    clearInterval(checkChildInterval);
    try {
      await transport.close();
    } catch {}

    const child = transport._process || transport.process;
    if (child && !child.killed) {
      try {
        child.kill('SIGTERM');
        setTimeout(() => {
          if (!child.killed) {
            try { child.kill('SIGKILL'); } catch {}
          }
        }, 1500);
      } catch {}
    }
  };

  return { transport, cleanup };
}

module.exports = {
  createStdioTransport,
};
