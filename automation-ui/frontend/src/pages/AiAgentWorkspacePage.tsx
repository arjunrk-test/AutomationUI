import React, { useState, useEffect, useCallback } from 'react';
import {
  Bot,
  Terminal,
  Plus,
  RotateCw,
  Cpu,
  Layers,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Folder,
} from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { AiAgentCard } from '../components/agents/AiAgentCard';
import { AgentLaunchModal } from '../components/agents/AgentLaunchModal';
import { AgentTerminalSession } from '../components/agents/AgentTerminalSession';
import type {
  AgentCliInfo,
  AgentSessionInfo,
  AgentSessionLaunchResponse,
} from '../types';

const STORAGE_ACTIVE_AGENT_TAB = 'studio_active_agent_session';

export const AiAgentWorkspacePage: React.FC = () => {
  const { toast } = useToast();

  const [agents, setAgents] = useState<AgentCliInfo[]>([]);
  const [isDetecting, setIsDetecting] = useState<boolean>(true);
  const [sessions, setSessions] = useState<AgentSessionInfo[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    return sessionStorage.getItem(STORAGE_ACTIVE_AGENT_TAB) || '';
  });

  // Launch modal
  const [isLaunchModalOpen, setIsLaunchModalOpen] = useState<boolean>(false);
  const [selectedAgentForLaunch, setSelectedAgentForLaunch] = useState<AgentCliInfo | null>(null);

  // Main navigation view: 'overview' (Agent Cards) or 'sessions' (Interactive Terminals)
  const [activeView, setActiveView] = useState<'overview' | 'sessions'>('overview');

  // Save activeSessionId to sessionStorage
  useEffect(() => {
    if (activeSessionId) {
      sessionStorage.setItem(STORAGE_ACTIVE_AGENT_TAB, activeSessionId);
    }
  }, [activeSessionId]);

  // Load available agents
  const loadAgents = useCallback(async (refresh = false) => {
    try {
      setIsDetecting(true);
      const res = await api.getAvailableAgents(refresh);
      setAgents(res.agents || []);
    } catch (err: any) {
      toast.error(err.message || 'Failed to detect AI CLI applications');
    } finally {
      setIsDetecting(false);
    }
  }, [toast]);

  // Load active sessions
  const loadSessions = useCallback(async () => {
    try {
      const res = await api.getAgentSessions();
      const list = res.sessions || [];
      setSessions(list);

      // Auto-select session if activeSessionId is not in list
      if (list.length > 0) {
        const exists = list.some((s) => s.sessionId === activeSessionId);
        if (!exists) {
          setActiveSessionId(list[list.length - 1].sessionId);
        }
        // If there are sessions and we're starting up, show sessions view
        if (!sessionStorage.getItem('studio_agent_view_preference')) {
          setActiveView('sessions');
        }
      }
    } catch (err) {
      console.error('Failed to load agent sessions:', err);
    }
  }, [activeSessionId]);

  // Initial load
  useEffect(() => {
    loadAgents();
    loadSessions();
  }, [loadAgents, loadSessions]);

  // Single agent refresh handler
  const handleRefreshSingleAgent = async (agentId: string) => {
    try {
      const updated = await api.detectAgent(agentId);
      setAgents((prev) =>
        prev.map((a) => (a.id === agentId ? updated : a))
      );
      toast.success(`Health check updated for ${updated.name}`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to re-check agent health');
    }
  };

  // Launch modal trigger
  const handleOpenLaunchModal = (agent: AgentCliInfo) => {
    setSelectedAgentForLaunch(agent);
    setIsLaunchModalOpen(true);
  };

  // Callback when a session is launched
  const handleSessionLaunched = (sessionResponse: AgentSessionLaunchResponse) => {
    // Add to sessions
    const newSession: AgentSessionInfo = {
      id: sessionResponse.sessionId,
      sessionId: sessionResponse.sessionId,
      agentId: sessionResponse.agentId,
      agentType: sessionResponse.agentId,
      agentName: sessionResponse.agentName,
      title: sessionResponse.title,
      shell: sessionResponse.executablePath,
      cwd: sessionResponse.workspaceDir,
      workspaceDir: sessionResponse.workspaceDir,
      pid: sessionResponse.pid,
      status: 'running',
      selectedServers: sessionResponse.selectedServers || [],
      mcpConfigPath: sessionResponse.mcpConfigPath || sessionResponse.mcpSync?.targetPath,
      createdAt: sessionResponse.createdAt,
      lastActivity: Date.now(),
    };

    setSessions((prev) => [...prev, newSession]);
    setActiveSessionId(newSession.sessionId);
    setActiveView('sessions');
    sessionStorage.setItem('studio_agent_view_preference', 'sessions');
  };

  // Stop session
  const handleStopSession = async (sessionId: string) => {
    try {
      await api.stopAgentSession(sessionId);
      setSessions((prev) =>
        prev.map((s) => (s.sessionId === sessionId ? { ...s, status: 'exited' } : s))
      );
      toast.info(`Agent session terminated`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to stop session');
    }
  };

  // Restart session
  const handleRestartSession = async (sessionId: string) => {
    try {
      const restarted = await api.restartAgentSession(sessionId);
      setSessions((prev) =>
        prev.map((s) =>
          s.sessionId === sessionId
            ? {
                ...s,
                status: 'running',
                pid: restarted.pid,
                createdAt: restarted.createdAt,
              }
            : s
        )
      );
      toast.success(`Agent session restarted (PID: ${restarted.pid})`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to restart session');
    }
  };

  // Close session
  const handleCloseSession = async (sessionId: string) => {
    try {
      await api.closeAgentSession(sessionId);
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.sessionId !== sessionId);
        if (activeSessionId === sessionId) {
          if (remaining.length > 0) {
            setActiveSessionId(remaining[remaining.length - 1].sessionId);
          } else {
            setActiveSessionId('');
            setActiveView('overview');
          }
        }
        return remaining;
      });
      toast.info('Session closed');
    } catch (err: any) {
      toast.error(err.message || 'Failed to close session');
    }
  };

  // Count active sessions per agent
  const getActiveSessionsCount = (agentId: string) => {
    return sessions.filter((s) => s.agentId === agentId && s.status === 'running').length;
  };

  const activeSession = sessions.find((s) => s.sessionId === activeSessionId);

  return (
    <div className="h-full flex flex-col space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-stone-200 dark:border-stone-800 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white shadow-md shadow-orange-500/20">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              AI Agent Workspace
              <span className="text-xs font-normal px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20 font-mono">
                Native CLI Integration
              </span>
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Interactive terminal runtime for Claude Code, Antigravity, GitHub Copilot, and Ollama with session-level MCP orchestration
            </p>
          </div>
        </div>

        {/* View Switcher & Action buttons */}
        <div className="flex items-center gap-2">
          {/* View Toggle Tabs */}
          <div className="flex items-center p-1 rounded-lg bg-stone-100 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700/60 text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveView('overview');
                sessionStorage.setItem('studio_agent_view_preference', 'overview');
              }}
              className={`px-3 py-1.5 rounded-md font-medium transition-all ${
                activeView === 'overview'
                  ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              Agent Runtimes
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('sessions');
                sessionStorage.setItem('studio_agent_view_preference', 'sessions');
              }}
              className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 transition-all ${
                activeView === 'sessions'
                  ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              <span>Terminal Sessions</span>
              {sessions.length > 0 && (
                <span className="w-4 h-4 rounded-full bg-orange-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {sessions.length}
                </span>
              )}
            </button>
          </div>

          {/* Re-check Health Button */}
          <button
            type="button"
            onClick={() => loadAgents(true)}
            disabled={isDetecting}
            className="p-2 text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg border border-stone-200 dark:border-stone-700/60 transition-colors"
            title="Re-probe CLI installations and health"
          >
            <RotateCw className={`w-4 h-4 ${isDetecting ? 'animate-spin text-orange-500' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {activeView === 'overview' ? (
        /* Agent Overview Cards View */
        <div className="space-y-6 flex-1 overflow-y-auto">
          {/* Information & Architecture Banner */}
          <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400 flex-shrink-0 mt-0.5">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  Native Subscription & Authentication Isolation
                </h3>
                <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed max-w-3xl">
                  Automation Studio does not inject LLM API keys or replicate reasoning engines. The actual CLI binaries run natively using your existing Windows credentials. Installed MCP servers are synchronized per-session with automatic backups and safety guards.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
                {sessions.filter((s) => s.status === 'running').length} active sessions
              </span>
            </div>
          </div>

          {/* Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {agents.map((agent) => (
              <AiAgentCard
                key={agent.id}
                agent={agent}
                activeSessionsCount={getActiveSessionsCount(agent.id)}
                onLaunch={handleOpenLaunchModal}
                onRefresh={handleRefreshSingleAgent}
                isRefreshing={isDetecting}
              />
            ))}
          </div>

          {/* Quick Active Sessions List (if any) */}
          {sessions.length > 0 && (
            <div className="pt-2">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-stone-700 dark:text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-orange-500" />
                  Active CLI Sessions ({sessions.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveView('sessions')}
                  className="text-xs text-orange-600 dark:text-orange-400 hover:underline"
                >
                  View All Terminals &rarr;
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {sessions.map((s) => (
                  <div
                    key={s.sessionId}
                    onClick={() => {
                      setActiveSessionId(s.sessionId);
                      setActiveView('sessions');
                    }}
                    className="p-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-orange-500/50 cursor-pointer transition-all flex items-center justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            s.status === 'running' ? 'bg-emerald-500' : 'bg-stone-400'
                          }`}
                        />
                        <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                          {s.agentName}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-stone-500 truncate mt-0.5" title={s.workspaceDir || s.cwd}>
                        {(s.workspaceDir || s.cwd || '').split(/[\\/]/).pop()}
                      </p>
                    </div>

                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400">
                      PID: {s.pid || 'N/A'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Terminal Sessions View */
        <div className="flex-1 flex flex-col min-h-0 bg-stone-950 rounded-xl border border-stone-800 shadow-xl overflow-hidden">
          {sessions.length === 0 ? (
            /* Empty State */
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-stone-900 border border-stone-800 flex items-center justify-center text-stone-400">
                <Terminal className="w-7 h-7" />
              </div>
              <div className="space-y-1 max-w-md">
                <h3 className="text-base font-semibold text-stone-200">
                  No Active CLI Sessions
                </h3>
                <p className="text-xs text-stone-400 leading-relaxed">
                  Launch a native interactive session with Claude Code, Antigravity, GitHub Copilot, or Ollama to begin executing prompts, scripts, and MCP tool workflows.
                </p>
              </div>

              <div className="flex items-center gap-3 pt-2">
                {agents.map((ag) => (
                  <button
                    key={ag.id}
                    type="button"
                    disabled={!ag.installed}
                    onClick={() => handleOpenLaunchModal(ag)}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-stone-900 hover:bg-stone-800 text-stone-200 border border-stone-700/60 flex items-center gap-2 transition-colors disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Launch {ag.name}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* Sessions Tabs Bar + Active Terminal */
            <div className="flex-1 flex flex-col min-h-0">
              {/* Tabs Bar */}
              <div className="flex items-center justify-between bg-stone-900/90 border-b border-stone-800 px-2 pt-1 flex-shrink-0 overflow-x-auto">
                <div className="flex items-center gap-1 min-w-0">
                  {sessions.map((s) => {
                    const isSelected = s.sessionId === activeSessionId;
                    const isRunning = s.status === 'running';
                    const isClaude = s.agentId === 'claude';

                    return (
                      <div
                        key={s.sessionId}
                        onClick={() => setActiveSessionId(s.sessionId)}
                        className={`group flex items-center gap-2 px-3 py-1.5 rounded-t-lg text-xs cursor-pointer border-t border-l border-r transition-all select-none ${
                          isSelected
                            ? 'bg-[#11100E] border-stone-800 text-stone-100 font-semibold shadow-sm'
                            : 'bg-stone-950/60 border-transparent text-stone-400 hover:text-stone-200 hover:bg-stone-900'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isRunning ? 'bg-emerald-500 animate-pulse' : 'bg-stone-500'
                          }`}
                        />
                        <span className="truncate max-w-[120px]">
                          {s.agentName}
                        </span>
                        <span className="text-[10px] font-mono text-stone-500">
                          #{s.pid || s.sessionId.slice(0, 4)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCloseSession(s.sessionId);
                          }}
                          className="p-0.5 text-stone-500 hover:text-stone-200 rounded hover:bg-stone-800 transition-colors"
                          title="Close session"
                        >
                          &times;
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* New Session Button */}
                <div className="flex items-center gap-2 pl-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (agents.length > 0) {
                        handleOpenLaunchModal(agents[0]);
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium flex items-center gap-1 transition-colors"
                    title="Launch another agent session"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Agent
                  </button>
                </div>
              </div>

              {/* Terminal View Area */}
              <div className="flex-1 min-h-0 relative">
                {sessions.map((session) => (
                  <AgentTerminalSession
                    key={session.sessionId}
                    session={session}
                    isActive={session.sessionId === activeSessionId}
                    onStop={handleStopSession}
                    onRestart={handleRestartSession}
                    onClose={handleCloseSession}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Launch Modal */}
      <AgentLaunchModal
        isOpen={isLaunchModalOpen}
        agent={selectedAgentForLaunch}
        onClose={() => setIsLaunchModalOpen(false)}
        onLaunched={handleSessionLaunched}
      />
    </div>
  );
};
