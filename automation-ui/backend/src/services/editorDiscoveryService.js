const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { PROJECT_JSON, TEST_DIR } = require('../config');
const { resolveAndValidateTestPath } = require('./testFileService');

/**
 * Searches common Windows environment variables and file paths.
 */
function expandEnv(str) {
  return str.replace(/%([^%]+)%/g, (_, n) => process.env[n] || '');
}

/**
 * Checks if a command exists in PATH using 'where' on Windows.
 */
function findInPath(cmd) {
  try {
    const res = spawnSync('where', [cmd], { encoding: 'utf8', windowsHide: true });
    if (res.status === 0 && res.stdout) {
      const firstLine = res.stdout.split(/\r?\n/)[0].trim();
      if (firstLine && fs.existsSync(firstLine)) {
        return firstLine;
      }
    }
  } catch {}
  return null;
}

/**
 * Supported editor definitions with detection candidates and argument formatting.
 */
const SUPPORTED_EDITORS = [
  {
    id: 'code',
    name: 'Visual Studio Code',
    candidates: [
      '%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe',
      '%PROGRAMFILES%\\Microsoft VS Code\\Code.exe',
      '%PROGRAMFILES(X86)%\\Microsoft VS Code\\Code.exe',
      '%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\bin\\code.cmd',
    ],
    cli: 'code.cmd',
    formatArgs: (fullPath, line, column) => ['-g', `${fullPath}:${line || 1}:${column || 1}`],
  },
  {
    id: 'cursor',
    name: 'Cursor',
    candidates: [
      '%LOCALAPPDATA%\\Programs\\cursor\\Cursor.exe',
      '%LOCALAPPDATA%\\Programs\\cursor\\resources\\app\\bin\\cursor.cmd',
      '%LOCALAPPDATA%\\cursor\\Cursor.exe',
      '%PROGRAMFILES%\\Cursor\\Cursor.exe',
    ],
    cli: 'cursor.cmd',
    formatArgs: (fullPath, line, column) => ['-g', `${fullPath}:${line || 1}:${column || 1}`],
  },
  {
    id: 'antigravity',
    name: 'Antigravity',
    candidates: [
      '%LOCALAPPDATA%\\agy\\bin\\agy.exe',
      '%LOCALAPPDATA%\\Programs\\antigravity\\Antigravity.exe',
      '%USERPROFILE%\\.gemini\\antigravity-ide\\bin\\agy.exe',
    ],
    cli: 'agy.exe',
    formatArgs: (fullPath, line, column) => [fullPath],
  },
  {
    id: 'sublime',
    name: 'Sublime Text',
    candidates: [
      '%PROGRAMFILES%\\Sublime Text\\sublime_text.exe',
      '%PROGRAMFILES%\\Sublime Text 3\\sublime_text.exe',
      '%PROGRAMFILES(X86)%\\Sublime Text 3\\sublime_text.exe',
    ],
    cli: 'subl.exe',
    formatArgs: (fullPath, line, column) => [`${fullPath}:${line || 1}:${column || 1}`],
  },
  {
    id: 'notepadplusplus',
    name: 'Notepad++',
    candidates: [
      '%PROGRAMFILES%\\Notepad++\\notepad++.exe',
      '%PROGRAMFILES(X86)%\\Notepad++\\notepad++.exe',
    ],
    cli: 'notepad++.exe',
    formatArgs: (fullPath, line) => [`-n${line || 1}`, fullPath],
  },
];

/**
 * Reads preferred default editor from project.json if set.
 */
function getSavedDefaultEditor() {
  try {
    if (fs.existsSync(PROJECT_JSON)) {
      const data = JSON.parse(fs.readFileSync(PROJECT_JSON, 'utf8'));
      return data.defaultEditor || null;
    }
  } catch {}
  return null;
}

/**
 * Saves default editor preference to project.json.
 */
