import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Terminal as TerminalIcon,
  Plus,
  X,
  Maximize2,
  Minimize2,
  Trash2,
  Eraser,
  Folder,
} from 'lucide-react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import { useTheme } from '../context/ThemeContext';
import { TerminalThemeToggle } from './TerminalThemeToggle';
import { api } from '../api/client';

interface TerminalTab {
  id: string;
  title: string;
  cwd: string;
  pid?: number;
  status: 'connecting' | 'connected' | 'exited' | 'error';
  exitCode?: number;
}

interface TerminalPanelProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCwd?: string;
  projectName?: string;
  commandToExecute?: string | null;
  onCommandExecuted?: () => void;
}

// Modern, crisp terminal font stack with Cascadia Code & Fira Code priority
const TERMINAL_FONT_FAMILY =
  "'Cascadia Code', 'Cascadia Mono', 'Fira Code', 'JetBrains Mono', Consolas, 'SF Mono', Menlo, Monaco, 'Courier New', monospace";

// Automation Studio Obsidian Warm Charcoal (Dark Mode - WCAG AAA compliant)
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

// Automation Studio Crisp Cream & Warm Deep Orange (Light Mode - WCAG AAA compliant)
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

const STORAGE_HEIGHT_KEY = 'studio_terminal_height';
const STORAGE_ACTIVE_TAB_KEY = 'studio_terminal_active_tab';
const DEFAULT_HEIGHT = 320;
const MIN_HEIGHT = 160;

