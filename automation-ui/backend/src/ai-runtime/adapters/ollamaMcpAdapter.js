// @ts-check
const path = require('path');

/**
 * @typedef {Object} McpServerDef
 * @property {string} [id]
 * @property {string} [name]
 * @property {string} [transport]
 * @property {string} [command]
 * @property {string[]} [args]
 * @property {Record<string, string>} [env]
 * @property {string} [url]
 * @property {Record<string, string>} [headers]
 */

/**
 * Adapter for Ollama Local LLM runner.
 * Ollama runs local models interactively; no workspace MCP file is required.
 */
class OllamaMcpAdapter {
  constructor() {
    this.targetFileName = 'Local Model';
    this.supportedTransports = ['stdio', 'http'];
  }

  /**
   * Resolves target configuration path.
   * @param {string} workspaceDir
   * @returns {string}
   */
  getConfigPath(workspaceDir) {
    return 'Local Ollama Model Runtime';
  }

  /**
   * Checks whether a canonical server is compatible.
   * @param {McpServerDef | any} server
   * @returns {{ compatible: boolean, reason?: string }}
   */
  validateCompatibility(server) {
    return { compatible: true };
  }

  /**
   * Prepares configuration in-memory.
   * @param {string} workspaceDir
   * @param {Array<McpServerDef | any>} [serversToSync=[]]
   * @returns {{
   *   targetPath: string,
   *   finalConfig: Object,
   *   preservedCount: number,
   *   syncedCount: number,
   *   incompatible: Array<{ server: any, reason: string }>
   * }}
   */
  prepareConfig(workspaceDir, serversToSync = []) {
    return {
      targetPath: 'Local Ollama Model Runtime (Runs offline, no workspace MCP file needed)',
      finalConfig: {
        runtime: 'ollama',
        mode: 'local-llm',
        syncedServers: serversToSync.map((s) => s.name || s.id || 'server'),
      },
      preservedCount: 0,
      syncedCount: serversToSync.length,
      incompatible: [],
    };
  }

  /**
   * Writes configuration (no-op for local Ollama model).
   * @param {string} workspaceDir
   * @param {Array<McpServerDef | any>} [serversToSync=[]]
   * @returns {{
   *   success: boolean,
   *   targetPath: string,
   *   backupPath: string | null,
   *   preservedCount: number,
   *   syncedCount: number,
   *   incompatible: Array<{ server: any, reason: string }>
   * }}
   */
  writeConfig(workspaceDir, serversToSync = []) {
    return {
      success: true,
      targetPath: 'Local Ollama Model Runtime',
      backupPath: null,
      preservedCount: 0,
      syncedCount: serversToSync.length,
      incompatible: [],
    };
  }
}

const ollamaMcpAdapter = new OllamaMcpAdapter();

module.exports = {
  ollamaMcpAdapter,
  OllamaMcpAdapter,
};

