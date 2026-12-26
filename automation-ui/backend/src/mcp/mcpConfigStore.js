const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { MCP_SERVERS_FILE, ROOT_DIR, ENV_LOCAL } = require('../config');
const { encryptSecret, decryptSecret, validateCommand, validateHttpUrl } = require('./mcpSecurity');
const { logAuditEvent } = require('../services/auditService');
const { saveEnvVariable } = require('../services/settingsService');

/**
 * Reads all key-value pairs from .env.local without comments.
 * @returns {Record<string, string>}
 */
function readEnvLocalMap() {
  if (!fs.existsSync(ENV_LOCAL)) return {};
  try {
    const raw = fs.readFileSync(ENV_LOCAL, 'utf8');
    const map = {};
    const lines = raw.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx !== -1) {
        const k = line.slice(0, eqIdx).trim();
        const v = line.slice(eqIdx + 1).trim();
        map[k] = v;
      }
    }
    return map;
  } catch (err) {
    console.error('[MCP CONFIG] Failed to read .env.local:', err.message);
    return {};
  }
}

/**
 * Resolves a secret value prioritizing .env.local and process.env, with
 * fallback to variable expansion (${VAR}), legacy AES decryption, or plaintext.
 * @param {string} key
 * @param {string} value
 * @param {Record<string, string>} [envMap]
 * @returns {string}
 */
function resolveSecretValue(key, value, envMap = null) {
  const map = envMap || readEnvLocalMap();

  // 1. Direct match in .env.local
  if (key && map[key] !== undefined && map[key] !== '') {
    return map[key];
  }

  // 2. Direct match in process.env
  if (key && process.env[key] !== undefined && process.env[key] !== '') {
    return process.env[key];
  }

  // 3. Variable expansion syntax: ${VAR_NAME}
  if (typeof value === 'string' && value.startsWith('${') && value.endsWith('}')) {
    const refKey = value.slice(2, -1).trim();
    if (map[refKey] !== undefined && map[refKey] !== '') return map[refKey];
    if (process.env[refKey] !== undefined && process.env[refKey] !== '') return process.env[refKey];
  }

  // 4. Backward compatibility: legacy AES-256-GCM ciphertext (iv:authTag:ciphertext)
  if (typeof value === 'string' && value.includes(':')) {
    const parts = value.split(':');
    if (parts.length === 3 && parts.every((p) => /^[0-9a-fA-F]+$/.test(p))) {
      try {
        const dec = decryptSecret(value);
        if (dec) return dec;
      } catch {}
    }
  }

  // 5. Plaintext value (not masked bullets)
  if (typeof value === 'string' && value && value !== '••••••••') {
    return value;
  }

  return '';
}

/**
 * Loads all raw servers from mcp-servers.json.
 * @returns {Record<string, any>} Map of id -> server config
 */
function readConfigFile() {
  if (!fs.existsSync(MCP_SERVERS_FILE)) {
    return {};
  }
  try {
    const raw = fs.readFileSync(MCP_SERVERS_FILE, 'utf8');
    if (!raw.trim()) return {};
    return JSON.parse(raw);
  } catch (err) {
    console.error('[MCP CONFIG] Failed to parse mcp-servers.json:', err.message);
    return {};
  }
}

/**
 * Atomically writes the configuration map to mcp-servers.json.
 * @param {Record<string, any>} serversMap
 */