export const TerminalPanel: React.FC<TerminalPanelProps> = ({
  isOpen,
  onClose,
  defaultCwd,
  projectName = 'My Project',
  commandToExecute,
  onCommandExecuted,
}) => {
  const { resolvedTheme, resolvedTerminalTheme } = useTheme();
  const isDark = (resolvedTerminalTheme || resolvedTheme) === 'dark';

  const [tabs, setTabs] = useState<TerminalTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string>(() => {
    return sessionStorage.getItem(STORAGE_ACTIVE_TAB_KEY) || '';
  });
  const [panelHeight, setPanelHeight] = useState<number>(() => {
    const saved = localStorage.getItem(STORAGE_HEIGHT_KEY);
    return saved ? Math.max(MIN_HEIGHT, parseInt(saved, 10)) : DEFAULT_HEIGHT;
  });
  const [isMaximized, setIsMaximized] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [wsConnected, setWsConnected] = useState<boolean>(false);

  // Map of active xterm instances and fit addons
  const terminalMapRef = useRef<Map<string, { term: Terminal; fitAddon: FitAddon; container: HTMLDivElement }>>(new Map());
  // Pending output buffers for sessions whose container has not yet attached to DOM
  const pendingBuffersRef = useRef<Map<string, string>>(new Map());
  const wsRef = useRef<WebSocket | null>(null);
  const dragStartYRef = useRef<number>(0);
  const dragStartHeightRef = useRef<number>(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pendingCommandRef = useRef<string | null>(null);

  // Sync activeTabId to sessionStorage
  useEffect(() => {
    if (activeTabId) {
      sessionStorage.setItem(STORAGE_ACTIVE_TAB_KEY, activeTabId);
    }
  }, [activeTabId]);

  // Helper to reliably stream a command + Enter to a PTY session
  const sendCommandToSession = useCallback(
    (sessionId: string, cmd: string) => {
      if (!sessionId || !cmd) return;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'input',
            sessionId,
            data: `${cmd}\r`,
          })
        );
        const entry = terminalMapRef.current.get(sessionId);
        if (entry && entry.term) {
          entry.term.focus();
        }
        onCommandExecuted?.();
      }
    },
    [onCommandExecuted]
  );

  // Dispatch commandToExecute when received
  useEffect(() => {
    if (!commandToExecute) return;
    pendingCommandRef.current = commandToExecute;

    // Case 1: WebSocket is open and active connected tab exists
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && activeTabId) {
      const activeTab = tabs.find((t) => t.id === activeTabId);
      if (activeTab && activeTab.status === 'connected') {
        const cmd = pendingCommandRef.current;
        pendingCommandRef.current = null;
        setTimeout(() => {
          sendCommandToSession(activeTabId, cmd);
        }, 150);
        return;
      }
    }

    // Case 2: WebSocket is open but active tab exited or no tabs
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      const activeTab = tabs.find((t) => t.id === activeTabId);
      if (!activeTab || activeTab.status === 'exited') {
        wsRef.current.send(
          JSON.stringify({
            type: 'create',
            cwd: defaultCwd,
            cols: 100,
            rows: 24,
            title: `PowerShell ${tabs.length + 1}`,
          })
        );
      }
    }
  }, [commandToExecute, activeTabId, tabs, defaultCwd, sendCommandToSession]);

  // Clear current terminal screen & scrollback
  const handleClearTerminal = useCallback(() => {
    if (!activeTabId) return;
    pendingBuffersRef.current.delete(activeTabId);
    const entry = terminalMapRef.current.get(activeTabId);
    if (entry) {
      // Clear viewport and scrollback in xterm immediately
      entry.term.write('\x1b[2J\x1b[3J\x1b[H');
      entry.term.clear();

      // Clear server-side buffer and send Clear-Host to PowerShell
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'clear',
            sessionId: activeTabId,
          })
        );
        wsRef.current.send(
          JSON.stringify({
            type: 'input',
            sessionId: activeTabId,
            data: 'Clear-Host\r',
          })
        );
      }
      entry.term.focus();
    }
  }, [activeTabId]);

  // Close / Delete a terminal session permanently
  const handleCloseTab = useCallback(
    (sessionId: string, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      if (!sessionId) return;

      // Clean up xterm instance and pending buffer
      const entry = terminalMapRef.current.get(sessionId);
      if (entry) {
        entry.term.dispose();
        terminalMapRef.current.delete(sessionId);
      }
      pendingBuffersRef.current.delete(sessionId);

      // Inform backend to permanently kill process
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'close',
            sessionId,
          })
        );
      }

      setTabs((prev) => {
        const remaining = prev.filter((t) => t.id !== sessionId);
        if (activeTabId === sessionId) {
          if (remaining.length > 0) {
            setActiveTabId(remaining[remaining.length - 1].id);
          } else {
            setActiveTabId('');
          }
        }
        return remaining;
      });
    },
    [activeTabId]
  );

  // Initialize and connect WebSocket with automatic reconnection to existing persistent sessions
  useEffect(() => {
    if (!isOpen) return;

    let isSubscribed = true;
    const wsUrl = api.getTerminalWsUrl();
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      if (!isSubscribed) return;
      setWsConnected(true);

      // On socket open, query backend for any existing active sessions
      ws.send(JSON.stringify({ type: 'list' }));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        const { type } = msg;

        // 1. Session listing received: reconnect to active sessions or spawn first if none exist
        if (type === 'sessions') {
          const backendSessions = msg.sessions || [];
          if (backendSessions.length > 0) {
            // Sessions already exist on the backend (e.g. from before page refresh)
            const restoredTabs: TerminalTab[] = backendSessions.map((s: any) => ({
              id: s.id,
              title: s.title || `PowerShell`,
              cwd: s.cwd,
              pid: s.pid,
              status: (s.status === 'exited' ? 'exited' : 'connected') as TerminalTab['status'],
              exitCode: s.exitCode,
            }));

            setTabs(restoredTabs);

            // Restore active tab from sessionStorage or pick the first
            const savedActive = sessionStorage.getItem(STORAGE_ACTIVE_TAB_KEY);
            const initialActive = restoredTabs.some((t) => t.id === savedActive)
              ? savedActive!
              : restoredTabs[0].id;
            setActiveTabId(initialActive);

            // Reattach each active session to subscribe to real-time I/O and replay buffer
            for (const s of restoredTabs) {
              ws.send(
                JSON.stringify({
                  type: 'attach',
                  sessionId: s.id,
                })
              );
            }

            if (pendingCommandRef.current) {
              const cmd = pendingCommandRef.current;
              pendingCommandRef.current = null;
              setTimeout(() => {
                sendCommandToSession(initialActive, cmd);
              }, 400);
            }
          } else {
            // No sessions running on backend; spawn the first default session
            ws.send(
              JSON.stringify({
                type: 'create',
                cwd: defaultCwd,
                cols: 100,
                rows: 24,
                title: 'PowerShell 1',
              })
            );
          }
        } else if (type === 'created') {
          const { session } = msg;
          setTabs((prev) => {
            const exists = prev.some((t) => t.id === session.id);
            if (exists) {
              return prev.map((t) =>
                t.id === session.id
                  ? { ...t, pid: session.pid, cwd: session.cwd, status: 'connected' }
                  : t
              );
            }
            return [
              ...prev,
              {
                id: session.id,
                title: session.title || `PowerShell ${prev.length + 1}`,
                cwd: session.cwd,
                pid: session.pid,
                status: 'connected',
              },
            ];
          });
          setActiveTabId(session.id);

          if (pendingCommandRef.current) {
            const cmd = pendingCommandRef.current;
            pendingCommandRef.current = null;
            setTimeout(() => {
              sendCommandToSession(session.id, cmd);
            }, 350);
          }
        } else if (type === 'attached') {
          const { session, buffer } = msg;
          setTabs((prev) =>
            prev.map((t) =>
              t.id === session.id
                ? {
                    ...t,
                    pid: session.pid,
                    cwd: session.cwd,
                    title: session.title || t.title,
                    status: (session.status === 'exited' ? 'exited' : 'connected') as TerminalTab['status'],
                    exitCode: session.exitCode,
                  }
                : t
            )
          );

          // Cache the latest replayed buffer so re-mounts / container switches never lose state
          if (buffer) {
            pendingBuffersRef.current.set(session.id, buffer);
          }

          // If xterm instance already attached to DOM, write replayed buffer
          const entry = terminalMapRef.current.get(session.id);
          if (entry && entry.term) {
            entry.term.reset();
            if (buffer) {
              entry.term.write(buffer);
            }
            entry.term.scrollToBottom();
          }

          // If this session is the active tab and there is a pending command waiting:
          if (pendingCommandRef.current && (session.id === activeTabId || tabs.length <= 1)) {
            const cmd = pendingCommandRef.current;
            pendingCommandRef.current = null;
            setTimeout(() => {
              sendCommandToSession(session.id, cmd);
            }, 300);
          }
        } else if (type === 'attach_failed') {
          console.warn('[TerminalWS] Failed to attach to session:', msg.sessionId, msg.reason);
          setTabs((prev) => prev.filter((t) => t.id !== msg.sessionId));
        } else if (type === 'output') {
          const { sessionId, data } = msg;
          const existing = pendingBuffersRef.current.get(sessionId) || '';
          pendingBuffersRef.current.set(sessionId, existing + data);

          const entry = terminalMapRef.current.get(sessionId);
          if (entry && entry.term) {
            entry.term.write(data);
          }
        } else if (type === 'exit') {
          const { sessionId, exitCode } = msg;
          const entry = terminalMapRef.current.get(sessionId);
          if (entry && entry.term) {
            entry.term.write(`\r\n\x1b[33m[Process completed with exit code ${exitCode}]\x1b[0m\r\n`);
          }
          setTabs((prev) =>
            prev.map((t) => (t.id === sessionId ? { ...t, status: 'exited', exitCode } : t))
          );
        } else if (type === 'closed') {
          const { sessionId } = msg;
          const entry = terminalMapRef.current.get(sessionId);
          if (entry) {
            entry.term.dispose();
            terminalMapRef.current.delete(sessionId);
          }
          pendingBuffersRef.current.delete(sessionId);
        } else if (type === 'error') {
          console.error('[TerminalWS] Error from server:', msg.message);
        }
      } catch (err) {
        console.error('[TerminalWS] Failed to parse message:', err);
      }
    };

    ws.onclose = () => {
      if (!isSubscribed) return;
      setWsConnected(false);
    };

    ws.onerror = (err) => {
      console.warn('[TerminalWS] Connection error:', err);
      setWsConnected(false);
    };

    return () => {
      isSubscribed = false;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    };
  }, [isOpen, defaultCwd]);

  // Create terminal instance when tab container attaches to DOM
  const attachTerminal = useCallback(
    (sessionId: string, container: HTMLDivElement | null) => {
      if (!container) return;

      // If already created and attached for this sessionId, just fit
      let entry = terminalMapRef.current.get(sessionId);
      if (entry && entry.container === container) {
        entry.fitAddon.fit();
        return;
      }

      // If reattaching or fresh creation:
      if (entry) {
        entry.term.dispose();
        terminalMapRef.current.delete(sessionId);
      }

      const activeTheme = isDark ? XTERM_DARK_THEME : XTERM_LIGHT_THEME;
      const term = new Terminal({
        cursorBlink: true,
        cursorStyle: 'block',
        fontFamily: TERMINAL_FONT_FAMILY,
        fontSize: 13.5,
        fontWeight: '400',
        fontWeightBold: '700',
        lineHeight: 1.35,
        letterSpacing: 0.3,
        theme: activeTheme,
        allowTransparency: false,
        scrollback: 5000,
        convertEol: true,
      });

      const fitAddon = new FitAddon();
      const webLinksAddon = new WebLinksAddon();

      term.loadAddon(fitAddon);
      term.loadAddon(webLinksAddon);
      term.open(container);

      // Replay any buffered output received prior to container mounting
      if (pendingBuffersRef.current.has(sessionId)) {
        const buffered = pendingBuffersRef.current.get(sessionId);
        if (buffered) {
          term.write(buffered);
        }
      }

      // Handle keyboard shortcuts inside terminal
      term.attachCustomKeyEventHandler((event: KeyboardEvent) => {
        // Ctrl+L inside terminal to clear screen
        if (event.ctrlKey && (event.key === 'l' || event.key === 'L') && event.type === 'keydown') {
          handleClearTerminal();
          return false;
        }
        // Allow reload shortcuts (Ctrl+R, Cmd+R, F5) to bubble to the browser so the refresh confirmation is triggered
        if (
          event.key === 'F5' ||
          ((event.ctrlKey || event.metaKey) && (event.key === 'r' || event.key === 'R'))
        ) {
          return false;
        }
        return true;
      });

      // Keystroke input: stream to backend persistent PTY process
      term.onData((data) => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'input',
              sessionId,
              data,
            })
          );
        }
      });

      // Resize event
      term.onResize(({ cols, rows }) => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'resize',
              sessionId,
              cols,
              rows,
            })
          );
        }
      });

      terminalMapRef.current.set(sessionId, { term, fitAddon, container });

      // Immediate fit & focus
      setTimeout(() => {
        try {
          fitAddon.fit();
          term.focus();
        } catch {}
      }, 50);
    },
    [isDark, handleClearTerminal]
  );

  // Update theme dynamically when theme context toggles
  useEffect(() => {
    const activeTheme = isDark ? XTERM_DARK_THEME : XTERM_LIGHT_THEME;
    const bgColor = isDark ? '#11100E' : '#ffffff';
    for (const [, entry] of terminalMapRef.current.entries()) {
      entry.term.options.theme = activeTheme;
      if (entry.container) {
        entry.container.style.backgroundColor = bgColor;
      }
    }
  }, [isDark]);

  // Fit all active terminals on height change or window resize
  const fitActiveTerminals = useCallback(() => {
    for (const [, entry] of terminalMapRef.current.entries()) {
      try {
        entry.fitAddon.fit();
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(fitActiveTerminals, 100);
    window.addEventListener('resize', fitActiveTerminals);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', fitActiveTerminals);
    };
  }, [isOpen, panelHeight, isMaximized, fitActiveTerminals]);

  // When active tab changes, focus the terminal
  useEffect(() => {
    if (!activeTabId) return;
    const entry = terminalMapRef.current.get(activeTabId);
    if (entry) {
      setTimeout(() => {
        try {
          entry.fitAddon.fit();
          entry.term.focus();
        } catch {}
      }, 50);
    }
  }, [activeTabId]);

  // Create a new terminal session
  const handleNewTerminal = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const nextNumber = tabs.length + 1;
    wsRef.current.send(
      JSON.stringify({
        type: 'create',
        cwd: defaultCwd,
        cols: 100,
        rows: 24,
        title: `PowerShell ${nextNumber}`,
      })
    );
  };

  // Mouse Drag to Resize Panel
  const handleMouseDownResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    dragStartYRef.current = e.clientY;
    dragStartHeightRef.current = panelHeight;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaY = dragStartYRef.current - moveEvent.clientY;
      const maxHeight = window.innerHeight * 0.85;
      const newHeight = Math.max(MIN_HEIGHT, Math.min(maxHeight, dragStartHeightRef.current + deltaY));
      setPanelHeight(newHeight);
      localStorage.setItem(STORAGE_HEIGHT_KEY, String(Math.round(newHeight)));
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      fitActiveTerminals();
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  if (!isOpen) return null;

  const currentTab = tabs.find((t) => t.id === activeTabId);

  return (
    <div
      ref={containerRef}
      style={{
        height: isMaximized ? 'calc(100vh - 120px)' : `${panelHeight}px`,
      }}
      className={`relative w-full border-t border-border-subtle flex flex-col z-20 shrink-0 shadow-2xl transition-[height] ${
        isDark ? 'bg-[#11100E]' : 'bg-[#ffffff]'
      } ${isDragging ? 'transition-none select-none' : 'duration-150'}`}
    >
      {/* Top Vertical Drag Resizer Bar */}
      <div
        onMouseDown={handleMouseDownResize}
        className="group absolute -top-1.5 left-0 right-0 h-3 cursor-row-resize z-30 flex items-center justify-center"
        title="Drag up or down to resize terminal"
      >
        <div className="w-16 h-1 rounded-full bg-border-subtle group-hover:bg-accent transition" />
      </div>

      {/* Terminal Top Control Bar */}
      <div className="h-10 bg-surface-1 border-b border-border-subtle px-3 flex items-center justify-between shrink-0 select-none">
        {/* Left: Tab Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 pr-2">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveTabId(tab.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-t-md text-xs font-mono transition cursor-pointer border-t-2 ${
                  isActive
                    ? isDark
                      ? 'bg-[#11100E] text-text-primary border-accent font-semibold shadow-xs'
                      : 'bg-white text-text-primary border-accent font-semibold shadow-xs'
                    : 'bg-surface-2 text-text-secondary border-transparent hover:text-text-primary hover:bg-surface-2/80 font-medium'
                }`}
                title={`Working Directory: ${tab.cwd || defaultCwd || 'Project Root'}`}
              >
                {/* Status Dot */}
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    tab.status === 'connected'
                      ? 'bg-emerald-500'
                      : tab.status === 'exited'
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                  }`}
                />
                <TerminalIcon className="w-3.5 h-3.5 text-accent shrink-0" />
                <span className="truncate max-w-[130px] font-medium">{tab.title}</span>
                <button
                  onClick={(e) => handleCloseTab(tab.id, e)}
                  className="p-0.5 rounded hover:bg-surface-3 text-text-secondary hover:text-rose-500 transition ml-0.5 cursor-pointer"
                  title="Close terminal session"
                  data-testid={`terminal-tab-close-${tab.id}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          {/* New Tab Button */}
          <button
            onClick={handleNewTerminal}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-medium text-text-primary bg-surface-2 hover:bg-surface-3 border border-border-subtle transition cursor-pointer"
            title="Open new PowerShell terminal tab"
            data-testid="terminal-new-tab-btn"
          >
            <Plus className="w-3.5 h-3.5 text-accent" />
            <span className="hidden sm:inline text-xs font-medium">New</span>
          </button>
        </div>

        {/* Center/Right: Metadata & Global Terminal Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Active Shell & Path Pill */}
          {currentTab && (
            <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-2 border border-border-subtle text-xs font-mono text-text-primary font-medium">
              <Folder className="w-3.5 h-3.5 text-accent shrink-0" />
              <span className="truncate max-w-[280px]" title={currentTab.cwd}>
                {projectName}: {currentTab.cwd ? currentTab.cwd.split('\\').pop() : 'Root'}
              </span>
            </div>
          )}

          {/* Connection status indicator */}
          <div
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-2 border border-border-subtle text-xs font-mono text-text-primary font-medium"
            title={wsConnected ? 'Backend PTY connected' : 'Connecting to local terminal...'}
          >
            <span
              className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-500' : 'bg-rose-500 animate-pulse'}`}
            />
            <span className="hidden md:inline">{wsConnected ? 'PowerShell' : 'Connecting...'}</span>
          </div>

          <div className="h-4 w-px bg-border-subtle" />

          {/* Dedicated Terminal Theme Switch Option */}
          <TerminalThemeToggle variant="compact" />

          <div className="h-4 w-px bg-border-subtle" />

          {/* Clear Terminal Screen Button */}
          <button
            onClick={handleClearTerminal}
            disabled={!activeTabId || tabs.length === 0}
            className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-2 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Clear Terminal Screen (Ctrl+L)"
            data-testid="terminal-clear-btn"
          >
            <Eraser className="w-4 h-4" />
          </button>

          {/* Delete / Kill Terminal Session Button */}
          <button
            onClick={() => handleCloseTab(activeTabId)}
            disabled={!activeTabId || tabs.length === 0}
            className="p-1.5 rounded-md text-text-secondary hover:text-rose-500 hover:bg-surface-2 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Delete Terminal Session (Kill Process)"
            data-testid="terminal-delete-btn"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          {/* Maximize / Restore Toggle */}
          <button
            onClick={() => setIsMaximized((prev) => !prev)}
            className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-2 transition cursor-pointer"
            title={isMaximized ? 'Restore Terminal Height' : 'Maximize Terminal'}
            data-testid="terminal-maximize-btn"
          >
            {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Close Panel Button */}
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-2 transition cursor-pointer"
            title="Hide Terminal Panel (Ctrl+`)"
            data-testid="terminal-close-panel-btn"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Terminal Viewports Container */}
      <div
        className={`flex-1 w-full min-h-0 overflow-hidden relative ${
          isDark ? 'bg-[#0d1117]' : 'bg-[#ffffff]'
        }`}
      >
        {tabs.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-text-secondary space-y-3 font-mono text-xs select-none">
            <TerminalIcon className="w-10 h-10 text-text-muted opacity-60" />
            <span className="text-text-primary font-medium text-sm">No active terminal sessions</span>
            <p className="text-text-secondary text-xs max-w-sm text-center">
              Launch a persistent Windows PowerShell session to run tests, git, and scripts.
            </p>
            <button
              onClick={handleNewTerminal}
              className="mt-2 px-3.5 py-1.5 rounded-md bg-accent text-white text-xs font-semibold hover:bg-accent-hover transition flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Launch PowerShell</span>
            </button>
          </div>
        ) : (
          tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                ref={(el) => attachTerminal(tab.id, el)}
                style={{
                  display: isActive ? 'block' : 'none',
                  width: '100%',
                  height: '100%',
                  backgroundColor: isDark ? '#0d1117' : '#ffffff',
                  padding: '8px 12px',
                  boxSizing: 'border-box',
                }}
                className="xterm-viewport-wrapper"
              />
            );
          })
        )}
      </div>
    </div>
  );
};
