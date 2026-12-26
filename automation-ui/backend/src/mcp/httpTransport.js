const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { SSEClientTransport } = require('@modelcontextprotocol/sdk/client/sse.js');
const { mcpLogger } = require('./mcpLogger');

/**
 * Creates and wraps an official MCP Streamable HTTP (or fallback SSE) transport for a remote MCP server.
 *
 * @param {Object} options
 * @param {string} options.serverId
 * @param {string} options.url
 * @param {'none' | 'bearer' | 'custom'} [options.authType='none']
 * @param {string} [options.authToken]
 * @param {Record<string, string>} [options.headers]
 * @param {string[]} [options.secretsToRedact]
 * @returns {Promise<{ transport: any; cleanup: () => Promise<void> }>}
 */
async function createHttpTransport(options) {
  const {
    serverId,
    url,
    authType = 'none',
    authToken,
    headers = {},
    secretsToRedact = [],
  } = options;

  const endpointUrl = new URL(url);

  // Build request headers with credentials
  const requestHeaders = {
    ...headers,
  };

  if (authType === 'bearer' && authToken) {
    requestHeaders['Authorization'] = `Bearer ${authToken}`;
  }

  mcpLogger.log(
    serverId,
    `Initializing Streamable HTTP transport for endpoint: ${endpointUrl.origin}${endpointUrl.pathname}`,
    'info',
    secretsToRedact
  );

  let transport;
  try {
    transport = new StreamableHTTPClientTransport(endpointUrl, {
      requestInit: {
        headers: requestHeaders,
      },
    });
  } catch (initErr) {
    // If Streamable HTTP fails to instantiate, fallback to SSE transport
    mcpLogger.log(
      serverId,
      `Streamable HTTP setup notice: ${initErr.message}. Attempting SSE transport fallback...`,
      'warn',
      secretsToRedact
    );
    transport = new SSEClientTransport(endpointUrl, {
      requestInit: {
        headers: requestHeaders,
      },
    });
  }

  const cleanup = async () => {
    try {
      await transport.close();
    } catch {}
  };

  return { transport, cleanup };
}

module.exports = {
  createHttpTransport,
};
