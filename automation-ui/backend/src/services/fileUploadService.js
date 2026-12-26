const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const multer = require('multer');
const xlsx = require('xlsx');
const { FILE_UPLOADS_DIR } = require('../config');
const { isPathContained } = require('../utils/security');

// Ensure directory exists
if (!fs.existsSync(FILE_UPLOADS_DIR)) {
  fs.mkdirSync(FILE_UPLOADS_DIR, { recursive: true });
}

// Category mappings
const EXTENSION_CATEGORIES = {
  pdf: ['pdf'],
  excel: ['xlsx', 'xls', 'xlsm', 'xlsb', 'ods'],
  csv: ['csv', 'tsv'],
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'tiff'],
  json: ['json'],
  text: ['txt', 'log', 'md', 'xml', 'html', 'css', 'yaml', 'yml', 'env', 'properties', 'js', 'ts'],
};

function categorizeFile(filename) {
  const ext = path.extname(filename).toLowerCase().replace(/^\./, '');
  for (const [category, extensions] of Object.entries(EXTENSION_CATEGORIES)) {
    if (extensions.includes(ext)) {
      return category;
    }
  }
  return 'other';
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * List all files in the File Uploads directory.
 */
function listUploadedFiles() {
  if (!fs.existsSync(FILE_UPLOADS_DIR)) {
    return [];
  }

  const entries = fs.readdirSync(FILE_UPLOADS_DIR, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;

    const fullPath = path.join(FILE_UPLOADS_DIR, entry.name);
    try {
      const stat = fs.statSync(fullPath);
      const ext = path.extname(entry.name).toLowerCase();
      const category = categorizeFile(entry.name);

      files.push({
        name: entry.name,
        ext,
        category,
        sizeBytes: stat.size,
        formattedSize: formatBytes(stat.size),
        mtime: stat.mtime.toISOString(),
        createdAt: stat.birthtime ? stat.birthtime.toISOString() : stat.mtime.toISOString(),
      });
    } catch (err) {
      // Ignore unreadable files
    }
  }

  // Sort newest first
  return files.sort((a, b) => new Date(b.mtime).getTime() - new Date(a.mtime).getTime());
}

/**
 * Resolve and validate file path.
 */
function resolveSafeFilePath(fileName) {
  const safeName = path.basename(fileName);
  const fullPath = path.join(FILE_UPLOADS_DIR, safeName);

  if (!isPathContained(FILE_UPLOADS_DIR, fullPath)) {
    throw new Error('Access denied: Invalid file path');
  }

  if (!fs.existsSync(fullPath)) {
    throw new Error(`File not found: ${safeName}`);
  }

  return { fullPath, safeName };
}

/**
 * Parse and return detailed content for previewing based on file type.
 */
function getParsedFileContent(fileName) {
  const { fullPath, safeName } = resolveSafeFilePath(fileName);
  const stat = fs.statSync(fullPath);
  const ext = path.extname(safeName).toLowerCase();
  const category = categorizeFile(safeName);

  const baseResult = {
    name: safeName,
    ext,
    category,
    sizeBytes: stat.size,
    formattedSize: formatBytes(stat.size),
    mtime: stat.mtime.toISOString(),
    rawUrl: `/api/files/raw/${encodeURIComponent(safeName)}`,
    downloadUrl: `/api/files/download/${encodeURIComponent(safeName)}`,
  };

  if (category === 'json') {
    try {
      const rawText = fs.readFileSync(fullPath, 'utf8');
      const parsed = JSON.parse(rawText);
      const keyCount = typeof parsed === 'object' && parsed !== null
        ? (Array.isArray(parsed) ? parsed.length : Object.keys(parsed).length)
        : 0;

      return {
        ...baseResult,
        rawText,
        parsedJson: parsed,
        isValidJson: true,
        keyCount,
      };
    } catch (err) {
      return {
        ...baseResult,
        rawText: fs.readFileSync(fullPath, 'utf8'),
        isValidJson: false,
        syntaxError: err.message,
      };
    }
  }

  if (category === 'excel') {
    try {
      const workbook = xlsx.readFile(fullPath, { cellDates: true });
      const sheets = [];

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        // 2D Array of rows
        const rawRows = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        const totalRows = rawRows.length;
        const maxCols = rawRows.reduce((max, row) => Math.max(max, Array.isArray(row) ? row.length : 0), 0);

        // Header detection: Use row 0 if it looks like headers, otherwise generate A, B, C...
        let headers = [];
        let dataRows = [];
        if (totalRows > 0) {
          headers = rawRows[0].map((h, i) => (h !== undefined && h !== null && String(h).trim() !== '' ? String(h) : `Col ${i + 1}`));
          // Preview up to 500 rows for high responsiveness
          dataRows = rawRows.slice(1, 501);
        }

        sheets.push({
          name: sheetName,
          totalRows,
          totalCols: maxCols,
          headers,
          rows: dataRows,
          truncated: totalRows > 501,
        });
      }

      return {
        ...baseResult,
        sheetNames: workbook.SheetNames,
        sheets,
      };
    } catch (err) {
      return {
        ...baseResult,
        error: `Failed to parse Excel workbook: ${err.message}`,
      };
    }
  }

  if (category === 'csv') {
    try {
      const rawText = fs.readFileSync(fullPath, 'utf8');
      const buffer = fs.readFileSync(fullPath);
      const workbook = xlsx.read(buffer, { type: 'buffer' });
      const firstSheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });

      let headers = [];
      let rows = [];
      if (rawRows.length > 0) {
        headers = rawRows[0].map((h, i) => (h !== undefined && h !== null && String(h).trim() !== '' ? String(h) : `Col ${i + 1}`));
        rows = rawRows.slice(1, 501);
      }

      return {
        ...baseResult,
        rawText,
        headers,
        rows,
        totalRows: rawRows.length,
        totalCols: headers.length,
        truncated: rawRows.length > 501,
      };
    } catch (err) {
      return {
        ...baseResult,
        rawText: fs.readFileSync(fullPath, 'utf8'),
        error: `Failed to parse CSV: ${err.message}`,
      };
    }
  }

  if (category === 'text') {
    try {
      // Read up to 2MB as text
      const rawText = fs.readFileSync(fullPath, 'utf8');
      const lineCount = rawText.split('\n').length;
      return {
        ...baseResult,
        rawText,
        lineCount,
      };
    } catch (err) {
      return {
        ...baseResult,
        error: `Could not read text file: ${err.message}`,
      };
    }
  }

  // Image and PDF files return metadata and URLs for inline embedding
  return baseResult;
}

