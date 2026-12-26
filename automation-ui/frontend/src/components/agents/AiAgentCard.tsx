import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  HelpCircle,
  Play,
  RotateCw,
  FolderCode,
  ShieldCheck,
  Cpu,
  Terminal,
  ExternalLink,
} from 'lucide-react';
import type { AgentCliInfo } from '../../types';

interface AiAgentCardProps {
  agent: AgentCliInfo;
  activeSessionsCount: number;
  onLaunch: (agent: AgentCliInfo) => void;
  onRefresh: (agentId: string) => Promise<void>;
  isRefreshing?: boolean;
}

export const AiAgentCard: React.FC<AiAgentCardProps> = ({
  agent,
  activeSessionsCount,
  onLaunch,
  onRefresh,
  isRefreshing = false,
}) => {
  const [localRefreshing, setLocalRefreshing] = useState(false);

  const handleRefresh = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setLocalRefreshing(true);
      await onRefresh(agent.id);
    } finally {
      setLocalRefreshing(false);
    }
  };

  // Agent theme styling helpers
  const getAgentTheme = () => {
    switch (agent.id) {
      case 'claude':
        return {
          letter: 'C',
          container: 'bg-gradient-to-br from-amber-500/5 via-stone-50 dark:via-stone-900 to-transparent border-amber-200/60 dark:border-amber-900/40 hover:border-amber-500/50',
          banner: 'bg-gradient-to-r from-amber-500 to-orange-500',
          avatar: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300/50 dark:border-amber-800/60',
          button: 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20',
          description: 'Anthropic Claude Code CLI running natively with your existing subscription and approvals.',
          docsUrl: 'https://docs.anthropic.com/en/docs/agents-and-tools/claude-code/overview',
        };
      case 'antigravity':
        return {
          letter: 'A',
          container: 'bg-gradient-to-br from-orange-500/5 via-stone-50 dark:via-stone-900 to-transparent border-orange-200/60 dark:border-orange-900/40 hover:border-orange-500/50',
          banner: 'bg-gradient-to-r from-orange-500 to-red-500',
          avatar: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300 border border-orange-300/50 dark:border-orange-800/60',
          button: 'bg-orange-600 hover:bg-orange-700 text-white shadow-orange-600/20',
          description: 'Google Antigravity CLI orchestration running directly with your local credentials and skills.',
          docsUrl: 'https://github.com/google/antigravity',
        };
      case 'copilot':
        return {
          letter: 'GH',
          container: 'bg-gradient-to-br from-indigo-500/5 via-stone-50 dark:via-stone-900 to-transparent border-indigo-200/60 dark:border-indigo-900/40 hover:border-indigo-500/50',
          banner: 'bg-gradient-to-r from-indigo-500 to-purple-600',
          avatar: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-300/50 dark:border-indigo-800/60',
          button: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/20',
          description: 'GitHub Copilot CLI running natively with workspace contextual completions, agentic workflows, and MCP tool orchestration.',
          docsUrl: 'https://docs.github.com/en/copilot/github-copilot-in-the-cli',
        };
      case 'ollama':
        return {
          letter: 'O',
          container: 'bg-gradient-to-br from-emerald-500/5 via-stone-50 dark:via-stone-900 to-transparent border-emerald-200/60 dark:border-emerald-900/40 hover:border-emerald-500/50',
          banner: 'bg-gradient-to-r from-emerald-500 to-teal-600',
          avatar: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300/50 dark:border-emerald-800/60',
          button: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20',
          description: 'Run open-source large language models locally (Llama 3.2, DeepSeek-R1, Mistral, Qwen) completely offline and private.',
          docsUrl: 'https://ollama.com/download',
        };
      default:
        return {
          letter: 'AI',
          container: 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-800 hover:border-orange-500/50',
          banner: 'bg-gradient-to-r from-stone-500 to-stone-700',
          avatar: 'bg-stone-100 text-stone-800 dark:bg-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700',
          button: 'bg-stone-700 hover:bg-stone-800 text-white',
          description: 'Native CLI AI assistant process running directly inside Windows terminal.',
          docsUrl: 'https://github.com',
        };
    }
  };

  const theme = getAgentTheme();

  // Badges styling
  const renderInstallBadge = () => {
    if (agent.installed) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Installed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
        <XCircle className="w-3.5 h-3.5" />
        Not Installed
      </span>
    );
  };

  const renderAuthBadge = () => {
    switch (agent.authStatus) {
      case 'Authenticated':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <ShieldCheck className="w-3.5 h-3.5" />
            {agent.id === 'ollama' ? 'Local Model Ready' : 'Authenticated'}
          </span>
        );
      case 'Not Authenticated':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <AlertTriangle className="w-3.5 h-3.5" />
            Not Authenticated
          </span>
        );
      case 'Unknown':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-stone-500/10 text-stone-600 dark:text-stone-400 border border-stone-500/20">
            <HelpCircle className="w-3.5 h-3.5" />
            Unknown (Checked in Session)
          </span>
        );
    }
  };

  return (
    <div
      className={`relative rounded-xl border transition-all duration-200 overflow-hidden flex flex-col justify-between ${theme.container} shadow-sm hover:shadow-md`}
    >
      {/* Top Banner Accent */}
      <div className={`h-1.5 w-full ${theme.banner}`} />

      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Header row with logo, title, and refresh button */}
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-lg flex items-center justify-center font-bold text-sm shadow-sm ${theme.avatar}`}
              >
                {theme.letter}
              </div>
              <div>
                <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  {agent.name}
                  {agent.version && (
                    <span className="text-xs font-mono font-normal text-stone-500 dark:text-stone-400 bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 rounded">
                      v{agent.version}
                    </span>
                  )}
                </h3>
                <p className="text-xs font-mono text-stone-500 dark:text-stone-400 flex items-center gap-1 mt-0.5">
                  <Terminal className="w-3 h-3 text-stone-400" />
                  CLI: <code className="font-semibold text-stone-700 dark:text-stone-300">{agent.executable}</code>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {activeSessionsCount > 0 && (
                <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  {activeSessionsCount} active
                </span>
              )}
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing || localRefreshing}
                title="Re-check health and version"
                className="p-1.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-md transition-colors"
              >
                <RotateCw
                  className={`w-3.5 h-3.5 ${
                    isRefreshing || localRefreshing ? 'animate-spin text-orange-500' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Description */}
          <p className="text-xs text-stone-600 dark:text-stone-400 mb-4 leading-relaxed">
            {theme.description}
          </p>

          {/* Status Badges */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {renderInstallBadge()}
            {renderAuthBadge()}
          </div>

          {/* Executable Path / Details */}
          <div className="p-2.5 rounded-lg bg-stone-100/70 dark:bg-stone-800/50 border border-stone-200/60 dark:border-stone-800 text-xs space-y-1.5 mb-4">
            <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
              <span className="flex items-center gap-1">
                <FolderCode className="w-3.5 h-3.5" />
                Target Config:
              </span>
              <code className="text-stone-700 dark:text-stone-300 font-mono text-[11px]">
                {agent.mcpConfigPath}
              </code>
            </div>

            {agent.resolvedPath && (
              <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 truncate">
                <span className="flex items-center gap-1 flex-shrink-0">
                  <Terminal className="w-3.5 h-3.5" />
                  Path:
                </span>
                <span
                  className="text-stone-700 dark:text-stone-300 font-mono text-[11px] truncate max-w-[200px]"
                  title={agent.resolvedPath}
                >
                  {agent.resolvedPath}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-2 border-t border-stone-200/60 dark:border-stone-800 flex items-center justify-between gap-3">
          <div className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1">
            <Cpu className="w-3 h-3 text-stone-400" />
            <span>{agent.id === 'ollama' ? 'Local Model runner' : 'Automatic MCP sync'}</span>
          </div>

          {agent.installed ? (
            <button
              type="button"
              onClick={() => onLaunch(agent)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all duration-150 ${theme.button} active:scale-95`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Configure & Launch
            </button>
          ) : (
            <a
              href={theme.docsUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-300 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 flex items-center gap-1 transition-colors"
            >
              <span>Installation Guide</span>
              <ExternalLink className="w-3 h-3 text-stone-400" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
