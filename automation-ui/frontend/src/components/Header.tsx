import React, { useState, useRef, useEffect } from 'react';
import {
  PlayCircle,
  Activity,
  Search,
  ShieldCheck,
  Terminal,
  Laptop,
  Power,
  AlertTriangle,
  ChevronDown,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
import type { PageId } from './Sidebar';
import type { Execution } from '../types';
import { ThemeToggle } from './ThemeToggle';
import { api } from '../api/client';

interface HeaderProps {
  currentPage: PageId;
  activeExecution: Execution | null;
  onNavigate: (page: PageId) => void;
  serverOnline: boolean;
  isTerminalOpen?: boolean;
  onToggleTerminal?: () => void;
  machineName?: string;
  username?: string;
  onExecuteTerminalCommand?: (command: string) => void;
  onActivateGodMode?: () => void;
}

const pageTitles: Record<PageId, { title: string; category: string; description: string }> = {
  dashboard: {
    title: 'Dashboard',
    category: 'Workspace',
    description: 'System health, suite discovery, and Playwright execution telemetry.',
  },
  'test-cases': {
    title: 'Test Cases',
    category: 'Testing',
    description: 'Dynamic test discovery parsed from Playwright spec files.',
  },
  utilities: {
    title: 'Utilities & Locators',
    category: 'Testing',
    description: 'Centralized Playwright locators, shared actions, and constants for automated tests.',
  },
  'api-flows': {
    title: 'API Flows Studio',
    category: 'Testing',
    description: 'Visual multi-step API integration chains passing dynamic state across endpoints.',
  },
  'comparison-tools': {
    title: 'Comparison Tools',
    category: 'Testing',
    description: 'Side-by-side comparison studio for JSON payloads, PDF documents, Excel spreadsheets, and UI screenshots.',
  },
  'file-uploads': {
    title: 'File Uploads & Assets Vault',
    category: 'Testing',
    description: 'Inspect, preview, and manage multi-format test templates, baseline PDFs, spreadsheets, and screenshots.',
  },
  'test-suites': {
    title: 'Test Suites',
    category: 'Testing',
    description: 'Manage suite definitions, worker concurrency, and retry policies.',
  },
  'browser-config': {
    title: 'Browser Configuration',
    category: 'Testing',
    description: 'Configure default browsers and test-specific browser assignments.',
  },
  'test-execution': {
    title: 'Execution Studio',
    category: 'Runner',
    description: 'Safe test runner with real-time log streaming and process controls.',
  },
  'execution-history': {
    title: 'Execution History',
    category: 'Workspace',
    description: 'Audit log of historical test runs, durations, and exit codes.',
  },
  reports: {
    title: 'Test Reports',
    category: 'Workspace',
    description: 'Direct sandboxed links to Playwright HTML, dashboards, and JUnit XML.',
  },
  'ai-agents': {
    title: 'AI Agent Workspace',
    category: 'Integrations',
    description: 'Orchestrate native Windows Claude Code and Google Antigravity CLIs with session-isolated MCP synchronization.',
  },
  'mcp-servers': {
    title: 'MCP Servers',
    category: 'Integrations',
    description: 'Configure and monitor Model Context Protocol servers, transport handshakes, and dynamic tool permissions.',
  },
  jenkins: {
    title: 'CI / Jenkins Studio',
    category: 'Execution',
    description: 'Trigger Jenkins builds, monitor remote pipelines & console logs, and run local CI stage simulations.',
  },
  'project-settings': {
    title: 'Project Settings',
    category: 'Configuration',
    description: 'Project metadata, notification preferences, and credential inspection.',
  },
  help: {
    title: 'Help & Documentation',
    category: 'Knowledge Base',
    description: 'Complete guide for Automation Studio UI, Playwright testing framework, and troubleshooting.',
  },
  godmode: {
    title: 'God Mode',
    category: 'Environment',
    description: 'Embedded full-scale Visual Studio Code workspace for deep automation development.',
  },
};

export const Header: React.FC<HeaderProps> = ({
  currentPage,
  activeExecution,
  onNavigate,
  serverOnline,
  isTerminalOpen = false,
  onToggleTerminal,
  machineName = '',
  username = '',
  onExecuteTerminalCommand,
  onActivateGodMode,
}) => {
  const meta = pageTitles[currentPage] || {
    title: 'Studio',
    category: 'Platform',
    description: '',
  };

  const [profileOpen, setProfileOpen] = useState(false);
  const [copiedMachine, setCopiedMachine] = useState(false);

  const [currentMachine, setCurrentMachine] = useState<string>(machineName);
  const [currentUser, setCurrentUser] = useState<string>(username);
  const displayMachine = machineName || currentMachine || 'Localhost';
  const displayUser = username || currentUser || 'Operator';
  const menuRef = useRef<HTMLDivElement>(null);

  // Hidden God Mode: 7 consecutive clicks on host machine name with 2s reset interval
  const godModeClicksRef = useRef(0);
  const godModeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (godModeTimerRef.current) {
        clearTimeout(godModeTimerRef.current);
      }
    };
  }, []);

  const handleHostMachineClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (godModeTimerRef.current) {
      clearTimeout(godModeTimerRef.current);
    }

    godModeClicksRef.current += 1;

    if (godModeClicksRef.current >= 7) {
      godModeClicksRef.current = 0;
      setProfileOpen(false);
      onActivateGodMode?.();
    } else {
      godModeTimerRef.current = setTimeout(() => {
        godModeClicksRef.current = 0;
      }, 2000);
    }
  };

  useEffect(() => {
    if (machineName) setCurrentMachine(machineName);
  }, [machineName]);

  useEffect(() => {
    if (username) setCurrentUser(username);
  }, [username]);

  useEffect(() => {
    api.getHealth()
      .then((h: any) => {
        if (h && (h.machineName || h.hostname)) {
          setCurrentMachine(h.machineName || h.hostname);
        }
        if (h && h.username) {
          setCurrentUser(h.username);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    if (profileOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [profileOpen]);

  const handleCopyMachineName = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (displayMachine) {
      navigator.clipboard.writeText(displayMachine);
      setCopiedMachine(true);
      setTimeout(() => setCopiedMachine(false), 2000);
    }
  };

  return (
    <header className="h-14 border-b border-border-subtle bg-header px-5 flex items-center justify-between shrink-0 sticky top-0 z-30 font-sans">
      {/* Left: Breadcrumbs & Page Metadata */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-text-muted">{meta.category}</span>
          <span className="text-border-subtle font-mono">/</span>
          <span className="font-semibold text-text-primary tracking-tight">{meta.title}</span>
        </div>
        <span className="hidden xl:inline-block w-px h-3.5 bg-border-subtle" />
        <span className="hidden xl:inline-block text-[11px] text-text-muted truncate max-w-md">
          {meta.description}
        </span>
      </div>

      {/* Center: Raycast-Style Quick Command / Search Bar Trigger */}
      <div className="hidden md:flex items-center flex-1 max-w-md mx-6">
        <button
          onClick={() => onNavigate('test-cases')}
          className="w-full flex items-center justify-between px-3 py-1.5 rounded-md bg-surface-2 border border-border-subtle hover:border-border-hover text-text-muted hover:text-text-secondary text-xs transition group"
        >
          <div className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-text-muted group-hover:text-text-secondary transition" />
            <span className="text-[11px]">Search tests, suites, specs...</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="kbd text-[10px]">/</span>
          </div>
        </button>
      </div>

      {/* Right: Theme Toggle, Terminal Toggle, Concurrency Lock Status & Execute Action */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Terminal Toggle Button */}
        {onToggleTerminal && (
          <button
            data-testid="header-terminal-btn"
            onClick={onToggleTerminal}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition cursor-pointer select-none ${
              isTerminalOpen
                ? 'bg-accent/15 border-accent text-accent shadow-xs'
                : 'bg-surface-2 border-border-subtle hover:border-border-hover text-text-secondary hover:text-text-primary'
            }`}
            title="Toggle Windows PowerShell Terminal (Ctrl+`)"
          >
            <Terminal className="w-3.5 h-3.5 text-accent" />
            <span className="hidden lg:inline font-mono">Terminal</span>
            <span
              className={`hidden sm:inline px-1 py-0.5 rounded text-[9px] font-mono leading-none ${
                isTerminalOpen ? 'bg-accent/20 text-accent' : 'bg-surface-3 text-text-muted'
              }`}
            >
              Ctrl+`
            </span>
          </button>
        )}

        {/* Theme Switcher */}
        <ThemeToggle />

        {/* Concurrency status indicator */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-2 border border-border-subtle text-[11px] font-mono">
          {activeExecution ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              <span className="text-amber-400 font-medium">RUNNING</span>
            </>
          ) : (
            <>
              <ShieldCheck className="w-3 h-3 text-emerald-400" />
              <span className="text-text-secondary">LOCK: IDLE</span>
            </>
          )}
        </div>

        {/* Active execution pill */}
        {activeExecution && (
          <button
            onClick={() => onNavigate('test-execution')}
            className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-accent-subtle border border-accent-border text-accent-hover text-xs font-medium hover:bg-accent-subtle/80 transition"
          >
            <Activity className="w-3.5 h-3.5 text-accent animate-spin" />
            <span className="font-mono text-[11px] hidden sm:inline">
              {activeExecution.suites.includes('all') ? 'All Suites' : activeExecution.suites.join(', ')}
            </span>
          </button>
        )}

        {/* Primary Action Button */}
        <button
          onClick={() => onNavigate('test-execution')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium transition shadow-sm"
        >
          <PlayCircle className="w-3.5 h-3.5" />
          <span>Execute Suite</span>
          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-black/25 text-white border border-white/25 inline-flex items-center justify-center leading-none select-none ml-0.5">
            R
          </span>
        </button>

        {/* Profile Button with Dropdown Menu */}
        <div className="relative" ref={menuRef}>
          <button
            data-testid="header-profile-btn"
            onClick={() => setProfileOpen((prev) => !prev)}
            className={`flex items-center gap-2 px-2 py-1.5 rounded-md border text-xs font-medium transition cursor-pointer select-none ${
              profileOpen
                ? 'bg-accent/15 border-accent text-accent shadow-xs'
                : 'bg-surface-2 border-border-subtle hover:border-border-hover text-text-secondary hover:text-text-primary'
            }`}
            title={`Host & Profile: ${displayUser} @ ${displayMachine}`}
            aria-label="User Profile & Host System Menu"
            aria-expanded={profileOpen}
          >
            {/* Avatar Pill */}
            <div className="w-5 h-5 rounded-full bg-linear-to-tr from-accent to-indigo-500 text-white flex items-center justify-center text-[10px] font-bold uppercase shadow-xs shrink-0">
              {displayUser ? displayUser.charAt(0).toUpperCase() : 'U'}
            </div>
            <span className="hidden md:inline text-xs font-medium text-text-primary truncate max-w-[90px]">
              {displayUser}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-text-muted transition-transform duration-150 ${
                profileOpen ? 'rotate-180 text-text-primary' : ''
              }`}
            />
          </button>

          {/* Profile Dropdown Menu */}
          {profileOpen && (
            <div
              data-testid="header-profile-menu"
              className="absolute right-0 top-full mt-2 w-72 rounded-xl bg-surface-1 border border-border-subtle shadow-elevated z-50 overflow-hidden font-sans"
            >
              {/* User Identity Header */}
              <div className="px-4 py-3 border-b border-border-subtle bg-surface-2/40">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-linear-to-tr from-accent to-indigo-500 text-white flex items-center justify-center text-sm font-bold uppercase shadow-xs shrink-0">
                    {displayUser ? displayUser.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-xs font-semibold text-text-primary truncate">
                        {displayUser}
                      </p>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        Online
                      </span>
                    </div>
                    <p className="text-[10px] text-text-muted">Local Operator</p>
                  </div>
                </div>
              </div>

              {/* Machine Name Menu Item */}
              <div className="p-2 border-b border-border-subtle">
                <div
                  data-testid="profile-machine-item"
                  className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-surface-2/60 border border-border-subtle text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-md bg-accent/10 border border-accent/20 flex items-center justify-center shrink-0">
                      <Laptop className="w-3.5 h-3.5 text-accent" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-text-muted block">
                        Host Machine
                      </span>
                      <span
                        data-testid="profile-machine-name"
                        onClick={handleHostMachineClick}
                        className="font-mono font-semibold text-text-primary text-xs truncate block cursor-pointer select-none"
                        title={displayMachine}
                      >
                        {displayMachine}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={handleCopyMachineName}
                    className="p-1 rounded hover:bg-surface-3 text-text-muted hover:text-text-primary transition cursor-pointer"
                    title="Copy machine name"
                  >
                    {copiedMachine ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Active Services Info */}
              <div className="px-3.5 py-2 text-[11px] text-text-muted space-y-1.5 border-b border-border-subtle bg-surface-1">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-text-secondary">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Automation UI
                  </span>
                  <span className="font-mono text-[10px] text-text-muted">Port {window.location.port}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-text-secondary">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                    Jenkins CI
                  </span>
                  <span className="font-mono text-[10px] text-text-muted">Windows Service</span>
                </div>
              </div>

              {/* Power Button Menu Item */}
              <div className="p-1.5">
                <button
                  data-testid="profile-power-btn"
                  onClick={() => {
                    setProfileOpen(false);
                    if (onExecuteTerminalCommand) {
                      onExecuteTerminalCommand('.\\stop-automation.bat');
                    }
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer group text-left"
                >
                  <div className="w-7 h-7 rounded-md bg-rose-500/15 border border-rose-500/25 flex items-center justify-center shrink-0 group-hover:bg-rose-500/25 transition">
                    <Power className="w-3.5 h-3.5 text-rose-400 group-hover:scale-110 transition-transform" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold block text-text-primary group-hover:text-rose-300">
                      Stop Automation & Jenkins
                    </span>
                    <span className="text-[10px] text-text-muted block truncate font-mono">
                      Opens terminal & runs .\stop-automation.bat
                    </span>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
