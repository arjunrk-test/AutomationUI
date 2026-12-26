// @ts-check
const fs = require('fs');
const path = require('path');
const { ROOT_DIR } = require('../../config');

const WORKSPACES_STORE = path.join(ROOT_DIR, 'test-plans', 'agent-workspaces.json');

class WorkspaceManager {
  constructor() {
    this.defaultWorkspace = ROOT_DIR;
    this.recentWorkspaces = this._loadRecent();
  }

  /**
   * Returns the current/default workspace and recently accessed workspaces.
   * @returns {{ defaultWorkspace: string, currentWorkspace: string, recentWorkspaces: string[] }}
   */
  getWorkspaces() {
    return {
      defaultWorkspace: this.defaultWorkspace,
      currentWorkspace: this.defaultWorkspace,
      recentWorkspaces: this.recentWorkspaces.filter((w) => fs.existsSync(w)),
    };
  }

  /**
   * Validates whether a requested directory path is accessible and valid.
   * @param {string} dirPath
   * @returns {{ valid: boolean, resolvedPath?: string, error?: string }}
   */
  validateWorkspace(dirPath) {
    if (!dirPath || typeof dirPath !== 'string') {
      return { valid: false, error: 'Workspace path must be a non-empty string' };
    }

    const trimmed = dirPath.trim();
    if (!trimmed) {
      return { valid: false, error: 'Workspace path cannot be blank' };
    }

    try {
      const resolved = path.resolve(trimmed);
      if (!fs.existsSync(resolved)) {
        return { valid: false, error: `Directory does not exist: ${resolved}` };
      }
      const stat = fs.statSync(resolved);
      if (!stat.isDirectory()) {
        return { valid: false, error: `Path is not a directory: ${resolved}` };
      }
      return { valid: true, resolvedPath: resolved };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      return { valid: false, error: `Cannot access directory: ${errMsg}` };
    }
  }

  /**
   * Records a workspace into the recent workspaces list.
   * @param {string} dirPath
   */
  addRecentWorkspace(dirPath) {
    const val = this.validateWorkspace(dirPath);
    if (!val.valid || !val.resolvedPath) return;

    const resolved = val.resolvedPath;
    this.recentWorkspaces = [resolved, ...this.recentWorkspaces.filter((p) => p !== resolved)].slice(0, 10);
    this._saveRecent();
  }

  /**
   * Loads recent workspaces from storage.
   * @private
   * @returns {string[]}
   */
  _loadRecent() {
    try {
      if (fs.existsSync(WORKSPACES_STORE)) {
        const raw = fs.readFileSync(WORKSPACES_STORE, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((p) => typeof p === 'string' && fs.existsSync(p));
        }
      }
    } catch {}
    return [this.defaultWorkspace];
  }

  /**
   * Persists recent workspaces to storage.
   * @private
   */
  _saveRecent() {
    try {
      const dir = path.dirname(WORKSPACES_STORE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(WORKSPACES_STORE, JSON.stringify(this.recentWorkspaces, null, 2), 'utf8');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn('[WorkspaceManager] Failed to persist recent workspaces:', errMsg);
    }
  }
}

const workspaceManager = new WorkspaceManager();

module.exports = {
  workspaceManager,
  WorkspaceManager,
};

