// @ts-check
const path = require('path');
const { terminalService } = require('../../services/terminalService');
const { cliDetectionService } = require('../detection/cliDetectionService');
const { mcpConfigSynchronizer } = require('../mcp/mcpConfigSynchronizer');
const { workspaceManager } = require('../workspace/workspaceManager');

/**
 * @typedef {'claude' | 'antigravity' | 'copilot' | 'ollama'} AgentType
 *
 * @typedef {Object} LaunchSessionParams
 * @property {AgentType} agentId
 * @property {string} [workspaceDir]
 * @property {string[]} [selectedServerIds]
 * @property {string} [sessionName]
 * @property {string[]} [args]
 * @property {boolean} [dangerouslySkipPermissions]
 * @property {boolean} [allowAllTools]
 * @property {string} [model]
 */

class AgentSessionManager {
  /**
   * Launches a new native AI CLI process in an interactive PTY session.
   * Synchronizes workspace-level MCP configurations first.
   *
   * @param {LaunchSessionParams} params
   * @returns {Promise<{
   *   sessionId: string,
   *   pid: number,
   *   agentId: AgentType,
   *   agentName: string,
   *   executablePath: string,
   *   workspaceDir: string,
   *   args: string[],
   *   dangerouslySkipPermissions?: boolean,
   *   allowAllTools?: boolean,
   *   model?: string,
   *   title: string,
   *   status: string,
   *   createdAt: string,
   *   mcpSync: {
   *     targetPath: string,
   *     backupPath: string | null,
   *     syncedCount: number,
   *     preservedCount: number,
   *     incompatible: Array<{ server: Object, reason: string }>
   *   }
   * }>}
   */
  async launchSession(params) {
    const {
      agentId,
      workspaceDir,
      selectedServerIds,
      sessionName,
      args = [],
      dangerouslySkipPermissions = false,
      allowAllTools = false,
      model,
    } = params;

    // 1. Verify agent is supported and detected
    const VALID_AGENTS = ['claude', 'antigravity', 'copilot', 'ollama'];
    if (!VALID_AGENTS.includes(agentId)) {
      throw new Error(`Unsupported agent CLI ID: '${agentId}'. Supported: ${VALID_AGENTS.join(', ')}`);
    }

    const cliInfo = await cliDetectionService.detectAgent(agentId, false);
    if (!cliInfo.installed || !cliInfo.executablePath) {
      throw new Error(
        `${cliInfo.name} executable (${cliInfo.executableName}) is not installed or not found on this system.`
      );
    }

    // 2. Validate workspace directory
    const targetWs = workspaceDir || workspaceManager.defaultWorkspace;
    const wsVal = workspaceManager.validateWorkspace(targetWs);
    if (!wsVal.valid || !wsVal.resolvedPath) {
      throw new Error(`Invalid workspace directory: ${wsVal.error || targetWs}`);
    }
    const resolvedWorkspace = wsVal.resolvedPath;

    // 3. Synchronize MCP configuration to workspace (non-destructive with backup)
    const syncResult = mcpConfigSynchronizer.sync(agentId, resolvedWorkspace, selectedServerIds);

    // 4. Generate unique session ID
    const sessionId = `agent_${agentId}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const workspaceBasename = path.basename(resolvedWorkspace) || resolvedWorkspace;
    const title = sessionName || `${cliInfo.name} [${workspaceBasename}]`;

    // Determine CLI arguments
    const cliArgs = Array.isArray(args) ? [...args] : [];
    if (agentId === 'antigravity') {
      if (dangerouslySkipPermissions && !cliArgs.includes('--dangerously-skip-permissions')) {
        cliArgs.push('--dangerously-skip-permissions');
      }
    } else if (agentId === 'copilot') {
      if ((dangerouslySkipPermissions || allowAllTools) && !cliArgs.includes('--allow-all-tools')) {
        cliArgs.push('--allow-all-tools');
      }
    } else if (agentId === 'ollama') {
      const targetModel = model || 'llama3.2';
      if (cliArgs.length === 0) {
        cliArgs.push('run', targetModel);
      } else if (!cliArgs.includes('run')) {
        cliArgs.unshift('run');
      }
    }

    // 5. Spawn native interactive CLI inside Windows ConPTY
    const created = terminalService.createSession({
      sessionId,
      executable: cliInfo.executablePath,
      args: cliArgs,
      cwd: resolvedWorkspace,
      shellName: cliInfo.name,
      title,
      agentType: agentId,
      metadata: {
        agentId,
        agentName: cliInfo.name,
        executablePath: cliInfo.executablePath,
        workspaceDir: resolvedWorkspace,
        args: cliArgs,
        dangerouslySkipPermissions: cliArgs.includes('--dangerously-skip-permissions') || cliArgs.includes('--allow-all-tools'),
        allowAllTools: cliArgs.includes('--allow-all-tools'),
        model: model || (agentId === 'ollama' ? (cliArgs[1] || 'llama3.2') : undefined),
        selectedServerIds: selectedServerIds || null,
        mcpTargetPath: syncResult.targetPath,
        backupPath: syncResult.backupPath,
        syncedCount: syncResult.syncedCount,
      },
    });

    // Record as recent workspace
    workspaceManager.addRecentWorkspace(resolvedWorkspace);

    return {
      sessionId: created.id,
      pid: created.pid,
      agentId,
      agentName: cliInfo.name,
      executablePath: cliInfo.executablePath,
      workspaceDir: resolvedWorkspace,
      args: cliArgs,
      dangerouslySkipPermissions: cliArgs.includes('--dangerously-skip-permissions'),
      allowAllTools: cliArgs.includes('--allow-all-tools'),
      model: model || (agentId === 'ollama' ? (cliArgs[1] || 'llama3.2') : undefined),
      title,
      status: created.status,
      createdAt: new Date().toISOString(),
      mcpSync: {
        targetPath: syncResult.targetPath,
        backupPath: syncResult.backupPath,
        syncedCount: syncResult.syncedCount,
        preservedCount: syncResult.preservedCount,
        incompatible: syncResult.incompatible,
      },
    };
  }

  /**
   * Lists all active or recent native AI agent CLI sessions.
   * Excludes standard standalone PowerShell terminal tabs.
   * @returns {Array<Record<string, any>>}
   */
  listSessions() {
    const valid = ['claude', 'antigravity', 'copilot', 'ollama'];
    return terminalService
      .listSessions()
      .filter((s) => valid.includes(s.agentType));
  }

  /**
   * Retrieves detailed status for a single agent session.
   * @param {string} sessionId
   * @returns {Record<string, any> | null}
   */
  getSession(sessionId) {
    const s = /** @type {Record<string, any> | null} */ (terminalService.getSession(sessionId));
    const valid = ['claude', 'antigravity', 'copilot', 'ollama'];
    if (!s || !valid.includes(s.agentType)) {
      return null;
    }
    return s;
  }

  /**
   * Gracefully terminates an agent session.
   * Sends Ctrl+C, then terminates the process after 300ms if still open.
   * @param {string} sessionId
   * @returns {boolean}
   */
  stopSession(sessionId) {
    const session = terminalService.sessions.get(sessionId);
    if (!session) return false;

    session.status = 'exited';
    try {
      // 1. Send Ctrl+C to allow CLI to clean up child processes gracefully
      session.ptyProcess.write('\x03');
    } catch {}

    setTimeout(() => {
      if (session.pid) {
        try {
          require('child_process').execSync(`taskkill /F /T /PID ${session.pid}`, { stdio: 'ignore', windowsHide: true });
        } catch {}
      }
    }, 300);

    return true;
  }

  /**
   * Restarts an existing session using its original workspace and MCP configuration.
   * @param {string} sessionId
   * @returns {Promise<Object>}
   */
  async restartSession(sessionId) {
    const existing = this.getSession(sessionId);
    if (!existing) {
      throw new Error(`Agent session not found: ${sessionId}`);
    }

    const { agentType, metadata } = existing;
    this.closeSession(sessionId);

    return this.launchSession({
      agentId: /** @type {AgentType} */ (agentType),
      workspaceDir: metadata?.workspaceDir,
      selectedServerIds: metadata?.selectedServerIds,
      sessionName: existing.title,
      args: metadata?.args || [],
      dangerouslySkipPermissions: metadata?.dangerouslySkipPermissions || false,
      allowAllTools: metadata?.allowAllTools || false,
      model: metadata?.model,
    });
  }

  /**
   * Completely closes and deletes a session.
   * @param {string} sessionId
   * @returns {boolean}
   */
  closeSession(sessionId) {
    return terminalService.killSession(sessionId);
  }
}

const agentSessionManager = new AgentSessionManager();

module.exports = {
  agentSessionManager,
  AgentSessionManager,
};
