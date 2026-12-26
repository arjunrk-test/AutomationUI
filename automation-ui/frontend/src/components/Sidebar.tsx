import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  FileCode2,
  FolderKanban,
  Globe,
  PlayCircle,
  History,
  FileBarChart2,
  Settings,
  Terminal,
  Wrench,
  Network,
  HelpCircle,
  Server,
  Cpu,
  Pin,
  GitCompare,
  FolderArchive,
  Bot,
} from 'lucide-react';
import type { Execution } from '../types';
import { pageToPath } from '../context/RouterContext';

export type PageId =
  | 'dashboard'
  | 'test-cases'
  | 'utilities'
  | 'api-flows'
  | 'comparison-tools'
  | 'file-uploads'
  | 'test-suites'
  | 'browser-config'
  | 'test-execution'
  | 'execution-history'
  | 'reports'
  | 'ai-agents'
  | 'mcp-servers'
  | 'jenkins'
  | 'project-settings'
  | 'help'
  | 'godmode';

interface SidebarProps {
  currentPage: PageId;
  onSelectPage: (page: PageId) => void;
  activeExecution: Execution | null;
  serverOnline: boolean;
  projectName?: string;
  isCollapsed?: boolean;
  onToggleCollapsed?: () => void;
  isTerminalOpen?: boolean;
  onToggleTerminal?: () => void;
}

interface NavSection {
  items: {
    id: PageId;
    label: string;
    icon: React.FC<{ className?: string }>;
  }[];
}

