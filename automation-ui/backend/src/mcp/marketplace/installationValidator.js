const { validateHttpUrl, validateCommand } = require('../mcpSecurity');

// Standard safe package identifier patterns
const NPM_PACKAGE_REGEX = /^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/i;
const PYPI_PACKAGE_REGEX = /^[a-z0-9_.-]+$/i;
const VERSION_REGEX = /^[0-9a-zA-Z\.\-\+_~^=>< ]+$/;

const ALLOWED_RUNTIMES = ['npx', 'node', 'uvx', 'python', 'pnpm'];

class InstallationValidator {
  /**
   * Validates package identifier for safety.
   * @param {string} identifier
   * @param {string} registryType 'npm' | 'pypi' | etc.
   */
  static validatePackageIdentifier(identifier, registryType = 'npm') {
    if (!identifier || typeof identifier !== 'string') {
      throw new Error('Package identifier is required');
    }
    const clean = identifier.trim();
    if (registryType === 'pypi') {
      if (!PYPI_PACKAGE_REGEX.test(clean)) {
        throw new Error(`Invalid PyPI package name: "${clean}"`);
      }
    } else {
      if (!NPM_PACKAGE_REGEX.test(clean)) {
        throw new Error(`Invalid npm package name: "${clean}"`);
      }
    }
    return clean;
  }

  /**
   * Validates package version string.
   */
  static validateVersion(version) {
    if (!version) return 'latest';
    const clean = String(version).trim();
    if (!VERSION_REGEX.test(clean)) {
      throw new Error(`Invalid version format: "${clean}"`);
    }
    return clean;
  }

  /**
   * Validates executable command.
   */
  static validateRuntime(runtime) {
    if (!runtime) return 'npx';
    const clean = String(runtime).trim().toLowerCase();
    const base = clean.replace(/\.exe$|\.cmd$|\.bat$/i, '');
    if (!ALLOWED_RUNTIMES.includes(base)) {
      throw new Error(
        `Unsupported or untrusted runtime command: "${runtime}". Allowed runtimes: ${ALLOWED_RUNTIMES.join(', ')}`
      );
    }
    return base;
  }

  /**
   * Validates arguments array, rejecting shell injection attempts.
   */
  static validateArguments(args) {
    if (!Array.isArray(args)) return [];
    const DANGEROUS_CHARS = /[;&|`$\n\r]/;
    for (const arg of args) {
      if (typeof arg !== 'string') {
        throw new Error(`Invalid argument type: ${typeof arg}`);
      }
      if (DANGEROUS_CHARS.test(arg)) {
        throw new Error(`Argument contains forbidden shell character: "${arg}"`);
      }
    }
    return args;
  }

  /**
   * Validates remote URL against SSRF and protocol restrictions.
   */
  static validateRemoteUrl(url) {
    const res = validateHttpUrl(url);
    if (!res.valid) {
      throw new Error(`Invalid or blocked remote URL: ${res.error}`);
    }
    return url;
  }

  /**
   * Validates environment variables map.
   */
  static validateEnv(env) {
    if (!env || typeof env !== 'object') return {};
    const sanitized = {};
    const KEY_REGEX = /^[A-Z0-9_]{1,128}$/i;
    for (const [k, v] of Object.entries(env)) {
      const cleanKey = k.trim();
      if (!KEY_REGEX.test(cleanKey)) {
        throw new Error(`Invalid environment variable name: "${cleanKey}"`);
      }
      sanitized[cleanKey] = String(v ?? '');
    }
    return sanitized;
  }
}

module.exports = {
  InstallationValidator,
};
