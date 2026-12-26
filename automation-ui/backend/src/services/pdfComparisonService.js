// @ts-check
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { FILE_UPLOADS_DIR, UTILITIES_DIR, ROOT_DIR } = require('../config');
const { isPathContained } = require('../utils/security');
const { comparePdf } = require(path.join(UTILITIES_DIR, 'pdfCompare'));

// Session-based in-memory and disk cache for generated visual diff images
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

// Concurrency Semaphore (max 2 concurrent heavy PDF comparisons)
let activeComparisons = 0;
const MAX_CONCURRENT_COMPARISONS = 2;

/**
 * Lists all baseline PDF templates available in "File Uploads/".
 */
function listPdfTemplates() {
  if (!fs.existsSync(FILE_UPLOADS_DIR)) {
    return [];
  }

  const entries = fs.readdirSync(FILE_UPLOADS_DIR);
  const templates = [];

  for (const entry of entries) {
    if (!entry.toLowerCase().endsWith('.pdf')) continue;
    const fullPath = path.join(FILE_UPLOADS_DIR, entry);

    try {
      const stat = fs.statSync(fullPath);
      templates.push({
        name: entry,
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
 * Runs a PDF comparison using the shared comparison engine.
 *
 * @param {Object} params
 * @param {Buffer | string} params.actualInput - Actual PDF Buffer or File Uploads file name
 * @param {Buffer | string} params.templateInput - Baseline PDF Buffer or File Uploads file name
 * @param {string} [params.actualFileName='actual.pdf']
 * @param {string} [params.templateFileName='template.pdf']
 * @param {Object} [params.options={}]
 * @returns {Promise<any>}
 */
async function runPdfComparison(params) {
  // Simple concurrency guard
  if (activeComparisons >= MAX_CONCURRENT_COMPARISONS) {
    const err = new Error('Server busy: Maximum concurrent PDF comparisons reached. Please retry in a few seconds.');
    // @ts-ignore
    err.statusCode = 429;
    throw err;
  }

  activeComparisons++;
  const sessionId = crypto.randomUUID();

  try {
    const {
      actualInput,
      templateInput,
      options = {},
    } = params;

    // Run shared comparison engine
    const result = await comparePdf(actualInput, templateInput, options);

    // Cache visual diff and page render buffers if generated
    const diffImagesMap = new Map();
    if (result.methodResults?.visual?.details?.visualPages) {
      for (const page of result.methodResults.visual.details.visualPages) {
        if (page.diffPngBuffer) {
          diffImagesMap.set(page.page, page.diffPngBuffer);
          diffImagesMap.set(`diff_${page.page}`, page.diffPngBuffer);
          page.diffImageUrl = `/api/comparison/pdf/diff-image/${sessionId}/${page.page}`;
          delete page.diffPngBuffer;
        }
        if (page.actualPngBuffer) {
          diffImagesMap.set(`actual_${page.page}`, page.actualPngBuffer);
          page.actualImageUrl = `/api/comparison/pdf/page-image/${sessionId}/actual/${page.page}`;
          delete page.actualPngBuffer;
        }
        if (page.templatePngBuffer) {
          diffImagesMap.set(`template_${page.page}`, page.templatePngBuffer);
          page.templateImageUrl = `/api/comparison/pdf/page-image/${sessionId}/template/${page.page}`;
          delete page.templatePngBuffer;
        }
      }
    }

    sessionCache.set(sessionId, {
      createdAt: Date.now(),
      diffImages: diffImagesMap,
    });

    return {
      sessionId,
      result,
    };
  } finally {
    activeComparisons = Math.max(0, activeComparisons - 1);
  }
}

/**
 * Retrieves a cached visual diff image for a session and page.
 * @param {string} sessionId
 * @param {number} pageNumber
 * @returns {Buffer | null}
 */
function getCachedDiffImage(sessionId, pageNumber) {
  const session = sessionCache.get(sessionId);
  if (!session || !session.diffImages) {
    return null;
  }
  return session.diffImages.get(pageNumber) || null;
}

/**
 * Retrieves a cached page image (actual, template, or diff) for a session and page.
 * @param {string} sessionId
 * @param {string} type - 'actual' | 'template' | 'diff'
 * @param {number} pageNumber
 * @returns {Buffer | null}
 */
function getCachedPdfPageImage(sessionId, type, pageNumber) {
  const session = sessionCache.get(sessionId);
  if (!session || !session.diffImages) {
    return null;
  }
  const key = `${type}_${pageNumber}`;
  return session.diffImages.get(key) || session.diffImages.get(pageNumber) || null;
}

module.exports = {
  listPdfTemplates,
  runPdfComparison,
  getCachedDiffImage,
  getCachedPdfPageImage,
};