const navSections: NavSection[] = [
  {
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'execution-history', label: 'History & Audit', icon: History },
      { id: 'reports', label: 'Test Reports', icon: FileBarChart2 },
    ],
  },
  {
    items: [
      { id: 'test-cases', label: 'Test Cases', icon: FileCode2 },
      { id: 'utilities', label: 'Utilities & Locators', icon: Wrench },
      { id: 'api-flows', label: 'API Flows', icon: Network },
      { id: 'comparison-tools', label: 'Comparison Tools', icon: GitCompare },
      { id: 'file-uploads', label: 'File Uploads', icon: FolderArchive },
      { id: 'test-suites', label: 'Test Suites', icon: FolderKanban },
      { id: 'browser-config', label: 'Browser Plan', icon: Globe },
    ],
  },
  {
    items: [
      { id: 'ai-agents', label: 'AI Agent Workspace', icon: Bot },
      { id: 'mcp-servers', label: 'MCP Servers', icon: Cpu },
    ],
  },
  {
    items: [
      { id: 'test-execution', label: 'Runner Studio', icon: PlayCircle },
      { id: 'jenkins', label: 'CI / Jenkins', icon: Server },
      { id: 'project-settings', label: 'Settings', icon: Settings },
      { id: 'help', label: 'Help', icon: HelpCircle },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onSelectPage,
  activeExecution,
  serverOnline,
  projectName,
  isTerminalOpen = false,
  onToggleTerminal,
}) => {
  // Collapsed by default; expands on hover as an overlay
  const [isHovered, setIsHovered] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isExpanded = isPinned || isHovered;

  const handleMouseEnter = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
    }
    // 120ms grace period prevents jittering when cursor moves near edges
    leaveTimerRef.current = setTimeout(() => {
      setIsHovered(false);
    }, 120);
  };

  useEffect(() => {
    return () => {
      if (leaveTimerRef.current) {
        clearTimeout(leaveTimerRef.current);
      }
    };
  }, []);

  return (
    <div
      className={`relative shrink-0 h-screen select-none font-sans z-40 transition-all duration-200 ${
        isPinned ? 'w-60' : 'w-16'
      }`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <aside
        className={`absolute top-0 left-0 h-screen bg-sidebar border-r border-border-subtle flex flex-col z-40 transition-all duration-200 ease-in-out ${
          isExpanded
            ? 'w-60 shadow-2xl shadow-black/30'
            : 'w-16 shadow-none'
        }`}
      >
        {/* Workspace Switcher Header */}
        <div className="h-14 px-3.5 border-b border-border-subtle flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-md bg-surface-2 border border-border-subtle flex items-center justify-center text-accent shrink-0 shadow-sm">
              <Terminal className="w-4 h-4" />
            </div>

            {/* Title & details - smoothly visible when expanded */}
            <div
              className={`min-w-0 transition-all duration-200 ${
                isExpanded ? 'opacity-100 max-w-[150px]' : 'opacity-0 max-w-0 hidden'
              }`}
            >
              <div className="flex items-center gap-1.5 leading-none">
                <span className="text-xs font-semibold text-text-primary tracking-tight truncate">
                  {projectName || 'Automation'}
                </span>
                <span className="text-[9px] px-1 py-0.2 rounded bg-surface-2 text-text-muted border border-border-subtle font-mono">
                  Studio
                </span>
              </div>
              <div className="text-[10px] text-text-muted mt-1 truncate flex items-center gap-1">
                <span>playwright</span>
                <span className="text-border-subtle">/</span>
                <span className="text-text-secondary font-mono">localhost</span>
              </div>
            </div>
          </div>

          {/* Optional Pin button when expanded */}
          {isExpanded && (
            <button
              onClick={() => setIsPinned(!isPinned)}
              className={`p-1.5 rounded-md transition cursor-pointer shrink-0 ${
                isPinned
                  ? 'bg-accent/15 text-accent'
                  : 'text-text-muted hover:text-text-primary hover:bg-surface-2'
              }`}
              title={isPinned ? 'Unpin sidebar (hover-to-expand)' : 'Pin sidebar open'}
            >
              <Pin className={`w-3.5 h-3.5 ${isPinned ? 'rotate-45' : ''}`} />
            </button>
          )}
        </div>

        {/* Active Run Banner */}
        {activeExecution && (
          isExpanded ? (
            <div className="p-2.5 mx-2.5 my-2 rounded-md bg-accent-subtle/50 border border-accent-border/70 shrink-0">
              <a
                href={pageToPath('test-execution')}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                    e.preventDefault();
                    onSelectPage('test-execution');
                    if (!isPinned) setIsHovered(false);
                  }
                }}
                className="w-full flex items-center justify-between text-left group select-none cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 animate-ping" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-text-primary truncate">Running Suite</p>
                    <p className="text-[10px] text-text-secondary font-mono truncate">
                      {activeExecution.suites.includes('all') ? 'All Suites' : activeExecution.suites.join(', ')}
                    </p>
                  </div>
                </div>
                <span className="kbd text-[9px] text-accent font-mono ml-1">View</span>
              </a>
            </div>
          ) : (
            <div className="py-2 flex justify-center shrink-0">
              <a
                href={pageToPath('test-execution')}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                    e.preventDefault();
                    onSelectPage('test-execution');
                    if (!isPinned) setIsHovered(false);
                  }
                }}
                className="w-10 h-10 rounded-lg bg-accent-subtle/70 border border-accent-border flex items-center justify-center relative group cursor-pointer"
                title={`Running: ${activeExecution.suites.includes('all') ? 'All Suites' : activeExecution.suites.join(', ')}`}
              >
                <span className="w-3 h-3 rounded-full bg-emerald-400 animate-ping absolute" />
                <span className="w-2 h-2 rounded-full bg-emerald-500 relative" />
              </a>
            </div>
          )
        )}

        {/* Navigation Sections */}
        <nav className="p-2 flex-1 overflow-y-auto overflow-x-hidden min-h-0 space-y-1">
          {navSections.map((section, sIdx) => (
            <div key={sIdx} className="space-y-0.5">
              {/* Divider between sections */}
              {sIdx > 0 && (
                <div
                  className={
                    isExpanded
                      ? 'my-2 mx-2 border-t border-border-subtle/60'
                      : 'w-8 h-px bg-border-subtle/70 my-2 mx-auto'
                  }
                />
              )}

              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = currentPage === item.id;

                return (
                  <a
                    key={item.id}
                    href={pageToPath(item.id)}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                        e.preventDefault();
                        onSelectPage(item.id);
                        if (!isPinned) setIsHovered(false);
                      }
                    }}
                    title={!isExpanded ? item.label : undefined}
                    className={`flex items-center h-10 rounded-lg text-xs font-semibold select-none cursor-pointer transition-all duration-150 relative group ${
                      isActive
                        ? 'bg-accent text-white shadow-sm ring-1 ring-accent/30'
                        : 'text-text-secondary hover:text-text-primary hover:bg-surface-2/70 border border-transparent font-medium'
                    } ${
                      isExpanded
                        ? 'w-full px-2.5 justify-start'
                        : 'w-10 mx-auto justify-center'
                    }`}
                  >
                    {/* Centered Icon Container */}
                    <div className={`flex items-center justify-center shrink-0 ${isExpanded ? 'w-5 h-5 mr-2.5' : 'w-5 h-5'}`}>
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          isActive ? 'text-white' : 'text-text-muted group-hover:text-text-primary'
                        }`}
                      />
                    </div>

                    {/* Label (smoothly visible in expanded overlay) */}
                    {isExpanded && (
                      <span className="truncate flex-1 min-w-0">
                        {item.label}
                      </span>
                    )}

                    {/* Active Running Pulse Dot */}
                    {item.id === 'test-execution' && activeExecution && (
                      <span
                        className={`w-2 h-2 rounded-full ${isActive ? 'bg-white ring-1 ring-accent' : 'bg-amber-400'} animate-pulse shrink-0 ${
                          isExpanded ? 'ml-auto' : 'absolute top-1.5 right-1.5'
                        }`}
                        title="Execution running"
                      />
                    )}
                  </a>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Terminal Quick Toggle Button */}
        {onToggleTerminal && (
          <div className="px-2 py-1.5 border-t border-border-subtle/70">
            <button
              data-testid="sidebar-terminal-btn"
              onClick={onToggleTerminal}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                isTerminalOpen
                  ? 'bg-accent/15 text-accent border border-accent/30 font-semibold'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
              }`}
              title="Toggle Windows PowerShell Terminal (Ctrl+`)"
            >
              <div className="w-5 h-5 flex items-center justify-center shrink-0">
                <Terminal
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isTerminalOpen ? 'text-accent' : 'text-text-muted'
                  }`}
                />
              </div>
              {isExpanded && (
                <>
                  <span className="truncate flex-1 text-left font-mono">Terminal</span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-surface-3 text-text-muted">
                    Ctrl+`
                  </span>
                </>
              )}
            </button>
          </div>
        )}

        {/* System Status Footer */}
        {isExpanded ? (
          <div className="p-3 border-t border-border-subtle bg-sidebar flex items-center justify-between text-xs shrink-0 mt-auto h-12">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  serverOnline ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
              <span className="text-[11px] font-mono text-text-secondary truncate">
                {serverOnline ? window.location.host : 'Offline'}
              </span>
            </div>
            <span className="text-[10px] font-mono text-text-muted shrink-0">
              Automation Studio
            </span>
          </div>
        ) : (
          <div
            className="p-2 border-t border-border-subtle bg-sidebar flex items-center justify-center text-xs shrink-0 mt-auto h-12"
            title={serverOnline ? `Backend Online (${window.location.host})` : 'Backend Offline'}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                serverOnline ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            />
          </div>
        )}
      </aside>
    </div>
  );
};