/**
 * Delete a file safely.
 */
function deleteUploadedFile(fileName) {
  const { fullPath, safeName } = resolveSafeFilePath(fileName);
  fs.unlinkSync(fullPath);
  return { success: true, deleted: safeName };
}

/**
 * Open a file with the system "Open with" popup so the user can choose which desktop application to use.
 */
function openInDesktopApp(fileName) {
  const { fullPath, safeName } = resolveSafeFilePath(fileName);

  try {
    if (process.platform === 'win32') {
      // Use native SHOpenWithDialog script to preserve full path with spaces,
      // correctly register file extension (.xlsx, .pdf, .svg), and bring the dialog to the foreground
      const scriptPath = path.resolve(__dirname, '../scripts/open-with.ps1');

      const child = spawn(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, fullPath],
        {
          windowsHide: false,
        }
      );
      child.on('error', (err) => {
        console.error('Failed to spawn Open With dialog:', err);
      });
      child.unref();

      return {
        success: true,
        message: `Please choose an application in the "Open with" popup for "${safeName}"`,
        file: safeName,
        app: 'Open With dialog',
      };
    } else if (process.platform === 'darwin') {
      const child = spawn('open', ['-R', fullPath], {
        detached: true,
        stdio: 'ignore',
      });
      child.on('error', (err) => {
        console.error('Failed to spawn mac open launcher process:', err);
      });
      child.unref();

      return {
        success: true,
        message: `Revealed "${safeName}" in Finder`,
        file: safeName,
        app: 'Finder',
      };
    } else {
      const child = spawn('xdg-open', [fullPath], {
        detached: true,
        stdio: 'ignore',
      });
      child.on('error', (err) => {
        console.error('Failed to spawn linux xdg-open process:', err);
      });
      child.unref();

      return {
        success: true,
        message: `Opened "${safeName}" in desktop application`,
        file: safeName,
        app: 'Desktop Application',
      };
    }
  } catch (err) {
    throw new Error(`Failed to launch desktop application: ${err.message}`);
  }
}

/**
 * Configure Multer disk storage for uploads.
 */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(FILE_UPLOADS_DIR)) {
      fs.mkdirSync(FILE_UPLOADS_DIR, { recursive: true });
    }
    cb(null, FILE_UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    // Sanitize filename: remove directory traversal and illegal characters
    const sanitized = path.basename(file.originalname).replace(/[^a-zA-Z0-9._\-\s()]/g, '_');
    cb(null, sanitized);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
  },
});

module.exports = {
  FILE_UPLOADS_DIR,
  categorizeFile,
  formatBytes,
  listUploadedFiles,
  resolveSafeFilePath,
  getParsedFileContent,
  deleteUploadedFile,
  openInDesktopApp,
  upload,
};
