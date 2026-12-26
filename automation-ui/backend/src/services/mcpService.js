const {
  mcpClientManager,
  mcpLogger,
  getAllServers,
  getServerById,
  saveServer,
  deleteServer,
  updateToolPreference,
  marketplaceService,
  installationService,
} = require('../mcp');

/**
 * Lists all configured MCP servers with status and metrics.
 */
async function listServersHandler(req, res) {
  try {
    const summary = mcpClientManager.getAllServersSummary();
    res.json(summary);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Creates a new MCP server configuration.
 */
async function createServerHandler(req, res) {
  try {
    const saved = saveServer(req.body);
    res.status(201).json({ success: true, server: saved, id: saved.id });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

/**
 * Retrieves a single server with configuration and status.
 */
async function getServerHandler(req, res) {
  try {
    const { id } = req.params;
    const config = getServerById(id, true);
    if (!config) {
      return res.status(404).json({ error: `Server not found: ${id}` });
    }

    const statusObj = mcpClientManager.getServerStatus(id);
    const tools = mcpClientManager.getDiscoveredTools(id);

    res.json({
      ...config,
      status: statusObj.status,
      error: statusObj.error,
      tools,
      toolCount: statusObj.toolCount || tools.length,
      connectedAt: statusObj.connectedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Updates an existing server configuration.
 */
async function updateServerHandler(req, res) {
  try {
    const { id } = req.params;
    const existing = getServerById(id, true);
    if (!existing) {
      return res.status(404).json({ error: `Server not found: ${id}` });
    }

    const updated = saveServer({ ...req.body, id });
    res.json({ success: true, server: updated, id: updated.id });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

/**
 * Deletes a server configuration and closes any active connection.
 */
async function deleteServerHandler(req, res) {
  try {
    const { id } = req.params;
    await mcpClientManager.disconnect(id);
    const deleted = deleteServer(id);
    if (!deleted) {
      return res.status(404).json({ error: `Server not found: ${id}` });
    }
    mcpLogger.clearLogs(id);
    res.json({ success: true, message: `Server ${id} deleted successfully.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Connects to an MCP server.
 */
async function connectServerHandler(req, res) {
  try {
    const { id } = req.params;
    const result = await mcpClientManager.connect(id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

/**
 * Disconnects an active MCP server.
 */
async function disconnectServerHandler(req, res) {
  try {
    const { id } = req.params;
    const result = await mcpClientManager.disconnect(id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Reconnects an MCP server.
 */
async function reconnectServerHandler(req, res) {
  try {
    const { id } = req.params;
    const result = await mcpClientManager.reconnect(id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

/**
 * Tests connection to an unpersisted server configuration.
 */
async function testServerHandler(req, res) {
  try {
    const result = await mcpClientManager.testConnection(req.body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

/**
 * Retrieves discovered tools for a server.
 */
async function getToolsHandler(req, res) {
  try {
    const { id } = req.params;
    const tools = mcpClientManager.getDiscoveredTools(id);
    res.json({ serverId: id, tools });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Toggles user enable/disable preference for an individual tool.
 */
async function toggleToolHandler(req, res) {
  try {
    const { id, toolName } = req.params;
    const { enabled } = req.body;
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ error: 'Property "enabled" must be a boolean' });
    }

    const pref = mcpClientManager.setToolEnabled(id, toolName, enabled);
    res.json({ success: true, toolName, preference: pref });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

/**
 * Retrieves logs for a server.
 */
async function getLogsHandler(req, res) {
  try {
    const { id } = req.params;
    const limit = parseInt(String(req.query.limit || '100'), 10) || 100;
    const logs = mcpLogger.getLogs(id, limit);
    res.json({ serverId: id, logs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Server-Sent Events (SSE) stream for real-time MCP status updates and logs.
 */
function sseStreamHandler(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const onStatusChange = (data) => sendEvent('statusChange', data);
  const onToolsDiscovered = (data) => sendEvent('toolsDiscovered', data);
  const onLog = (data) => sendEvent('log', data);
  const onToolUpdated = (data) => sendEvent('toolUpdated', data);

  mcpClientManager.on('statusChange', onStatusChange);
  mcpClientManager.on('toolsDiscovered', onToolsDiscovered);
  mcpClientManager.on('toolUpdated', onToolUpdated);
  mcpLogger.on('log', onLog);

  // Initial heartbeat
  sendEvent('connected', { timestamp: new Date().toISOString() });

  const keepAlive = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 15000);

  req.on('close', () => {
    clearInterval(keepAlive);
    mcpClientManager.removeListener('statusChange', onStatusChange);
    mcpClientManager.removeListener('toolsDiscovered', onToolsDiscovered);
    mcpClientManager.removeListener('toolUpdated', onToolUpdated);
    mcpLogger.removeListener('log', onLog);
  });
}

/**
 * Returns available MCP marketplace categories.
 */
async function marketplaceCategoriesHandler(req, res) {
  try {
    const categories = marketplaceService.getCategories();
    res.json({ categories });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Searches the official MCP Registry and enriches results.
 */
async function marketplaceSearchHandler(req, res) {
  try {
    const { q, category, cursor, limit } = req.query;
    const results = await marketplaceService.search({
      query: q || '',
      category: category || 'all',
      cursor: cursor || '',
      limit: limit ? parseInt(limit, 10) : 30,
    });
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Retrieves details for a specific server from official MCP Registry.
 */
async function marketplaceServerDetailsHandler(req, res) {
  try {
    let serverName = req.query.name || req.query.serverName;
    if (!serverName && req.params.serverName) {
      serverName = Array.isArray(req.params.serverName)
        ? req.params.serverName.join('/')
        : req.params.serverName;
    }
    if (!serverName) {
      return res.status(400).json({ error: 'serverName is required' });
    }
    const details = await marketplaceService.getServerDetails(serverName);
    res.json(details);
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
}

/**
 * Installs an MCP server from the marketplace.
 */
async function marketplaceInstallHandler(req, res) {
  try {
    const { serverName, version, env, authToken, headers, preferredStrategy } = req.body;
    if (!serverName) {
      return res.status(400).json({ error: 'serverName is required' });
    }

    const result = await installationService.installServer({
      serverName,
      version: version || 'latest',
      env: env || {},
      authToken: authToken || '',
      headers: headers || {},
      preferredStrategy: preferredStrategy || 'auto',
    });

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

module.exports = {
  listServersHandler,
  createServerHandler,
  getServerHandler,
  updateServerHandler,
  deleteServerHandler,
  connectServerHandler,
  disconnectServerHandler,
  reconnectServerHandler,
  testServerHandler,
  getToolsHandler,
  toggleToolHandler,
  getLogsHandler,
  sseStreamHandler,
  marketplaceCategoriesHandler,
  marketplaceSearchHandler,
  marketplaceServerDetailsHandler,
  marketplaceInstallHandler,
  shutdownAll: () => mcpClientManager.shutdownAll(),
};
