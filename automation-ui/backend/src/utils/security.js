const path = require('path');
const fs = require('fs');

/**
 * Validates that targetPath is strictly inside baseDir without path traversal
 * or symlink escapes.
 * @param {string} baseDir Base directory that must contain targetPath
 * @param {string} targetPath Relative or absolute target path
 * @returns {boolean} True if strictly contained and safe, false otherwise
 */
function isPathContained(baseDir, targetPath) {
  try {
    const resolvedBase = path.resolve(baseDir);
    const resolvedTarget = path.resolve(baseDir, targetPath);

    // Initial path-aware containment check
    const rel = path.relative(resolvedBase, resolvedTarget);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      return false;
    }

    // Symlink escape verification if target exists
    if (fs.existsSync(resolvedTarget)) {
      const realBase = fs.realpathSync(resolvedBase);
      const realTarget = fs.realpathSync(resolvedTarget);
      const realRel = path.relative(realBase, realTarget);
      if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
        return false;
      }
    } else {
      // If target does not exist, check that parent directory is contained
      const parentDir = path.dirname(resolvedTarget);
      if (fs.existsSync(parentDir)) {
        const realBase = fs.realpathSync(resolvedBase);
        const realParent = fs.realpathSync(parentDir);
        const realRel = path.relative(realBase, realParent);
        if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
          return false;
        }
      } else {
        return false;
      }
    }

    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Validates Host and Origin headers to protect against DNS rebinding and CSRF.
 */
function hostAndOriginValidator(req, res, next) {
  const host = req.headers.host || '';
  // Allowed host headers for localhost execution
  const allowedHostPattern = /^(localhost|127\.0\.0\.1)(:\d+)?$/i;
  if (!allowedHostPattern.test(host)) {
    return res.status(403).json({ error: 'Access denied: Invalid Host header' });
  }

  // Validate Origin header for state-changing methods (POST, PUT, DELETE, PATCH)
  const origin = req.headers.origin;
  if (origin && ['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
    try {
      const url = new URL(origin);
      if (!allowedHostPattern.test(url.host)) {
        return res.status(403).json({ error: 'Access denied: Invalid Origin header' });
      }
    } catch {
      return res.status(403).json({ error: 'Access denied: Malformed Origin header' });
    }
  }

  next();
}

module.exports = {
  isPathContained,
  hostAndOriginValidator,
};
