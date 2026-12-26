import React, { useState, useEffect } from 'react';
import {
  X,
  Play,
  Cpu,
  Folder,
  ShieldCheck,
  Eye,
  AlertTriangle,
  CheckCircle2,
  FileCode,
  Layers,
  Sparkles,
  Box,
  Terminal,
} from 'lucide-react';
import { api } from '../../api/client';
import { useToast } from '../Toast';
import type { AgentCliInfo, AgentMcpServer, AgentSessionLaunchResponse } from '../../types';

interface AgentLaunchModalProps {
  isOpen: boolean;
  agent: AgentCliInfo | null;
  onClose: () => void;
  onLaunched: (session: AgentSessionLaunchResponse) => void;
}

const OLLAMA_PRESET_MODELS = [
  { id: 'llama3.2', name: 'Llama 3.2 (3B)', description: 'Fast, lightweight general purpose' },
  { id: 'llama3.2:1b', name: 'Llama 3.2 (1B)', description: 'Ultra-low latency model' },
  { id: 'deepseek-r1:8b', name: 'DeepSeek-R1 (8B)', description: 'Reasoning & deep logic' },
  { id: 'deepseek-r1:1.5b', name: 'DeepSeek-R1 (1.5B)', description: 'Compact reasoning model' },
  { id: 'qwen2.5-coder:7b', name: 'Qwen 2.5 Coder (7B)', description: 'Advanced code generation' },
  { id: 'mistral:7b', name: 'Mistral (7B)', description: 'Balanced performance' },
  { id: 'codellama:7b', name: 'Code Llama (7B)', description: 'Meta code assistant' },
  { id: 'custom', name: 'Custom Model Tag...', description: 'Specify any pulled model' },
];

