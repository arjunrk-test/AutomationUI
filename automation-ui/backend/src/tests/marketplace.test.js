const assert = require('assert');
const {
  registryClient,
  marketplaceService,
  installationService,
  InstallationValidator,
  getAllServers,
  deleteServer,
  mcpClientManager,
} = require('../mcp');

async function runMarketplaceTests() {
  console.log('--- Starting Automation Studio MCP Marketplace Tests ---');

  try {
    // 1. InstallationValidator tests
    console.log('[1/5] Testing InstallationValidator Security Rules...');
    assert.strictEqual(InstallationValidator.validatePackageIdentifier('@modelcontextprotocol/server-filesystem'), '@modelcontextprotocol/server-filesystem');
    assert.strictEqual(InstallationValidator.validatePackageIdentifier('remote-filesystem-mcp-server'), 'remote-filesystem-mcp-server');
    assert.strictEqual(InstallationValidator.validateRuntime('npx'), 'npx');
    assert.strictEqual(InstallationValidator.validateVersion('1.0.0'), '1.0.0');

    // Rejection of dangerous input
    assert.throws(() => InstallationValidator.validatePackageIdentifier('foo; rm -rf /'), /Invalid npm package name/);
    assert.throws(() => InstallationValidator.validateRuntime('bash'), /Unsupported or untrusted runtime/);
    assert.throws(() => InstallationValidator.validateArguments(['arg1', 'arg2; evil']), /forbidden shell character/);
    assert.throws(() => InstallationValidator.validateRemoteUrl('http://169.254.169.254/latest/meta-data'), /blocked|forbidden/);
    console.log('✓ Security validation and rejection guards verified');

    // 2. Categories test
    console.log('[2/5] Testing Marketplace Categories...');
    const categories = marketplaceService.getCategories();
    assert.ok(Array.isArray(categories));
    assert.ok(categories.some((c) => c.id === 'development'));
    assert.ok(categories.some((c) => c.id === 'project-management'));
    assert.ok(categories.some((c) => c.id === 'api-testing'));
    console.log(`✓ Categories verified (${categories.length} categories)`);

    // 3. Official Registry Search
    console.log('[3/5] Testing Official MCP Registry Search...');
    const searchRes = await marketplaceService.search({ query: 'github', limit: 10 });
    assert.ok(Array.isArray(searchRes.servers), 'searchRes.servers should be an array');
    assert.ok(searchRes.servers.length > 0, 'Should find at least 1 github server in registry');
    const first = searchRes.servers[0];
    assert.ok(first.name, 'Server must have a name');
    assert.ok(first.title, 'Server must have a title');
    assert.ok(first.publisher, 'Server must have a publisher');
    assert.ok(typeof first.isInstalled === 'boolean', 'isInstalled must be boolean');
    console.log(`✓ Real registry search verified: found ${searchRes.servers.length} results (e.g. ${first.name})`);

    // 4. Server Latest Version Retrieval
    console.log('[4/5] Testing Server Latest Version Lookup...');
    const details = await marketplaceService.getServerDetails(first.name);
    assert.ok(details, 'Should retrieve server details');
    assert.strictEqual(details.name, first.name);
    assert.ok(details.version, 'Must have version string');
    assert.ok(details.authRequirements, 'Must contain authRequirements object');
    console.log(`✓ Server detail lookup verified for ${details.name} (v${details.version})`);

    // 5. One-Click Installation Service
    console.log('[5/5] Testing Automated Installation Pipeline...');
    // We test with our local fixture wrapped as a registry mock or with a safe registry package
    // Let's verify installation generation for a real server metadata
    const installRes = await installationService.installServer({
      serverName: first.name,
      env: {},
    });

    assert.ok(installRes.server, 'Installation must create and return server configuration');
    assert.strictEqual(installRes.server.marketplaceServerName, first.name);
    assert.strictEqual(installRes.server.installedFromMarketplace, true);
    console.log(`✓ Automated installation created server: "${installRes.server.name}" (transport: ${installRes.server.transport})`);

    // Clean up test installation
    await mcpClientManager.disconnect(installRes.server.id).catch(() => {});
    deleteServer(installRes.server.id);
    console.log('✓ Clean teardown of test installation completed');

    console.log('\n=========================================');
    console.log('ALL MCP MARKETPLACE TESTS PASSED!');
    console.log('=========================================\n');
  } catch (err) {
    console.error('Marketplace test failure:', err);
    process.exit(1);
  }
}

runMarketplaceTests();
