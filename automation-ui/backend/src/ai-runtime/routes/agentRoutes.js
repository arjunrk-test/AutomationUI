// @ts-check
const express = /** @type {any} */ (require('express'));
const { cliDetectionService } = require('../detection/cliDetectionService');
const { workspaceManager } = require('../workspace/workspaceManager');
const { mcpConfigSynchronizer } = require('../mcp/mcpConfigSynchronizer');
const { agentSessionManager } = require('../sessions/agentSessionManager');
const { getAllServers } = require('../../mcp/mcpConfigStore');

const router = express.Router();

/**
 * @param {unknown} err
 * @returns {string}
 */
function getErrorMessage(err) {
  return err instanceof Error ? err.message : String(err);
}

// GET /api/agents/available
router.get('/available', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const agents = await cliDetectionService.detectAll(forceRefresh);
    res.json({ agents });
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
});

// POST /api/agents/:agentId/detect
router.post('/:agentId/detect', async (req, res) => {
  try {
    const { agentId } = req.params;
    // @ts-ignore
    const agent = await cliDetectionService.detectAgent(agentId, true);
    res.json(agent);
  } catch (err) {
    res.status(400).json({ error: getErrorMessage(err) });
  }
});

// GET /api/agents/workspaces
router.get('/workspaces', (req, res) => {
  try {
    const data = workspaceManager.getWorkspaces();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
});

// POST /api/agents/workspaces
router.post('/workspaces', (req, res) => {
  try {
    const { path: dirPath } = req.body || {};
    const validation = workspaceManager.validateWorkspace(dirPath);
    if (!validation.valid || !validation.resolvedPath) {
      return res.status(400).json({ error: validation.error || 'Invalid workspace path' });
    }
    workspaceManager.addRecentWorkspace(validation.resolvedPath);
    res.json({
      valid: true,
      workspace: validation.resolvedPath,
      workspaces: workspaceManager.getWorkspaces(),
    });
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
});

// GET /api/agents/mcp/available
router.get('/mcp/available', (req, res) => {
  try {
    /** @type {Array<Record<string, any>>} */
    const all = getAllServers(true);
    const available = all.map((s) => ({
      id: s.id,
      name: s.name,
      transport: s.transport,
      enabled: s.enabled !== false,
      command: s.command || null,
      args: s.args || [],
      url: s.url || null,
      installedAt: s.installedAt || s.createdAt,
      claudeCompatible: s.transport === 'stdio' || s.transport === 'http' || s.transport === 'sse',
      antigravityCompatible: s.transport === 'stdio' || s.transport === 'http' || s.transport === 'streamable-http',
      copilotCompatible: s.transport === 'stdio' || s.transport === 'http' || s.transport === 'sse',
      ollamaCompatible: true,
    }));
    res.json({ servers: available, total: available.length });
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
});

const VALID_AGENTS = ['claude', 'antigravity', 'copilot', 'ollama'];

// POST /api/agents/mcp/preview
router.post('/mcp/preview', (req, res) => {
  try {
    const { agentId, workspaceDir, selectedServerIds } = req.body || {};
    if (!agentId || !VALID_AGENTS.includes(agentId)) {
      return res.status(400).json({ error: `Invalid agentId. Expected one of: ${VALID_AGENTS.join(', ')}` });
    }
    const targetWs = workspaceDir || workspaceManager.defaultWorkspace;
    const preview = mcpConfigSynchronizer.preview(agentId, targetWs, selectedServerIds);
    res.json(preview);
  } catch (err) {
    res.status(400).json({ error: getErrorMessage(err) });
  }
});

// POST /api/agents/mcp/sync
router.post('/mcp/sync', (req, res) => {
  try {
    const { agentId, workspaceDir, selectedServerIds } = req.body || {};
    if (!agentId || !VALID_AGENTS.includes(agentId)) {
      return res.status(400).json({ error: `Invalid agentId. Expected one of: ${VALID_AGENTS.join(', ')}` });
    }
    const targetWs = workspaceDir || workspaceManager.defaultWorkspace;
    const result = mcpConfigSynchronizer.sync(agentId, targetWs, selectedServerIds);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: getErrorMessage(err) });
  }
});

// POST /api/agents/:agentId/launch
router.post('/:agentId/launch', async (req, res) => {
  try {
    const { agentId } = req.params;
    const {
      workspaceDir,
      selectedServerIds,
      sessionName,
      args,
      dangerouslySkipPermissions,
      allowAllTools,
      model,
    } = req.body || {};

    // @ts-ignore
    const session = await agentSessionManager.launchSession({
      // @ts-ignore
      agentId,
      workspaceDir,
      selectedServerIds,
      sessionName,
      args,
      dangerouslySkipPermissions,
      allowAllTools,
      model,
    });

    res.status(201).json(session);
  } catch (err) {
    res.status(400).json({ error: getErrorMessage(err) });
  }
});

// GET /api/agents/sessions
router.get('/sessions', (req, res) => {
  try {
    const rawSessions = agentSessionManager.listSessions();
    const sessions = rawSessions.map((s) => ({
      ...s,
      sessionId: s.id,
      agentId: s.agentType,
      agentName: s.metadata?.agentName || (
        s.agentType === 'claude' ? 'Claude Code CLI' :
        s.agentType === 'antigravity' ? 'Antigravity CLI' :
        s.agentType === 'copilot' ? 'GitHub Copilot CLI' :
        s.agentType === 'ollama' ? 'Ollama (Local AI)' : 'AI Agent'
      ),
      workspaceDir: s.cwd,
      selectedServers: s.metadata?.selectedServerIds || [],
      mcpConfigPath: s.metadata?.mcpTargetPath || (
        s.agentType === 'claude' || s.agentType === 'copilot' ? '.mcp.json' :
        s.agentType === 'antigravity' ? '.agents/mcp_config.json' : 'N/A'
      ),
    }));
    res.json({ sessions, count: sessions.length });
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
});

// GET /api/agents/sessions/:sessionId
router.get('/sessions/:sessionId', (req, res) => {
  try {
    const session = agentSessionManager.getSession(req.params.sessionId);
    if (!session) {
      return res.status(404).json({ error: `Session not found: ${req.params.sessionId}` });
    }
    res.json(session);
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
});

// POST /api/agents/sessions/:sessionId/stop
router.post('/sessions/:sessionId/stop', (req, res) => {
  try {
    const stopped = agentSessionManager.stopSession(req.params.sessionId);
    res.json({ success: stopped });
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
});

// POST /api/agents/sessions/:sessionId/restart
router.post('/sessions/:sessionId/restart', async (req, res) => {
  try {
    const session = await agentSessionManager.restartSession(req.params.sessionId);
    res.json(session);
  } catch (err) {
    res.status(400).json({ error: getErrorMessage(err) });
  }
});

// DELETE /api/agents/sessions/:sessionId
router.delete('/sessions/:sessionId', (req, res) => {
  try {
    const closed = agentSessionManager.closeSession(req.params.sessionId);
    res.json({ success: closed });
  } catch (err) {
    res.status(500).json({ error: getErrorMessage(err) });
  }
});

module.exports = router;
