const { EventEmitter } = require('events');
const { Client } = require('@modelcontextprotocol/sdk/client');
const {
  getServerById,
  getDecryptedServer,
  updateLastConnected,
  updateToolPreference,
  extractSecretsForRedaction,
  getAllServers,
} = require('./mcpConfigStore');
const { createStdioTransport } = require('./stdioTransport');
const { createHttpTransport } = require('./httpTransport');
const { discoverTools } = require('./toolDiscoveryService');
const { mcpLogger } = require('./mcpLogger');

/**
 * @typedef {'NOT_CONFIGURED' | 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'ERROR'} McpConnectionState
 */

class McpClientManager extends EventEmitter {
  constructor() {
    super();
    /**
     * Active client sessions indexed by serverId.
     * @type {Map<string, {
     *   client: Client;
     *   transport: any;
     *   cleanup: () => Promise<void>;
     *   status: McpConnectionState;
     *   error: string | null;
     *   tools: Array<any>;
     *   connectedAt: string | null;
     *   secrets: string[];
     * }>}
     */
    this.sessions = new Map();
  }

  /**
   * Returns the current status of a server.
   * @param {string} serverId
   * @returns {{ status: McpConnectionState; error: string | null; toolCount: number; connectedAt: string | null }}
   */
  getServerStatus(serverId) {
    const session = this.sessions.get(serverId);
    if (session) {
      return {
        status: session.status,
        error: session.error,
        toolCount: session.tools ? session.tools.length : 0,
        connectedAt: session.connectedAt,
      };
    }

    const config = getServerById(serverId);
    if (!config) {
      return {
        status: 'NOT_CONFIGURED',
        error: null,
        toolCount: 0,
        connectedAt: null,
      };
    }

    return {
      status: 'DISCONNECTED',
      error: null,
      toolCount: 0,
      connectedAt: config.lastConnectedAt || null,
    };
  }