function writeConfigFile(serversMap) {
  const dir = path.dirname(MCP_SERVERS_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const tempFile = `${MCP_SERVERS_FILE}.${process.pid}.${Date.now()}.tmp`;
  const content = JSON.stringify(serversMap, null, 2) + '\n';
  try {
    fs.writeFileSync(tempFile, content, 'utf8');
    fs.renameSync(tempFile, MCP_SERVERS_FILE);
  } catch (err) {
    if (fs.existsSync(tempFile)) {
      try { fs.unlinkSync(tempFile); } catch {}
    }
    throw new Error(`Failed to save MCP configuration: ${err.message}`);
  }
}

/**
 * Produces a safe, sanitized copy of a server config for frontend responses.
 * Never exposes plaintext tokens, credentials, or unrestricted secrets.
 * @param {Object} rawServer
 * @returns {Object}
 */
function sanitizeServer(rawServer) {
  if (!rawServer || typeof rawServer !== 'object') return null;

  const envMap = readEnvLocalMap();

  const sanitized = {
    id: rawServer.id,
    name: rawServer.name,
    transport: rawServer.transport,
    enabled: rawServer.enabled !== false,
    timeoutMs: rawServer.timeoutMs || 30000,
    lastConnectedAt: rawServer.lastConnectedAt || null,
    createdAt: rawServer.createdAt || new Date().toISOString(),
    updatedAt: rawServer.updatedAt || new Date().toISOString(),
    toolPreferences: rawServer.toolPreferences || {},
    // Marketplace metadata
    marketplaceServerName: rawServer.marketplaceServerName || null,
    installedFromMarketplace: Boolean(rawServer.installedFromMarketplace),
    installedVersion: rawServer.installedVersion || null,
    installedAt: rawServer.installedAt || null,
    repositoryUrl: rawServer.repositoryUrl || null,
    websiteUrl: rawServer.websiteUrl || null,
  };

  if (rawServer.transport === 'stdio') {
    sanitized.command = rawServer.command || '';
    sanitized.args = Array.isArray(rawServer.args) ? rawServer.args : [];
    sanitized.cwd = rawServer.cwd || '';
    // Mask environment variable values
    sanitized.env = {};
    if (rawServer.env && typeof rawServer.env === 'object') {
      for (const [k, v] of Object.entries(rawServer.env)) {
        const resolved = resolveSecretValue(k, v, envMap);
        sanitized.env[k] = resolved ? '••••••••' : '';
      }
    }
  } else if (rawServer.transport === 'http') {
    sanitized.url = rawServer.url || '';
    sanitized.authType = rawServer.authType || 'none';
    const serverTokenKey = `MCP_${(rawServer.name || '').toUpperCase().replace(/[^A-Z0-9_]/g, '_')}_AUTH_TOKEN`;
    const resolvedToken = resolveSecretValue(serverTokenKey, rawServer.authToken, envMap) || resolveSecretValue('MCP_AUTH_TOKEN', rawServer.authToken, envMap);
    sanitized.hasAuthToken = Boolean(resolvedToken && resolvedToken.length > 0);
    sanitized.authToken = sanitized.hasAuthToken ? '••••••••' : '';
    sanitized.headers = {};
    if (rawServer.headers && typeof rawServer.headers === 'object') {
      for (const [k, v] of Object.entries(rawServer.headers)) {
        const isSensitive = /auth|key|secret|token|cookie/i.test(k);
        const resolvedHeader = resolveSecretValue(k, v, envMap);
        sanitized.headers[k] = isSensitive ? (resolvedHeader ? '••••••••' : '') : (resolvedHeader || v);
      }
    }
  }

  return sanitized;
}

/**
 * Extracts plaintext secrets from a server config to feed the logger redaction engine.
 * @param {Object} rawServer
 * @returns {string[]}
 */
function extractSecretsForRedaction(rawServer) {
  if (!rawServer) return [];
  const secrets = [];
  const envMap = readEnvLocalMap();

  if (rawServer.authToken) {
    const serverTokenKey = `MCP_${(rawServer.name || '').toUpperCase().replace(/[^A-Z0-9_]/g, '_')}_AUTH_TOKEN`;
    const dec = resolveSecretValue(serverTokenKey, rawServer.authToken, envMap);
    if (dec && dec.length >= 4) secrets.push(dec);
  }

  if (rawServer.env && typeof rawServer.env === 'object') {
    for (const [k, v] of Object.entries(rawServer.env)) {
      const dec = resolveSecretValue(k, v, envMap);
      if (dec && dec.length >= 4) secrets.push(dec);
    }
  }

  if (rawServer.headers && typeof rawServer.headers === 'object') {
    for (const [k, v] of Object.entries(rawServer.headers)) {
      if (typeof v === 'string' && /auth|key|secret|token/i.test(k)) {
        const dec = resolveSecretValue(k, v, envMap);
        if (dec && dec.length >= 4) secrets.push(dec);
      }
    }
  }

  return secrets;
}

/**
 * Returns all configured servers.
 * @param {boolean} [sanitized=true]
 * @returns {Array<Object>}
 */
function getAllServers(sanitized = true) {
  const map = readConfigFile();
  const list = Object.values(map);
  return sanitized ? list.map(sanitizeServer) : list;
}

/**
 * Gets a single server configuration by ID.
 * @param {string} id
 * @param {boolean} [sanitized=true]
 * @returns {Object|null}
 */
function getServerById(id, sanitized = true) {
  const map = readConfigFile();
  const server = map[id] || null;
  if (!server) return null;
  return sanitized ? sanitizeServer(server) : server;
}

/**
 * Resolves decrypted secrets for runtime connection execution.
 * @param {string} id
 * @returns {Object|null}
 */
function getDecryptedServer(id) {
  const server = getServerById(id, false);
  if (!server) return null;

  const decrypted = { ...server };
  const envMap = readEnvLocalMap();

  if (decrypted.transport === 'stdio' && decrypted.env) {
    decrypted.env = { ...decrypted.env };
    for (const [k, v] of Object.entries(decrypted.env)) {
      decrypted.env[k] = resolveSecretValue(k, v, envMap);
    }
  }

  if (decrypted.transport === 'http') {
    const serverTokenKey = `MCP_${(decrypted.name || '').toUpperCase().replace(/[^A-Z0-9_]/g, '_')}_AUTH_TOKEN`;
    const resolvedToken = resolveSecretValue(serverTokenKey, decrypted.authToken, envMap) || resolveSecretValue('MCP_AUTH_TOKEN', decrypted.authToken, envMap);
    if (resolvedToken) {
      decrypted.authToken = resolvedToken;
    }
    if (decrypted.headers) {
      decrypted.headers = { ...decrypted.headers };
      for (const [k, v] of Object.entries(decrypted.headers)) {
        decrypted.headers[k] = resolveSecretValue(k, v, envMap);
      }
    }
  }

  return decrypted;
}

/**
 * Validates and saves a server configuration. Supports create or update.
 * Encrypts secrets at rest before persisting to disk.
 * @param {Object} input
 * @returns {Object} Sanitized saved server
 */
function saveServer(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('Server configuration must be an object');
  }

  const {
    id: existingId,
    name,
    transport,
    enabled = true,
    timeoutMs = 30000,
    command,
    args = [],
    cwd,
    env = {},
    url,
    authType = 'none',
    authToken,
    headers = {},
    toolPreferences,
    marketplaceServerName,
    installedFromMarketplace,
    installedVersion,
    installedAt,
    repositoryUrl,
    websiteUrl,
  } = input;

  if (!name || typeof name !== 'string' || !name.trim()) {
    throw new Error('Server name is required');
  }

  if (transport !== 'stdio' && transport !== 'http') {
    throw new Error('Transport must be either "stdio" or "http"');
  }

  const map = readConfigFile();
  const id = existingId || `mcp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const isUpdate = Boolean(existingId && map[existingId]);
  const existing = isUpdate ? map[existingId] : null;

  const serverToStore = {
    id,
    name: name.trim(),
    transport,
    enabled: Boolean(enabled),
    timeoutMs: Math.max(5000, parseInt(String(timeoutMs), 10) || 30000),
    lastConnectedAt: existing ? existing.lastConnectedAt : null,
    createdAt: existing ? existing.createdAt : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    toolPreferences: toolPreferences || (existing ? existing.toolPreferences : {}),
    marketplaceServerName: marketplaceServerName || (existing ? existing.marketplaceServerName : null),
    installedFromMarketplace: Boolean(installedFromMarketplace ?? (existing ? existing.installedFromMarketplace : false)),
    installedVersion: installedVersion || (existing ? existing.installedVersion : null),
    installedAt: installedAt || (existing ? existing.installedAt : null),
    repositoryUrl: repositoryUrl || (existing ? existing.repositoryUrl : null),
    websiteUrl: websiteUrl || (existing ? existing.websiteUrl : null),
  };

  if (transport === 'stdio') {
    const cmdValidation = validateCommand(command, args);
    if (!cmdValidation.valid) {
      throw new Error(cmdValidation.error);
    }

    serverToStore.command = command.trim();
    serverToStore.args = args.map((a) => String(a));
    serverToStore.cwd = cwd ? String(cwd).trim() : ROOT_DIR;

    // Persist sensitive environment variables to git-ignored .env.local, NOT mcp-servers.json
    serverToStore.env = {};
    if (env && typeof env === 'object') {
      for (const [k, v] of Object.entries(env)) {
        if (!k || typeof k !== 'string') continue;
        const keyName = k.trim();
        const valStr = String(v ?? '').trim();
        // If updating and value is masked "••••••••", keep existing .env.local entry intact
        if (valStr === '••••••••') {
          serverToStore.env[keyName] = '';
        } else if (valStr) {
          try {
            saveEnvVariable({ key: keyName, value: valStr });
          } catch (envErr) {
            console.warn(`[MCP CONFIG] Failed to save ${keyName} to .env.local:`, envErr.message);
          }
          serverToStore.env[keyName] = '';
        } else {
          serverToStore.env[keyName] = '';
        }
      }
    }
  } else if (transport === 'http') {
    const urlValidation = validateHttpUrl(url);
    if (!urlValidation.valid) {
      throw new Error(urlValidation.error);
    }

    serverToStore.url = url.trim();
    serverToStore.authType = ['none', 'bearer', 'custom'].includes(authType) ? authType : 'none';

    // Handle token: persist to .env.local
    const serverTokenKey = `MCP_${serverToStore.name.toUpperCase().replace(/[^A-Z0-9_]/g, '_')}_AUTH_TOKEN`;
    if (authToken === '••••••••') {
      serverToStore.authToken = '';
    } else if (authToken && String(authToken).trim()) {
      try {
        saveEnvVariable({ key: serverTokenKey, value: String(authToken).trim() });
      } catch {}
      serverToStore.authToken = '';
    } else {
      serverToStore.authToken = '';
    }

    // Handle custom headers
    serverToStore.headers = {};
    if (headers && typeof headers === 'object') {
      for (const [k, v] of Object.entries(headers)) {
        if (!k || typeof k !== 'string') continue;
        const keyName = k.trim();
        const valStr = String(v ?? '').trim();
        const isSensitive = /auth|key|secret|token|cookie/i.test(keyName);
        if (isSensitive) {
          if (valStr && valStr !== '••••••••') {
            try {
              const headerEnvKey = `MCP_${serverToStore.name.toUpperCase().replace(/[^A-Z0-9_]/g, '_')}_${keyName.toUpperCase().replace(/[^A-Z0-9_]/g, '_')}`;
              saveEnvVariable({ key: headerEnvKey, value: valStr });
            } catch {}
          }
          serverToStore.headers[keyName] = '';
        } else {
          serverToStore.headers[keyName] = valStr;
        }
      }
    }
  }

  map[id] = serverToStore;
  writeConfigFile(map);

  // Log audit event
  try {
    logAuditEvent({
      action: isUpdate ? 'UPDATE' : 'CREATE',
      file: 'test-plans/mcp-servers.json',
      category: 'mcp',
      summary: `${isUpdate ? 'Updated' : 'Added'} MCP server "${serverToStore.name}" (${transport.toUpperCase()})`,
      details: {
        id,
        name: serverToStore.name,
        transport,
      },
    });
  } catch {}

  return sanitizeServer(serverToStore);
}

/**
 * Deletes a server configuration.
 * @param {string} id
 * @returns {boolean}
 */
function deleteServer(id) {
  const map = readConfigFile();
  if (!map[id]) return false;

  const deletedName = map[id].name;
  delete map[id];
  writeConfigFile(map);

  try {
    logAuditEvent({
      action: 'DELETE',
      file: 'test-plans/mcp-servers.json',
      category: 'mcp',
      summary: `Deleted MCP server "${deletedName}" (${id})`,
      details: { id, name: deletedName },
    });
  } catch {}

  return true;
}

/**
 * Updates user enable/disable preference for an individual tool.
 * @param {string} serverId
 * @param {string} toolName
 * @param {boolean} enabled
 */
function updateToolPreference(serverId, toolName, enabled) {
  const map = readConfigFile();
  const server = map[serverId];
  if (!server) throw new Error(`MCP Server not found: ${serverId}`);

  if (!server.toolPreferences) {
    server.toolPreferences = {};
  }

  server.toolPreferences[toolName] = {
    enabled: Boolean(enabled),
    updatedAt: new Date().toISOString(),
  };

  server.updatedAt = new Date().toISOString();
  map[serverId] = server;
  writeConfigFile(map);

  return server.toolPreferences[toolName];
}

/**
 * Updates lastConnectedAt timestamp.
 * @param {string} serverId
 */
function updateLastConnected(serverId) {
  const map = readConfigFile();
  if (map[serverId]) {
    map[serverId].lastConnectedAt = new Date().toISOString();
    writeConfigFile(map);
  }
}

module.exports = {
  getAllServers,
  getServerById,
  getDecryptedServer,
  saveServer,
  deleteServer,
  updateToolPreference,
  updateLastConnected,
  sanitizeServer,
  extractSecretsForRedaction,
};

