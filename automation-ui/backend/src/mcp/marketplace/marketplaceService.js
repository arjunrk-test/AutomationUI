const { registryClient } = require('../registry/registryClient');
const { getAllServers } = require('../mcpConfigStore');

const MARKETPLACE_CATEGORIES = [
  { id: 'all', label: 'All Integrations', count: 0 },
  { id: 'development', label: 'Development', keywords: ['git', 'github', 'gitlab', 'code', 'compiler', 'syntax', 'ast', 'dev', 'terminal', 'cli'] },
  { id: 'project-management', label: 'Project Management', keywords: ['jira', 'linear', 'trello', 'asana', 'project', 'issue', 'task', 'ticket', 'agile'] },
  { id: 'api-testing', label: 'API & Testing', keywords: ['postman', 'curl', 'rest', 'graphql', 'openapi', 'swagger', 'test', 'api', 'mock', 'endpoint'] },
  { id: 'databases', label: 'Databases', keywords: ['postgres', 'postgresql', 'sqlite', 'mysql', 'mongodb', 'redis', 'database', 'sql', 'db'] },
  { id: 'productivity', label: 'Productivity', keywords: ['notion', 'slack', 'mail', 'calendar', 'notes', 'doc', 'obsidian', 'chat', 'docs'] },
  { id: 'cloud-devops', label: 'Cloud & DevOps', keywords: ['aws', 'azure', 'gcp', 'cloud', 'docker', 'kubernetes', 'terraform', 'devops', 'deploy'] },
  { id: 'file-management', label: 'File Management', keywords: ['file', 'filesystem', 's3', 'storage', 'bucket', 'blob', 'folder', 'fs'] },
  { id: 'other', label: 'Other', keywords: [] },
];

/**
 * Determine best category for a server based on its text content.
 */
function inferCategory(server) {
  const text = `${server.name} ${server.title || ''} ${server.description || ''}`.toLowerCase();

  for (const cat of MARKETPLACE_CATEGORIES) {
    if (cat.id === 'all' || cat.id === 'other') continue;
    if (cat.keywords.some((kw) => text.includes(kw))) {
      return cat.id;
    }
  }
  return 'other';
}

/**
 * Extracts publisher name from registry namespace or repository.
 */
function extractPublisher(server) {
  if (server.name) {
    const parts = server.name.split('/');
    if (parts.length > 1) {
      return parts[0].replace(/^io\.github\./, '').replace(/^com\./, '').replace(/^ai\./, '');
    }
  }
  if (server.repository?.url) {
    try {
      const url = new URL(server.repository.url);
      const segs = url.pathname.split('/').filter(Boolean);
      if (segs.length > 0) return segs[0];
    } catch {}
  }
  return 'Community';
}

/**
 * Determines auth requirements from server metadata.
 */
function extractAuthRequirements(server) {
  const fields = [];
  let requiresAuth = false;

  // Check STDIO package environment variables
  if (Array.isArray(server.packages)) {
    for (const pkg of server.packages) {
      if (Array.isArray(pkg.environmentVariables)) {
        for (const ev of pkg.environmentVariables) {
          if (ev.isRequired || ev.isSecret || /token|key|secret|password|auth/i.test(ev.name)) {
            requiresAuth = true;
            fields.push({
              name: ev.name,
              description: ev.description || `Required environment variable for ${server.title || server.name}`,
              required: Boolean(ev.isRequired),
              isSecret: Boolean(ev.isSecret ?? true),
              default: ev.default || '',
            });
          }
        }
      }
    }
  }

  // Check HTTP remotes
  if (Array.isArray(server.remotes) && server.remotes.length > 0) {
    // If no packages but remote exists, remote might require auth token
    if (fields.length === 0) {
      const descLower = (server.description || '').toLowerCase();
      if (/api key|token|bearer|auth|credentials/i.test(descLower)) {
        requiresAuth = true;
        fields.push({
          name: 'AUTH_TOKEN',
          description: 'Bearer Token or API Key for remote service',
          required: false,
          isSecret: true,
          default: '',
        });
      }
    }
  }

  // Deduplicate fields by name
  const uniqueFields = [];
  const seen = new Set();
  for (const f of fields) {
    if (!seen.has(f.name)) {
      seen.add(f.name);
      uniqueFields.push(f);
    }
  }

  return {
    requiresAuth: uniqueFields.some((f) => f.required) || requiresAuth,
    fields: uniqueFields,
  };
}

/**
 * Transforms raw registry server object into a frontend-friendly Marketplace card.
 */
function transformToMarketplaceCard(entry, installedMap) {
  const s = entry.server;
  if (!s) return null;

  const installedServer = installedMap.get(s.name);
  const isInstalled = Boolean(installedServer);

  // Determine transport capabilities
  const hasStdio = Array.isArray(s.packages) && s.packages.some((p) => p.transport?.type === 'stdio' || !p.transport);
  const hasHttp = Array.isArray(s.remotes) && s.remotes.some((r) => r.type === 'streamable-http' || r.type === 'sse');
  const transportType = hasStdio && hasHttp ? 'both' : hasStdio ? 'stdio' : hasHttp ? 'http' : 'stdio';

  const category = inferCategory(s);
  const publisher = extractPublisher(s);
  const auth = extractAuthRequirements(s);

  return {
    name: s.name,
    title: s.title || s.name.split('/').pop() || s.name,
    description: s.description || 'No description provided.',
    publisher,
    version: s.version || '1.0.0',
    transportType,
    category,
    repositoryUrl: s.repository?.url || null,
    websiteUrl: s.websiteUrl || null,
    isInstalled,
    installedServerId: installedServer ? installedServer.id : null,
    installedStatus: installedServer ? installedServer.status : null,
    toolCount: installedServer ? (installedServer.toolCount ?? (installedServer.tools ? installedServer.tools.length : 0)) : 0,
    packages: s.packages || [],
    remotes: s.remotes || [],
    authRequirements: auth,
  };
}

class MarketplaceService {
  /**
   * Returns list of suggested categories.
   */
  getCategories() {
    return MARKETPLACE_CATEGORIES.map(({ id, label }) => ({ id, label }));
  }

  /**
   * Searches the official MCP Registry and enriches results with local installation state.
   */
  async search({ query = '', category = 'all', cursor = '', limit = 30 } = {}) {
    const installedList = getAllServers();
    const installedMap = new Map();
    for (const inst of installedList) {
      if (inst.marketplaceServerName) {
        installedMap.set(inst.marketplaceServerName, inst);
      }
      installedMap.set(inst.name, inst);
    }

    // Query registry
    const registryRes = await registryClient.searchServers({
      query,
      cursor,
      limit,
    });

    // Transform and enrich
    let cards = registryRes.servers
      .map((entry) => transformToMarketplaceCard(entry, installedMap))
      .filter(Boolean);

    // Apply category filter if specified
    if (category && category !== 'all') {
      cards = cards.filter((c) => c.category === category);
    }

    return {
      servers: cards,
      nextCursor: registryRes.nextCursor,
      total: cards.length,
    };
  }

  /**
   * Retrieves full details for a single server from registry.
   */
  async getServerDetails(serverName) {
    const details = await registryClient.getServerLatestVersion(serverName);
    const installedList = getAllServers();
    const installedMap = new Map();
    for (const inst of installedList) {
      if (inst.marketplaceServerName) installedMap.set(inst.marketplaceServerName, inst);
      installedMap.set(inst.name, inst);
    }

    return transformToMarketplaceCard(details, installedMap);
  }
}

const marketplaceService = new MarketplaceService();

module.exports = {
  marketplaceService,
  MarketplaceService,
};

