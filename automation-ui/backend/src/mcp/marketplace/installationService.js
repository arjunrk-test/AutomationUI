const { registryClient } = require('../registry/registryClient');
const { InstallationValidator } = require('./installationValidator');
const { saveServer, getAllServers, getServerById } = require('../mcpConfigStore');
const { mcpClientManager } = require('../mcpClientManager');

class InstallationService {
  /**
   * Automatically configures, installs, and connects an MCP server from registry metadata.
   * @param {Object} params
   * @param {string} params.serverName e.g. "ai.waystation/jira" or "com.mcparmory/postman"
   * @param {string} [params.version] Optional version, defaults to "latest"
   * @param {Record<string, string>} [params.env] Environment variables supplied by user
   * @param {string} [params.authToken] Bearer or API token
   * @param {Record<string, string>} [params.headers] Custom HTTP headers
   * @param {string} [params.preferredStrategy] 'auto' | 'npm' | 'pypi' | 'http'
   */
  async installServer({
    serverName,
    version = 'latest',
    env = {},
    authToken = '',
    headers = {},
    preferredStrategy = 'auto',
  }) {
    if (!serverName) {
      throw new Error('serverName is required for installation');
    }

    // 1. Retrieve full server metadata from registry
    const registryEntry = await registryClient.getServerLatestVersion(serverName);
    const s = registryEntry.server;
    if (!s) {
      throw new Error(`Registry metadata could not be resolved for: ${serverName}`);
    }

    // 2. Check if already installed
    const existingServers = getAllServers();
    const existing = existingServers.find(
      (srv) => srv.marketplaceServerName === s.name || srv.name.toLowerCase() === (s.title || s.name).toLowerCase()
    );

    let serverId = existing ? existing.id : undefined;

    // 3. Resolve installation strategy (STDIO vs Streamable HTTP)
    const packages = Array.isArray(s.packages) ? s.packages : [];
    const remotes = Array.isArray(s.remotes) ? s.remotes : [];

    let selectedTransport = 'stdio';
    let command = '';
    let args = [];
    let url = '';
    let authType = 'none';

    // Prioritize npm packages for Node.js environment
    const npmPkg = packages.find((p) => p.registryType === 'npm');
    const pypiPkg = packages.find((p) => p.registryType === 'pypi');
    const streamableRemote = remotes.find((r) => r.type === 'streamable-http' || r.type === 'sse');

    if (preferredStrategy === 'http' && streamableRemote) {
      selectedTransport = 'http';
      url = streamableRemote.url;
    } else if (npmPkg) {
      selectedTransport = 'stdio';
      InstallationValidator.validatePackageIdentifier(npmPkg.identifier, 'npm');
      const targetVersion = InstallationValidator.validateVersion(npmPkg.version || s.version || 'latest');
      command = InstallationValidator.validateRuntime(npmPkg.runtimeHint || 'npx');

      args = ['-y'];
      if (Array.isArray(npmPkg.runtimeArguments)) {
        for (const argObj of npmPkg.runtimeArguments) {
          if (argObj.value && typeof argObj.value === 'string' && argObj.value !== '-y') {
            args.push(argObj.value);
          }
        }
      }
      args.push(`${npmPkg.identifier}@${targetVersion}`);
      InstallationValidator.validateArguments(args);
    } else if (streamableRemote) {
      selectedTransport = 'http';
      url = streamableRemote.url;
    } else if (pypiPkg) {
      selectedTransport = 'stdio';
      InstallationValidator.validatePackageIdentifier(pypiPkg.identifier, 'pypi');
      command = InstallationValidator.validateRuntime(pypiPkg.runtimeHint || 'uvx');
      args = [pypiPkg.identifier];
      InstallationValidator.validateArguments(args);
    } else if (remotes.length > 0) {
      selectedTransport = 'http';
      url = remotes[0].url;
    } else {
      throw new Error(
        `Server "${s.name}" does not provide a supported installation package (npm, pypi) or HTTP remote.`
      );
    }

    // 4. Validate transport parameters
    const validatedEnv = InstallationValidator.validateEnv(env);

    if (selectedTransport === 'http') {
      InstallationValidator.validateRemoteUrl(url);
      if (authToken || validatedEnv.AUTH_TOKEN) {
        authType = 'bearer';
        authToken = authToken || validatedEnv.AUTH_TOKEN;
      }
    }

    // 5. Generate MCP Server Configuration
    const displayName = s.title || s.name.split('/').pop() || s.name;
    const configPayload = {
      ...(serverId ? { id: serverId } : {}),
      name: displayName,
      transport: selectedTransport,
      enabled: true,
      timeoutMs: 30000,

      // Marketplace provenance metadata
      installedFromMarketplace: true,
      marketplaceServerName: s.name,
      installedVersion: s.version || '1.0.0',
      installedAt: new Date().toISOString(),
      repositoryUrl: s.repository?.url || null,
      websiteUrl: s.websiteUrl || null,
    };

    if (selectedTransport === 'stdio') {
      configPayload.command = command;
      configPayload.args = args;
      configPayload.env = validatedEnv;
    } else {
      configPayload.url = url;
      configPayload.authType = authType;
      if (authToken) {
        configPayload.authToken = authToken;
      }
      configPayload.headers = headers || {};
    }

    // 6. Save configuration atomically to disk (encrypted at rest)
    const saved = saveServer(configPayload);

    // 7. Connect via MCP Client Manager
    let connectResult = { success: false, tools: [], toolsCount: 0 };
    try {
      connectResult = await mcpClientManager.connect(saved.id);
    } catch (connErr) {
      // Return server with connection error details so user can adjust credentials if needed
      return {
        success: false,
        server: saved,
        error: `Installed configuration, but connection failed: ${connErr.message}`,
        requiresAuthCheck: true,
      };
    }

    return {
      success: true,
      server: saved,
      toolsCount: connectResult.toolsCount || (connectResult.tools ? connectResult.tools.length : 0),
      tools: connectResult.tools || [],
      message: `Successfully installed and connected "${displayName}"!`,
    };
  }
}

const installationService = new InstallationService();

module.exports = {
  installationService,
  InstallationService,
};

