// @ts-check
const fs = require('fs');
const path = require('path');

const CLAUDE_MCP_FILENAME = '.mcp.json';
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
 * into Claude Code's native `<workspace>/.mcp.json` format.
 */
class ClaudeMcpAdapter {
  constructor() {
    this.targetFileName = CLAUDE_MCP_FILENAME;
    this.supportedTransports = ['stdio', 'http', 'sse'];
  }

  /**
   * Resolves target configuration file path within the workspace.
   * @param {string} workspaceDir
   * @returns {string}
   */
  getConfigPath(workspaceDir) {
    return path.join(path.resolve(workspaceDir), CLAUDE_MCP_FILENAME);
  }

  /**
   * Checks whether a canonical server transport is compatible with Claude Code.
   * @param {McpServerDef | any} server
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
        reason: `Unsupported transport '${transport}' for Claude Code. Supported: ${this.supportedTransports.join(', ')}`,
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
   * Serializes a single canonical server into Claude Code format.
   * @param {McpServerDef | any} server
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
   * Generates or merges the Claude Code configuration for a list of selected servers.
   * Preserves existing user-defined servers that are not managed by Automation Studio.
   *
   * @param {string} workspaceDir
   * @param {Array<McpServerDef | any>} [serversToSync=[]]
   * @returns {{
   *   finalConfig: Object,
   *   targetPath: string,
   *   backupPath: string | null,
   *   preservedCount: number,
   *   syncedCount: number,
   *   incompatible: Array<{ server: any, reason: string }>
   * }}
   */
  prepareConfig(workspaceDir, serversToSync = []) {
    const targetPath = this.getConfigPath(workspaceDir);
    let existingConfig = { mcpServers: {} };
    let preservedCount = 0;
    let backupPath = null;

    // 1. Read existing config if present
    if (fs.existsSync(targetPath)) {
      try {
        const raw = fs.readFileSync(targetPath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          existingConfig = parsed;
          if (!existingConfig.mcpServers || typeof existingConfig.mcpServers !== 'object') {
            existingConfig.mcpServers = {};
          }
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to parse existing Claude Code config at ${targetPath}: ${errMsg}`);
      }
    }

    /** @type {Record<string, any>} */
    const mergedServers = {};
    /** @type {Array<{ server: any, reason: string }>} */
    const incompatible = [];

    // 2. Preserve existing user-defined servers (entries NOT managed by Automation Studio)
    for (const [name, def] of Object.entries(existingConfig.mcpServers || {})) {
      if (def && typeof def === 'object' && def._managedBy !== OWNERSHIP_MARKER) {
        mergedServers[name] = def;
        preservedCount++;
      }
    }

    // 3. Serialize and add selected Automation Studio servers
    let syncedCount = 0;
    for (const srv of serversToSync) {
      const check = this.validateCompatibility(srv);
      if (!check.compatible) {
        incompatible.push({ server: srv, reason: check.reason || 'Incompatible' });
        continue;
      }

      const safeName = (srv.name || srv.id || 'server').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
      mergedServers[safeName] = this.serializeServer(srv);
      syncedCount++;
    }

    const finalConfig = {
      ...existingConfig,
      mcpServers: mergedServers,
    };

    return {
      finalConfig,
      targetPath,
      backupPath,
      preservedCount,
      syncedCount,
      incompatible,
    };
  }

  /**
   * Writes the prepared configuration to the workspace, creating an automatic backup first.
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
    const prep = this.prepareConfig(workspaceDir, serversToSync);
    const targetPath = prep.targetPath;
    let backupPath = null;

    // Ensure workspace folder exists
    const resolvedDir = path.resolve(workspaceDir);
    if (!fs.existsSync(resolvedDir)) {
      fs.mkdirSync(resolvedDir, { recursive: true });
    }

    // Create backup if target file already exists
    if (fs.existsSync(targetPath)) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      backupPath = `${targetPath}.bak.${timestamp}`;
      fs.copyFileSync(targetPath, backupPath);
    }

    // Write formatted JSON
    const content = JSON.stringify(prep.finalConfig, null, 2) + '\n';
    fs.writeFileSync(targetPath, content, 'utf8');

    return {
      success: true,
      targetPath,
      backupPath,
      preservedCount: prep.preservedCount,
      syncedCount: prep.syncedCount,
      incompatible: prep.incompatible,
    };
  }
}

const claudeMcpAdapter = new ClaudeMcpAdapter();

module.exports = {
  claudeMcpAdapter,
  ClaudeMcpAdapter,
  CLAUDE_MCP_FILENAME,
  OWNERSHIP_MARKER,
};

