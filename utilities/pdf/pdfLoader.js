// @ts-check
const fs = require('fs');
const path = require('path');
const { PDFDocument } = require('pdf-lib');

/**
 * Root directory and "File Uploads" directory path.
 */
const ROOT_DIR = typeof __dirname !== 'undefined'
  ? path.resolve(__dirname, '..', '..')
  : path.resolve(process.cwd());

const FILE_UPLOADS_DIR = path.resolve(ROOT_DIR, 'File Uploads');

/**
 * Validates that a file path is safely contained inside the expected base directory.
 * @param {string} baseDir
 * @param {string} targetPath
 * @returns {boolean}
 */
function isPathContained(baseDir, targetPath) {
  const rel = path.relative(path.resolve(baseDir), path.resolve(targetPath));
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}

/**
 * Resolves input into a readable Buffer, validating security constraints.
 *
 * @param {string | Buffer | any} input
 * @param {string} [identifier='input']
 * @returns {Promise<{ buffer: Buffer, fileName: string, fileSizeBytes: number, fullPath?: string }>}
 */
async function resolvePdfBuffer(input, identifier = 'document') {
  if (!input) {
    throw new Error(`[PDF Loader] Target ${identifier} input is null or undefined`);
  }

  // 1. Direct Buffer
  if (Buffer.isBuffer(input)) {
    return {
      buffer: input,
      fileName: `${identifier}.pdf`,
      fileSizeBytes: input.length,
    };
  }

  // 2. Playwright Download object
  if (typeof input === 'object' && typeof input.path === 'function') {
    try {
      const downloadPath = await input.path();
      if (!downloadPath || !fs.existsSync(downloadPath)) {
        throw new Error(`Downloaded file path does not exist: "${downloadPath}"`);
      }
      const buffer = fs.readFileSync(downloadPath);
      const fileName = typeof input.suggestedFilename === 'function'
        ? input.suggestedFilename()
        : path.basename(downloadPath);
      return {
        buffer,
        fileName,
        fileSizeBytes: buffer.length,
        fullPath: downloadPath,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`[PDF Loader] Failed to resolve Playwright Download object: ${msg}`);
    }
  }

  // 3. String: File path or file name in "File Uploads"
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) {
      throw new Error(`[PDF Loader] Target ${identifier} file path is empty`);
    }

    // A. Check if it exists directly in "File Uploads" directory
    const sanitizedName = path.basename(trimmed);
    const inUploads = path.resolve(FILE_UPLOADS_DIR, sanitizedName);
    if (fs.existsSync(inUploads) && fs.statSync(inUploads).isFile()) {
      const buffer = fs.readFileSync(inUploads);
      return {
        buffer,
        fileName: sanitizedName,
        fileSizeBytes: buffer.length,
        fullPath: inUploads,
      };
    }

    // B. Check as direct file path on disk
    const resolvedDirect = path.resolve(trimmed);
    if (fs.existsSync(resolvedDirect) && fs.statSync(resolvedDirect).isFile()) {
      const isAllowed = isPathContained(ROOT_DIR, resolvedDirect) || isPathContained(FILE_UPLOADS_DIR, resolvedDirect);
      if (!isAllowed) {
        throw new Error(`[Security] Access denied: Target file "${trimmed}" is outside the project workspace`);
      }

      const buffer = fs.readFileSync(resolvedDirect);
      return {
        buffer,
        fileName: path.basename(resolvedDirect),
        fileSizeBytes: buffer.length,
        fullPath: resolvedDirect,
      };
    }

    throw new Error(
      `[PDF Loader] PDF file not found: "${trimmed}". Searched in "File Uploads/" (${inUploads}) and workspace (${resolvedDirect})`
    );
  }

  throw new Error(`[PDF Loader] Unsupported input format for ${identifier}. Expected Buffer, file path, or Playwright Download.`);
}

/**
 * Validates PDF magic header and parses document summary using pdf-lib.
 *
 * @param {Buffer} buffer
 * @param {string} [fileName='document.pdf']
 * @param {string} [password]
 * @returns {Promise<{
 *   isValid: boolean,
 *   error?: string,
 *   errorCode?: string,
 *   pageCount: number,
 *   fileSizeBytes: number,
 *   title?: string,
 *   pdfDoc?: PDFDocument
 * }>}
 */
async function validateAndLoadPdf(buffer, fileName = 'document.pdf', password) {
  if (!buffer || buffer.length < 5) {
    return {
      isValid: false,
      error: 'File is empty or too small to be a valid PDF document.',
      errorCode: 'CORRUPTED_PDF_STREAM',
      pageCount: 0,
      fileSizeBytes: buffer ? buffer.length : 0,
    };
  }

  // Check magic bytes (%PDF-)
  const magic = buffer.subarray(0, 5).toString('ascii');
  if (magic !== '%PDF-') {
    return {
      isValid: false,
      error: `Invalid PDF format. Expected '%PDF-' magic header, found '${magic}'.`,
      errorCode: 'INVALID_PDF_HEADER',
      pageCount: 0,
      fileSizeBytes: buffer.length,
    };
  }

  try {
    const pdfDoc = await PDFDocument.load(buffer, {
      ignoreEncryption: !password,
      updateMetadata: false,
    });

    const pageCount = pdfDoc.getPageCount();
    const title = pdfDoc.getTitle() || undefined;

    return {
      isValid: true,
      pageCount,
      fileSizeBytes: buffer.length,
      title,
      pdfDoc,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);

    if (msg.includes('encrypted') || msg.includes('password')) {
      return {
        isValid: false,
        error: `Document is password-protected or encrypted: ${msg}`,
        errorCode: 'PASSWORD_REQUIRED',
        pageCount: 0,
        fileSizeBytes: buffer.length,
      };
    }

    return {
      isValid: false,
      error: `Corrupted or malformed PDF structure: ${msg}`,
      errorCode: 'CORRUPTED_PDF_STREAM',
      pageCount: 0,
      fileSizeBytes: buffer.length,
    };
  }
}

module.exports = {
  FILE_UPLOADS_DIR,
  isPathContained,
  resolvePdfBuffer,
  validateAndLoadPdf,
};