  /**
   * Connects to a configured MCP server.
   * Guarantees idempotency: returns existing active session if already connected or connecting.
   *
   * @param {string} serverId
   * @returns {Promise<{ success: boolean; status: McpConnectionState; tools: Array<any>; error?: string }>}
   */
  async connect(serverId) {
    // 1. Check idempotency
    const existing = this.sessions.get(serverId);
    if (existing && (existing.status === 'CONNECTED' || existing.status === 'CONNECTING')) {
      return {
        success: existing.status === 'CONNECTED',
        status: existing.status,
        tools: existing.tools || [],
        error: existing.error || undefined,
      };
    }

    // 2. Fetch decrypted server configuration
    const server = getDecryptedServer(serverId);
    if (!server) {
      throw new Error(`MCP Server not found: ${serverId}`);
    }

    if (server.enabled === false) {
      throw new Error(`MCP Server "${server.name}" is currently disabled in settings.`);
    }

    const secretsToRedact = extractSecretsForRedaction(server);

    // 3. Mark session as CONNECTING
    this.sessions.set(serverId, {
      client: null,
      transport: null,
      cleanup: null,
      status: 'CONNECTING',
      error: null,
      tools: [],
      connectedAt: null,
      secrets: secretsToRedact,
    });
    this.emit('statusChange', { serverId, status: 'CONNECTING' });

    mcpLogger.log(serverId, `Initiating connection to ${server.name} (${server.transport.toUpperCase()})...`, 'info', secretsToRedact);

    let transportObj;
    let client;

    try {
      // 4. Create appropriate transport
      if (server.transport === 'stdio') {
        transportObj = await createStdioTransport({
          serverId,
          command: server.command,
          args: server.args || [],
          cwd: server.cwd,
          env: server.env || {},
          secretsToRedact,
          onProcessExit: (code, signal) => {
            const currentSession = this.sessions.get(serverId);
            if (currentSession && currentSession.status === 'CONNECTED') {
              currentSession.status = code === 0 ? 'DISCONNECTED' : 'ERROR';
              currentSession.error = code === 0 ? null : `Process exited unexpectedly with code ${code}`;
              this.emit('statusChange', { serverId, status: currentSession.status, error: currentSession.error });
            }
          },
          onProcessError: (err) => {
            const currentSession = this.sessions.get(serverId);
            if (currentSession) {
              currentSession.status = 'ERROR';
              currentSession.error = err.message;
              this.emit('statusChange', { serverId, status: 'ERROR', error: err.message });
            }
          },
        });
      } else if (server.transport === 'http') {
        transportObj = await createHttpTransport({
          serverId,
          url: server.url,
          authType: server.authType,
          authToken: server.authToken,
          headers: server.headers || {},
          secretsToRedact,
        });
      } else {
        throw new Error(`Unsupported transport: ${server.transport}`);
      }

      // 5. Instantiate official MCP Client
      client = new Client(
        {
          name: 'AutomationStudioClient',
          version: '1.0.0',
        },
        {
          capabilities: {
            tools: {},
          },
        }
      );

      // 6. Connect with timeout
      const timeoutMs = server.timeoutMs || 30000;
      await Promise.race([
        client.connect(transportObj.transport),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`Connection timed out after ${timeoutMs / 1000}s`)), timeoutMs)
        ),
      ]);

      // 7. Dynamic Tool Discovery
      mcpLogger.log(serverId, 'Handshake completed. Discovering available tools...', 'info', secretsToRedact);
      const tools = await discoverTools(client, server.toolPreferences || {});
      mcpLogger.log(
        serverId,
        `Discovered ${tools.length} tool(s): ${tools.map((t) => t.name).join(', ') || 'none'}`,
        'info',
        secretsToRedact
      );

      // 8. Update state
      const connectedAt = new Date().toISOString();
      updateLastConnected(serverId);

      this.sessions.set(serverId, {
        client,
        transport: transportObj.transport,
        cleanup: transportObj.cleanup,
        status: 'CONNECTED',
        error: null,
        tools,
        connectedAt,
        secrets: secretsToRedact,
      });

      this.emit('statusChange', { serverId, status: 'CONNECTED', toolsCount: tools.length });
      this.emit('toolsDiscovered', { serverId, tools });

      return {
        success: true,
        status: 'CONNECTED',
        tools,
      };
    } catch (err) {
      mcpLogger.log(serverId, `Connection failed: ${err.message}`, 'error', secretsToRedact);

      // Cleanup on failure
      if (transportObj?.cleanup) {
        try { await transportObj.cleanup(); } catch {}
      }

      this.sessions.set(serverId, {
        client: null,
        transport: null,
        cleanup: null,
        status: 'ERROR',
        error: err.message,
        tools: [],
        connectedAt: null,
        secrets: secretsToRedact,
      });

      this.emit('statusChange', { serverId, status: 'ERROR', error: err.message });

      return {
        success: false,
        status: 'ERROR',
        tools: [],
        error: err.message,
      };
    }
  }

  /**
   * Gracefully disconnects an active MCP server session.
   * @param {string} serverId
   * @returns {Promise<{ success: boolean; status: McpConnectionState }>}
   */
  async disconnect(serverId) {
    const session = this.sessions.get(serverId);
    if (!session) {
      return { success: true, status: 'DISCONNECTED' };
    }

    mcpLogger.log(serverId, 'Disconnecting MCP server session...', 'info', session.secrets);

    if (session.cleanup) {
      try {
        await session.cleanup();
      } catch (err) {
        mcpLogger.log(serverId, `Error during cleanup: ${err.message}`, 'warn', session.secrets);
      }
    }

    if (session.client) {
      try {
        await session.client.close();
      } catch {}
    }

    this.sessions.set(serverId, {
      client: null,
      transport: null,
      cleanup: null,
      status: 'DISCONNECTED',
      error: null,
      tools: session.tools || [],
      connectedAt: session.connectedAt,
      secrets: session.secrets || [],
    });

    this.emit('statusChange', { serverId, status: 'DISCONNECTED' });
    mcpLogger.log(serverId, 'Server disconnected successfully.', 'info', session.secrets);

    return { success: true, status: 'DISCONNECTED' };
  }

  /**
   * Reconnects an MCP server (disconnect followed by connect).
   * @param {string} serverId
   */
  async reconnect(serverId) {
    this.emit('statusChange', { serverId, status: 'RECONNECTING' });
    await this.disconnect(serverId);
    return this.connect(serverId);
  }

  /**
   * Ephemeral connection test for unpersisted or updated server configuration (e.g. in the Add Server modal).
   * Tests handshake and tool discovery, then disconnects immediately without persisting state.
   *
   * @param {Object} rawConfig
   * @returns {Promise<{ success: boolean; toolsCount: number; error?: string }>}
   */
  async testConnection(rawConfig) {
    const tempId = `test_${Date.now()}`;
    const secretsToRedact = extractSecretsForRedaction(rawConfig);

    let transportObj;
    let client;

    try {
      if (rawConfig.transport === 'stdio') {
        transportObj = await createStdioTransport({
          serverId: tempId,
          command: rawConfig.command,
          args: rawConfig.args || [],
          cwd: rawConfig.cwd,
          env: rawConfig.env || {},
          secretsToRedact,
        });
      } else if (rawConfig.transport === 'http') {
        transportObj = await createHttpTransport({
          serverId: tempId,
          url: rawConfig.url,
          authType: rawConfig.authType,
          authToken: rawConfig.authToken,
          headers: rawConfig.headers || {},
          secretsToRedact,
        });
      } else {
        throw new Error(`Unsupported transport: ${rawConfig.transport}`);
      }

      client = new Client(
        {
          name: 'AutomationStudioClientTest',
          version: '1.0.0',
        },
        {
          capabilities: { tools: {} },
        }
      );

      const timeoutMs = Math.min(rawConfig.timeoutMs || 15000, 20000);
      await Promise.race([
        client.connect(transportObj.transport),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`Test connection timed out after ${timeoutMs / 1000}s`)), timeoutMs)
        ),
      ]);

      const tools = await discoverTools(client, {});

      // Immediate clean teardown
      try {
        await client.close();
      } catch {}
      try {
        await transportObj.cleanup();
      } catch {}

      return {
        success: true,
        toolsCount: tools.length,
        count: tools.length,
        tools,
      };
    } catch (err) {
      if (client) {
        try { await client.close(); } catch {}
      }
      if (transportObj?.cleanup) {
        try { await transportObj.cleanup(); } catch {}
      }
      return {
        success: false,
        toolsCount: 0,
        error: err.message,
      };
    }
  }

  /**
   * Gets discovered tools for a server.
   * If connected, returns live tools. If disconnected, returns cached tools from last connection.
   * @param {string} serverId
   * @returns {Array<any>}
   */
  getDiscoveredTools(serverId) {
    const session = this.sessions.get(serverId);
    if (session && session.tools && session.tools.length > 0) {
      return session.tools;
    }
    return [];
  }

  /**
   * Sets individual tool enabled/disabled status.
   * @param {string} serverId
   * @param {string} toolName
   * @param {boolean} enabled
   */
  setToolEnabled(serverId, toolName, enabled) {
    const pref = updateToolPreference(serverId, toolName, enabled);

    // Update in-memory session if active
    const session = this.sessions.get(serverId);
    if (session && Array.isArray(session.tools)) {
      const tool = session.tools.find((t) => t.name === toolName);
      if (tool) {
        tool.enabled = Boolean(enabled);
      }
    }

    this.emit('toolUpdated', { serverId, toolName, enabled });
    return pref;
  }

  /**
   * Aggregates dashboard metrics across all configured servers.
   * @returns {{
   *   totalServers: number;
   *   connected: number;
   *   disconnected: number;
   *   failed: number;
   *   totalTools: number;
   *   servers: Array<any>;
   * }}
   */
  getAllServersSummary() {
    const allConfigs = getAllServers(true);
    let connected = 0;
    let disconnected = 0;
    let failed = 0;
    let totalTools = 0;

    const serversWithStatus = allConfigs.map((cfg) => {
      const statusObj = this.getServerStatus(cfg.id);
      const tools = this.getDiscoveredTools(cfg.id);

      if (statusObj.status === 'CONNECTED') connected++;
      else if (statusObj.status === 'ERROR') failed++;
      else disconnected++;

      totalTools += statusObj.toolCount || tools.length || 0;

      return {
        ...cfg,
        status: statusObj.status,
        error: statusObj.error,
        toolCount: statusObj.toolCount || tools.length || 0,
        connectedAt: statusObj.connectedAt,
      };
    });

    return {
      totalServers: allConfigs.length,
      connected,
      disconnected,
      failed,
      totalTools,
      servers: serversWithStatus,
    };
  }

  /**
   * Shuts down all active MCP client sessions.
   * Called during Automation Studio server graceful shutdown.
   */
  async shutdownAll() {
    const serverIds = Array.from(this.sessions.keys());
    for (const id of serverIds) {
      try {
        await this.disconnect(id);
      } catch {}
    }
    this.sessions.clear();
  }
}

const mcpClientManager = new McpClientManager();

module.exports = {
  mcpClientManager,
  McpClientManager,
};
