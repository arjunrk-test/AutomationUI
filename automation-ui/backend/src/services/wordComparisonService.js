// @ts-check
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { FILE_UPLOADS_DIR, UTILITIES_DIR } = require('../config');
const { compareWord, SUPPORTED_WORD_EXTS } = require(path.join(UTILITIES_DIR, 'wordCompare'));

/**
 * Lists all baseline Word document templates available in "File Uploads/".
 */
function listWordTemplates() {
  if (!fs.existsSync(FILE_UPLOADS_DIR)) {
    return [];
  }

  const entries = fs.readdirSync(FILE_UPLOADS_DIR);
  const templates = [];

  for (const entry of entries) {
    const ext = path.extname(entry).toLowerCase();
    if (!SUPPORTED_WORD_EXTS.includes(ext)) continue;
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
 * Runs a Word document comparison using the shared comparison engine.
 *
 * @param {Object} params
 * @param {Buffer | string} params.actualInput
 * @param {Buffer | string} params.templateInput
 * @param {string} [params.actualFileName]
 * @param {string} [params.templateFileName]
 * @param {Object} [params.options]
 * @returns {Promise<{ sessionId: string, result: any }>}
 */
async function runWordComparison(params) {
  const sessionId = crypto.randomUUID();
  const { actualInput, templateInput, options = {} } = params;

  const result = await compareWord(actualInput, templateInput, options);

  return {
    sessionId,
    result,
  };
}

module.exports = {
  listWordTemplates,
  runWordComparison,
  SUPPORTED_WORD_EXTS,
};

