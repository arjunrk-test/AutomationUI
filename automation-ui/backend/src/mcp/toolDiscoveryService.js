/**
 * Service to dynamically discover and normalize MCP tools from any connected client.
 */

/**
 * Discovers all available tools from a connected MCP Client instance.
 * Handles cursor-based pagination if supported by the server.
 *
 * @param {import('@modelcontextprotocol/sdk/dist/cjs/client/index.js').Client} client
 * @param {Record<string, { enabled?: boolean }>} [userPreferences={}]
 * @returns {Promise<Array<{
 *   name: string;
 *   description: string;
 *   inputSchema: Record<string, any>;
 *   enabled: boolean;
 *   annotations?: Record<string, any>;
 * }>>}
 */
async function discoverTools(client, userPreferences = {}) {
  if (!client) {
    throw new Error('MCP Client instance is required for tool discovery');
  }

  const allTools = [];
  let cursor = undefined;

  // Pagination loop (up to 500 tools safety cap)
  do {
    const response = await client.listTools(cursor ? { cursor } : undefined);
    const tools = response?.tools || [];

    for (const tool of tools) {
      const name = tool.name;
      // User preference default: enabled unless explicitly disabled in preferences
      const isEnabled = userPreferences[name]?.enabled !== false;

      allTools.push({
        name,
        description: tool.description || 'No description provided by MCP server.',
        inputSchema: tool.inputSchema || { type: 'object', properties: {} },
        enabled: isEnabled,
        annotations: tool.annotations || undefined,
      });
    }

    cursor = response?.nextCursor;
  } while (cursor && allTools.length < 500);

  return allTools;
}

module.exports = {
  discoverTools,
};

