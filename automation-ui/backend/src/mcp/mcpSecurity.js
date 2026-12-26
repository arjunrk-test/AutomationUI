const crypto = require('crypto');
const path = require('path');
const os = require('os');
const { ROOT_DIR } = require('../config');

// Master encryption key derivation for local at-rest secret protection
const ENCRYPTION_SALT = 'automation-studio-mcp-v1-salt';
const LOCAL_MACHINE_ID = `${os.hostname()}-${os.platform()}-${os.arch()}`;
const MASTER_KEY = crypto.scryptSync(
  process.env.MCP_SECRET_KEY || LOCAL_MACHINE_ID,
  ENCRYPTION_SALT,
  32
);

/**
 * Encrypts a plaintext secret string using AES-256-GCM.
 * @param {string} plaintext
 * @returns {string} iv:authTag:encryptedHex
 */
function encryptSecret(plaintext) {
  if (!plaintext || typeof plaintext !== 'string') return '';
  try {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', MASTER_KEY, iv);
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');
    return `${iv.toString('hex')}:${authTag}:${encrypted}`;
  } catch (err) {
    console.error('[MCP SECURITY] Failed to encrypt secret:', err.message);
    return plaintext;
  }
}

/**
 * Decrypts a secret encrypted with encryptSecret.
 * @param {string} cipherString
 * @returns {string} decrypted plaintext
 */
function decryptSecret(cipherString) {
  if (!cipherString || typeof cipherString !== 'string') return '';
  const parts = cipherString.split(':');
  if (parts.length !== 3) {
    // Legacy or unencrypted string fallback
    return cipherString;
  }
  try {
    const [ivHex, authTagHex, encryptedHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', MASTER_KEY, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (err) {
    // Return original if decryption fails
    return cipherString;
  }
}

/**
 * Validates executable command and arguments for STDIO transport.
 * Prevents command injection and dangerous shell metacharacters.
 * @param {string} command
 * @param {string[]} [args]
 * @returns {{ valid: boolean; error?: string }}
 */
function validateCommand(command, args = []) {
  if (!command || typeof command !== 'string') {
    return { valid: false, error: 'Command must be a non-empty string' };
  }

  const trimmed = command.trim();
  // Disallow shell operators and injection characters in executable command
  const dangerousChars = /[;&|`$><\r\n]/;
  if (dangerousChars.test(trimmed)) {
    return {
      valid: false,
      error: 'Command contains invalid or dangerous shell metacharacters (; & | ` $ > <)',
    };
  }

  // Validate args
  if (!Array.isArray(args)) {
    return { valid: false, error: 'Arguments must be an array of strings' };
  }

  for (const arg of args) {
    if (typeof arg !== 'string') {
      return { valid: false, error: 'All command arguments must be strings' };
    }
  }

  return { valid: true };
}

/**
 * Validates HTTP URL for Streamable HTTP transport and guards against SSRF.
 * @param {string} rawUrl
 * @returns {{ valid: boolean; url?: URL; error?: string }}
 */
function validateHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, error: 'Endpoint URL must be a non-empty string' };
  }

  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, error: 'Endpoint must use HTTP or HTTPS protocol' };
    }

    const hostname = parsed.hostname.toLowerCase();

    // SSRF Guard: Block cloud metadata endpoints
    const blockedHosts = [
      '169.254.169.254',
      'metadata.google.internal',
      'metadata.azure.com',
      '100.100.100.200', // Alibaba metadata
    ];

    if (blockedHosts.includes(hostname)) {
      return { valid: false, error: 'Access to cloud instance metadata services is blocked' };
    }

    return { valid: true, url: parsed };
  } catch (err) {
    return { valid: false, error: `Malformed URL: ${err.message}` };
  }
}

/**
 * Redacts secrets, tokens, and authorization headers from text/logs.
 * @param {string} text
 * @param {string[]} [additionalSecrets]
 * @returns {string}
 */
function redactSecrets(text, additionalSecrets = []) {
  if (!text || typeof text !== 'string') return '';
  let sanitized = text;

  // Redact known explicit secret values
  for (const secret of additionalSecrets) {
    if (secret && typeof secret === 'string' && secret.length >= 4) {
      sanitized = sanitized.split(secret).join('••••••••');
    }
  }

  // Redact Bearer tokens
  sanitized = sanitized.replace(/Bearer\s+([A-Za-z0-9_\-\.]{6,})/gi, 'Bearer ••••••••');

  // Redact common secret patterns in key-value strings (api_key=..., token=..., password=...)
  sanitized = sanitized.replace(
    /(api[_-]?key|token|secret|password|auth[_-]?header|private[_-]?key)\s*[:=]\s*["']?([^"' \r\n]{4,})["']?/gi,
    '$1=••••••••'
  );

  return sanitized;
}

module.exports = {
  encryptSecret,
  decryptSecret,
  validateCommand,
  validateHttpUrl,
  redactSecrets,
};

