const { mcpClientManager, McpClientManager } = require('./mcpClientManager');
const { mcpLogger, McpLogger } = require('./mcpLogger');
const {
  getAllServers,
  getServerById,
  getDecryptedServer,
  saveServer,
  deleteServer,
  updateToolPreference,
  updateLastConnected,
  sanitizeServer,
} = require('./mcpConfigStore');
const { validateCommand, validateHttpUrl, redactSecrets } = require('./mcpSecurity');
const { discoverTools } = require('./toolDiscoveryService');
const { registryClient, RegistryClient } = require('./registry/registryClient');
const { marketplaceService, MarketplaceService } = require('./marketplace/marketplaceService');
const { installationService, InstallationService } = require('./marketplace/installationService');
const { InstallationValidator } = require('./marketplace/installationValidator');

module.exports = {
  mcpClientManager,
  McpClientManager,
  mcpLogger,
  McpLogger,
  getAllServers,
  getServerById,
  getDecryptedServer,
  saveServer,
  deleteServer,
  updateToolPreference,
  updateLastConnected,
  sanitizeServer,
  validateCommand,
  validateHttpUrl,
  redactSecrets,
  discoverTools,
  registryClient,
  RegistryClient,
  marketplaceService,
  MarketplaceService,
  installationService,
  InstallationService,
  InstallationValidator,
};