export const AgentLaunchModal: React.FC<AgentLaunchModalProps> = ({
  isOpen,
  agent,
  onClose,
  onLaunched,
}) => {
  const { toast } = useToast();

  const [workspaceDir, setWorkspaceDir] = useState<string>('');
  const [recentWorkspaces, setRecentWorkspaces] = useState<string[]>([]);
  const [sessionName, setSessionName] = useState<string>('');
  const [mcpServers, setMcpServers] = useState<AgentMcpServer[]>([]);
  const [selectedServerIds, setSelectedServerIds] = useState<string[]>([]);
  const [isLoadingServers, setIsLoadingServers] = useState<boolean>(false);
  const [isLaunching, setIsLaunching] = useState<boolean>(false);
  const [dangerouslySkipPermissions, setDangerouslySkipPermissions] = useState<boolean>(false);
  const [allowAllTools, setAllowAllTools] = useState<boolean>(false);

  // Ollama Model Configuration
  const [ollamaModel, setOllamaModel] = useState<string>('llama3.2');
  const [isCustomModel, setIsCustomModel] = useState<boolean>(false);
  const [customModelInput, setCustomModelInput] = useState<string>('');

  // Preview state
  const [showPreview, setShowPreview] = useState<boolean>(false);
  const [isPreviewLoading, setIsPreviewLoading] = useState<boolean>(false);
  const [previewData, setPreviewData] = useState<{
    targetPath: string;
    previewConfig: any;
    preservedCount: number;
    syncedCount: number;
    incompatible: Array<{ server: any; reason: string }>;
  } | null>(null);

  // Load workspaces and MCP servers on open
  useEffect(() => {
    if (!isOpen || !agent) return;

    let isMounted = true;
    setShowPreview(false);
    setPreviewData(null);
    setDangerouslySkipPermissions(false);
    setAllowAllTools(false);
    setSessionName(`${agent.id}-${Date.now().toString().slice(-4)}`);
    setOllamaModel('llama3.2');
    setIsCustomModel(false);
    setCustomModelInput('');

    // Fetch workspaces
    api.getAgentWorkspaces()
      .then((res) => {
        if (!isMounted) return;
        setWorkspaceDir(res.currentWorkspace || res.defaultWorkspace || '');
        setRecentWorkspaces(res.recentWorkspaces || []);
      })
      .catch((err) => {
        console.error('Failed to load workspaces:', err);
      });

    // Fetch available MCP servers
    setIsLoadingServers(true);
    api.getAvailableAgentMcp()
      .then((res) => {
        if (!isMounted) return;
        const srvs = res.servers || [];
        setMcpServers(srvs);
        // By default select all compatible enabled servers
        const defaultSelected = srvs
          .filter((s) => {
            if (!s.enabled) return false;
            if (agent.id === 'claude') return s.claudeCompatible;
            if (agent.id === 'antigravity') return s.antigravityCompatible;
            if (agent.id === 'copilot') return s.copilotCompatible !== false;
            return true;
          })
          .map((s) => s.id);
        setSelectedServerIds(defaultSelected);
      })
      .catch((err) => {
        console.error('Failed to load MCP servers:', err);
      })
      .finally(() => {
        if (isMounted) setIsLoadingServers(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, agent]);

  if (!isOpen || !agent) return null;

  const isClaude = agent.id === 'claude';
  const isAntigravity = agent.id === 'antigravity';
  const isCopilot = agent.id === 'copilot';
  const isOllama = agent.id === 'ollama';

  const getAgentHeaderStyle = () => {
    if (isClaude) return { letter: 'C', avatar: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300', btn: 'bg-amber-600 hover:bg-amber-700' };
    if (isAntigravity) return { letter: 'A', avatar: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300', btn: 'bg-orange-600 hover:bg-orange-700' };
    if (isCopilot) return { letter: 'GH', avatar: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300', btn: 'bg-indigo-600 hover:bg-indigo-700' };
    return { letter: 'O', avatar: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300', btn: 'bg-emerald-600 hover:bg-emerald-700' };
  };

  const headerStyle = getAgentHeaderStyle();

  const handleToggleServer = (id: string) => {
    setSelectedServerIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    const all = mcpServers.map((s) => s.id);
    setSelectedServerIds(all);
  };

  const handleDeselectAll = () => {
    setSelectedServerIds([]);
  };

  const handleFetchPreview = async () => {
    if (!agent) return;
    try {
      setIsPreviewLoading(true);
      const res = await api.previewAgentMcpSync(agent.id, workspaceDir, selectedServerIds);
      setPreviewData(res);
      setShowPreview(true);
    } catch (err: any) {
      toast.error(err.message || 'Failed to generate MCP preview');
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const getEffectiveModel = () => {
    if (!isOllama) return undefined;
    if (isCustomModel) {
      return customModelInput.trim() || 'llama3.2';
    }
    return ollamaModel || 'llama3.2';
  };

  const handleLaunch = async (overridePermissionFlag?: boolean) => {
    if (!agent) return;
    if (!workspaceDir.trim()) {
      toast.error('Please enter a valid workspace directory');
      return;
    }

    const effectiveSkip = typeof overridePermissionFlag === 'boolean'
      ? overridePermissionFlag
      : (isAntigravity ? dangerouslySkipPermissions : (isCopilot ? allowAllTools : false));

    const effectiveModel = getEffectiveModel();

    // Determine launch args
    const launchArgs: string[] = [];
    if (isAntigravity && effectiveSkip) {
      launchArgs.push('--dangerously-skip-permissions');
    } else if (isCopilot && effectiveSkip) {
      launchArgs.push('--allow-all-tools');
    } else if (isOllama) {
      launchArgs.push('run', effectiveModel || 'llama3.2');
    }

    try {
      setIsLaunching(true);
      const session = await api.launchAgentSession({
        agentId: agent.id,
        workspaceDir: workspaceDir.trim(),
        selectedServerIds: isOllama ? [] : selectedServerIds,
        sessionName: sessionName.trim() || undefined,
        dangerouslySkipPermissions: isAntigravity && effectiveSkip,
        allowAllTools: isCopilot && effectiveSkip,
        model: effectiveModel,
        args: launchArgs,
      });

      toast.success(
        `${agent.name} launched successfully${
          effectiveSkip ? ' (auto-approved permissions)' : ''
        }! Attached session #${session.sessionId}`
      );
      onLaunched(session);
      onClose();
    } catch (err: any) {
      toast.error(err.message || `Failed to launch ${agent.name}`);
    } finally {
      setIsLaunching(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        className="w-full max-w-2xl bg-white dark:bg-[#181512] rounded-xl border border-stone-200 dark:border-stone-800 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-sm ${headerStyle.avatar}`}
            >
              {headerStyle.letter}
            </div>
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Launch {agent.name}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Configure workspace directory, runtime models, and MCP tools
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Workspace Directory */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
              <Folder className="w-3.5 h-3.5 text-stone-400" />
              Workspace Working Directory
            </label>
            <input
              type="text"
              value={workspaceDir}
              onChange={(e) => setWorkspaceDir(e.target.value)}
              placeholder="e.g. C:\Users\Username\Projects\my-project"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            {recentWorkspaces.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-stone-400">Recent:</span>
                {recentWorkspaces.slice(0, 3).map((rw) => (
                  <button
                    key={rw}
                    type="button"
                    onClick={() => setWorkspaceDir(rw)}
                    className="text-[11px] px-2 py-0.5 rounded bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 truncate max-w-[220px]"
                    title={rw}
                  >
                    {rw.split(/[\\/]/).pop() || rw}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Session Name (Optional) */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-stone-400" />
              Session Tab Name
            </label>
            <input
              type="text"
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              placeholder={`e.g. ${agent.id}-debug-session`}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          {/* Ollama Local Model Selector */}
          {isOllama && (
            <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-950/60 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <Box className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Select Local Model to Run
                </label>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-medium">
                  ollama run {getEffectiveModel()}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {OLLAMA_PRESET_MODELS.map((m) => {
                  const isSelected = isCustomModel ? m.id === 'custom' : ollamaModel === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        if (m.id === 'custom') {
                          setIsCustomModel(true);
                        } else {
                          setIsCustomModel(false);
                          setOllamaModel(m.id);
                        }
                      }}
                      className={`text-left p-2.5 rounded-lg border text-xs transition-all ${
                        isSelected
                          ? 'border-emerald-500 bg-white dark:bg-stone-900 shadow-sm ring-1 ring-emerald-500'
                          : 'border-emerald-200/60 dark:border-emerald-900/40 bg-emerald-50/30 dark:bg-stone-900/40 hover:bg-white dark:hover:bg-stone-900'
                      }`}
                    >
                      <div className="font-semibold text-stone-900 dark:text-stone-100">
                        {m.name}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                        {m.description}
                      </div>
                    </button>
                  );
                })}
              </div>

              {isCustomModel && (
                <div className="space-y-1 pt-1">
                  <label className="text-[11px] font-medium text-stone-700 dark:text-stone-300">
                    Custom Model Tag (e.g. <code className="font-mono">codellama:13b</code>, <code className="font-mono">mistral:instruct</code>)
                  </label>
                  <input
                    type="text"
                    value={customModelInput}
                    onChange={(e) => setCustomModelInput(e.target.value)}
                    placeholder="e.g. llama3:instruct"
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              )}
            </div>
          )}

          {/* Antigravity CLI Execution Options */}
          {isAntigravity && (
            <div className="p-3 rounded-lg border border-orange-200 dark:border-orange-950/60 bg-orange-50/50 dark:bg-orange-950/20 space-y-2">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={dangerouslySkipPermissions}
                    onChange={(e) => setDangerouslySkipPermissions(e.target.checked)}
                    className="w-4 h-4 rounded text-orange-600 focus:ring-orange-500 dark:bg-stone-800 border-stone-300 dark:border-stone-700 cursor-pointer"
                  />
                  <span className="font-mono text-xs font-semibold text-stone-900 dark:text-stone-100">
                    agy --dangerously-skip-permissions
                  </span>
                </label>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-orange-100 dark:bg-orange-900/50 text-orange-800 dark:text-orange-300 font-medium border border-orange-200 dark:border-orange-800/60">
                  Auto-Approve
                </span>
              </div>
              <p className="text-[11px] text-stone-600 dark:text-stone-400 pl-6.5 leading-relaxed">
                Automatically approve all tool execution and file modification requests without interactive confirmation prompts.
              </p>
            </div>
          )}

          {/* Copilot CLI Execution Options */}
          {isCopilot && (
            <div className="p-3 rounded-lg border border-indigo-200 dark:border-indigo-950/60 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-2">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allowAllTools}
                    onChange={(e) => setAllowAllTools(e.target.checked)}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 dark:bg-stone-800 border-stone-300 dark:border-stone-700 cursor-pointer"
                  />
                  <span className="font-mono text-xs font-semibold text-stone-900 dark:text-stone-100">
                    copilot --allow-all-tools
                  </span>
                </label>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-800 dark:text-indigo-300 font-medium border border-indigo-200 dark:border-indigo-800/60">
                  Tool Auto-Approve
                </span>
              </div>
              <p className="text-[11px] text-stone-600 dark:text-stone-400 pl-6.5 leading-relaxed">
                Allow Copilot to execute all installed MCP tools directly without pausing for confirmation prompts.
              </p>
            </div>
          )}

          {/* MCP Server Selection (Claude, Antigravity, Copilot) */}
          {!isOllama ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-orange-500" />
                    Synchronize MCP Servers ({selectedServerIds.length}/{mcpServers.length} selected)
                  </label>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Target: <code className="font-mono text-stone-600 dark:text-stone-300">{agent.mcpConfigPath}</code>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="text-[11px] text-orange-600 dark:text-orange-400 hover:underline"
                  >
                    All
                  </button>
                  <span className="text-stone-300 dark:text-stone-700">|</span>
                  <button
                    type="button"
                    onClick={handleDeselectAll}
                    className="text-[11px] text-stone-500 hover:underline"
                  >
                    None
                  </button>
                </div>
              </div>

              {/* Server List Box */}
              <div className="border border-stone-200 dark:border-stone-800 rounded-lg max-h-44 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800 bg-stone-50/50 dark:bg-stone-900/30">
                {isLoadingServers ? (
                  <div className="p-4 text-center text-xs text-stone-400">
                    Loading installed MCP servers...
                  </div>
                ) : mcpServers.length === 0 ? (
                  <div className="p-4 text-center text-xs text-stone-400">
                    No MCP servers found in Marketplace. You can install them anytime from the MCP Servers page.
                  </div>
                ) : (
                  mcpServers.map((server) => {
                    const isChecked = selectedServerIds.includes(server.id);
                    const isCompatible = isClaude
                      ? server.claudeCompatible
                      : isAntigravity
                      ? server.antigravityCompatible
                      : server.copilotCompatible !== false;

                    return (
                      <label
                        key={server.id}
                        className="flex items-center justify-between p-2.5 hover:bg-stone-100/60 dark:hover:bg-stone-800/40 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleServer(server.id)}
                            className="w-4 h-4 rounded text-orange-600 focus:ring-orange-500 dark:bg-stone-800 border-stone-300 dark:border-stone-700"
                          />
                          <div>
                            <p className="text-xs font-medium text-stone-900 dark:text-stone-100">
                              {server.name}
                            </p>
                            <p className="text-[10px] font-mono text-stone-500 dark:text-stone-400">
                              {server.id}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
                            {server.transport}
                          </span>
                          {isCompatible ? (
                            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                              <CheckCircle2 className="w-3 h-3" />
                              Ready
                            </span>
                          ) : (
                            <span className="text-[10px] text-amber-600 dark:text-amber-400 flex items-center gap-0.5" title="Transport may not be supported by CLI">
                              <AlertTriangle className="w-3 h-3" />
                              Warning
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })
                )}
              </div>

              {/* Non-destructive guarantee badge */}
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-500/5 border border-emerald-500/20 text-xs text-stone-600 dark:text-stone-300">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Safe Non-Destructive Sync:
                  </span>{' '}
                  Managed servers are tagged with <code className="font-mono text-[11px] bg-emerald-500/10 px-1 py-0.5 rounded">_managedBy: "automation-studio"</code>. Existing user entries are preserved, and an automatic timestamped <code className="font-mono text-[11px]">.bak</code> backup is created before write.
                </div>
              </div>
            </div>
          ) : (
            /* Ollama Local Engine Info */
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-stone-100/70 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-300">
              <Terminal className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-stone-800 dark:text-stone-200">
                  Local Offline Terminal Session:
                </span>{' '}
                Ollama runs models locally with full conversational memory in your terminal. No MCP synchronization file is needed.
              </div>
            </div>
          )}

          {/* Configuration Preview Section (Claude, Antigravity, Copilot) */}
          {!isOllama && (
            <div className="pt-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleFetchPreview}
                  disabled={isPreviewLoading}
                  className="text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 flex items-center gap-1.5 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {showPreview ? 'Hide Configuration Preview' : 'Preview Target Configuration'}
                  {isPreviewLoading && <span className="animate-spin text-orange-500">...</span>}
                </button>
              </div>

              {showPreview && previewData && (
                <div className="mt-3 p-3 rounded-lg bg-stone-900 text-stone-100 border border-stone-800 text-xs space-y-2 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between text-stone-400 text-[11px] border-b border-stone-800 pb-1.5">
                    <span className="flex items-center gap-1 truncate max-w-[340px]">
                      <FileCode className="w-3 h-3 text-orange-400" />
                      Target: {previewData.targetPath}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="text-emerald-400">+{previewData.syncedCount} synced</span>
                      {previewData.preservedCount > 0 && (
                        <span className="text-blue-400">{previewData.preservedCount} preserved</span>
                      )}
                    </span>
                  </div>

                  <pre className="font-mono text-[11px] overflow-x-auto max-h-40 text-stone-300 p-2 bg-stone-950/60 rounded">
                    {JSON.stringify(previewData.previewConfig, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/60 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-800 transition-colors"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            {isAntigravity && (
              <button
                type="button"
                onClick={() => handleLaunch(true)}
                disabled={isLaunching}
                title="Launch Antigravity workspace directly with agy --dangerously-skip-permissions"
                className="px-3.5 py-2 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 border border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300 hover:bg-orange-500/20 active:scale-95 transition-all shadow-sm disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-orange-500" />
                agy --dangerously-skip-permissions
              </button>
            )}

            {isCopilot && (
              <button
                type="button"
                onClick={() => handleLaunch(true)}
                disabled={isLaunching}
                title="Launch GitHub Copilot directly with copilot --allow-all-tools"
                className="px-3.5 py-2 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 border border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 active:scale-95 transition-all shadow-sm disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                copilot --allow-all-tools
              </button>
            )}

            <button
              type="button"
              onClick={() => handleLaunch()}
              disabled={isLaunching}
              className={`px-5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm text-white ${headerStyle.btn} active:scale-95 transition-all`}
            >
              {isLaunching ? (
                <>
                  <span className="animate-spin w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full" />
                  Launching CLI Process...
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {isOllama
                    ? `Launch ${getEffectiveModel()}`
                    : (dangerouslySkipPermissions || allowAllTools)
                    ? 'Launch (Auto-Approve)'
                    : 'Launch Session'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
