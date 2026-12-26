// @ts-check
const fs = require('fs');
const path = require('path');

const COPILOT_MCP_FILENAME = '.mcp.json';
const OWNERSHIP_MARKER = 'automation-studio';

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
 * @property {string} [_managedBy]
 * @property {string} [_studioServerId]
 */

/**
 * Adapter to translate canonical Automation Studio MCP configurations
 * into GitHub Copilot CLI's native `<workspace>/.mcp.json` format.
 */
class CopilotMcpAdapter {
  constructor() {
    this.targetFileName = COPILOT_MCP_FILENAME;
    this.supportedTransports = ['stdio', 'http', 'sse'];
  }

  /**
   * Resolves target configuration file path within the workspace.
   * @param {string} workspaceDir
   * @returns {string}
   */
  getConfigPath(workspaceDir) {
    return path.join(path.resolve(workspaceDir), COPILOT_MCP_FILENAME);
  }

  /**
   * Checks whether a canonical server transport is compatible with GitHub Copilot CLI.
   * @param {McpServerDef} server
   * @returns {{ compatible: boolean, reason?: string }}
   */
  validateCompatibility(server) {
    if (!server || typeof server !== 'object') {
      return { compatible: false, reason: 'Invalid server definition' };
    }

    const transport = (server.transport || 'stdio').toLowerCase();
    if (!this.supportedTransports.includes(transport)) {
      return {
        compatible: false,
        reason: `Unsupported transport '${transport}' for GitHub Copilot. Supported: ${this.supportedTransports.join(', ')}`,
      };
    }

    if (transport === 'stdio') {
      if (!server.command || typeof server.command !== 'string' || !server.command.trim()) {
        return { compatible: false, reason: 'STDIO server requires a valid command' };
      }
    } else if (transport === 'http' || transport === 'sse') {
      if (!server.url || typeof server.url !== 'string' || !server.url.trim()) {
        return { compatible: false, reason: 'HTTP/SSE server requires a valid endpoint URL' };
      }
    }

    return { compatible: true };
  }

  /**
   * Serializes a single canonical server into GitHub Copilot format.
   * @param {McpServerDef} server
   * @returns {Record<string, any>}
   */
  serializeServer(server) {
    const transport = (server.transport || 'stdio').toLowerCase();

    if (transport === 'stdio') {
      return {
        command: server.command,
        args: Array.isArray(server.args) ? server.args : [],
        env: server.env && typeof server.env === 'object' ? server.env : {},
        _managedBy: OWNERSHIP_MARKER,
        _studioServerId: server.id,
      };
    }

    // Remote HTTP / SSE transport
    /** @type {Record<string, any>} */
    const remoteDef = {
      type: transport === 'sse' ? 'sse' : 'http',
      url: server.url,
      _managedBy: OWNERSHIP_MARKER,
      _studioServerId: server.id,
    };

    if (server.headers && typeof server.headers === 'object' && Object.keys(server.headers).length > 0) {
      remoteDef.headers = server.headers;
    }

    return remoteDef;
  }

  /**
   * Reads existing workspace config if present.
   * @param {string} targetPath
   * @returns {{ mcpServers: Record<string, any>, [key: string]: any }}
   */
  readExistingConfig(targetPath) {
    if (!fs.existsSync(targetPath)) {
      return { mcpServers: {} };
    }
    try {
      const raw = fs.readFileSync(targetPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return { mcpServers: {} };
      if (!parsed.mcpServers || typeof parsed.mcpServers !== 'object') {
        parsed.mcpServers = {};
      }
      return parsed;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[CopilotMcpAdapter] Failed to parse existing ${targetPath}:`, msg);
      return { mcpServers: {} };
    }
  }

  /**
   * Prepares merged configuration in-memory without modifying disk.
   * @param {string} workspaceDir
   * @param {Array<McpServerDef>} serversToSync
   * @returns {{
   *   targetPath: string,
   *   finalConfig: Object,
   *   preservedCount: number,
   *   syncedCount: number,
   *   incompatible: Array<{ server: McpServerDef, reason: string }>
   * }}
   */
  prepareConfig(workspaceDir, serversToSync = []) {
    const targetPath = this.getConfigPath(workspaceDir);
    const existing = this.readExistingConfig(targetPath);
    const existingServers = existing.mcpServers || {};

    /** @type {Record<string, any>} */
    const finalServers = {};
    let preservedCount = 0;
    let syncedCount = 0;
    /** @type {Array<{ server: McpServerDef, reason: string }>} */
    const incompatible = [];

    // 1. Preserve existing user-defined entries
    for (const [key, val] of Object.entries(existingServers)) {
      if (val && typeof val === 'object' && val._managedBy === OWNERSHIP_MARKER) {
        continue;
      }
      finalServers[key] = val;
      preservedCount++;
    }

    // 2. Add managed servers
    for (const server of serversToSync) {
      const comp = this.validateCompatibility(server);
      if (!comp.compatible) {
        incompatible.push({ server, reason: comp.reason || 'Incompatible configuration' });
        continue;
      }

      const keyName = (server.name || server.id || 'server').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
      finalServers[keyName] = this.serializeServer(server);
      syncedCount++;
    }

    const finalConfig = {
      ...existing,
      mcpServers: finalServers,
    };

    return {
      targetPath,
      finalConfig,
      preservedCount,
      syncedCount,
      incompatible,
    };
  }

  /**
   * Writes merged configuration to workspace .mcp.json with automatic backup.
   * @param {string} workspaceDir
   * @param {Array<McpServerDef>} serversToSync
   * @returns {{
   *   success: boolean,
   *   targetPath: string,
   *   backupPath: string | null,
   *   preservedCount: number,
   *   syncedCount: number,
   *   incompatible: Array<{ server: McpServerDef, reason: string }>
   * }}
   */
  writeConfig(workspaceDir, serversToSync = []) {
    const prep = this.prepareConfig(workspaceDir, serversToSync);
    const { targetPath, finalConfig, preservedCount, syncedCount, incompatible } = prep;

    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    let backupPath = null;
    if (fs.existsSync(targetPath)) {
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      backupPath = `${targetPath}.${ts}.bak`;
      try {
        fs.copyFileSync(targetPath, backupPath);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[CopilotMcpAdapter] Failed to create backup file: ${backupPath}`, msg);
      }
    }

    const tempFile = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    const serialized = JSON.stringify(finalConfig, null, 2) + '\n';

    try {
      fs.writeFileSync(tempFile, serialized, 'utf8');
      fs.renameSync(tempFile, targetPath);
    } catch (err) {
      if (fs.existsSync(tempFile)) {
        try { fs.unlinkSync(tempFile); } catch {}
      }
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed to write Copilot .mcp.json at ${targetPath}: ${msg}`);
    }

    return {
      success: true,
      targetPath,
      backupPath,
      preservedCount,
      syncedCount,
      incompatible,
    };
  }
}

const copilotMcpAdapter = new CopilotMcpAdapter();

module.exports = {
  copilotMcpAdapter,
  CopilotMcpAdapter,
  COPILOT_MCP_FILENAME,
};
