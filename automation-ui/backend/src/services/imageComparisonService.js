// @ts-check
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { FILE_UPLOADS_DIR, UTILITIES_DIR } = require('../config');
const { compareImage } = require(path.join(UTILITIES_DIR, 'imageCompare'));

// Session-based in-memory cache for generated visual diff images
const sessionCache = new Map();
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

// Periodic Reaper: Sweeps expired comparison sessions
setInterval(() => {
  const now = Date.now();
  for (const [sessionId, session] of sessionCache.entries()) {
    if (now - session.createdAt > SESSION_TTL_MS) {
      sessionCache.delete(sessionId);
    }
  }
}, 5 * 60 * 1000);

const SUPPORTED_IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.svg'];

/**
 * Lists all baseline image templates available in "File Uploads/".
 */
function listImageTemplates() {
  if (!fs.existsSync(FILE_UPLOADS_DIR)) {
    return [];
  }

  const entries = fs.readdirSync(FILE_UPLOADS_DIR);
  const templates = [];

  for (const entry of entries) {
    const ext = path.extname(entry).toLowerCase();
    if (!SUPPORTED_IMAGE_EXTS.includes(ext)) continue;
    const fullPath = path.join(FILE_UPLOADS_DIR, entry);

    try {
      const stat = fs.statSync(fullPath);
      templates.push({
        name: entry,
        extension: ext,
        sizeBytes: stat.size,
        formattedSize: (stat.size / 1024).toFixed(1) + ' KB',
        mtime: stat.mtime.toISOString(),
      });
    } catch {
      // Ignore unreadable entries
    }
  }

  return templates.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Runs an Image comparison using the shared comparison engine.
 *
 * @param {Object} params
 * @param {Buffer | string} params.actualInput
 * @param {Buffer | string} params.templateInput
 * @param {Object} [params.options]
 * @returns {Promise<{ sessionId: string, result: any }>}
 */
async function runImageComparison(params) {
  const sessionId = crypto.randomUUID();
  const { actualInput, templateInput, options = {} } = params;

  const result = await compareImage(actualInput, templateInput, options);

  // Cache visual diff buffer if generated
  if (result.diffPngBuffer) {
    sessionCache.set(sessionId, {
      createdAt: Date.now(),
      diffImage: result.diffPngBuffer,
    });
    result.diffImageUrl = `/api/comparison/image/diff-image/${sessionId}`;
    // Strip heavy raw buffer before serializing JSON response
    delete result.diffPngBuffer;
  }

  return {
    sessionId,
    result,
  };
}

/**
 * Retrieves a cached visual diff image for a session.
 * @param {string} sessionId
 * @returns {Buffer | null}
 */
function getCachedImageDiff(sessionId) {
  const session = sessionCache.get(sessionId);
  if (!session || !session.diffImage) {
    return null;
  }
  return session.diffImage;
}

module.exports = {
  listImageTemplates,
  runImageComparison,
  getCachedImageDiff,
};

