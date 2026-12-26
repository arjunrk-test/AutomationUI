const { EventEmitter } = require('events');

const REGISTRY_BASE_URL = process.env.MCP_REGISTRY_BASE_URL || 'https://registry.modelcontextprotocol.io';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes cache

class RegistryClient extends EventEmitter {
  constructor(baseUrl = REGISTRY_BASE_URL) {
    super();
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.cache = new Map(); // key -> { timestamp, data }
  }

  _getCache(key) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
      this.cache.delete(key);
      return null;
    }
    return entry.data;
  }

  _setCache(key, data) {
    this.cache.set(key, { timestamp: Date.now(), data });
    // Keep cache size bounded
    if (this.cache.size > 200) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }
  }

  /**
   * Search servers in official MCP registry.
   * @param {Object} options
   * @param {string} [options.query] Search string
   * @param {string} [options.cursor] Pagination cursor
   * @param {number} [options.limit] Results limit (default 30)
   * @returns {Promise<{ servers: Array, nextCursor: string|null, total: number }>}
   */
  async searchServers({ query = '', cursor = '', limit = 30 } = {}) {
    const cacheKey = `search:${query.toLowerCase().trim()}:${cursor}:${limit}`;
    const cached = this._getCache(cacheKey);
    if (cached) {
      return cached;
    }

    const params = new URLSearchParams();
    const cleanQuery = (query || '').trim();
    if (cleanQuery) {
      params.set('search', cleanQuery);
    }
    if (cursor) {
      params.set('cursor', cursor);
    }
    if (limit) {
      params.set('limit', String(limit));
    }

    const url = `${this.baseUrl}/v0/servers?${params.toString()}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      const res = await fetch(url, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'AutomationStudio-MCP-Marketplace/1.0',
        },
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`Registry API error: HTTP ${res.status} (${res.statusText})`);
      }

      const raw = await res.json();
      const rawServers = Array.isArray(raw.servers) ? raw.servers : [];
      const nextCursor = raw.metadata?.nextCursor || null;

      // Group and deduplicate by server name, preferring isLatest or highest version
      const serverMap = new Map();
      for (const entry of rawServers) {
        const s = entry.server;
        if (!s || !s.name) continue;

        const isLatest = Boolean(entry._meta?.['io.modelcontextprotocol.registry/official']?.isLatest);
        const existing = serverMap.get(s.name);

        if (!existing) {
          serverMap.set(s.name, { ...entry, isLatest });
        } else if (isLatest && !existing.isLatest) {
          serverMap.set(s.name, { ...entry, isLatest });
        }
      }

      const deduplicated = Array.from(serverMap.values());
      const result = {
        servers: deduplicated,
        nextCursor,
        total: deduplicated.length,
      };

      this._setCache(cacheKey, result);
      return result;
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('MCP Registry search request timed out after 12s');
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Retrieves the latest version details of a specific server.
   * @param {string} serverName e.g. "ai.waystation/jira"
   * @returns {Promise<{ server: Object, _meta: Object }>}
   */
  async getServerLatestVersion(serverName) {
    if (!serverName) {
      throw new Error('serverName is required');
    }

    const cacheKey = `server:latest:${serverName}`;
    const cached = this._getCache(cacheKey);
    if (cached) {
      return cached;
    }

    const encoded = encodeURIComponent(serverName);
    const url = `${this.baseUrl}/v0/servers/${encoded}/versions/latest`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      const res = await fetch(url, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'AutomationStudio-MCP-Marketplace/1.0',
        },
        signal: controller.signal,
      });

      if (res.status === 404) {
        // Fallback: search by server name directly in case version endpoint is pending
        const searchResult = await this.searchServers({ query: serverName, limit: 10 });
        const match = searchResult.servers.find(
          (s) => s.server?.name.toLowerCase() === serverName.toLowerCase()
        );
        if (match) {
          this._setCache(cacheKey, match);
          return match;
        }
        throw new Error(`Server not found in registry: ${serverName}`);
      }

      if (!res.ok) {
        throw new Error(`Registry API error for ${serverName}: HTTP ${res.status}`);
      }

      const data = await res.json();
      this._setCache(cacheKey, data);
      return data;
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error(`MCP Registry request for "${serverName}" timed out`);
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Retrieves all available versions for a server.
   * @param {string} serverName
   */
  async getServerVersions(serverName) {
    const encoded = encodeURIComponent(serverName);
    const url = `${this.baseUrl}/v0/servers/${encoded}/versions`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const res = await fetch(url, {
        headers: { 'Accept': 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch versions for ${serverName}: HTTP ${res.status}`);
      }
      const data = await res.json();
      return Array.isArray(data.servers) ? data.servers : [];
    } finally {
      clearTimeout(timeout);
    }
  }
}

const registryClient = new RegistryClient();

module.exports = {
  registryClient,
  RegistryClient,
};

