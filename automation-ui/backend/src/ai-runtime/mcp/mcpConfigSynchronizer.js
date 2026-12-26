// @ts-check
const path = require('path');
const { getAllServers, getDecryptedServer, sanitizeServer } = require('../../mcp/mcpConfigStore');
const { claudeMcpAdapter } = require('../adapters/claudeMcpAdapter');
const { antigravityMcpAdapter } = require('../adapters/antigravityMcpAdapter');
const { copilotMcpAdapter } = require('../adapters/copilotMcpAdapter');
const { ollamaMcpAdapter } = require('../adapters/ollamaMcpAdapter');

/**
 * @typedef {'claude' | 'antigravity' | 'copilot' | 'ollama'} AgentType
 */

class McpConfigSynchronizer {
  constructor() {
    this.adapters = {
      claude: claudeMcpAdapter,
      antigravity: antigravityMcpAdapter,
      copilot: copilotMcpAdapter,
      ollama: ollamaMcpAdapter,
    };
  }

  /**
   * Retrieves an adapter for the specified agent.
   * @param {AgentType} agentId
   * @returns {any}
   */
  getAdapter(agentId) {
    const adapter = this.adapters[agentId];
    if (!adapter) {
      throw new Error(`Unsupported agent type: '${agentId}'. Supported: 'claude', 'antigravity', 'copilot', 'ollama'`);
    }
    return adapter;
  }

  /**
   * Resolves the list of canonical servers to be synchronized for a session.
   * Session-level selections strictly filter servers without altering the global store.
   *
   * @param {string[] | null} [selectedServerIds=null] Explicit list of server IDs to include.
   * @param {boolean} [decrypted=false] Whether to decrypt secrets (e.g. for writeConfig execution).
   * @returns {Array<Record<string, any>>}
   */
  resolveSessionServers(selectedServerIds = null, decrypted = false) {
    /** @type {Array<Record<string, any>>} */
    let servers = getAllServers(false);

    if (Array.isArray(selectedServerIds)) {
      // User explicitly picked servers for this session (matches either ID or name)
      const idSet = new Set(selectedServerIds);
      servers = servers.filter((s) => idSet.has(s.id) || idSet.has(s.name));
    } else {
      // Default: all enabled servers from the canonical marketplace store
      servers = servers.filter((s) => s.enabled !== false);
    }

    if (decrypted) {
      return servers.map((s) => getDecryptedServer(s.id) || s);
    }
    return servers.map((s) => sanitizeServer(s));
  }

  /**
   * Generates a preview of the configuration that would be written to disk.
   * Performs validation and non-destructive merge calculations in-memory.
   *
   * @param {AgentType} agentId
   * @param {string} workspaceDir
   * @param {string[] | null} [selectedServerIds=null]
   * @returns {{
   *   agentId: AgentType,
   *   workspaceDir: string,
   *   targetPath: string,
   *   previewConfig: Object,
   *   preservedCount: number,
   *   syncedCount: number,
   *   incompatible: Array<{ server: Object, reason: string }>
   * }}
   */
  preview(agentId, workspaceDir, selectedServerIds = null) {
    const adapter = this.getAdapter(agentId);
    const serversToSync = this.resolveSessionServers(selectedServerIds, false);
    const prep = adapter.prepareConfig(workspaceDir, serversToSync);

    return {
      agentId,
      workspaceDir: path.resolve(workspaceDir),
      targetPath: prep.targetPath,
      previewConfig: prep.finalConfig,
      preservedCount: prep.preservedCount,
      syncedCount: prep.syncedCount,
      incompatible: prep.incompatible,
    };
  }

  /**
   * Synchronizes and writes the workspace-level configuration for the target agent.
   * Creates automatic timestamped backups before overwriting existing files.
   *
   * @param {AgentType} agentId
   * @param {string} workspaceDir
   * @param {string[] | null} [selectedServerIds=null]
   * @returns {{
   *   success: boolean,
   *   agentId: AgentType,
   *   workspaceDir: string,
   *   targetPath: string,
   *   backupPath: string | null,
   *   preservedCount: number,
   *   syncedCount: number,
   *   incompatible: Array<{ server: Object, reason: string }>
   * }}
   */
  sync(agentId, workspaceDir, selectedServerIds = null) {
    const adapter = this.getAdapter(agentId);
    const serversToSync = this.resolveSessionServers(selectedServerIds, true);
    const writeResult = adapter.writeConfig(workspaceDir, serversToSync);

    return {
      success: writeResult.success,
      agentId,
      workspaceDir: path.resolve(workspaceDir),
      targetPath: writeResult.targetPath,
      backupPath: writeResult.backupPath,
      preservedCount: writeResult.preservedCount,
      syncedCount: writeResult.syncedCount,
      incompatible: writeResult.incompatible,
    };
  }
}

const mcpConfigSynchronizer = new McpConfigSynchronizer();

module.exports = {
  mcpConfigSynchronizer,
  McpConfigSynchronizer,
};