function setSavedDefaultEditor(editorId) {
  try {
    let data = {};
    if (fs.existsSync(PROJECT_JSON)) {
      data = JSON.parse(fs.readFileSync(PROJECT_JSON, 'utf8'));
    }
    data.defaultEditor = editorId;
    fs.writeFileSync(PROJECT_JSON, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    throw new Error(`Failed to save editor preference: ${err.message}`);
  }
}

/**
 * Discovers installed editors on the machine.
 */
function getInstalledEditors() {
  const savedDefault = getSavedDefaultEditor();
  const results = [];

  for (const def of SUPPORTED_EDITORS) {
    let foundPath = null;

    // Check candidate paths first
    for (const rawCandidate of def.candidates) {
      const expanded = expandEnv(rawCandidate);
      if (fs.existsSync(expanded)) {
        foundPath = expanded;
        break;
      }
    }

    // Check PATH if not found in candidates
    if (!foundPath && def.cli) {
      foundPath = findInPath(def.cli);
    }

    results.push({
      id: def.id,
      name: def.name,
      executable: foundPath,
      available: !!foundPath,
      isDefault: false,
    });
  }

  // Set default editor: savedDefault if available, otherwise first available editor
  let hasDefault = false;
  if (savedDefault) {
    const match = results.find((r) => r.id === savedDefault && r.available);
    if (match) {
      match.isDefault = true;
      hasDefault = true;
    }
  }

  if (!hasDefault) {
    const firstAvailable = results.find((r) => r.available);
    if (firstAvailable) {
      firstAvailable.isDefault = true;
    }
  }

  return results;
}

/**
 * Safely launches the selected editor with the specified test file and line number.
 */
function launchEditor(editorId, relPath, line = 1, column = 1, customPath = null) {
  const { fullPath, relative } = resolveAndValidateTestPath(relPath);

  if (!fs.existsSync(fullPath)) {
    throw new Error(`Target test file does not exist: tests/${relative}`);
  }

  let executable = null;
  let def = SUPPORTED_EDITORS.find((e) => e.id === editorId);

  if (customPath && typeof customPath === 'string') {
    const expanded = expandEnv(customPath.trim());
    if (!fs.existsSync(expanded)) {
      throw new Error(`Custom editor executable not found: ${expanded}`);
    }
    executable = expanded;
  } else if (def) {
    // Locate the editor
    for (const rawCandidate of def.candidates) {
      const expanded = expandEnv(rawCandidate);
      if (fs.existsSync(expanded)) {
        executable = expanded;
        break;
      }
    }
    if (!executable && def.cli) {
      executable = findInPath(def.cli);
    }
  }

  if (!executable) {
    throw new Error(`Editor "${editorId}" is not installed or executable path not found on this system.`);
  }

  // Format arguments safely
  const args = def?.formatArgs ? def.formatArgs(fullPath, line, column) : [fullPath];
  const isBatchScript = /\.(cmd|bat)$/i.test(executable);

  try {
    // Spawn detached process
    const child = spawn(executable, args, {
      detached: true,
      stdio: 'ignore',
      shell: isBatchScript,
      windowsHide: false,
    });

    child.unref();

    // On Windows, bring the editor window to the foreground so it doesn't get hidden behind the browser
    if (process.platform === 'win32') {
      setTimeout(() => {
        const titleHints = [def?.name, 'Visual Studio Code', 'Code', 'Cursor', 'Antigravity'].filter(Boolean);
        const script = `
          $ws = New-Object -ComObject Wscript.Shell
          $targets = @(${titleHints.map((h) => `'${h}'`).join(', ')})
          foreach ($t in $targets) {
            if ($ws.AppActivate($t)) { break }
          }
        `;
        try {
          const act = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          });
          act.unref();
        } catch {}
      }, 400);
    }

    return {
      success: true,
      editorId: def?.id || 'custom',
      editorName: def?.name || path.basename(executable),
      executable,
      file: relative,
      line: line || 1,
      column: column || 1,
    };
  } catch (err) {
    throw new Error(`Failed to launch editor process: ${err.message}`);
  }
}

module.exports = {
  getInstalledEditors,
  launchEditor,
  getSavedDefaultEditor,
  setSavedDefaultEditor,
};
