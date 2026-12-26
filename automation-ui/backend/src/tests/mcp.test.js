const assert = require('assert');
const path = require('path');
const fs = require('fs');

const {
  validateCommand,
  validateHttpUrl,
  encryptSecret,
  decryptSecret,
  redactSecrets,
} = require('../mcp/mcpSecurity');
const {
  getAllServers,
  getServerById,
  saveServer,
  deleteServer,
  updateToolPreference,
} = require('../mcp/mcpConfigStore');
const { mcpClientManager } = require('../mcp/mcpClientManager');
const { mcpLogger } = require('../mcp/mcpLogger');
const { MCP_SERVERS_FILE } = require('../config');

const SAMPLE_SERVER_PATH = path.join(__dirname, 'fixtures', 'sampleMcpServer.js');

async function runMcpTests() {
  console.log('--- Starting Automation Studio MCP Infrastructure Tests ---');

  // 1. Security & Validation Tests
  console.log('[1/7] Testing Command and URL Validation...');
  const badCmd = validateCommand('node; rm -rf /');
  assert.strictEqual(badCmd.valid, false, 'Should reject command with semicolon');

  const pipeCmd = validateCommand('node | cat');
  assert.strictEqual(pipeCmd.valid, false, 'Should reject command with pipe');

  const goodCmd = validateCommand('node', [SAMPLE_SERVER_PATH]);
  assert.strictEqual(goodCmd.valid, true, 'Should accept valid command and args');

  const ssrfUrl = validateHttpUrl('http://169.254.169.254/latest/meta-data');
  assert.strictEqual(ssrfUrl.valid, false, 'Should reject cloud metadata SSRF address');

  const ftpUrl = validateHttpUrl('ftp://example.com/mcp');
  assert.strictEqual(ftpUrl.valid, false, 'Should reject non-HTTP(S) protocol');

  const goodUrl = validateHttpUrl('http://127.0.0.1:3000/mcp');
  assert.strictEqual(goodUrl.valid, true, 'Should accept valid local HTTP URL');
  console.log('✓ Command validation and SSRF guards verified');

  // 2. Encryption and Redaction Tests
  console.log('[2/7] Testing Secret Encryption and Log Redaction...');
  const secret = 'super-secret-token-xyz-12345';
  const cipher = encryptSecret(secret);
  assert.notStrictEqual(cipher, secret, 'Cipher text should differ from plaintext');
  const decrypted = decryptSecret(cipher);
  assert.strictEqual(decrypted, secret, 'Decrypted text must match original plaintext');

  const textWithSecret = `Connecting with Bearer my-secret-jwt-token-abcdef to server`;
  const sanitized = redactSecrets(textWithSecret);
  assert(!sanitized.includes('my-secret-jwt-token-abcdef'), 'Bearer token must be redacted');
  assert(sanitized.includes('••••••••'), 'Redacted token should show bullets');
  console.log('✓ AES-256-GCM encryption and secret redaction verified');

  // 3. Configuration Store Tests
  console.log('[3/7] Testing Server Configuration Store (Create, Read, Update, Delete)...');
  const stdioServer = saveServer({
    name: 'Sample Test STDIO Server',
    transport: 'stdio',
    command: 'node',
    args: [SAMPLE_SERVER_PATH],
    env: {
      API_KEY: 'test-secret-key-123',
    },
  });
  assert(stdioServer.id, 'Created server must have an ID');
  assert.strictEqual(stdioServer.name, 'Sample Test STDIO Server');
  assert.strictEqual(stdioServer.env.API_KEY, '••••••••', 'Env variable must be masked on retrieval');

  const rawContent = fs.readFileSync(MCP_SERVERS_FILE, 'utf8');
  assert(!rawContent.includes('test-secret-key-123'), 'Secrets must never be stored in plaintext on disk');

  // HTTP Server Config
  const httpServer = saveServer({
    name: 'Remote Mock HTTP Server',
    transport: 'http',
    url: 'http://127.0.0.1:8080/mcp',
    authType: 'bearer',
    authToken: 'remote-bearer-token-456',
  });
  assert.strictEqual(httpServer.hasAuthToken, true);
  assert.strictEqual(httpServer.authToken, '••••••••');
  console.log('✓ Configuration persistence and at-rest encryption verified');

  // 4. Real STDIO Connection & Dynamic Tool Discovery
  console.log('[4/7] Testing Real STDIO MCP Connection & Dynamic Tool Discovery...');
  const connectResult = await mcpClientManager.connect(stdioServer.id);
  assert.strictEqual(connectResult.success, true, 'Connection to sample MCP server must succeed');
  assert.strictEqual(connectResult.status, 'CONNECTED');
  assert(Array.isArray(connectResult.tools), 'Must return an array of tools');
  assert.strictEqual(connectResult.tools.length, 2, 'Should discover exactly 2 tools');

  const toolNames = connectResult.tools.map((t) => t.name);
  assert(toolNames.includes('echo_message'), 'Should discover echo_message tool');
  assert(toolNames.includes('calculate_sum'), 'Should discover calculate_sum tool');

  const calcTool = connectResult.tools.find((t) => t.name === 'calculate_sum');
  assert(calcTool.inputSchema.properties.a, 'Tool inputSchema must include property "a"');
  assert(calcTool.inputSchema.properties.b, 'Tool inputSchema must include property "b"');
  console.log('✓ Real MCP handshake and dynamic tool discovery verified (2 tools parsed)');

  // 5. Tool Enable/Disable Toggling
  console.log('[5/7] Testing Individual Tool Enable/Disable Toggling...');
  mcpClientManager.setToolEnabled(stdioServer.id, 'echo_message', false);
  const updatedTools = mcpClientManager.getDiscoveredTools(stdioServer.id);
  const echoTool = updatedTools.find((t) => t.name === 'echo_message');
  assert.strictEqual(echoTool.enabled, false, 'Tool should be disabled after toggle');
  console.log('✓ Individual tool permission toggle verified');

  // 6. Logging and Idempotency
  console.log('[6/7] Testing MCP Logger & Connection Idempotency...');
  const logs = mcpLogger.getLogs(stdioServer.id);
  assert(logs.length > 0, 'Should have recorded connection logs');
  assert(logs.some((l) => l.message.includes('Discovering available tools')), 'Logs should mention tool discovery');

  // Idempotency check: Calling connect again when already connected
  const secondConnect = await mcpClientManager.connect(stdioServer.id);
  assert.strictEqual(secondConnect.status, 'CONNECTED', 'Second connect should remain CONNECTED');
  console.log('✓ Connection idempotency and server logs verified');

  // 7. Ephemeral Test Connection & Clean Disconnect
  console.log('[7/7] Testing Ephemeral Connection Test & Clean Disconnect...');
  const testConn = await mcpClientManager.testConnection({
    name: 'Ephemeral Test Server',
    transport: 'stdio',
    command: 'node',
    args: [SAMPLE_SERVER_PATH],
  });
  assert.strictEqual(testConn.success, true, 'Ephemeral connection test must succeed');
  assert.strictEqual(testConn.toolsCount, 2, 'Ephemeral test must discover 2 tools');

  // Disconnect active server
  await mcpClientManager.disconnect(stdioServer.id);
  const statusAfterDisconnect = mcpClientManager.getServerStatus(stdioServer.id);
  assert.strictEqual(statusAfterDisconnect.status, 'DISCONNECTED');

  // Cleanup test configurations
  deleteServer(stdioServer.id);
  deleteServer(httpServer.id);
  console.log('✓ Ephemeral test connection, clean disconnect, and teardown verified');

  console.log('\n=========================================');
  console.log('ALL MCP INFRASTRUCTURE TESTS PASSED!');
  console.log('=========================================\n');
}

runMcpTests().catch((err) => {
  console.error('\n[MCP TEST FAILED]', err);
  process.exit(1);
});

