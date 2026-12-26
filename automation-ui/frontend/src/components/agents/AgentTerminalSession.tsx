import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Terminal as TerminalIcon,
  Play,
  Square,
  RotateCw,
  X,
  Eraser,
  Copy,
  Check,
  Folder,
  Cpu,
  ShieldCheck,
  Maximize2,
  Minimize2,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import { useTheme } from '../../context/ThemeContext';
import { api } from '../../api/client';
import type { AgentSessionInfo } from '../../types';

interface AgentTerminalSessionProps {
  session: AgentSessionInfo;
  isActive: boolean;
  onStop: (sessionId: string) => void;
  onRestart: (sessionId: string) => void;
  onClose: (sessionId: string) => void;
}

const TERMINAL_FONT_FAMILY =
  "'Cascadia Code', 'Cascadia Mono', 'Fira Code', 'JetBrains Mono', Consolas, 'SF Mono', Menlo, Monaco, 'Courier New', monospace";

const XTERM_DARK_THEME = {
  background: '#11100E',
  foreground: '#F5F3F0',
  cursor: '#F26522',
  cursorAccent: '#11100E',
  selectionBackground: 'rgba(242, 101, 34, 0.35)',
  selectionForeground: '#FFFFFF',
  black: '#181512',
  red: '#EF4444',
  green: '#22C55E',
  yellow: '#EAB308',
  blue: '#3B82F6',
  magenta: '#F87939',
  cyan: '#38BDF8',
  white: '#C9C5C0',
  brightBlack: '#817B74',
  brightRed: '#F87171',
  brightGreen: '#4ADE80',
  brightYellow: '#FDE047',
  brightBlue: '#60A5FA',
  brightMagenta: '#FB923C',
  brightCyan: '#7DD3FC',
  brightWhite: '#FFFFFF',
};

const XTERM_LIGHT_THEME = {
  background: '#FFFFFF',
  foreground: '#211C18',
  cursor: '#D94F0B',
  cursorAccent: '#FFFFFF',
  selectionBackground: 'rgba(217, 79, 11, 0.22)',
  selectionForeground: '#211C18',
  black: '#211C18',
  red: '#DC2626',
  green: '#16A34A',
  yellow: '#CA8A04',
  blue: '#2563EB',
  magenta: '#B94308',
  cyan: '#0284C7',
  white: '#958C83',
  brightBlack: '#625B54',
  brightRed: '#B91C1C',
  brightGreen: '#15803D',
  brightYellow: '#A16207',
  brightBlue: '#1D4ED8',
  brightMagenta: '#C2410C',
  brightCyan: '#0369A1',
  brightWhite: '#211C18',
};

export const AgentTerminalSession: React.FC<AgentTerminalSessionProps> = ({
  session,
  isActive,
  onStop,
  onRestart,
  onClose,
}) => {
  const { resolvedTheme, resolvedTerminalTheme } = useTheme();
  const isDark = (resolvedTerminalTheme || resolvedTheme) === 'dark';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const [sessionStatus, setSessionStatus] = useState<string>(session.status || 'running');
  const [exitCode, setExitCode] = useState<number | undefined>(session.exitCode ?? undefined);
  const [copiedWs, setCopiedWs] = useState<boolean>(false);
  const [showMcpDropdown, setShowMcpDropdown] = useState<boolean>(false);

  const sessionId = session.sessionId || session.id;
  const workspaceDir = session.workspaceDir || session.cwd || '';
  const agentName = session.agentName || session.title || 'AI Agent';
  const isClaude = (session.agentId || session.agentType) === 'claude';
  const isAntigravity = (session.agentId || session.agentType) === 'antigravity';
  const isCopilot = (session.agentId || session.agentType) === 'copilot';
  const isOllama = (session.agentId || session.agentType) === 'ollama';
  const selectedServers = session.selectedServers || session.metadata?.selectedServerIds || [];

  // Initialize xterm instance and attach via WebSocket
  useEffect(() => {
    if (!containerRef.current) return;

    // 1. Create Terminal
    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      fontFamily: TERMINAL_FONT_FAMILY,
      fontSize: 13,
      lineHeight: 1.25,
      letterSpacing: 0,
      theme: isDark ? XTERM_DARK_THEME : XTERM_LIGHT_THEME,
      allowProposedApi: true,
      scrollback: 10000,
      tabStopWidth: 4,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(new WebLinksAddon());

    term.open(containerRef.current);
    termRef.current = term;
    fitAddonRef.current = fitAddon;

    // Initial fit
    requestAnimationFrame(() => {
      try {
        fitAddon.fit();
      } catch (e) {
        // ignore initial fit error if not visible
      }
    });

    // 2. Establish WebSocket connection to backend terminal service
    const wsUrl = api.getTerminalWsUrl();
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      // Send attach command for this specific session
      ws.send(
        JSON.stringify({
          type: 'attach',
          sessionId,
        })
      );

      // Report current dimensions
      if (term.cols && term.rows) {
        ws.send(
          JSON.stringify({
            type: 'resize',
            sessionId,
            cols: term.cols,
            rows: term.rows,
          })
        );
      }
    };

    // Forward user keystrokes to PTY
    const onDataDisposable = term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'input',
            sessionId,
            data,
          })
        );
      }
    });

    // Forward resize events
    const onResizeDisposable = term.onResize(({ cols, rows }) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'resize',
            sessionId,
            cols,
            rows,
          })
        );
      }
    });

    // Handle incoming messages from backend PTY
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.sessionId !== sessionId) return;

        if (msg.type === 'output' && msg.data) {
          term.write(msg.data);
        } else if (msg.type === 'exit') {
          setSessionStatus('exited');
          setExitCode(msg.exitCode);
          term.write(`\r\n\x1b[33m[Process completed with exit code ${msg.exitCode}]\x1b[0m\r\n`);
        } else if (msg.type === 'error') {
          term.write(`\r\n\x1b[31m[Error: ${msg.message}]\x1b[0m\r\n`);
        }
      } catch (e) {
        // ignore parse errors
      }
    };

    // Cleanup on unmount
    return () => {
      onDataDisposable.dispose();
      onResizeDisposable.dispose();
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
      term.dispose();
      termRef.current = null;
      fitAddonRef.current = null;
      wsRef.current = null;
    };
  }, [sessionId]);

  // Update theme when changed
  useEffect(() => {
    if (termRef.current) {
      termRef.current.options.theme = isDark ? XTERM_DARK_THEME : XTERM_LIGHT_THEME;
    }
  }, [isDark]);

  // Fit terminal when tab becomes active or window resizes
  useEffect(() => {
    if (!isActive) return;

    const timer = setTimeout(() => {
      if (fitAddonRef.current && termRef.current) {
        try {
          fitAddonRef.current.fit();
          termRef.current.focus();
        } catch (e) {
          // ignore
        }
      }
    }, 50);

    const handleResize = () => {
      if (fitAddonRef.current) {
        try {
          fitAddonRef.current.fit();
        } catch (e) {}
      }
    };

    window.addEventListener('resize', handleResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, [isActive]);

  // Send Ctrl+C interrupt
  const handleSendInterrupt = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'input',
          sessionId,
          data: '\x03',
        })
      );
    }
    if (termRef.current) {
      termRef.current.focus();
    }
  };

  // Clear Terminal
  const handleClear = () => {
    if (termRef.current) {
      termRef.current.write('\x1b[2J\x1b[3J\x1b[H');
      termRef.current.clear();
      termRef.current.focus();
    }
  };

  const handleCopyWorkspace = () => {
    navigator.clipboard.writeText(workspaceDir);
    setCopiedWs(true);
    setTimeout(() => setCopiedWs(false), 2000);
  };

  const isRunning = sessionStatus === 'running';

  return (
    <div
      className={`h-full flex flex-col bg-stone-900 border border-stone-800 rounded-b-xl overflow-hidden ${
        isActive ? 'block' : 'hidden'
      }`}
    >
      {/* Session Toolbar */}
      <div className="px-4 py-2 bg-stone-950 border-b border-stone-800/80 flex items-center justify-between gap-3 text-xs">
        {/* Left: Status & Workspace info */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isRunning ? 'bg-emerald-500 animate-pulse' : 'bg-stone-500'
              }`}
            />
            <span className="font-semibold text-stone-200">
              {agentName}
            </span>
            <span className="font-mono text-[11px] text-stone-400 bg-stone-900 px-1.5 py-0.5 rounded border border-stone-800">
              PID: {session.pid || 'N/A'}
            </span>
          </div>

          <div className="h-3.5 w-px bg-stone-800" />

          {/* Workspace Path */}
          <div className="flex items-center gap-1 min-w-0 text-stone-400">
            <Folder className="w-3.5 h-3.5 text-stone-500 flex-shrink-0" />
            <span
              className="font-mono text-[11px] truncate max-w-[260px] text-stone-300"
              title={workspaceDir}
            >
              {workspaceDir}
            </span>
            <button
              type="button"
              onClick={handleCopyWorkspace}
              className="p-1 text-stone-500 hover:text-stone-300 transition-colors"
              title="Copy workspace path"
            >
              {copiedWs ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            </button>
          </div>

          <div className="h-3.5 w-px bg-stone-800" />

          {/* Synchronized MCP servers count pill OR Ollama model indicator */}
          {!isOllama ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMcpDropdown((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-orange-950/40 text-orange-400 border border-orange-800/60 font-mono text-[11px] hover:bg-orange-900/40 transition-colors"
                title="View synchronized MCP servers for this session"
              >
                <Cpu className="w-3 h-3 text-orange-400" />
                <span>{selectedServers.length} MCP servers</span>
                <ChevronDown className="w-3 h-3" />
              </button>

              {showMcpDropdown && (
                <div
                  className="absolute left-0 mt-1.5 w-64 p-2.5 rounded-lg bg-stone-900 border border-stone-800 shadow-xl z-30 text-stone-200"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between border-b border-stone-800 pb-1.5 mb-2">
                    <span className="font-semibold text-xs text-stone-300 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Synchronized MCP Servers
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowMcpDropdown(false)}
                      className="text-stone-500 hover:text-stone-300"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-[11px] text-stone-400 mb-1.5">
                    Target Config:{' '}
                    <code className="text-orange-400 font-mono">
                      {session.mcpConfigPath || (isClaude || isCopilot ? '.mcp.json' : '.agents/mcp_config.json')}
                    </code>
                  </div>

                  {selectedServers && selectedServers.length > 0 ? (
                    <ul className="space-y-1 max-h-36 overflow-y-auto">
                      {selectedServers.map((s: string) => (
                        <li
                          key={s}
                          className="flex items-center gap-1.5 text-xs text-stone-300 font-mono bg-stone-950/60 px-2 py-1 rounded"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          {s}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[11px] text-stone-500 italic">No MCP servers selected for this session</p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-950/40 text-emerald-400 border border-emerald-800/60 font-mono text-[11px]">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Model: {session.metadata?.model || session.args?.[1] || 'llama3.2'}</span>
            </div>
          )}

          {/* Antigravity Skip Permissions Tag */}
          {(session.args?.includes('--dangerously-skip-permissions') ||
            session.metadata?.dangerouslySkipPermissions) && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-950/40 text-orange-300 border border-orange-800/60 font-mono text-[10px]"
              title="Running with --dangerously-skip-permissions (auto-approves tool actions)"
            >
              <Sparkles className="w-2.5 h-2.5 text-orange-400" />
              skip-permissions
            </span>
          )}

          {/* Copilot Allow All Tools Tag */}
          {(session.args?.includes('--allow-all-tools') ||
            session.metadata?.allowAllTools) && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-950/40 text-indigo-300 border border-indigo-800/60 font-mono text-[10px]"
              title="Running with --allow-all-tools (auto-approves Copilot tool actions)"
            >
              <Sparkles className="w-2.5 h-2.5 text-indigo-400" />
              allow-all-tools
            </span>
          )}
        </div>

        {/* Right: Actions (Ctrl+C, Clear, Restart, Stop, Close) */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={handleSendInterrupt}
            className="px-2 py-1 rounded bg-stone-900 hover:bg-stone-800 text-stone-300 border border-stone-800 text-[11px] font-mono transition-colors"
            title="Send SIGINT (Ctrl+C)"
          >
            Ctrl+C
          </button>

          <button
            type="button"
            onClick={handleClear}
            className="p-1.5 rounded bg-stone-900 hover:bg-stone-800 text-stone-400 hover:text-stone-200 border border-stone-800 transition-colors"
            title="Clear terminal output"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onRestart(sessionId)}
            className="p-1.5 rounded bg-stone-900 hover:bg-stone-800 text-stone-400 hover:text-stone-200 border border-stone-800 transition-colors"
            title="Restart CLI process"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          {isRunning && (
            <button
              type="button"
              onClick={() => onStop(sessionId)}
              className="px-2.5 py-1 rounded bg-red-950/40 hover:bg-red-900/50 text-red-400 border border-red-800/60 font-medium text-xs flex items-center gap-1 transition-colors"
              title="Terminate CLI process"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop
            </button>
          )}

          <button
            type="button"
            onClick={() => onClose(sessionId)}
            className="p-1.5 text-stone-400 hover:text-stone-200 hover:bg-stone-800 rounded transition-colors ml-1"
            title="Close session tab"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Terminal View Container */}
      <div
        ref={containerRef}
        className="flex-1 w-full h-full p-2 bg-[#11100E] overflow-hidden"
        style={{ minHeight: '380px' }}
      />
    </div>
  );
};
