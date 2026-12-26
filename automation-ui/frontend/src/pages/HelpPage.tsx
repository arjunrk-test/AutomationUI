import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Search,
  BookOpen,
  HelpCircle,
  Terminal,
  Copy,
  Check,
  ChevronRight,
  ChevronDown,
  Layers,
  Globe,
  Wrench,
  Video,
  Network,
  GitCompare,
  FileText,
  FileSpreadsheet,
  Image,
  Braces,
  Split,
  Eye,
  Sliders,
  Code2,
  FileCode2,
  ShieldCheck,
  AlertTriangle,
  Info,
  CheckCircle2,
  Play,
  ArrowRight,
  Sparkles,
  FolderKanban,
  FileBarChart2,
  History,
  Settings,
  Mail,
  Send,
  ExternalLink,
  Laptop,
  Server,
  Workflow,
  PlayCircle,
  Lock,
  Timer,
  Activity,
  Hash,
  SlidersHorizontal,
  Clock,
  XCircle,
  Maximize2,
  Minimize2,
  Trash2,
  Eraser,
  Folder,
  Plus,
  X,
  RefreshCw,
  Power,
} from 'lucide-react';
import { useToast } from '../components/Toast';

interface SubSection {
  number: string;
  title: string;
  content: React.ReactNode;
}

interface DocSection {
  number: string;
  title: string;
  category: string;
  icon: React.FC<{ className?: string }>;
  subsections: SubSection[];
}

interface TruncatedTreeLabelProps {
  text: string;
  className?: string;
  prefixBadge?: React.ReactNode;
}

const TruncatedTreeLabel: React.FC<TruncatedTreeLabelProps> = ({
  text,
  className = '',
  prefixBadge,
}) => {
  const spanRef = React.useRef<HTMLSpanElement>(null);
  const [isTruncated, setIsTruncated] = React.useState(false);
  const [isOpen, setIsOpen] = React.useState(false);
  const [coords, setCoords] = React.useState<{ top: number; left: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    placeAbove: true,
  });

  const handleMouseEnter = () => {
    if (!spanRef.current) return;
    const el = spanRef.current;
    // An element has ellipsis if its scrollWidth exceeds its visible clientWidth
    const hasEllipsis = el.scrollWidth > el.clientWidth + 1;
    setIsTruncated(hasEllipsis);

    if (hasEllipsis) {
      const rect = el.getBoundingClientRect();
      const placeAbove = rect.top > 45;
      setCoords({
        top: placeAbove ? rect.top - 6 : rect.bottom + 6,
        left: Math.max(16, Math.min(rect.left, window.innerWidth - 360)),
        placeAbove,
      });
      setIsOpen(true);
    }
  };

  const handleMouseLeave = () => {
    setIsOpen(false);
  };

  React.useEffect(() => {
    if (!isOpen) return;
    const handleScroll = () => setIsOpen(false);
    window.addEventListener('scroll', handleScroll, true);
    return () => window.removeEventListener('scroll', handleScroll, true);
  }, [isOpen]);

  return (
    <div
      className="flex items-center gap-1.5 min-w-0 flex-1 relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {prefixBadge}
      <span
        ref={spanRef}
        className={`truncate min-w-0 flex-1 ${className}`}
      >
        {text}
      </span>

      {isTruncated && isOpen && (
        <div
          role="tooltip"
          className={`fixed z-50 px-2.5 py-1.5 rounded-md bg-surface-1 dark:bg-surface-2 border border-border-subtle text-text-primary text-[11px] leading-snug shadow-dropdown pointer-events-none max-w-sm whitespace-normal break-words font-sans transition-opacity duration-150 ring-1 ring-border-subtle/50 ${
            coords.placeAbove ? '-translate-y-full' : ''
          }`}
          style={{
            top: `${coords.top}px`,
            left: `${coords.left}px`,
          }}
        >
          {text}
        </div>
      )}
    </div>
  );
};

interface CodeSnippetProps {
  code?: string;
  children?: string;
  language?: string;
  className?: string;
}

const CodeSnippet: React.FC<CodeSnippetProps> = ({ code, children, language = 'javascript', className = '' }) => {
  const [copied, setCopied] = useState(false);
  const rawCode = (code || children || '').trim();

  const handleCopyCode = () => {
    navigator.clipboard.writeText(rawCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`relative rounded-lg border border-border-subtle bg-[#0c0e12] overflow-hidden my-2.5 shadow-sm group ${className}`}>
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#161b22] border-b border-border-subtle text-[11px] font-mono text-text-muted select-none">
        <span className="uppercase text-[10px] tracking-wider text-accent font-semibold font-mono">
          {language}
        </span>
        <button
          onClick={handleCopyCode}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-[10px] font-mono transition cursor-pointer"
          title="Copy snippet"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-accent" />}
          <span>{copied ? 'Copied' : 'Copy Code'}</span>
        </button>
      </div>
      <pre className="p-3.5 font-mono text-[11px] text-[#c9d1d9] leading-relaxed overflow-x-auto select-text whitespace-pre block font-normal">
        <code>{rawCode}</code>
      </pre>
    </div>
  );
};

export const HelpPage: React.FC = () => {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [activeNumber, setActiveNumber] = useState('1.1');
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    '1.0': true,
    '2.0': true,
    '3.0': true,
    '4.0': true,
    '5.0': true,
    '6.0': true,
    '7.0': true,
  });
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(id);
    setTimeout(() => setCopiedCode(null), 2000);
    toast('Copied to clipboard', 'info');
  };

  const pageContainerRef = useRef<HTMLDivElement>(null);
  const isProgrammaticScrollRef = useRef(false);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toggleSection = (sectionNum: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [sectionNum]: !prev[sectionNum],
    }));
  };

  const scrollToSubSection = useCallback((num: string) => {
    setActiveNumber(num);
    isProgrammaticScrollRef.current = true;
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }
    scrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 800);

    const element = document.getElementById(`sub-${num}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Scroll Spy: Synchronize left navigation highlight when the right content is scrolled
  useEffect(() => {
    const scrollContainer = pageContainerRef.current?.closest('main') || window;
    let rafId: number | null = null;

    const handleScroll = () => {
      if (isProgrammaticScrollRef.current) return;

      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;

        const subElements = Array.from(
          document.querySelectorAll<HTMLElement>('[id^="sub-"]')
        );
        if (subElements.length === 0) return;

        // Check if user has reached the bottom of the scroll container
        let isAtBottom = false;
        if (scrollContainer instanceof HTMLElement) {
          const scrollBottom =
            scrollContainer.scrollHeight -
            scrollContainer.scrollTop -
            scrollContainer.clientHeight;
          isAtBottom = scrollBottom <= 40;
        } else {
          const docEl = document.documentElement;
          const scrollBottom =
            docEl.scrollHeight - window.scrollY - window.innerHeight;
          isAtBottom = scrollBottom <= 40;
        }

        if (isAtBottom) {
          const lastEl = subElements[subElements.length - 1];
          const lastNum = lastEl.id.replace('sub-', '');
          setActiveNumber((prev) => {
            if (prev !== lastNum) {
              const parentSec = lastNum.split('.')[0] + '.0';
              setExpandedSections((exp) =>
                exp[parentSec] === false ? { ...exp, [parentSec]: true } : exp
              );
              return lastNum;
            }
            return prev;
          });
          return;
        }

        // Determine current reading line offset relative to container
        let containerTop = 0;
        if (scrollContainer instanceof HTMLElement) {
          containerTop = scrollContainer.getBoundingClientRect().top;
        }

        // Reading line: 140px below the container top
        const readingLine = containerTop + 140;

        let currentActive: string | null = null;
        for (const el of subElements) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= readingLine) {
            currentActive = el.id.replace('sub-', '');
          } else {
            break;
          }
        }

        if (!currentActive && subElements.length > 0) {
          currentActive = subElements[0].id.replace('sub-', '');
        }

        if (currentActive) {
          setActiveNumber((prev) => {
            if (prev !== currentActive) {
              const parentSec = currentActive.split('.')[0] + '.0';
              setExpandedSections((exp) =>
                exp[parentSec] === false ? { ...exp, [parentSec]: true } : exp
              );
              return currentActive;
            }
            return prev;
          });
        }
      });
    };

    scrollContainer.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      scrollContainer.removeEventListener('scroll', handleScroll);
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    };
  }, []);

  // Keep active sidebar TOC item visible within the left navigation panel
  useEffect(() => {
    if (!activeNumber) return;
    const activeTocBtn = document.getElementById(`toc-${activeNumber}`);
    if (activeTocBtn) {
      activeTocBtn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [activeNumber]);

  const docSections: DocSection[] = useMemo(
    () => [
      {
        number: '1.0',
        title: 'Getting Started & Architecture Overview',
        category: 'Getting Started',
        icon: Layers,
        subsections: [
          {
            number: '1.1',
            title: 'System Architecture & Stack',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  <strong>Automation Studio</strong> is an enterprise test automation platform pairing a modern
                  developer-grade React management studio with an established Playwright JavaScript testing framework.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3 rounded-md bg-surface-2/60 border border-border-subtle space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-text-primary">
                      <Laptop className="w-3.5 h-3.5 text-accent" />
                      <span>Studio Frontend</span>
                    </div>
                    <p className="text-[11px] text-text-secondary">
                      React 18 + Vite + Tailwind CSS. Provides test case AST discovery, in-studio Monaco editor, live log streaming via SSE, locator builders, and integrated terminal dock.
                    </p>
                  </div>
                  <div className="p-3 rounded-md bg-surface-2/60 border border-border-subtle space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-text-primary">
                      <Server className="w-3.5 h-3.5 text-accent" />
                      <span>Backend API</span>
                    </div>
                    <p className="text-[11px] text-text-secondary">
                      Express.js on <code>127.0.0.1:20000</code>. Sandboxed file system access, single-run execution lock, external IDE launcher, and CodeGen recorder child process manager.
                    </p>
                  </div>
                  <div className="p-3 rounded-md bg-surface-2/60 border border-border-subtle space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-text-primary">
                      <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                      <span>ConPTY Terminal</span>
                    </div>
                    <p className="text-[11px] text-text-secondary">
                      Native Windows PowerShell via <code>node-pty</code> ConPTY bridge and WebSockets (<code>/api/terminal/ws</code>). High-contrast xterm.js 5+ interactive shell with multi-tab concurrency.
                    </p>
                  </div>
                  <div className="p-3 rounded-md bg-surface-2/60 border border-border-subtle space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-text-primary">
                      <Sparkles className="w-3.5 h-3.5 text-accent" />
                      <span>Playwright Framework</span>
                    </div>
                    <p className="text-[11px] text-text-secondary">
                      JavaScript (ES modules) running tests in real Google Chrome & Microsoft Edge browsers. Includes HTML reports, Teams webhooks, and automated email charts.
                    </p>
                  </div>
                </div>
              </div>
            ),
          },
          {
            number: '1.2',
            title: 'Launching via start-automation.bat',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  To launch the entire platform (backend, frontend build, and web browser), simply double-click <code>start-automation.bat</code> in the project root or run from PowerShell:
                </p>
                <div className="p-2.5 rounded bg-[#0c0e12] border border-border-subtle font-mono text-[11px] text-[#c9d1d9] flex items-center justify-between">
                  <span>.\start-automation.bat</span>
                  <button
                    onClick={() => handleCopy('.\\start-automation.bat', 'cmd-start')}
                    className="hover:text-text-primary text-text-muted transition"
                    title="Copy command"
                  >
                    {copiedCode === 'cmd-start' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle text-xs text-text-secondary space-y-1.5">
                  <div className="font-semibold text-text-primary flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>What the launcher does automatically:</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-[11px] pl-1">
                    <li>Validates that Node.js 20.12+ and npm are installed.</li>
                    <li>Checks and installs project and UI dependencies if missing.</li>
                    <li>Compiles the production React application with Vite.</li>
                    <li>Spawns the local backend server on <code>http://127.0.0.1:20000</code>.</li>
                    <li>Automatically launches your default browser directly into the Automation Studio!</li>
                  </ol>
                </div>
              </div>
            ),
          },
          {
            number: '1.3',
            title: 'Editor Shortcuts & Input Safety',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  To eliminate typing conflicts when writing test code, locators, or API requests, single-key menu shortcuts have been disabled. Navigation is purely mouse-driven via the persistent sidebar.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                    <span className="text-text-secondary">Save Current File (Monaco Editor)</span>
                    <kbd className="kbd text-[10px]">Ctrl + S / Cmd + S</kbd>
                  </div>
                  <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                    <span className="text-text-secondary">Toggle Integrated Terminal</span>
                    <kbd className="kbd text-[10px] text-accent">Ctrl + ` / Cmd + `</kbd>
                  </div>
                  <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                    <span className="text-text-secondary">Clear Terminal Screen & Buffer</span>
                    <kbd className="kbd text-[10px]">Ctrl + L</kbd>
                  </div>
                  <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                    <span className="text-text-secondary">Close Open Modals / Overlays</span>
                    <kbd className="kbd text-[10px]">Escape</kbd>
                  </div>
                </div>
              </div>
            ),
          },
          {
            number: '1.4',
            title: 'Windows Lifecycle Management: Automatic Startup, Process Supervision & Shutdown (6-Step Guide)',
            content: (
              <div className="space-y-5">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Automation Studio features a comprehensive native Windows lifecycle management system designed for enterprise desktop workstations. It provides automatic startup at user logon via <strong>Windows Task Scheduler</strong>, zero-downtime background process supervision with automated crash recovery, and clean, coordinated shutdown of both localhost web services and the <strong>Jenkins CI</strong> Windows service.
                </p>

                {/* Architecture Overview Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3 rounded-md bg-surface-2/60 border border-border-subtle space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-accent">
                      <Clock className="w-3.5 h-3.5 text-accent" />
                      <span>Interactive Logon Trigger</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Task Scheduler executes exclusively <em>after</em> the interactive Windows user logs in (never before login or as SYSTEM). Runs with highest privileges to manage system services without boot UAC prompts.
                    </p>
                  </div>

                  <div className="p-3 rounded-md bg-surface-2/60 border border-border-subtle space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-emerald-400">
                      <Activity className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Detached Supervisor</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Spawned via WMI to detach from calling terminal/Job Objects. Owns the Node.js process, maintains isolated stdout/stderr streams, and enforces a 5s cooldown restart policy (max 5 restarts in 10 minutes).
                    </p>
                  </div>

                  <div className="p-3 rounded-md bg-surface-2/60 border border-border-subtle space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-sky-400">
                      <Server className="w-3.5 h-3.5 text-sky-400" />
                      <span>Health Poller & Browser</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Polls <code>/api/health</code> until <code>status: ok</code> before opening the default browser. The browser opens <strong>only once</strong> upon initial launch and is never reopened during supervisor crash recovery.
                    </p>
                  </div>

                  <div className="p-3 rounded-md bg-surface-2/60 border border-border-subtle space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-rose-400">
                      <Power className="w-3.5 h-3.5 text-rose-400" />
                      <span>Coordinated Shutdown</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Signals intentional termination via <code>shutdown.signal</code>, safely terminates only verified Studio processes, stops the supervisor, halts the Jenkins service, and logs a verified summary.
                    </p>
                  </div>
                </div>

                {/* Step-by-Step 6 Installation and Verification Steps */}
                <div className="space-y-4 pt-1">
                  <div className="font-semibold text-xs text-text-primary uppercase tracking-wider flex items-center gap-2 border-b border-border-subtle pb-2">
                    <Layers className="w-3.5 h-3.5 text-accent" />
                    <span>Step-by-Step Installation, Testing & Verification Guide (6 Steps)</span>
                  </div>

                  {/* Step 1 */}
                  <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-xs text-text-primary">
                        <span className="w-5 h-5 rounded-full bg-accent/15 text-accent flex items-center justify-center font-mono text-[11px]">1</span>
                        <span>Install Windows Auto-Startup Task</span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-accent/10 text-accent border border-accent/20">Task Scheduler Setup</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Registers the <code>AutomationStudioStartup</code> scheduled task in Windows Task Scheduler. The task is configured with trigger <code>AtLogon</code> for the current interactive Windows user (not as SYSTEM and not before login), with <code>HighestAvailable</code> runlevel to manage Jenkins services.
                    </p>
                    <CodeSnippet language="powershell">
{`# Run from framework root (prompts for Windows Administrator UAC elevation if not already elevated)
powershell -ExecutionPolicy Bypass -File ".\\scripts\\install-startup-task.ps1"`}
                    </CodeSnippet>
                    <div className="p-2.5 rounded bg-surface-3/50 border border-border-subtle/60 text-[11px] font-mono text-emerald-400 space-y-0.5">
                      <div>[OK] Task &apos;AutomationStudioStartup&apos; successfully registered in Windows Task Scheduler!</div>
                      <div>[OK] State: Ready</div>
                      <div className="text-text-secondary">Automation Studio will now launch automatically each time your user logs in.</div>
                    </div>
                  </div>

                  {/* Step 2 */}
                  <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-xs text-text-primary">
                        <span className="w-5 h-5 rounded-full bg-accent/15 text-accent flex items-center justify-center font-mono text-[11px]">2</span>
                        <span>Verify Task in Windows Task Scheduler</span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-sky-500/10 text-sky-400 border border-sky-500/20">Verification</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Confirm that the scheduled task exists, is active (<code>Ready</code>), and has the correct interactive logon trigger and elevated execution settings:
                    </p>
                    <CodeSnippet language="powershell">
{`# 1. Query registered task state and metadata
Get-ScheduledTask -TaskName "AutomationStudioStartup" | Format-List TaskName, State, Author

# 2. Inspect the Logon trigger
(Get-ScheduledTask -TaskName "AutomationStudioStartup").Triggers

# 3. Inspect principal privileges (RunLevel: HighestAvailable, LogonType: Interactive)
(Get-ScheduledTask -TaskName "AutomationStudioStartup").Principal`}
                    </CodeSnippet>
                    <p className="text-[11px] text-text-muted">
                      Alternatively, press <kbd className="px-1 py-0.5 rounded bg-surface-3 font-mono text-[10px]">Win + R</kbd>, type <code>taskschd.msc</code>, and view <strong>AutomationStudioStartup</strong> in the Task Scheduler Library.
                    </p>
                  </div>

                  {/* Step 3 */}
                  <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-xs text-text-primary">
                        <span className="w-5 h-5 rounded-full bg-accent/15 text-accent flex items-center justify-center font-mono text-[11px]">3</span>
                        <span>Test Manual Startup (start-automation.bat)</span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Startup Test</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Execute <code>start-automation.bat</code> manually on demand from Command Prompt, PowerShell, or by double-clicking in File Explorer:
                    </p>
                    <CodeSnippet language="powershell">
{`.\\start-automation.bat`}
                    </CodeSnippet>
                    <div className="p-2.5 rounded bg-surface-3/50 border border-border-subtle/60 text-[11px] text-text-secondary space-y-1">
                      <div className="font-semibold text-text-primary flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>What happens during manual startup:</span>
                      </div>
                      <ul className="list-disc list-inside space-y-0.5 pl-1 text-[11px]">
                        <li>Validates Node.js (v18+) and npm in system PATH.</li>
                        <li>Checks and installs framework root and backend <code>node_modules</code> if missing.</li>
                        <li>Verifies production bundle in <code>automation-ui/frontend/dist</code>.</li>
                        <li>Checks Jenkins Windows service: starts it if stopped and polls until <strong>RUNNING</strong>.</li>
                        <li>Spawns <code>scripts/backend-supervisor.ps1</code> detached via WMI (independent of terminal).</li>
                        <li>Polls <code>http://127.0.0.1:20000/api/health</code> until status is <strong>ok</strong>.</li>
                        <li>Opens the default web browser to <code>http://127.0.0.1:20000</code>.</li>
                        <li>CMD window closes after 3 seconds, leaving the backend running silently supervised in the background.</li>
                        <li><em>Duplicate prevention:</em> If already running and healthy, it skips spawning duplicate instances.</li>
                      </ul>
                    </div>
                  </div>

                  {/* Step 4 */}
                  <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-xs text-text-primary">
                        <span className="w-5 h-5 rounded-full bg-accent/15 text-accent flex items-center justify-center font-mono text-[11px]">4</span>
                        <span>Test Crash Recovery (Supervisor Resilience)</span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/10 text-amber-400 border border-amber-500/20">Resilience Test</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Verify that the PowerShell supervisor automatically detects backend process termination and restarts the server without reopening the browser:
                    </p>
                    <CodeSnippet language="powershell">
{`# 1. Inspect the currently tracked backend process ID
Get-Content "$env:TEMP\\AutomationStudio\\backend.pid"

# 2. Simulate an abrupt backend crash by forcibly killing the process
Stop-Process -Id (Get-Content "$env:TEMP\\AutomationStudio\\backend.pid") -Force

# 3. Stream supervisor lifecycle logs to witness real-time recovery
Get-Content "$env:TEMP\\AutomationStudio\\supervisor.log" -Tail 10 -Wait`}
                    </CodeSnippet>
                    <div className="p-2.5 rounded bg-surface-3/50 border border-border-subtle/60 text-[11px] space-y-1">
                      <div className="font-semibold text-text-primary flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-amber-400" />
                        <span>Supervisor Restart Policy & Behavior:</span>
                      </div>
                      <ul className="list-disc list-inside space-y-0.5 text-text-secondary pl-1">
                        <li><strong>Crash Detection:</strong> Catches unexpected exit immediately and logs <code>[WARN] Unexpected crash detected</code>.</li>
                        <li><strong>5-Second Cooldown:</strong> Waits 5 seconds before restarting to prevent rapid spin-loops.</li>
                        <li><strong>Automatic Recovery:</strong> Starts a new Node.js process and writes updated PID to <code>backend.pid</code>.</li>
                        <li><strong>Health Verification:</strong> Polls <code>/api/health</code> until <code>status: ok</code>.</li>
                        <li><strong>Input/Browser Safety:</strong> <em>Does NOT reopen the web browser</em> during crash recovery.</li>
                        <li><strong>Throttling Threshold:</strong> Maximum <strong>5 unexpected crashes within 10 minutes</strong>. If exceeded, halts automatically to safeguard machine resources.</li>
                      </ul>
                    </div>
                  </div>

                  {/* Step 5 */}
                  <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-xs text-rose-400">
                        <span className="w-5 h-5 rounded-full bg-rose-500/15 text-rose-400 flex items-center justify-center font-mono text-[11px]">5</span>
                        <span>Test Clean Shutdown (stop-automation.bat)</span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-rose-500/10 text-rose-400 border border-rose-500/20">Shutdown Test</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Execute <code>stop-automation.bat</code> from Command Prompt, PowerShell, or click <strong>Stop Automation & Jenkins</strong> in the web UI header profile menu:
                    </p>
                    <CodeSnippet language="powershell">
{`.\\stop-automation.bat`}
                    </CodeSnippet>
                    <div className="p-2.5 rounded bg-surface-3/50 border border-border-subtle/60 text-[11px] space-y-1">
                      <div className="font-semibold text-text-primary flex items-center gap-1.5">
                        <Power className="w-3.5 h-3.5 text-rose-400" />
                        <span>Strict Shutdown Order & Safety Guarantees:</span>
                      </div>
                      <ol className="list-decimal list-inside space-y-0.5 text-text-secondary pl-1">
                        <li><strong>Signal Intentional Shutdown:</strong> Creates <code>%TEMP%\\AutomationStudio\\shutdown.signal</code> so supervisor knows NOT to restart.</li>
                        <li><strong>Stop Backend:</strong> Terminates tracked Node.js server (PID verified against command line <code>server.js</code>).</li>
                        <li><strong>Supervisor Exits:</strong> Supervisor detects signal file and exits cleanly with code 0.</li>
                        <li><strong>Stop Jenkins Service:</strong> Stops Windows Jenkins service (<code>net stop Jenkins</code>, with elevation if needed).</li>
                        <li><strong>In-App Terminal Immunity:</strong> Spawns a detached worker process so that even if the integrated browser terminal drops when Node exits, Jenkins service shutdown completes 100% reliably.</li>
                        <li><strong>Summary:</strong> Displays clean summary confirming Port 20000 (STOPPED), Supervisor (STOPPED), and Jenkins (STOPPED).</li>
                      </ol>
                    </div>
                  </div>

                  {/* Step 6 */}
                  <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-xs text-text-primary">
                        <span className="w-5 h-5 rounded-full bg-accent/15 text-accent flex items-center justify-center font-mono text-[11px]">6</span>
                        <span>Uninstalling the Startup Task (When Desired)</span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-surface-3 text-text-muted border border-border-subtle">Uninstaller</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      If you wish to remove Automation Studio from automatic Windows startup, run the uninstaller script:
                    </p>
                    <CodeSnippet language="powershell">
{`powershell -ExecutionPolicy Bypass -File ".\\scripts\\uninstall-startup-task.ps1"`}
                    </CodeSnippet>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      This cleanly removes <code>AutomationStudioStartup</code> from Windows Task Scheduler without modifying any project code, tests, or configuration files.
                    </p>
                  </div>
                </div>

                {/* Runtime State & Logs Reference Table */}
                <div className="space-y-2 pt-2">
                  <div className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-accent" />
                    <span>Runtime State & Log Directory (%TEMP%\\AutomationStudio\\)</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    All runtime process state and diagnostic logs are stored in <code>%TEMP%\\AutomationStudio\\</code> (typically <code>C:\\Users\\&lt;username&gt;\\AppData\\Local\\Temp\\AutomationStudio\\</code>):
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-border-subtle">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-surface-2 border-b border-border-subtle text-text-muted font-mono">
                        <tr>
                          <th className="py-2 px-3">File Name</th>
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3">Description</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle/50 font-sans">
                        <tr>
                          <td className="py-1.5 px-3 font-mono text-accent">supervisor.pid</td>
                          <td className="py-1.5 px-3 text-text-muted">State</td>
                          <td className="py-1.5 px-3 text-text-secondary">Process ID of active PowerShell supervisor. Single-instance lock.</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 px-3 font-mono text-accent">backend.pid</td>
                          <td className="py-1.5 px-3 text-text-muted">State</td>
                          <td className="py-1.5 px-3 text-text-secondary">Process ID of active Node.js server. Used for safe PID verification.</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 px-3 font-mono text-accent">shutdown.signal</td>
                          <td className="py-1.5 px-3 text-text-muted">Signal</td>
                          <td className="py-1.5 px-3 text-text-secondary">Sentinel file indicating intentional shutdown. Prevents restart loops.</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 px-3 font-mono text-text-primary">startup.log</td>
                          <td className="py-1.5 px-3 text-text-muted">Log</td>
                          <td className="py-1.5 px-3 text-text-secondary">Prerequisites, dependency verification, Jenkins start, and health wait.</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 px-3 font-mono text-text-primary">supervisor.log</td>
                          <td className="py-1.5 px-3 text-text-muted">Log</td>
                          <td className="py-1.5 px-3 text-text-secondary">Full supervision lifecycle, crash timestamps, cooldown delays, and health checks.</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 px-3 font-mono text-text-primary">backend.log</td>
                          <td className="py-1.5 px-3 text-text-muted">Log</td>
                          <td className="py-1.5 px-3 text-text-secondary">Standard output (stdout) from the Express Node.js server.</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 px-3 font-mono text-text-primary">backend-error.log</td>
                          <td className="py-1.5 px-3 text-text-muted">Log</td>
                          <td className="py-1.5 px-3 text-text-secondary">Standard error (stderr) and uncaught exception traces from Node.js.</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 px-3 font-mono text-text-primary">shutdown.log</td>
                          <td className="py-1.5 px-3 text-text-muted">Log</td>
                          <td className="py-1.5 px-3 text-text-secondary">Complete orderly shutdown audit trail and final service summary.</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Administrator Permissions Guide */}
                <div className="p-3 rounded-lg bg-surface-2/60 border border-border-subtle text-xs space-y-1.5">
                  <div className="font-semibold text-text-primary flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-accent" />
                    <span>Administrator Permissions Summary</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    Running <code>install-startup-task.ps1</code> requires Administrator elevation once to register the task with <code>HighestAvailable</code> privileges in Windows Task Scheduler. Once registered, the scheduled task runs automatically on logon with the required rights to start and stop the Windows Jenkins service without showing UAC popups during boot. Normal daily use and automated test execution require only standard user privileges.
                  </p>
                </div>
              </div>
            ),
          },
        ],
      },
      {
        number: '2.0',
        title: 'Automation Studio UI Guide (Step-by-Step)',
        category: 'Studio UI',
        icon: Laptop,
        subsections: [
          {
            number: '2.1',
            title: 'Test Cases & AST Discovery (/test-cases)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The Test Cases page scans the <code>tests/</code> directory in real-time, parsing JavaScript abstract syntax trees (AST) to discover every test block without executing tests.
                </p>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle text-xs text-text-secondary space-y-2">
                  <div className="font-semibold text-text-primary">Key Features & Operations:</div>
                  <ul className="list-disc list-inside space-y-1 pl-1 text-[11px]">
                    <li><strong>Collapsed by Default:</strong> Spec files load in a clean, collapsed view to keep large test repositories scannable. Click anywhere on a card header to expand and inspect its test cases.</li>
                    <li><strong>Live Search & Filtering:</strong> Type in the search box to find tests by name, file path, or suite tags. Click the <em>Smoke</em> or <em>Regression</em> pills for 1-click filtering.</li>
                    <li><strong>Tag Detection:</strong> Badges like <code>Smoke</code> or <code>Regression</code> are shown right before the Run button so you immediately know which suites include this spec.</li>
                    <li><strong>Git Status Badges:</strong> If you are working in a Git branch, cards display <code>Modified</code> or <code>Untracked</code> badges to highlight your active changes.</li>
                  </ul>
                </div>
              </div>
            ),
          },
          {
            number: '2.2',
            title: 'Ad-Hoc Single-Test & Spec Runner',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  You do not need to configure suites to test your changes. Run any test or entire spec file immediately from the UI:
                </p>
                <ol className="list-decimal list-inside text-xs text-text-secondary space-y-1.5 pl-1">
                  <li>Find your spec card on <strong>Test Cases</strong>. Click <strong>Run Spec</strong> to execute all tests in that file, or click <strong>Run</strong> on any individual test row.</li>
                  <li>In the Run Modal, pick your target browser (<strong>Google Chrome</strong> or <strong>Microsoft Edge</strong>).</li>
                  <li>Toggle <strong>Headed Browser</strong> if you want to watch the browser actions live on your screen.</li>
                  <li>Click <strong>Launch Test</strong>. A live streaming terminal will open, showing real-time Playwright console logs and step executions.</li>
                  <li>If a step fails, click the <strong>Debug in Monaco Studio</strong> button in the log viewer to instantly jump to the exact line in code!</li>
                </ol>
              </div>
            ),
          },
          {
            number: '2.3',
            title: 'Playwright CodeGen & Flow Recorder',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Record browser interactions and generate Playwright code without writing selectors manually:
                </p>
                <ol className="list-decimal list-inside text-xs text-text-secondary space-y-1.5 pl-1">
                  <li>Click <strong>Record Flow</strong> in the top header of the Test Cases page.</li>
                  <li>Enter your target portal URL (e.g. <code>https://qa.your-application.example.com</code>) and choose Chrome or Edge.</li>
                  <li>Click <strong>Launch Playwright Inspector</strong>. The native browser opens alongside the Playwright CodeGen window.</li>
                  <li>Interact with the application: click buttons, type text, select dropdowns. CodeGen records every interaction.</li>
                  <li>Copy the generated code from the Inspector and paste it into the Studio's <strong>Import Recorded Code</strong> box.</li>
                  <li>Choose your save mode:
                    <ul className="list-disc list-inside pl-4 mt-1 text-[11px] text-text-muted">
                      <li><strong>Extract to ELEMENTS:</strong> Parses selectors and appends them cleanly into <code>utilities/globalElements.js</code>.</li>
                      <li><strong>Create Spec File:</strong> Wraps the interactions into a clean Playwright test file and saves it in <code>tests/</code>.</li>
                    </ul>
                  </li>
                </ol>
              </div>
            ),
          },
          {
            number: '2.4',
            title: 'In-Studio Monaco Editor & External IDEs',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Edit tests and utilities directly within the browser or seamlessly open them in your preferred desktop IDE:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded bg-surface-2/50 border border-border-subtle space-y-1.5">
                    <div className="font-semibold text-text-primary flex items-center gap-1.5">
                      <Code2 className="w-3.5 h-3.5 text-accent" />
                      <span>In-Studio Monaco Editor</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li>Full VS Code Monaco editor with JavaScript syntax highlighting and autocompletion.</li>
                      <li>Press <kbd className="kbd text-[10px]">Ctrl+S</kbd> to save. A confirmation dialog confirms direct saving to the original file and an entry is logged to the system audit trail (<code>audit-log.json</code>).</li>
                      <li>Click <strong>Review Changes (Diff)</strong> to see a visual side-by-side comparison before saving.</li>
                      <li>Click <strong>Commit Changes</strong> to create a Git commit directly from the Studio interface!</li>
                    </ul>
                  </div>
                  <div className="p-3 rounded bg-surface-2/50 border border-border-subtle space-y-1.5">
                    <div className="font-semibold text-text-primary flex items-center gap-1.5">
                      <ExternalLink className="w-3.5 h-3.5 text-accent" />
                      <span>Desktop External IDE Launch</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li>Click <strong>IDE</strong> on any test row to open the exact file and line number in your desktop editor.</li>
                      <li>Supports <strong>VS Code</strong> (<code>code -g</code>), <strong>Cursor</strong> (<code>cursor -g</code>), and <strong>Antigravity</strong>.</li>
                      <li>If your IDE doesn't launch, ensure its CLI command is added to your Windows <code>PATH</code> (see Section 6.5).</li>
                    </ul>
                  </div>
                </div>
              </div>
            ),
          },
          {
            number: '2.5',
            title: 'Utilities Hub & Interactive Locator Creator (/utilities)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The Utilities Hub is your central library for maintaining clean, reusable test assets across four distinct tabs:
                </p>
                <div className="space-y-2 text-xs">
                  <div className="p-2.5 rounded bg-surface-2/40 border border-border-subtle flex items-start gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-accent/15 text-accent font-mono text-[10px] shrink-0">Locators</span>
                    <span className="text-text-secondary text-[11px]">View and copy registered element selectors from <code>utilities/globalElements.js</code>.</span>
                  </div>
                  <div className="p-2.5 rounded bg-surface-2/40 border border-border-subtle flex items-start gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-mono text-[10px] shrink-0">Actions</span>
                    <span className="text-text-secondary text-[11px]">Shared workflow functions like <code>loginAs(page, role)</code> in <code>utilities/globalActions.js</code>.</span>
                  </div>
                  <div className="p-2.5 rounded bg-surface-2/40 border border-border-subtle flex items-start gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-mono text-[10px] shrink-0">Constants</span>
                    <span className="text-text-secondary text-[11px]">Typed test data, user roles, and business constants in <code>utilities/globalConstants.js</code>.</span>
                  </div>
                  <div className="p-2.5 rounded bg-surface-2/40 border border-border-subtle flex items-start gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-400 font-mono text-[10px] shrink-0">URLs</span>
                    <span className="text-text-secondary text-[11px]">Application routes and endpoint mappings in <code>utilities/globalUrl.js</code>.</span>
                  </div>
                </div>
                <div className="p-3 rounded bg-accent-subtle/30 border border-accent-border/50 text-xs space-y-1.5">
                  <div className="font-semibold text-text-primary flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-accent" />
                    <span>How to add a new item with the + Add Item Wizard:</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-text-secondary pl-1">
                    <li>Click <strong>+ Add Item</strong> in the top-right corner of the Utilities page.</li>
                    <li>Select the item type: <strong>Locator</strong>, <strong>Action</strong>, <strong>Constant</strong>, or <strong>URL</strong>.</li>
                    <li>For Locators, select the locator strategy: <strong>getByRole</strong> (recommended), <strong>getByLabel</strong>, <strong>getByText</strong>, or <strong>CSS Selector</strong>.</li>
                    <li>Watch the live Playwright code snippet generate dynamically in real-time as you type.</li>
                    <li>Click <strong>Add to Framework</strong>. The file is safely updated without corrupting syntax or existing imports!</li>
                  </ol>
                </div>
              </div>
            ),
          },
          {
            number: '2.6',
            title: 'API Flows Studio (/api-flows)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Visualizes and executes multi-step REST API workflows defined in <code>tests/api/flows/*.flow.json</code>.
                </p>
                <ul className="list-disc list-inside text-xs text-text-secondary space-y-1 pl-1">
                  <li><strong>Visual Pipeline:</strong> Displays the step-by-step sequence of requests (e.g., <code>POST /auth</code> ➔ <code>POST /accounts</code> ➔ <code>GET /verify</code>).</li>
                  <li><strong>State Propagation:</strong> Inspect dynamic saved variables (e.g. <code>saves: {`{"authToken": "token"}`}</code>) passed between steps using <code>{`{{variable}}`}</code> syntax.</li>
                  <li><strong>Run Flow:</strong> Trigger individual API flow runs with live JSON response logs and execution timing.</li>
                  <li><strong>Create API Flow:</strong> Use the interactive builder to chain reusable steps into new end-to-end integration flows.</li>
                </ul>
              </div>
            ),
          },
          {
            number: '2.7',
            title: 'Test Suites Management (/test-suites)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Suites group related tests together for scheduled or batch execution, configured in <code>test-plans/suites/*.json</code>.
                </p>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle text-xs text-text-secondary space-y-1.5">
                  <div className="font-semibold text-text-primary">Configuring Suites:</div>
                  <ul className="list-disc list-inside space-y-1 text-[11px] pl-1">
                    <li><strong>Workers:</strong> Number of parallel browser instances (default: 2, recommended: 2-4 depending on CPU cores).</li>
                    <li><strong>Retries:</strong> Number of automatic re-runs for failed tests (default: 1 on CI, 0 for local fast feedback).</li>
                    <li><strong>Files & Tests:</strong> Select whole spec files (e.g. <code>login.spec.js</code>) or select specific test titles.</li>
                    <li>Click <strong>New Suite</strong> to create custom suites (e.g., <em>Nightly Regression</em>, <em>Smoke Test</em>, <em>Sanity</em>).</li>
                  </ul>
                </div>
              </div>
            ),
          },
          {
            number: '2.8',
            title: 'Browser Configuration (/browser-config)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Manage browser assignments in <code>test-plans/browsers.json</code>:
                </p>
                <ul className="list-disc list-inside text-xs text-text-secondary space-y-1.5 pl-1">
                  <li><strong>Default Browsers:</strong> Set the baseline browser for all unlisted tests (e.g. <code>["chrome"]</code>).</li>
                  <li><strong>Per-Test Overrides:</strong> Configure specific tests that must execute across both <code>chrome</code> and <code>edge</code> for cross-browser compliance.</li>
                  <li>Toggle checkboxes directly in the table to add or remove browser targets without touching JSON files manually.</li>
                </ul>
              </div>
            ),
          },
          {
            number: '2.9',
            title: 'Execution Studio & Real-time Console (/test-execution)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The mission-control runner for executing suites, multi-suite batches, or custom execution profiles:
                </p>
                <ol className="list-decimal list-inside text-xs text-text-secondary space-y-1.5 pl-1">
                  <li>Select one or more suites (e.g. <strong>Smoke</strong> and <strong>Regression</strong>) or check <strong>All Suites</strong>.</li>
                  <li>Select browser targets: <strong>Google Chrome</strong>, <strong>Microsoft Edge</strong>, or both.</li>
                  <li>Adjust worker sliders, retry count, and headed mode switch.</li>
                  <li>Toggle notifications: <strong>Send Email Report</strong> and <strong>Send Teams Adaptive Card</strong>.</li>
                  <li>Click <strong>Start Execution</strong>. The execution terminal streams stdout/stderr live via Server-Sent Events.</li>
                  <li>If needed, click <strong>Cancel Execution</strong> at any time to safely terminate running child browser processes.</li>
                </ol>
              </div>
            ),
          },
          {
            number: '2.10',
            title: 'Test Reports & Execution History (/reports, /execution-history)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Inspect historical test telemetry and rich reporting artifacts:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1">
                    <div className="font-semibold text-text-primary flex items-center gap-1.5">
                      <FileBarChart2 className="w-3.5 h-3.5 text-accent" />
                      <span>Test Reports</span>
                    </div>
                    <p className="text-[11px] text-text-secondary">
                      Access the interactive <code>dashboard.html</code>, standard Playwright HTML report with interactive trace viewer, and downloadable JUnit XML files.
                    </p>
                  </div>
                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1">
                    <div className="font-semibold text-text-primary flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-accent" />
                      <span>Execution History</span>
                    </div>
                    <p className="text-[11px] text-text-secondary">
                      Audit trail of previous runs: unique Run IDs, execution durations, pass/fail exit codes, and raw execution logs.
                    </p>
                  </div>
                </div>
              </div>
            ),
          },
          {
            number: '2.11',
            title: 'Project Settings & Credential Secrets (/project-settings)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Configure project metadata and inspect environment secret health:
                </p>
                <ul className="list-disc list-inside text-xs text-text-secondary space-y-1.5 pl-1">
                  <li><strong>Project Config:</strong> Edit project name, test environment (DEV, QA, UAT, PROD), and base application URL.</li>
                  <li><strong>Email Notification Settings:</strong> Configure SMTP host, port, recipient lists (<code>to</code>, <code>cc</code>), and chart options.</li>
                  <li><strong>Teams Integration:</strong> Configure Microsoft Teams channel routing and webhook bindings.</li>
                  <li><strong>Credential Security:</strong> The page inspects <code>.env.local</code> to confirm whether required credentials (<code>SMTP_PASS</code>, <code>TEAMS_WEBHOOK_URL</code>, etc.) are detected, without ever displaying secret passwords on screen.</li>
                </ul>
              </div>
            ),
          },
          {
            number: '2.12',
            title: 'Jenkins CI Hub & Pipeline Studio (/jenkins)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The <strong>Jenkins CI Hub</strong> brings full enterprise Jenkins pipeline orchestration, build monitoring, parameter triggering, and declarative <code>Jenkinsfile</code> editing directly into Automation Studio:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                    <div className="font-semibold text-text-primary flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-accent" />
                      <span>Monitored Pipeline Hub (Builds)</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li>Inspect recent builds, pass/fail exit status, durations, and timestamps for your primary pipeline (e.g. <code>My-Project-Automation</code>).</li>
                      <li>Paginates high-volume build history (20 builds per page, designed to easily navigate 450+ enterprise builds).</li>
                      <li>Multi-column search: Instant filtering by Build Number, Status, Date, Duration, or Parameters.</li>
                      <li>Live Console Output viewer modal with autoscroll and copy-to-clipboard.</li>
                    </ul>
                  </div>

                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                    <div className="font-semibold text-text-primary flex items-center gap-1.5">
                      <PlayCircle className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Trigger Remote Jenkins Build</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li>Launch remote builds on your Jenkins server without opening the Jenkins web portal.</li>
                      <li>Customize execution parameters: Target Suite (<code>smoke</code>, <code>regression</code>), Browser (<code>chrome</code>, <code>edge</code>), Environment (<code>Sandbox</code>, <code>QA</code>, <code>UAT</code>, <code>PROD</code>), Retries, and Workers.</li>
                      <li>Dispatches authenticated REST calls with automatic CSRF Crumb handling.</li>
                    </ul>
                  </div>

                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                    <div className="font-semibold text-text-primary flex items-center gap-1.5">
                      <Workflow className="w-3.5 h-3.5 text-blue-400" />
                      <span>Declarative Jenkinsfile Studio</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li>Visual in-studio Monaco Editor for editing the project <code>Jenkinsfile</code>.</li>
                      <li>Review visual Side-by-Side Diff before saving changes directly to disk.</li>
                      <li>Audit logging tracks all modifications with machine, author, and timestamp.</li>
                    </ul>
                  </div>

                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                    <div className="font-semibold text-text-primary flex items-center gap-1.5">
                      <Settings className="w-3.5 h-3.5 text-purple-400" />
                      <span>Connection Settings & Simulator</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li>Configure Jenkins Server URL, Job Name, Username, and API Token.</li>
                      <li>API Tokens are saved safely to git-ignored <code>.env.local</code>.</li>
                      <li>Built-in <strong>Test Connection</strong> tool validates API connectivity and CSRF Crumb issuer.</li>
                      <li><strong>Local CI Simulator</strong> runs all Jenkins pipeline stages locally for offline testing.</li>
                    </ul>
                  </div>
                </div>
              </div>
            ),
          },
          {
            number: '2.13',
            title: 'Comparison Tools Studio: JSON, PDF & Visual Regression Testing (/comparison-tools)',
            content: (
              <div className="space-y-4">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The <strong>Comparison Tools Studio</strong> provides an interactive workspace for on-demand validation of data payloads, document artifacts, and UI screen regressions. Both manual testing in the studio and automated Playwright scripts invoke the exact same underlying comparison engines (<code>utilities/jsonCompare.js</code>, <code>utilities/pdfCompare.js</code>, and <code>utilities/imageCompare.js</code>), guaranteeing 100% parity between manual verification and automated regression.
                </p>

                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <Braces className="w-4 h-4 text-emerald-400" />
                    <span>Part 1: Interactive JSON Comparison Studio</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    Designed for API validation, database snapshot comparisons, and dynamic payload audits against baseline templates stored in <code>File Uploads/</code>.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary">1. Input Configuration</span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Actual Payload</strong>: Paste raw JSON from an API response, database query, or execution log into the Monaco editor.</li>
                        <li><strong>Baseline Template</strong>: Select any <code>.json</code> template from <code>File Uploads/</code> (e.g. <code>sample-account-template.json</code>) or type directly.</li>
                        <li><strong>Real-time Syntax Validation</strong>: Live badges alert you instantly if JSON syntax is malformed.</li>
                      </ul>
                    </div>
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary">2. Comparison Modes & Flags</span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Keys-Only Mode</strong>: Validates schema structure. Passes if all template keys exist with correct data types, ignoring variable values (ideal for dynamic IDs/timestamps).</li>
                        <li><strong>Keys-and-Values Mode</strong>: Strict equality check. Verifies both structural keys and exact data values.</li>
                        <li><strong>Allow Extra Keys</strong>: Permits actual payload to have additional fields not declared in the baseline template.</li>
                        <li><strong>Check Types & Ignore Case</strong>: Toggles data type enforcement and case sensitivity.</li>
                      </ul>
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                    <span className="font-semibold text-xs text-text-primary">3. Results & Playwright Code Generator</span>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li><strong>Instant Diagnostics</strong>: Displays total missing keys, unexpected extra keys, type mismatches, and value mismatches with path-level error badges.</li>
                      <li><strong>One-Click Automation Snippet</strong>: The studio automatically generates copyable Playwright test code using <code>assertJsonMatch()</code> and <code>compareJson()</code> pre-configured with your current mode and options.</li>
                    </ul>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <FileText className="w-4 h-4 text-accent" />
                    <span>Part 2: Interactive PDF Comparison Studio</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    A visual studio for auditing reports, invoices, and other documents against gold-standard baseline PDF templates.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary">1. Document Selection</span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Actual PDF Source</strong>: Toggle between choosing a baseline template from <code>File Uploads/</code> or dragging & dropping a local PDF file from your computer.</li>
                        <li><strong>Baseline Template PDF</strong>: Select any baseline PDF stored in <code>File Uploads/</code>. Click the <strong>Refresh</strong> button to reload templates without page refresh.</li>
                      </ul>
                    </div>
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary">2. Method & Tolerance Controls</span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Independent Engines</strong>: Toggle Text, Visual, Structural, and Metadata comparison methods independently.</li>
                        <li><strong>Dynamic Token Masking</strong>: Enter comma-separated regexes to ignore variable timestamps, dates, and session tokens.</li>
                        <li><strong>Visual Tolerance</strong>: Configure maximum pixel mismatch threshold (default 0.05%).</li>
                        <li><strong>Fail-Fast</strong>: Optional switch to halt on first critical defect or collect all differences.</li>
                      </ul>
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                    <span className="font-semibold text-xs text-text-primary">3. Visual Inspection Modes & Diagnostics</span>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li><strong>Split-Curtain Slider</strong>: Interactive slider revealing the seamless transition between the Actual rendered PDF page and the Baseline Template page. Supports clicking and dragging anywhere across the canvas, grabbing the <code>↔</code> divider handle, or scrubbing the slider bar below.</li>
                      <li><strong>Side-by-Side 3-Pane View</strong>: Compares the Actual Document page, the Visual Diff Overlay (with difference percentage), and the Baseline Template page side-by-side in real-time.</li>
                      <li><strong>Diff Mask Overlay</strong>: Pixel diff overlay highlighting layout, font, or spacing shifts in red (<code>#EF4444</code>) with mismatched pixel counters.</li>
                      <li><strong>Page-by-Page Pagination</strong>: Easily navigate multi-page reports using <code>&lt; Page X of Y &gt;</code> controls with independent visual curtain sliding per page.</li>
                      <li><strong>Tabbed Diagnostics</strong>: Tab between Visual, Text Diffs (with line additions/deletions), Structural metrics (page counts, dimensions), and a consolidated Discrepancies ledger.</li>
                      <li><strong>Copy Automation Snippet</strong>: Generate pre-configured Playwright assertions ready to paste into your test suite.</li>
                    </ul>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <Image className="w-4 h-4 text-purple-400" />
                    <span>Part 3: Interactive Screenshot & Visual Regression Studio</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    A pixel-by-pixel perceptual visual regression engine with color distance analysis (YIQ space), dynamic bounding boxes, and interactive layout diffing against baseline screenshots.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary">1. Image Selection & Sources</span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Actual Screen Source</strong>: Choose an existing screenshot from <code>File Uploads/</code> or drag & drop a local PNG, JPG, WEBP, or SVG image. Local uploads immediately generate an in-memory browser preview object URL for instant split-curtain sliding.</li>
                        <li><strong>Baseline Reference Template</strong>: Select gold-standard baseline screens (e.g. <code>login-screen-baseline.png</code>, <code>dashboard-card-baseline.png</code>). Click <strong>Refresh</strong> to scan newly generated screenshots immediately.</li>
                      </ul>
                    </div>
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary">2. Precision Tuning & Tolerances</span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Perceptual Threshold</strong>: Controls color sensitivity (0.01 = ultra-strict pixel color match, 0.10 = balanced standard, 0.20 = forgiving).</li>
                        <li><strong>Max Diff Tolerance</strong>: Percentage of mismatched pixel area allowed before marking test as FAIL (default: 0.05%).</li>
                        <li><strong>Anti-Aliasing Filter</strong>: Ignores subpixel font rasterization edge differences across varying OS renderers.</li>
                        <li><strong>Auto-Canvas Dimension Matching</strong>: Automatically normalizes differing dimensions by expanding canvas without distorting layout.</li>
                      </ul>
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                    <span className="font-semibold text-xs text-text-primary">3. Visual Studio Inspection & Diagnostics</span>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li><strong>Split-Curtain Slider</strong>: Interactive mouse and touch draggable curtain revealing pixel shifts between actual screen and baseline template with zero offset.</li>
                      <li><strong>Side-by-Side 3-Pane View</strong>: Actual Screen | Visual Diff Overlay with Bounding Boxes | Baseline Template.</li>
                      <li><strong>Diff Mask Only</strong>: High-contrast red overlay showing exact pixel shifts and dashed bounding boxes around modified widgets.</li>
                      <li><strong>Peak Color Shift Swatches</strong>: Displays expected RGB swatch vs actual RGB swatch and delta for CSS styling regressions.</li>
                      <li><strong>One-Click Playwright Code</strong>: Generates <code>assertImageMatch()</code> or <code>compareScreenshot()</code> test specs pre-configured with current thresholds.</li>
                    </ul>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                    <span>Part 4: Interactive Excel & CSV Spreadsheet Comparison Studio</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    A cell-by-cell data, type, and schema comparison studio across Excel workbooks (.xlsx, .xls) and CSV tabular datasets (.csv, .tsv) against baseline templates in <code>File Uploads/</code>.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary">1. Document Selection & Formats</span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Actual Source</strong>: Choose an existing spreadsheet from <code>File Uploads/</code> or drag & drop a local <code>.xlsx</code>, <code>.xls</code>, <code>.csv</code>, <code>.tsv</code> file.</li>
                        <li><strong>Baseline Reference Template</strong>: Select gold-standard baseline files (e.g. <code>sample-test-data.xlsx</code>, <code>test-metrics.csv</code>). Click <strong>Refresh</strong> to scan new uploads immediately.</li>
                        <li><strong>Cross-Format Support</strong>: Compare XLSX against XLSX, CSV against CSV, or cross-compare CSV vs Excel datasets seamlessly.</li>
                      </ul>
                    </div>
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary">2. Precision Tuning & Tolerances</span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Mode Selector</strong>: Toggle between <code>Full Data (Rows & Cells)</code> and <code>Headers Only (Schema)</code>.</li>
                        <li><strong>Key Column Pairing</strong>: Enter unique column names (e.g. <code>Account ID</code>, <code>Email</code>) to pair rows accurately even if rows are sorted or reordered differently.</li>
                        <li><strong>Numeric Tolerance</strong>: Enter acceptable float variance (e.g. <code>0.01</code>) so rounding differences generate warnings rather than hard failures.</li>
                        <li><strong>Column & Row Flags</strong>: Toggle <code>Allow Extra Columns</code>, <code>Allow Extra Rows</code>, <code>Strict Types</code>, and <code>Ignore Case</code>.</li>
                      </ul>
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                    <span className="font-semibold text-xs text-text-primary">3. Studio Inspection Sub-Views</span>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li><strong>Multi-Sheet Tabs</strong>: Easily switch between worksheets (e.g. <code>Customers</code> vs <code>Transactions</code>) with individual mismatch counters.</li>
                      <li><strong>Grid Cell Diff</strong>: Visual spreadsheet grid highlighting matched cells, amber numeric tolerance cells, and red mismatched cells with strike-through expected values.</li>
                      <li><strong>Differences Ledger</strong>: Sortable table listing all discrepancies by Sheet, Cell Address (e.g. <code>B4</code>), Column Name, Expected, and Actual values.</li>
                      <li><strong>Playwright Generator</strong>: Instant copyable <code>assertExcelMatch()</code> assertion code ready for automated test scripts.</li>
                    </ul>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <FileText className="w-4 h-4 text-emerald-400" />
                    <span>Part 5: Interactive Word / DOCX Document Comparison Studio</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    A multi-method document audit studio designed to compare customer agreements, NDA templates, policy documents, and compliance forms (.docx, .doc) against baseline templates in <code>File Uploads/</code>.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary">1. Document Selection & Formats</span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Actual Source</strong>: Choose an existing Word document from <code>File Uploads/</code> or drag & drop a local <code>.docx</code> or <code>.doc</code> file.</li>
                        <li><strong>Baseline Reference Template</strong>: Select gold-standard baseline files (e.g. <code>sample-agreement.docx</code>, <code>sample-agreement-changed.docx</code>). Click <strong>Refresh</strong> to scan new uploads immediately.</li>
                        <li><strong>Automatic XML Extraction</strong>: Powered by <code>mammoth</code> and <code>jszip</code> to extract body paragraphs, tables, media counts, and core XML properties (Title, Creator, Subject).</li>
                      </ul>
                    </div>
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary">2. Precision Tuning & Tolerances</span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>4 Independent Engines</strong>: Toggle <code>Text</code> unified diff, <code>Structure</code> hierarchy, <code>Tables</code> data, and <code>Metadata</code> properties.</li>
                        <li><strong>Dynamic Token Masking</strong>: Enter comma-separated regexes (e.g. <code>\d&#123;4&#125;-\d&#123;2&#125;-\d&#123;2&#125;</code>, <code>ACC-\d+</code>) to ignore variable timestamps, dates, and contract IDs.</li>
                        <li><strong>Table Numeric Tolerance</strong>: Set acceptable float/currency variance (e.g. <code>0.01</code>) for table cell financial values.</li>
                        <li><strong>Whitespace & Case Flags</strong>: Toggle <code>Normalize Whitespace</code> and <code>Ignore Case</code>.</li>
                      </ul>
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                    <span className="font-semibold text-xs text-text-primary">3. Studio Inspection Sub-Views</span>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li><strong>Unified Text Diff</strong>: Visual diff highlighting added lines in green (+), removed lines in red (-), and identical paragraphs in neutral styling.</li>
                      <li><strong>Table Data Diff</strong>: Table-by-table cell inspection displaying headers, row counts, and cell values across actual and baseline documents.</li>
                      <li><strong>Differences Ledger</strong>: Sortable ledger listing all discrepancies with Severity (CRITICAL/WARNING), Method, Location, Expected, and Actual values.</li>
                      <li><strong>Properties & Metadata</strong>: Side-by-side core properties inspection (Author, Revision, Title, Subject, File Size).</li>
                      <li><strong>Playwright Generator</strong>: Instant copyable <code>assertWordMatch()</code> test assertion code ready for automated test specs.</li>
                    </ul>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-accent-subtle/30 border border-accent-border/50 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <Split className="w-4 h-4 text-accent" />
                    <span>Part 6: Interactive Split-Curtain Slider Guide (PDF & Screenshots)</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    The Split-Curtain Slider provides a high-precision, interactive visual comparison interface across both PDF documents and UI screenshots.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-xs">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary">How to Use the Slider Controls:</span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Click & Drag Anywhere</strong>: Click and drag anywhere directly on the image canvas. The vertical hairline and the <code>↔</code> handle button will track your cursor smoothly in real time.</li>
                        <li><strong>Global Drag Tracking</strong>: Dragging continues even if your mouse cursor leaves the image container, releasing cleanly when you release the mouse button.</li>
                        <li><strong>Synchronized Scrub Bar</strong>: Use the range slider below the canvas to scrub incrementally or jump to exact percentages (0% to 100%).</li>
                        <li><strong>Mobile Touch Support</strong>: Swipe across the screen on touch devices to reveal differences on tablets and phones.</li>
                      </ul>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary">Under the Hood Architecture:</span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Pixel-Perfect Superposition</strong>: Symmetrical auto-contain constraints (<code>max-h-[500px] w-auto max-w-full object-contain</code>) ensure zero vertical or horizontal offset between the actual and baseline layers.</li>
                        <li><strong>Dynamic CSS Clip-Path</strong>: The top layer is revealed using <code>clipPath: inset(0 (100 - sliderPos)% 0 0)</code>, guaranteeing hardware-accelerated, zero-lag rendering.</li>
                        <li><strong>Local File Object URLs</strong>: Dragging & dropping local files creates instant in-memory blob URLs (<code>URL.createObjectURL</code>), allowing immediate live curtain sliding before saving to disk.</li>
                        <li><strong>Multi-Page PDF Page Caching</strong>: The backend automatically renders and caches individual page PNGs (actual, template, and diff), enabling full interactive split-curtain sliding page-by-page.</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            ),
          },
          {
            number: '2.14',
            title: 'Integrated Windows PowerShell Terminal Guide',
            content: (
              <div className="space-y-5">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Automation Studio features an enterprise-grade integrated Windows PowerShell terminal docked directly at the bottom of the workspace (similar to Visual Studio Code and modern IDEs). It connects directly to live, persistent Windows PowerShell sessions on your local machine using Microsoft&apos;s Windows Pseudo-Console (ConPTY) architecture via <code>node-pty</code>, bi-directional WebSockets (<code>/api/terminal/ws</code>), and hardware-accelerated <code>xterm.js 5+</code>.
                </p>

                {/* Architecture Pillars Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-surface-2/50 border border-border-subtle space-y-1.5">
                    <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                      <Terminal className="w-3.5 h-3.5 text-accent" />
                      <span>True Windows ConPTY</span>
                    </span>
                    <p className="text-[11px] text-text-secondary leading-normal">
                      Spawns native <code>powershell.exe -NoLogo</code> processes inheriting your local Windows <code>PATH</code>, granting direct access to <code>git</code>, <code>npm</code>, <code>npx playwright</code>, <code>node</code>, and PowerShell cmdlets.
                    </p>
                  </div>

                  <div className="p-3 rounded-lg bg-surface-2/50 border border-border-subtle space-y-1.5">
                    <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                      <Workflow className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Persistent Session Lifecycle</span>
                    </span>
                    <p className="text-[11px] text-text-secondary leading-normal">
                      Maintains working directory navigation (<code>cd</code>), session environment variables (e.g. <code>$env:SUITE = &apos;smoke&apos;</code>), and keeps underlying OS PTY processes alive across browser page refreshes, tab reloads, and network reconnects without losing state.
                    </p>
                  </div>

                  <div className="p-3 rounded-lg bg-surface-2/50 border border-border-subtle space-y-1.5">
                    <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Multi-Tab Concurrency</span>
                    </span>
                    <p className="text-[11px] text-text-secondary leading-normal">
                      Spawn multiple isolated PowerShell tabs with independent PIDs. Run Playwright test suites in Tab 1, inspect git diffs in Tab 2, and tail server logs in Tab 3 concurrently.
                    </p>
                  </div>

                  <div className="p-3 rounded-lg bg-surface-2/50 border border-border-subtle space-y-1.5">
                    <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                      <Folder className="w-3.5 h-3.5 text-amber-400" />
                      <span>Project-Aware CWD</span>
                    </span>
                    <p className="text-[11px] text-text-secondary leading-normal">
                      Automatically detects and initializes in the root folder of the active automation project without hardcoded paths, dynamically tracking directory navigation.
                    </p>
                  </div>
                </div>

                {/* Part 1: Layout & Panel Controls */}
                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <Sliders className="w-4 h-4 text-accent" />
                    <span>Part 1: Panel Controls, Layout & Resizing Mechanics</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    The terminal dock is docked at the bottom of the viewport, engineered for zero-disruption multitasking during test authoring, test execution, and debugging.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-2">
                      <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                        <Laptop className="w-3.5 h-3.5 text-accent" />
                        <span>Dock Launchers & Visibility</span>
                      </span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Global Keyboard Shortcut</strong>: Press <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px] text-accent">Ctrl+`</kbd> (or <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px] text-accent">Cmd+`</kbd> on macOS, or <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px]">Ctrl+~</kbd>) from anywhere in the app to toggle the dock open or closed.</li>
                        <li><strong>Header Toggle Button</strong>: Dedicated <em>Terminal</em> button in the top navigation bar with active status glow and shortcut badge.</li>
                        <li><strong>Sidebar Navigation</strong>: Dedicated <em>Terminal</em> item in the left collapsible navigation rail with matching active highlight.</li>
                        <li><strong>Persistent Background Execution</strong>: Hiding the terminal dock via <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px]">Ctrl+`</kbd> or the <strong>X</strong> button does <em>not</em> kill running tests or scripts; processes continue running in the background.</li>
                      </ul>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-2">
                      <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Resizing, Maximize & State Storage</span>
                      </span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Smooth Vertical Dragging</strong>: Hover over the top 4px border of the terminal to activate the <code>row-resize</code> handle. Click and drag vertically to adjust height smoothly from 160px up to 85vh.</li>
                        <li><strong>LocalStorage Persistence</strong>: Custom height adjustments are automatically saved in browser <code>localStorage</code> (under <code>studio_terminal_height</code>) across page reloads.</li>
                        <li><strong>Maximize / Restore Toggle</strong>: Click the <Maximize2 className="w-3.5 h-3.5 inline text-accent" /> icon to expand the terminal to fill nearly the entire screen (<code>calc(100vh - 56px)</code>). Click <Minimize2 className="w-3.5 h-3.5 inline text-accent" /> to return to your customized height.</li>
                        <li><strong>Auto-Fit Reflow</strong>: Built-in <code>FitAddon</code> dynamically recalculates terminal columns and rows whenever you resize the drawer or window.</li>
                      </ul>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-2">
                    <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Toolbar Status Indicators & Quick Actions</span>
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-[11px]">
                      <div className="p-2 rounded bg-surface-2/60 border border-border-subtle space-y-1">
                        <div className="font-medium text-text-primary flex items-center gap-1.5">
                          <Folder className="w-3 h-3 text-accent" />
                          <span>Path & Project Pill</span>
                        </div>
                        <p className="text-text-secondary text-[10px]">
                          Displays active project name and the current directory folder (e.g. <code>My Project: Root</code> or <code>My Project: tests</code>).
                        </p>
                      </div>

                      <div className="p-2 rounded bg-surface-2/60 border border-border-subtle space-y-1">
                        <div className="font-medium text-text-primary flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          <span>Connection Health</span>
                        </div>
                        <p className="text-text-secondary text-[10px]">
                          Solid emerald dot indicates an active local WebSocket PTY. A pulsing rose dot indicates connecting or reconnecting state.
                        </p>
                      </div>

                      <div className="p-2 rounded bg-surface-2/60 border border-border-subtle space-y-1">
                        <div className="font-medium text-text-primary flex items-center gap-1.5">
                          <Eraser className="w-3 h-3 text-text-secondary" />
                          <span>Clear Screen (Ctrl+L)</span>
                        </div>
                        <p className="text-text-secondary text-[10px]">
                          Flushes visible rows, clears scrollback buffer, and executes PowerShell <code>Clear-Host</code> without terminating your process.
                        </p>
                      </div>

                      <div className="p-2 rounded bg-surface-2/60 border border-border-subtle space-y-1">
                        <div className="font-medium text-text-primary flex items-center gap-1.5">
                          <Trash2 className="w-3 h-3 text-rose-400" />
                          <span>Kill / Delete Session</span>
                        </div>
                        <p className="text-text-secondary text-[10px]">
                          Sends termination signal to gracefully kill the underlying PowerShell process (<code>ptyProcess.kill()</code>) and deletes the active tab.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Part 2: Multi-Tab Concurrency */}
                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <Layers className="w-4 h-4 text-cyan-400" />
                    <span>Part 2: Multi-Tab Session Management & Concurrency</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    Similar to modern browser tabs or Visual Studio Code terminal tabs, you can instantiate multiple concurrent, isolated PowerShell processes simultaneously.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-xs">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                        <Plus className="w-3.5 h-3.5 text-accent" />
                        <span>Spawning New Tabs</span>
                      </span>
                      <p className="text-[11px] text-text-secondary">
                        Click the <strong>+ New</strong> button on the terminal tab strip. A new PowerShell instance (e.g. <code>PowerShell 2</code>) is immediately initialized in the project root with its own isolated PID.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                        <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Instant Switching</span>
                      </span>
                      <p className="text-[11px] text-text-secondary">
                        Click any tab title to switch viewports instantly. Inactive tabs continue running their commands without pause or degradation, retaining full scrollback history.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                        <X className="w-3.5 h-3.5 text-rose-400" />
                        <span>Tab Closure & Zero-State</span>
                      </span>
                      <p className="text-[11px] text-text-secondary">
                        Click the <code>x</code> icon on any tab or click the Trash icon to kill that process. When all tabs are closed, a friendly empty-state prompt appears with a <strong>Launch PowerShell</strong> button.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Part 3: High-Contrast Theme System & Typography */}
                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>Part 3: High-Contrast ANSI Theme Calibration & Modern Typography</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    The terminal automatically synchronizes with the Automation Studio theme (Dark Mode / Light Mode) via dynamic ANSI color palette calibration.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-xs">
                    <div className="p-2.5 rounded bg-[#0d1117] border border-border-subtle text-[#e6edf3] space-y-2">
                      <div className="font-semibold text-xs text-blue-400 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#0d1117] border border-blue-400" />
                        <span>Dark Theme Palette (#0d1117)</span>
                      </div>
                      <p className="text-[11px] text-[#8b949e] leading-relaxed">
                        GitHub Dark canvas calibrated for maximum readability during low-light sessions. Features bright blue cursor (<code>#58a6ff</code>), vibrant pastel ANSI colors, high-contrast bright-black comments (<code>#8b949e</code>), and WCAG AAA contrast compliance.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-white border border-border-subtle text-[#1f2328] space-y-2 shadow-xs">
                      <div className="font-semibold text-xs text-blue-700 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-white border border-blue-700" />
                        <span>Light Theme Palette (#ffffff)</span>
                      </div>
                      <p className="text-[11px] text-[#57606a] leading-relaxed">
                        Crystal-clear white canvas. Critical innovation: ANSI white and bright-white color codes are dynamically mapped to dark slate (<code>#424a53</code>) and dark charcoal (<code>#1f2328</code>)—guaranteeing standard white CLI text from tools is never invisible against white backgrounds!
                      </p>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                    <span className="font-semibold text-xs text-text-primary">Crisp Typography & Clickable Web Links:</span>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li><strong>Font Stack Priority</strong>: Calibrated for ligatures and modern developer font families: <code>'Cascadia Code', 'Cascadia Mono', 'Fira Code', 'JetBrains Mono', Consolas, 'SF Mono', Monaco, monospace</code>.</li>
                      <li><strong>Auto-Detected Clickable Links</strong>: Integrated <code>@xterm/addon-web-links</code> turns URLs (such as <code>http://localhost:9323</code> Playwright reports or external documentation) into clickable links that open directly in a new browser tab.</li>
                    </ul>
                  </div>
                </div>

                {/* Part 4: Keyboard Shortcuts & Mouse Interactions Reference */}
                <div className="space-y-2">
                  <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-accent" />
                    <span>Part 4: Essential Keyboard Shortcuts & Terminal Interaction Cheat Sheet</span>
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                      <span className="text-text-secondary text-[11px]">Toggle Terminal Dock</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px] text-accent">Ctrl + `</kbd>
                    </div>
                    <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                      <span className="text-text-secondary text-[11px]">Clear Screen & Buffer</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px]">Ctrl + L</kbd>
                    </div>
                    <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                      <span className="text-text-secondary text-[11px]">Copy Selected Text</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px]">Ctrl + Shift + C</kbd>
                    </div>
                    <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                      <span className="text-text-secondary text-[11px]">Paste from Clipboard</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px]">Ctrl + Shift + V</kbd>
                    </div>
                    <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                      <span className="text-text-secondary text-[11px]">PowerShell Autocomplete</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px]">Tab</kbd>
                    </div>
                    <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                      <span className="text-text-secondary text-[11px]">Command History Recall</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px]">Up / Down Arrow</kbd>
                    </div>
                    <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                      <span className="text-text-secondary text-[11px]">Cancel / Abort Command</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px]">Ctrl + C</kbd>
                    </div>
                    <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                      <span className="text-text-secondary text-[11px]">Open Detected URL</span>
                      <span className="text-accent text-[10px] font-mono">Click on Link</span>
                    </div>
                    <div className="p-2.5 rounded bg-surface-2/60 border border-border-subtle flex items-center justify-between">
                      <span className="text-text-secondary text-[11px]">Kill Active Session</span>
                      <span className="text-rose-400 text-[10px] font-mono">Trash Icon</span>
                    </div>
                  </div>
                </div>

                {/* Part 5: Persistent Session Lifecycle Across Browser Refreshes */}
                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <Workflow className="w-4 h-4 text-emerald-400" />
                    <span>Part 5: Persistent Session Lifecycle, Output Buffering & Browser Refresh Survival</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    The integrated terminal is engineered with a persistent backend session manager. Terminal processes remain alive independently of browser refresh, page navigation, or temporary WebSocket disconnections.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-xs">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-accent" />
                        <span>Process Survival Across Refreshes</span>
                      </span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Zero Process Interruption</strong>: Pressing <kbd className="px-1 py-0.5 rounded bg-surface-3 font-mono text-[10px]">F5</kbd>, <kbd className="px-1 py-0.5 rounded bg-surface-3 font-mono text-[10px]">Ctrl+R</kbd>, or refreshing localhost does <em>not</em> kill running PowerShell processes.</li>
                        <li><strong>Long-Running CLI Persistence</strong>: Interactive CLI utilities like <code>agy</code>, <code>npm install</code>, dev servers, or long Playwright regression suites continue executing in the background uninterrupted.</li>
                        <li><strong>Identical OS PID</strong>: Upon reattaching, the client connects to the exact same Windows process ID without re-initializing or restarting PowerShell.</li>
                      </ul>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1.5">
                      <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Bounded Ring Output Buffer (2 MB)</span>
                      </span>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                        <li><strong>Continuous Capture</strong>: Node-pty output is continuously written to a memory-bounded FIFO ring buffer (2 MB per session) even when no browser is connected.</li>
                        <li><strong>Instant Replay</strong>: When you reload the website, the buffered console history is automatically replayed into the xterm canvas, restoring full visual state and prompt history.</li>
                        <li><strong>Memory Leak Protection</strong>: Oldest chunks are evicted when memory capacity is reached, preventing unbounded server RAM growth.</li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Part 6: Process Lifecycle, Security Boundaries & Controlled Termination */}
                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <ShieldCheck className="w-4 h-4 text-accent" />
                    <span>Part 6: Process Lifecycle, Security Boundaries & Controlled Termination</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-xs">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-text-primary text-[11px]">Localhost Origin Validation</span>
                      <p className="text-[11px] text-text-secondary leading-normal">
                        The WebSocket server strictly rejects any incoming connection whose <code>Origin</code> header does not match <code>localhost</code> or <code>127.0.0.1</code>, preventing cross-origin browser hijacking.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-text-primary text-[11px]">Safe Working Directory Boundary</span>
                      <p className="text-[11px] text-text-secondary leading-normal">
                        Every terminal session safely resolves and locks its starting working directory to the project root, gracefully rejecting invalid or unauthorized paths.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-text-primary text-[11px]">Explicit Controlled Termination</span>
                      <p className="text-[11px] text-text-secondary leading-normal">
                        Processes are preserved across socket reconnects and page reloads. A process is only terminated upon explicit user action: clicking the <strong>Trash</strong> delete button, executing <code>exit</code>, or stopping the local backend server.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Part 7: Practical Command Recipes & QA Playbook */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                    <Play className="w-4 h-4 text-emerald-400" />
                    <span>Part 7: PowerShell Automation Playbook & Common Command Recipes</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    Because the terminal runs directly in your local environment, all Playwright CLI options, Node.js scripts, git workflows, and system utilities execute immediately with real-time streaming output.
                  </p>

                  <div className="space-y-2">
                    <span className="font-semibold text-xs text-text-primary">1. Interactive Playwright Test Execution</span>
                    <CodeSnippet language="powershell">
{`# Run all tests using Google Chrome
npx playwright test --project=chrome

# Run a specific test spec in headed browser mode (watch live browser execution)
npx playwright test tests/comparisons.spec.js --headed

# Run test cases matching a specific tag or name
npx playwright test --grep "@smoke"

# Run tests with 2 parallel workers and 1 retry
npx playwright test --workers=2 --retries=1

# Step through tests interactively with the Playwright Inspector
npx playwright test tests/comparisons.spec.js --debug

# Open the latest Playwright HTML Report in your browser
npx playwright show-report`}
                    </CodeSnippet>
                  </div>

                  <div className="space-y-2">
                    <span className="font-semibold text-xs text-text-primary">2. Real-Time Git Version Control Operations</span>
                    <CodeSnippet language="powershell">
{`# Check working tree status and modified files
git status

# Review file modifications line-by-line
git diff tests/

# Stage, commit, and push your test spec updates
git add tests/comparisons.spec.js utilities/wordCompare.js
git commit -m "feat(tests): added word comparison verification suite"
git push origin feature/automation-ui

# Inspect recent commit log
git log --oneline -n 5`}
                    </CodeSnippet>
                  </div>

                  <div className="space-y-2">
                    <span className="font-semibold text-xs text-text-primary">3. Environment Variables & Suite Execution</span>
                    <CodeSnippet language="powershell">
{`# Set environment variables for the active PowerShell session
$env:SUITE = "smoke"
$env:ENVIRONMENT = "staging"

# Launch the standalone automation batch suite
.\\suite.bat

# Verify Node.js and Playwright versions
node --version
npx playwright --version`}
                    </CodeSnippet>
                  </div>

                  <div className="space-y-2">
                    <span className="font-semibold text-xs text-text-primary">4. File Inspection & Direct Utility Execution</span>
                    <CodeSnippet language="powershell">
{`# List recently generated test result artifacts
Get-ChildItem -Path "test-results" -Recurse | Select-Object -First 10

# Tail live audit logs in real time
Get-Content "audit-log.json" -Tail 20 -Wait

# Run comparison utilities directly via Node.js
node utilities/wordCompare.js
node utilities/excelCompare.js`}
                    </CodeSnippet>
                  </div>

                  <div className="space-y-2">
                    <span className="font-semibold text-xs text-text-primary">5. Interactive AI Coding Assistant (AGY CLI)</span>
                    <CodeSnippet language="powershell">
{`# Check installed AGY CLI version
agy --version

# Launch interactive AGY development assistant (persists across page reloads!)
agy`}
                    </CodeSnippet>
                  </div>
                </div>
              </div>
            ),
          },
          {
            number: '2.17',
            title: 'Host Machine Profile & Graceful Shutdown (stop-automation.bat)',
            content: (
              <div className="space-y-4">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Located at the top right of the navigation header, the <strong>Profile & System Menu</strong> provides instant visibility into the local Windows workstation hosting Automation Studio, along with safe controls to gracefully terminate localhost services.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2">
                    <div className="flex items-center gap-2 font-semibold text-text-primary">
                      <Laptop className="w-4 h-4 text-accent" />
                      <span>Host Machine Identification</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Clicking the Profile avatar reveals the official Windows computer name (retrieved from the operating system via <code>os.hostname()</code>). This guarantees testers and engineers know precisely which machine is running tests, hosting the database, or running Jenkins builds.
                    </p>
                    <div className="p-2 rounded bg-surface-3/50 border border-border-subtle/60 flex items-center justify-between font-mono text-[11px]">
                      <span className="text-text-muted">Host Workstation:</span>
                      <span className="font-semibold text-text-primary">Local Machine Name</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2">
                    <div className="flex items-center gap-2 font-semibold text-rose-400">
                      <Power className="w-4 h-4 text-rose-400" />
                      <span>Interactive Terminal Services Shutdown</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Clicking <strong>Stop Automation & Jenkins</strong> in the profile menu immediately opens the integrated Windows PowerShell terminal panel and executes <code>.\stop-automation.bat</code> in real time.
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary pl-1">
                      <li>Opens the in-app interactive PowerShell terminal automatically.</li>
                      <li>Types and executes <code>.\stop-automation.bat</code>.</li>
                      <li><strong>Step 1:</strong> Writes intentional <code>shutdown.signal</code> so supervisor knows NOT to restart.</li>
                      <li><strong>Step 2:</strong> Gracefully terminates the Automation Studio Node.js server on <strong>Port 20000</strong>.</li>
                      <li><strong>Step 3:</strong> Cleanly stops the PowerShell supervisor process.</li>
                      <li><strong>Step 4:</strong> Stops the Windows <strong>Jenkins CI</strong> service (with elevation if needed).</li>
                      <li><strong>Detached Worker Safety:</strong> Automatically spawns a detached background worker process so shutdown finishes completely even if the in-app terminal is severed when Node exits.</li>
                      <li>Streams live progress, logs, and a clean shutdown summary directly in the view.</li>
                    </ul>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-surface-2/60 border border-border-subtle text-xs space-y-2">
                  <div className="font-semibold text-text-primary flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-accent" />
                    <span>Real-Time Visibility & Restart Instructions</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    Executing via the terminal guarantees full visibility into every shutdown phase. You see the signal creation, process termination, service check, port release, and final summary. To restart both the Automation Studio UI and Jenkins services at any time, run <code>.\start-automation.bat</code> or configure the automatic logon task (see <strong>Section 1.4: Windows Lifecycle Management</strong>).
                  </p>
                </div>
              </div>
            ),
          },
        ],
      },
      {
        number: '3.0',
        title: 'Playwright Automation Framework Guide',
        category: 'Framework Core',
        icon: Terminal,
        subsections: [
          {
            number: '3.1',
            title: 'Writing Spec Files (.spec.js) & Assertions',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  All test files reside in <code>tests/</code> and must end with <code>.spec.js</code>. Here is the standard architecture of a Playwright test:
                </p>
                <CodeSnippet language="javascript">
{`import { test, expect } from '@playwright/test';
import { ELEMENTS } from '../utilities/globalElements';
import { CONSTANTS } from '../utilities/globalConstants';
import { URLS } from '../utilities/globalUrl';
import { loginAs } from '../utilities/globalActions';

test.describe('Account Creation Workflow', () => {
  test('User successfully submits single account @smoke', async ({ page }) => {
    test.setTimeout(60000); // 60s timeout for heavy workflows

    // 1. Navigate & Authenticate
    await page.goto(URLS.loginPage);
    await loginAs(page, 'USER');

    // 2. Perform Form Interaction
    await ELEMENTS.customerNameInput(page).fill(CONSTANTS.sampleCustomerName);
    await ELEMENTS.accountTypeDropdown(page).selectOption('Single');
    await ELEMENTS.submitButton(page).click();

    // 3. Web-First Assertion
    await expect(ELEMENTS.successBanner(page)).toBeVisible();
    await expect(ELEMENTS.successBanner(page)).toContainText('Account Created');
  });
});`}
                </CodeSnippet>
              </div>
            ),
          },
          {
            number: '3.2',
            title: 'Centralized Locators (utilities/globalElements.js)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  All element selectors are centralized in <code>utilities/globalElements.js</code> as functions taking <code>page</code> and returning Playwright Locators. Follow the Playwright role-first priority:
                </p>
                <CodeSnippet language="javascript">
{`export const ELEMENTS = {
  // 1. Role-First (Highest Priority - Resilient to DOM changes)
  submitButton: (page) => page.getByRole('button', { name: 'Submit Application' }),
  saveDraftButton: (page) => page.getByRole('button', { name: 'Save Draft' }),

  // 2. Form Labels (Accessible form elements)
  customerNameInput: (page) => page.getByLabel('Customer Name'),
  emailInput: (page) => page.getByLabel('Business Email'),

  // 3. Text Content
  termsCheckbox: (page) => page.getByText('I accept the terms and conditions'),

  // 4. Scoped Locators (Narrow down ambiguous elements)
  modalConfirmButton: (page) => page.locator('.modal-dialog').getByRole('button', { name: 'Confirm' }),
};`}
                </CodeSnippet>
              </div>
            ),
          },
          {
            number: '3.3',
            title: 'Shared Actions & Helper Functions (utilities/globalActions.js)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Keep tests concise and maintainable by abstracting multi-step procedures into reusable action functions in <code>utilities/globalActions.js</code>:
                </p>
                <CodeSnippet language="javascript">
{`import { ELEMENTS } from './globalElements';
import { URLS } from './globalUrl';

/**
 * Log into the application with the specified role.
 * @param {import('@playwright/test').Page} page
 * @param {string} role e.g. 'USER' or 'ADMIN'
 */
export async function loginAs(page, role) {
  // Credentials come from .env.local: USER_USERNAME, USER_PASSWORD, ...
  await page.goto(URLS.login);
  await ELEMENTS.usernameInput(page).fill(process.env[\`\${role}_USERNAME\`]);
  await fillSecret(ELEMENTS.passwordInput(page), process.env[\`\${role}_PASSWORD\`]);
  await ELEMENTS.loginButton(page).click();
}`}
                </CodeSnippet>
              </div>
            ),
          },
          {
            number: '3.4',
            title: 'Global Constants & Test Data (utilities/globalConstants.js)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Store test data, expected texts, and static business choices (never passwords) in <code>utilities/globalConstants.js</code>:
                </p>
                <CodeSnippet language="javascript">
{`export const CONSTANTS = {
  sampleCustomerName: 'Acme Global Holdings Ltd',
  defaultTimeout: 30000,
  extendedTimeout: 60000,
  // Never put passwords here: they belong in .env.local.
};`}
                </CodeSnippet>
              </div>
            ),
          },
          {
            number: '3.5',
            title: 'Application URL Routing (utilities/globalUrl.js)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Centralize portal route definitions in <code>utilities/globalUrl.js</code>:
                </p>
                <CodeSnippet language="javascript">
{`const BASE_URL = process.env.BASE_URL || 'https://qa.your-application.example.com';

export const URLS = {
  baseUrl: BASE_URL,
  loginPage: \`\${BASE_URL}/login\`,
  dashboard: \`\${BASE_URL}/dashboard\`,
  newAccount: \`\${BASE_URL}/accounts/new\`,
  customerSearch: \`\${BASE_URL}/customers/search\`,
};`}
                </CodeSnippet>
              </div>
            ),
          },
          {
            number: '3.6',
            title: 'Multi-Browser Planning (test-plans/browsers.json)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Define browser execution plans in <code>test-plans/browsers.json</code>:
                </p>
                <CodeSnippet language="json">
{`{
  "defaultBrowsers": ["chrome"],
  "tests": {
    "User successfully submits single account @smoke": ["chrome"],
    "admin can add a user": ["chrome", "edge"]
  }
}`}
                </CodeSnippet>
                <p className="text-[11px] text-text-muted">
                  Note: Titles in <code>tests</code> must match the test title string in the spec file exactly.
                </p>
              </div>
            ),
          },
          {
            number: '3.7',
            title: 'Command Line Runner & Options (suite.bat)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  If running headless from terminal or CI pipelines, use the Windows batch script <code>suite.bat</code>:
                </p>
                <div className="space-y-1.5 font-mono text-[11px]">
                  <div className="p-2.5 rounded bg-surface-2 border border-border-subtle flex items-center justify-between">
                    <span className="text-[#c9d1d9]">.\suite.bat smoke</span>
                    <span className="text-text-muted">Runs the smoke suite in headless mode</span>
                  </div>
                  <div className="p-2.5 rounded bg-surface-2 border border-border-subtle flex items-center justify-between">
                    <span className="text-[#c9d1d9]">.\suite.bat smoke --headed</span>
                    <span className="text-text-muted">Opens visible browser window</span>
                  </div>
                  <div className="p-2.5 rounded bg-surface-2 border border-border-subtle flex items-center justify-between">
                    <span className="text-[#c9d1d9]">.\suite.bat smoke regression</span>
                    <span className="text-text-muted">Runs multiple suites sequentially</span>
                  </div>
                  <div className="p-2.5 rounded bg-surface-2 border border-border-subtle flex items-center justify-between">
                    <span className="text-[#c9d1d9]">.\suite.bat --all --workers=4</span>
                    <span className="text-text-muted">Runs all suites with 4 parallel workers</span>
                  </div>
                  <div className="p-2.5 rounded bg-surface-2 border border-border-subtle flex items-center justify-between">
                    <span className="text-[#c9d1d9]">.\suite.bat smoke --no-email --no-teams</span>
                    <span className="text-text-muted">Disables outbound notifications</span>
                  </div>
                </div>
              </div>
            ),
          },
          {
            number: '3.8',
            title: 'Handling File Attachments & Uploads',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Store test documents in the <code>File Uploads/</code> directory and attach them using Playwright's <code>setInputFiles</code>:
                </p>
                <CodeSnippet language="javascript">
{`import path from 'path';

test('Upload a document', async ({ page }) => {
  const filePath = path.join(process.cwd(), 'File Uploads', 'sample_id.pdf');
  await page.getByLabel('Upload Identification Document').setInputFiles(filePath);
  await expect(page.getByText('sample_id.pdf uploaded')).toBeVisible();
});`}
                </CodeSnippet>
              </div>
            ),
          },
          {
            number: '3.9',
            title: 'Writing REST API Tests (utilities/globalApi.js)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Execute backend REST API tests using Playwright's built-in <code>request</code> fixture:
                </p>
                <CodeSnippet language="javascript">
{`import { test, expect } from '@playwright/test';

test('Verify account API returns 200', async ({ request }) => {
  const response = await request.get('/api/v1/accounts/12345', {
    headers: {
      'Authorization': \`Bearer \${process.env.API_TOKEN}\`,
      'Accept': 'application/json',
    },
  });

  expect(response.status()).toBe(200);
  const data = await response.json();
  expect(data.status).toBe('ACTIVE');
});`}
                </CodeSnippet>
              </div>
            ),
          },
          {
            number: '3.10',
            title: 'JSON Comparison Utility (utilities/jsonCompare.js)',
            content: (
              <div className="space-y-4">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The framework includes a high-performance JSON structure and data comparison engine located at{' '}
                  <code className="text-accent font-mono">utilities/jsonCompare.js</code>. It enables Playwright specs to validate schema compliance, assert exact field equality, and compare downloaded JSON files against gold-standard baseline templates stored in <code>File Uploads/</code>.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                    <div className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                      <Braces className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Comparison Modes</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li><strong>'keys-only'</strong>: Structural validation. Verifies that all expected keys and nested objects exist with matching data types (e.g. string vs number). Variable values (such as dynamic timestamps, IDs, and session tokens) are ignored.</li>
                      <li><strong>'keys-and-values'</strong>: Strict equality validation. Asserts that all keys match structurally AND all scalar values match exactly.</li>
                    </ul>
                  </div>

                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                    <div className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-accent" />
                      <span>Configuration Options</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary">
                      <li><code>allowExtraKeys</code> (boolean, default <code>false</code>): If true, permits the actual payload to contain fields not declared in the template.</li>
                      <li><code>checkTypes</code> (boolean, default <code>true</code>): Enforces data type parity.</li>
                      <li><code>ignoreCase</code> (boolean, default <code>false</code>): Ignores casing on string comparisons.</li>
                    </ul>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="font-semibold text-xs text-text-primary">Core Utility API Functions:</span>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] text-left border border-border-subtle rounded">
                      <thead className="bg-surface-2/60 text-text-primary font-mono text-[10px]">
                        <tr>
                          <th className="p-2 border-b border-border-subtle">Function Signature</th>
                          <th className="p-2 border-b border-border-subtle">Description & Behavior</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle text-text-secondary">
                        <tr>
                          <td className="p-2 font-mono text-accent">assertJsonMatch(actual, template, options)</td>
                          <td className="p-2">High-level test assertion. Throws descriptive error listing missing keys, extra keys, or value discrepancies if match fails.</td>
                        </tr>
                        <tr>
                          <td className="p-2 font-mono text-accent">compareJson(actual, template, options)</td>
                          <td className="p-2">Analytical engine. Returns structured result object with <code>missingKeys</code>, <code>extraKeys</code>, <code>typeMismatches</code>, and <code>valueMismatches</code>.</td>
                        </tr>
                        <tr>
                          <td className="p-2 font-mono text-accent">compareDownloadedJson(download, templateFileName, options)</td>
                          <td className="p-2">Convenience helper for browser downloads. Accepts Playwright's <code>Download</code> event, reads content, and asserts equivalence.</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="font-semibold text-xs text-text-primary">Automation Example: Validating API Response & Browser Download</span>
                  <CodeSnippet language="javascript">
{`import { test, expect } from '@playwright/test';
import { assertJsonMatch, compareDownloadedJson } from '../utilities/jsonCompare';

test('Validate Account Profile API and Statement Download', async ({ page, request }) => {
  // 1. Validate REST API response against template in 'keys-only' mode
  const apiRes = await request.get('/api/v1/customer/profile');
  const actualPayload = await apiRes.json();
  
  assertJsonMatch(actualPayload, 'sample-account-template.json', {
    mode: 'keys-only',
    allowExtraKeys: true, // Allow new backend fields
  });

  // 2. Intercept and validate browser file download in 'keys-and-values' mode
  await page.goto('/reports');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#download-statement-json'),
  ]);

  const result = await compareDownloadedJson(download, 'sample-account-template.json', {
    mode: 'keys-and-values',
  });
  expect(result.matched).toBe(true);
});`}
                  </CodeSnippet>
                </div>
              </div>
            ),
          },
          {
            number: '3.11',
            title: 'PDF Comparison Utility (utilities/pdfCompare.js)',
            content: (
              <div className="space-y-4">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The framework features an enterprise-grade multi-method PDF comparison engine located at{' '}
                  <code className="text-accent font-mono">utilities/pdfCompare.js</code>. Designed as a universal shared engine, both manual UI testing in the Studio and automated Playwright scripts invoke the exact same comparison algorithms.
                </p>

                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2.5">
                  <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-accent" />
                    <span>Four Primary Comparison Engines Explained in Detail</span>
                  </span>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-xs text-emerald-400 font-mono">Method 1: Text Comparison</span>
                        <span className="text-[10px] font-mono px-1 rounded bg-surface-2 text-text-muted">utilities/pdf/textCompare.js</span>
                      </div>
                      <p className="text-[11px] text-text-secondary">
                        Extracts text streams page-by-page via <code>pdfjs-dist</code>. Features whitespace normalization (collapsing CRLF and consecutive spaces), case sensitivity toggles, and <strong>Dynamic Regex Token Masking</strong> (<code>ignoredPatterns</code>) to replace timestamps, dates, and session IDs with tokens before computing word/line unified diffs via <code>diff</code>.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-xs text-purple-400 font-mono">Method 2: Visual Comparison</span>
                        <span className="text-[10px] font-mono px-1 rounded bg-surface-2 text-text-muted">utilities/pdf/visualCompare.js</span>
                      </div>
                      <p className="text-[11px] text-text-secondary">
                        Rasterizes PDF pages at 150 DPI (<code>scale: 1.5</code>) using <code>@napi-rs/canvas</code> and <code>pdfjs-dist</code> without requiring native Cairo or Python builds. Compares pixels with <code>pixelmatch</code> + <code>pngjs</code>, calculating diff percentages against <code>maxDiffPercent</code> (default 0.05%) and generating red-highlighted diff PNGs. Includes windowed page processing (<code>maxPages: 10</code>) to protect Node memory on 300+ page files and positional fallback for unaligned pages.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-xs text-amber-400 font-mono">Method 3: Structural Comparison</span>
                        <span className="text-[10px] font-mono px-1 rounded bg-surface-2 text-text-muted">utilities/pdf/structureCompare.js</span>
                      </div>
                      <p className="text-[11px] text-text-secondary">
                        Audits document architecture using <code>pdf-lib</code>: verifies identical total page count, MediaBox & CropBox bounding box dimensions across all pages (with 2pt tolerance for renderer rounding), and page orientation (Portrait vs Landscape).
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-xs text-blue-400 font-mono">Method 4: Metadata Comparison</span>
                        <span className="text-[10px] font-mono px-1 rounded bg-surface-2 text-text-muted">utilities/pdf/metadataCompare.js</span>
                      </div>
                      <p className="text-[11px] text-text-secondary">
                        Audits the PDF Info dictionary (Title, Author, Subject, Keywords, Creator, Producer). Automatically ignores dynamic timestamps (<code>CreationDate</code> and <code>ModDate</code>) by default to prevent false test failures across CI environments.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                    <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                      <Split className="w-3.5 h-3.5 text-accent" />
                      <span>5-State Page Alignment Engine</span>
                    </span>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Uses Jaccard sequence similarity matching on extracted text tokens to align pages before running comparisons. Categorizes each page into 5 states:
                    </p>
                    <ul className="list-disc list-inside space-y-0.5 text-[11px] text-text-secondary">
                      <li><code>MATCHED_IDENTICAL</code>: 100% exact text match.</li>
                      <li><code>MATCHED_MODIFIED</code>: High similarity, content revised.</li>
                      <li><code>INSERTED</code>: Page present in actual but not template.</li>
                      <li><code>DELETED</code>: Page in template removed from actual.</li>
                      <li><code>REORDERED</code>: Matching page shifted in sequence.</li>
                    </ul>
                    <p className="text-[10px] text-text-muted italic pt-1">
                      * Page alignment never suppresses downstream differences; it maps pairing contexts for granular evaluation.
                    </p>
                  </div>

                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                    <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Multi-State Precedence Hierarchy</span>
                    </span>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      All method results roll up into an explicit precedence order:
                    </p>
                    <div className="p-2 rounded bg-surface-1 font-mono text-[11px] text-center font-semibold text-text-primary border border-border-subtle">
                      ERROR &gt; FAIL &gt; WARNING &gt; PASS &gt; SKIPPED
                    </div>
                    <ul className="list-disc list-inside space-y-0.5 text-[11px] text-text-secondary pt-1">
                      <li><strong>FAIL</strong>: Any CRITICAL difference in any active method.</li>
                      <li><strong>WARNING</strong>: Discrepancies exist but all within tolerance.</li>
                      <li><strong>PASS</strong>: <code>matched === true</code> only if status is PASS.</li>
                    </ul>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="font-semibold text-xs text-text-primary">Automation Example: Multi-Method Assertion in Playwright Spec</span>
                  <CodeSnippet language="javascript">
{`import { test, expect } from '@playwright/test';
import { assertPdfMatch, comparePdf, compareDownloadedPdf } from '../utilities/pdfCompare';

test('Verify generated report matches baseline template', async ({ page }) => {
  // 1. Intercept browser PDF download event
  await page.goto('/customer/reports');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#export-pdf-report'),
  ]);

  // 2. High-level Assertion: Collects all diffs across all active methods
  // Throws descriptive error if status is not PASS
  await assertPdfMatch(download, 'sample-report.pdf', {
    methods: ['text', 'visual', 'structure', 'metadata'],
    failFast: false, // Collect all differences in one run
    maxPages: 10,    // Windowed processing for memory protection
    textOptions: {
      normalizeWhitespace: true,
      ignoreCase: false,
      ignoredPatterns: [
        '\\\\b\\\\d{4}-\\\\d{2}-\\\\d{2}\\\\b',            // Mask dates: 2026-11-03
        '\\\\b[A-Z0-9]{8}-[A-Z0-9]{4}\\\\b',          // Mask session IDs
        'Statement Date: .*',                         // Mask dynamic header lines
      ],
    },
    visualOptions: {
      pages: [1, 2],         // Specific pages to render visually
      maxDiffPercent: 0.05,  // 0.05% pixel difference tolerance
    },
  });

  // 3. Alternatively, inspect programmatic metrics without throwing
  const result = await comparePdf(download, 'sample-report.pdf', {
    methods: ['structure', 'metadata'],
  });
  expect(result.overallStatus).toBe('PASS');
  expect(result.actualDocument.pageCount).toBe(result.templateDocument.pageCount);
});`}
                  </CodeSnippet>
                </div>
              </div>
            ),
          },
          {
            number: '3.12',
            title: 'Screenshot & Image Comparison Utility (utilities/imageCompare.js)',
            content: (
              <div className="space-y-4">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The framework includes a high-performance visual regression and pixel-by-pixel color comparison utility located at{' '}
                  <code className="text-accent font-mono">utilities/imageCompare.js</code>. Powered by <code>@napi-rs/canvas</code> and <code>pixelmatch</code> in pure JavaScript/WebAssembly without external system graphics dependencies, it supports direct Playwright <code>Page</code> instances, component <code>Locator</code> objects, downloaded images, file paths, and raw Buffers.
                </p>

                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2.5">
                  <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-accent" />
                    <span>Core Visual Regression Features & Mathematical Principles</span>
                  </span>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-xs text-purple-400 font-mono">1. YIQ Perceptual Color Space</span>
                      <p className="text-[11px] text-text-secondary">
                        Evaluates color distance using human-eye perceptual weighting (Luma Y, In-phase I, Quadrature Q). Detects subtle button color shifts (e.g. orange vs blue) and hex changes that naive grayscale or RGB root-mean-square diffing can miss.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-xs text-emerald-400 font-mono">2. Cluster Bounding Box Detection</span>
                      <p className="text-[11px] text-text-secondary">
                        Groups adjacent discrepancy coordinates within 24 pixels into bounding boxes (<code>{`{ x, y, width, height }`}</code>). Draws dashed red indicator boxes directly onto the generated diff image to instantly pinpoint UI elements that moved or broke.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-xs text-amber-400 font-mono">3. Dominant Color Shift Sampling</span>
                      <p className="text-[11px] text-text-secondary">
                        Tracks the maximum color delta and samples the exact peak <code>Expected RGB</code> vs <code>Actual RGB</code> colors across all mismatched pixels, letting you verify brand palette tokens directly.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-xs text-blue-400 font-mono">4. Multi-Source Resolution</span>
                      <p className="text-[11px] text-text-secondary">
                        Accepts Playwright <code>page</code> (full page screenshot), <code>locator</code> (element clip screenshot), <code>download</code> object (browser image download), relative file path, or in-memory <code>Buffer</code> seamlessly.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                  <span className="font-semibold text-xs text-text-primary">Options Reference Table</span>
                  <div className="divide-y divide-border-subtle text-[11px] font-mono">
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">threshold (number, default: 0.1)</span>
                      <span className="text-text-secondary">Perceptual color distance tolerance (0.05 ultra-strict, 0.20 lenient).</span>
                    </div>
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">maxDiffPercent (number, default: 0.05)</span>
                      <span className="text-text-secondary">Max percentage of canvas mismatch area allowed before FAIL.</span>
                    </div>
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">includeAA (boolean, default: false)</span>
                      <span className="text-text-secondary">Set true to enforce strict subpixel anti-aliasing font boundaries.</span>
                    </div>
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">allowDimensionMismatch (boolean, default: true)</span>
                      <span className="text-text-secondary">Auto-resizes canvas to max(w1, w2) × max(h1, h2) instead of throwing error.</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="font-semibold text-xs text-text-primary">Automation Example: Visual Assertions in Playwright Spec</span>
                  <CodeSnippet language="javascript">
{`import { test, expect } from '@playwright/test';
import { assertImageMatch, compareScreenshot, compareDownloadedImage } from '../utilities/imageCompare';

test.describe('Visual Regression Testing', () => {
  test('Verify Login Screen layout matches baseline @visual', async ({ page }) => {
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    // 1. Direct Page Screenshot Assertion
    // Automatically captures page screenshot, compares pixel-by-pixel, and asserts PASS
    await assertImageMatch(page, 'login-screen-baseline.png', {
      threshold: 0.1,         // Strict perceptual color tolerance
      maxDiffPercent: 0.05,   // Allow <= 0.05% pixel variance
    });
  });

  test('Verify Dashboard Widget Card component locator @visual', async ({ page }) => {
    await page.goto('/dashboard');
    const card = page.locator('.dashboard-summary-card');

    // 2. Component-Level Visual Assertion (crops to target element)
    await assertImageMatch(card, 'dashboard-card-baseline.png', {
      threshold: 0.1,
    });
  });

  test('Inspect programmatic pixel metrics and color shifts', async ({ page }) => {
    await page.goto('/login');

    // 3. Programmatic Result Inspection without throwing
    const result = await compareScreenshot(page, 'login-screen-baseline.png', {
      threshold: 0.1,
    });

    expect(result.overallStatus).toBe('PASS');
    expect(result.metrics.diffPercent).toBeLessThanOrEqual(0.05);
    expect(result.metrics.boundingBoxCount).toBe(0);
  });
});`}
                  </CodeSnippet>
                </div>
              </div>
            ),
          },
          {
            number: '3.13',
            title: 'Excel & CSV Comparison Utility (utilities/excelCompare.js)',
            content: (
              <div className="space-y-4">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The framework features a comprehensive multi-format spreadsheet comparison engine located at{' '}
                  <code className="text-accent font-mono">utilities/excelCompare.js</code>. Powered by SheetJS, it enables Playwright tests to validate Excel workbooks (<code>.xlsx</code>, <code>.xls</code>), CSV exports (<code>.csv</code>), and TSV files cell-by-cell against baseline templates.
                </p>

                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2.5">
                  <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-accent" />
                    <span>Core Spreadsheet Comparison Capabilities & Matching Strategies</span>
                  </span>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-xs text-emerald-400 font-mono">1. Multi-Sheet Architecture</span>
                      <p className="text-[11px] text-text-secondary">
                        Audits worksheet counts, sheet names, and dimensions. Flags missing sheets as <code>CRITICAL</code> and extra sheets according to <code>allowExtraSheets</code>.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-xs text-blue-400 font-mono">2. Key-Based Row Matching</span>
                      <p className="text-[11px] text-text-secondary">
                        Pass <code>keyColumns: [&apos;Account ID&apos;]</code> or compound keys to pair rows across actual and baseline workbooks regardless of row sort order or pagination shifts.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-xs text-amber-400 font-mono">3. Numeric Tolerance Handling</span>
                      <p className="text-[11px] text-text-secondary">
                        Specify <code>numberTolerance: 0.01</code> to accommodate currency or floating-point rounding variances without triggering false test assertion failures.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-xs text-purple-400 font-mono">4. Headers-Only Schema Validation</span>
                      <p className="text-[11px] text-text-secondary">
                        Set <code>mode: &apos;headers-only&apos;</code> to verify column contract and field names without executing heavy row data validation on huge 50,000+ line exports.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                  <span className="font-semibold text-xs text-text-primary">Options Reference Table</span>
                  <div className="divide-y divide-border-subtle text-[11px] font-mono">
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">mode (string, default: &apos;data&apos;)</span>
                      <span className="text-text-secondary">&apos;data&apos; (full cell content) or &apos;headers-only&apos; (schema columns).</span>
                    </div>
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">keyColumns (string[], default: null)</span>
                      <span className="text-text-secondary">Primary key columns to match rows out-of-order.</span>
                    </div>
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">allowExtraColumns (boolean, default: false)</span>
                      <span className="text-text-secondary">Permits actual spreadsheet to contain newly added backend columns.</span>
                    </div>
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">numberTolerance (number, default: 0)</span>
                      <span className="text-text-secondary">Allowed delta for float/numeric variance before FAIL.</span>
                    </div>
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">ignoredColumns (string[], default: [])</span>
                      <span className="text-text-secondary">Columns to completely exclude (e.g. dynamic timestamps or IDs).</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="font-semibold text-xs text-text-primary">Automation Example: Asserting Downloaded Financial Statement in Spec</span>
                  <CodeSnippet language="javascript">
{`import { test, expect } from '@playwright/test';
import { assertExcelMatch, compareDownloadedExcel, compareExcel } from '../utilities/excelCompare';

test('Verify generated transaction statement matches baseline template @excel', async ({ page }) => {
  // 1. Intercept browser spreadsheet download event (.xlsx or .csv)
  await page.goto('/customer/reports');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#download-excel-report'),
  ]);

  // 2. High-level Assertion: Throws detailed failure if status is not PASS
  await assertExcelMatch(download, 'sample-test-data.xlsx', {
    mode: 'data',
    allowExtraColumns: true,          // Tolerates newly added system columns
    numberTolerance: 0.01,           // Allows currency rounding variance <= 0.01
    keyColumns: ['Account ID'],      // Match rows by account ID regardless of order
    ignoredColumns: ['Timestamp'],    // Exclude volatile export timestamp column
  });

  // 3. Alternatively, inspect programmatic metrics without throwing
  const result = await compareDownloadedExcel(download, 'sample-test-data.xlsx', {
    keyColumns: ['Account ID'],
  });

  expect(result.overallStatus).toBe('PASS');
  expect(result.metrics.mismatchedCellsCount).toBe(0);
});`}
                  </CodeSnippet>
                </div>
              </div>
            ),
          },
          {
            number: '3.14',
            title: 'Word / DOCX Document Comparison Utility (utilities/wordCompare.js)',
            content: (
              <div className="space-y-4">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The framework features an enterprise-grade Word document comparison engine located at{' '}
                  <code className="text-accent font-mono">utilities/wordCompare.js</code>. Powered by <code>mammoth</code> and <code>jszip</code> in pure JavaScript/WebAssembly with zero Microsoft Office or OS dependencies, it enables Playwright tests to validate Word contracts (<code>.docx</code>, <code>.doc</code>) against baseline templates across 4 independent comparison engines.
                </p>

                <div className="p-3.5 rounded-lg bg-surface-2/40 border border-border-subtle space-y-2.5">
                  <span className="font-semibold text-xs text-text-primary flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-accent" />
                    <span>Core Word Document Comparison Engines & Capabilities</span>
                  </span>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-xs text-emerald-400 font-mono">1. Unified Text Diff & Regex Masking</span>
                      <p className="text-[11px] text-text-secondary">
                        Extracts raw paragraphs and computes line-by-line diffs. Supports <code>ignoredPatterns: [/\\d&#123;4&#125;-\\d&#123;2&#125;-\\d&#123;2&#125;/]</code> to mask volatile contract dates, IDs, and dynamic customer names.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-xs text-blue-400 font-mono">2. Structural Layout & Hierarchy</span>
                      <p className="text-[11px] text-text-secondary">
                        Audits document structure: total paragraph count, embedded table count, and media/attachment counts. Flags missing sections or appended clauses instantly.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-xs text-amber-400 font-mono">3. Table-by-Table Cell Data Matching</span>
                      <p className="text-[11px] text-text-secondary">
                        Extracts HTML table grids and validates rows and cells one-by-one. Supports <code>numberTolerance: 0.01</code> to tolerate currency or fee rounding variances.
                      </p>
                    </div>

                    <div className="p-2.5 rounded bg-surface-1 border border-border-subtle space-y-1">
                      <span className="font-semibold text-xs text-purple-400 font-mono">4. Core Properties & Metadata Audit</span>
                      <p className="text-[11px] text-text-secondary">
                        Unpacks <code>docProps/core.xml</code> to audit Title, Subject, Author/Creator, and Revision number while safely ignoring volatile modification timestamps.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                  <span className="font-semibold text-xs text-text-primary">Options Reference Table</span>
                  <div className="divide-y divide-border-subtle text-[11px] font-mono">
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">methods (string[], default: [&apos;text&apos;, &apos;structure&apos;, &apos;tables&apos;, &apos;metadata&apos;])</span>
                      <span className="text-text-secondary">Array of active comparison engines.</span>
                    </div>
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">failFast (boolean, default: false)</span>
                      <span className="text-text-secondary">Aborts immediately upon first critical discrepancy.</span>
                    </div>
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">textOptions.normalizeWhitespace (boolean, default: true)</span>
                      <span className="text-text-secondary">Collapses multiple spaces, tabs, and non-breaking spaces.</span>
                    </div>
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">textOptions.ignoredPatterns (string[] | RegExp[], default: [])</span>
                      <span className="text-text-secondary">Regex patterns to mask out dynamic tokens before diffing.</span>
                    </div>
                    <div className="py-1.5 flex justify-between">
                      <span className="text-text-primary">tableOptions.numberTolerance (number, default: 0)</span>
                      <span className="text-text-secondary">Allowed delta for float/numeric cell variance before FAIL.</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="font-semibold text-xs text-text-primary">Automation Example: Asserting Downloaded Word Contract in Spec</span>
                  <CodeSnippet language="javascript">
{`import { test, expect } from '@playwright/test';
import { assertWordMatch, compareDownloadedWord, compareWord } from '../utilities/wordCompare';

test('Verify downloaded agreement matches baseline template @word', async ({ page }) => {
  // 1. Intercept browser Word document download event (.docx or .doc)
  await page.goto('/agreements/contracts');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#download-docx-agreement'),
  ]);

  // 2. High-level Assertion: Throws detailed failure if status is not PASS
  await assertWordMatch(download, 'sample-agreement.docx', {
    methods: ['text', 'structure', 'tables', 'metadata'],
    textOptions: {
      normalizeWhitespace: true,
      ignoredPatterns: [/\\d{4}-\\d{2}-\\d{2}/, /ACC-\\d+/], // Ignore dynamic dates & account IDs
    },
    tableOptions: {
      numberTolerance: 0.01,                               // Tolerate <= 0.01 fee rounding
    },
  });

  // 3. Alternatively, inspect programmatic metrics without throwing
  const result = await compareDownloadedWord(download, 'sample-agreement.docx');
  expect(result.overallStatus).toBe('PASS');
  expect(result.metrics.criticalCount).toBe(0);
  expect(result.actualDocument.paragraphCount).toBe(result.templateDocument.paragraphCount);
});`}
                  </CodeSnippet>
                </div>
              </div>
            ),
          },
        ],
      },
      {
        number: '4.0',
        title: 'Reporting, Dashboards & Notifications',
        category: 'Reporting',
        icon: FileBarChart2,
        subsections: [
          {
            number: '4.1',
            title: 'Standalone Dashboard & Playwright HTML Reports',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Upon completion of any suite execution, two distinct report artifacts are saved to <code>reports/&lt;suite&gt;/</code>:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                    <div className="font-semibold text-text-primary">1. Standalone Dashboard (dashboard.html)</div>
                    <p className="text-[11px] text-text-secondary">
                      A self-contained HTML dashboard featuring visual pass/fail donuts, duration charts, and categorized test steps. Can be emailed or opened without a web server.
                    </p>
                  </div>
                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                    <div className="font-semibold text-text-primary">2. Playwright HTML Report (html/index.html)</div>
                    <p className="text-[11px] text-text-secondary">
                      The official Playwright interactive report. Includes full step timelines, network activity traces, DOM snapshots, and video recordings on retries.
                    </p>
                  </div>
                </div>
              </div>
            ),
          },
          {
            number: '4.2',
            title: 'Microsoft Teams Webhooks (Adaptive Cards)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Post formatted Adaptive Cards to Microsoft Teams channels upon test completion:
                </p>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle text-xs text-text-secondary space-y-2">
                  <div className="font-semibold text-text-primary">Configuration Steps:</div>
                  <ol className="list-decimal list-inside space-y-1 text-[11px] pl-1">
                    <li>Create an Incoming Webhook in your Microsoft Teams channel.</li>
                    <li>Add the webhook URL to <code>.env.local</code>:
                      <CodeSnippet language="bash">
{`TEAMS_PROJECT1_WEBHOOK_URL="https://yourorg.webhook.office.com/webhookb2/..."`}
                      </CodeSnippet>
                    </li>
                    <li>In <code>project.json</code>, verify that <code>"teams"</code> is set to <code>"enabled": true</code> and references <code>"project": "PROJECT1"</code>.</li>
                  </ol>
                </div>
              </div>
            ),
          },
          {
            number: '4.3',
            title: 'Automated Email Reports & SMTP Setup',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Send HTML summary emails with embedded donut charts and JUnit XML attachments:
                </p>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle text-xs text-text-secondary space-y-2">
                  <div className="font-semibold text-text-primary">Setup in .env.local:</div>
                  <CodeSnippet language="bash">
{`SMTP_USER="automation-reports@yourorg.com"
SMTP_PASS="your-app-password"`}
                  </CodeSnippet>
                  <div className="font-semibold text-text-primary pt-2">Setup in project.json:</div>
                  <CodeSnippet language="json">
{`{
  "email": {
    "enabled": true,
    "to": ["qa-leads@yourorg.com", "devops@yourorg.com"],
    "charts": true
  }
}`}
                  </CodeSnippet>
                </div>
              </div>
            ),
          },
          {
            number: '4.4',
            title: 'CI/CD GitHub Actions Pipeline',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Integrate Playwright tests into GitHub Actions workflows (<code>.github/workflows/test.yml</code>):
                </p>
                <CodeSnippet language="yaml">
{`name: Automated Test Suite
on: [push, pull_request]

jobs:
  test:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npx playwright install chrome
      - run: .\\suite.bat smoke --no-email
        env:
          TEAMS_PROJECT1_WEBHOOK_URL: \${{ secrets.TEAMS_WEBHOOK }}`}
                </CodeSnippet>
              </div>
            ),
          },
        ],
      },
      {
        number: '5.0',
        title: 'Jenkins CI/CD Integration & Pipeline Operations',
        category: 'CI/CD & Jenkins',
        icon: Server,
        subsections: [
          {
            number: '5.1',
            title: 'What is Jenkins & Role in Test Automation',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  <strong>Jenkins</strong> is the industry-standard open-source automation server used for orchestrating Continuous Integration and Continuous Delivery (CI/CD) pipelines. In enterprise quality engineering, Jenkins automatically executes test suites upon code commits, schedule intervals, or deployment triggers.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3 rounded-md bg-surface-2/60 border border-border-subtle space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-text-primary">
                      <Clock className="w-3.5 h-3.5 text-accent" />
                      <span>Automated Scheduling</span>
                    </div>
                    <p className="text-[11px] text-text-secondary">
                      Runs nightly regressions, hourly health probes, and recurring smoke test suites automatically without requiring manual developer intervention.
                    </p>
                  </div>
                  <div className="p-3 rounded-md bg-surface-2/60 border border-border-subtle space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-text-primary">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Deployment Verification</span>
                    </div>
                    <p className="text-[11px] text-text-secondary">
                      Triggered automatically after new application releases to verify that newly deployed builds in Sandbox, QA, or UAT are stable and bug-free.
                    </p>
                  </div>
                  <div className="p-3 rounded-md bg-surface-2/60 border border-border-subtle space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-text-primary">
                      <Workflow className="w-3.5 h-3.5 text-blue-400" />
                      <span>Studio Orchestration</span>
                    </div>
                    <p className="text-[11px] text-text-secondary">
                      Automation Studio bridges your local test environment directly to remote Jenkins pipelines via authenticated REST APIs, live log streaming, and parameter dispatch.
                    </p>
                  </div>
                </div>
              </div>
            ),
          },
          {
            number: '5.2',
            title: 'Configuring Jenkins Connection & API Tokens (Step-by-Step)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  To connect Automation Studio to your remote or local Jenkins server, open the <strong>Jenkins CI Hub</strong> (/jenkins) and switch to the <strong>Connection Settings</strong> tab.
                </p>
                <div className="p-3.5 rounded bg-surface-2/40 border border-border-subtle space-y-2.5 text-xs text-text-secondary">
                  <div className="font-semibold text-text-primary flex items-center gap-1.5">
                    <Settings className="w-3.5 h-3.5 text-accent" />
                    <span>Step-by-Step Setup Guide:</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-2 text-[11px] pl-1 leading-relaxed">
                    <li>
                      <strong>Jenkins Server URL:</strong> Enter the base URL of your Jenkins instance (e.g. <code>http://localhost:8080</code> or <code>https://jenkins.internal.company.com:8080</code>). Do not include trailing slashes.
                    </li>
                    <li>
                      <strong>Primary Pipeline Job Name:</strong> Enter the exact name of the Jenkins pipeline job configured for this test repository (e.g. <code>My-Project-Automation</code>).
                    </li>
                    <li>
                      <strong>Jenkins Username:</strong> Enter the username of your authorized Jenkins user account (e.g. <code>jenkins_user</code>).
                    </li>
                    <li>
                      <strong>Generate & Paste API Token:</strong> In Jenkins, passwords should never be used for automated REST calls. Instead, generate a personal API token:
                      <div className="mt-1.5 p-2.5 rounded bg-[#0c0e12] border border-border-subtle space-y-1 font-mono text-[10px] text-[#c9d1d9]">
                        <div>1. In Jenkins web UI, click your user profile name (top-right corner).</div>
                        <div>2. Click &quot;Configure&quot; in the left sidebar menu.</div>
                        <div>3. Scroll down to the &quot;API Token&quot; section.</div>
                        <div>4. Click &quot;Add new Token&quot;, enter a label (e.g. &quot;Automation Studio&quot;), and click &quot;Generate&quot;.</div>
                        <div>5. Copy the generated alphanumeric token and paste it into Studio&apos;s API Token input.</div>
                      </div>
                    </li>
                    <li>
                      <strong>Security Guarantee:</strong> Your API Token is strictly persisted inside <code>.env.local</code> as <code>JENKINS_API_TOKEN=...</code>. It is completely masked in the UI and NEVER committed to Git.
                    </li>
                    <li>
                      <strong>Test Connection:</strong> Click the <strong>Test Connection</strong> button to verify ping, authentication, and Crumb Issuer status.
                    </li>
                  </ol>
                </div>
              </div>
            ),
          },
          {
            number: '5.3',
            title: 'CSRF Protection & Crumb Issuer Setup',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Modern Jenkins servers enforce Cross-Site Request Forgery (CSRF) protection. Any remote HTTP POST call (such as triggering builds) must include a valid <code>Jenkins-Crumb</code> header token.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                    <div className="font-semibold text-text-primary flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-accent" />
                      <span>Automatic Crumb Handling</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      Automation Studio has built-in Crumb negotiation. Before triggering any remote job, the backend calls <code>/crumbIssuer/api/json</code>, retrieves the active token, and includes <code>Jenkins-Crumb: &lt;hash&gt;</code> in all request headers automatically.
                    </p>
                  </div>
                  <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                    <div className="font-semibold text-text-primary flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      <span>Resolving 403 No Valid Crumb</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      If you receive a <code>403 No valid crumb was included</code> error, ensure <strong>Crumb Issuer</strong> is enabled in Connection Settings. If behind an enterprise reverse proxy, ask your Jenkins administrator to enable <em>&quot;Enable proxy compatibility&quot;</em> under Manage Jenkins ➔ Security.
                    </p>
                  </div>
                </div>
              </div>
            ),
          },
          {
            number: '5.4',
            title: 'Declarative Jenkinsfile & Pipeline Stages Explained',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The test automation pipeline is codified in the root <code>Jenkinsfile</code> using Jenkins Declarative Pipeline syntax. You can edit and validate this file directly in the Studio under <strong>Jenkins CI Hub ➔ Declarative Jenkinsfile</strong>:
                </p>
                <CodeSnippet language="groovy">
{`pipeline {
    agent any

    options {
        // Prevent concurrent executions from conflicting on the same agent
        disableConcurrentBuilds()
    }

    stages {
        stage('Verify Environment') {
            steps {
                bat 'node --version'
                bat 'npm --version'
                bat 'git --version'
            }
        }

        stage('Install Dependencies') {
            steps {
                bat 'npm ci'
            }
        }

        stage('Install Chrome') {
            steps {
                bat 'npx playwright install chrome'
            }
        }

        stage('Prepare Test Reports') {
            steps {
                bat 'if exist "reports\\\\smoke" rmdir /S /Q "reports\\\\smoke"'
            }
        }

        stage('Run Smoke Tests and Send Email') {
            steps {
                withCredentials([file(credentialsId: 'automation-env-local', variable: 'ENV_FILE')]) {
                    bat '''
                        copy /Y "%ENV_FILE%" ".env.local"
                        node --env-file=.env.local scripts\\\\run-suite.js smoke
                        set "EXIT_CODE=%ERRORLEVEL%"
                        del /F /Q ".env.local"
                        exit /b %EXIT_CODE%
                    '''
                }
            }
        }
    }

    post {
        always {
            junit testResults: 'reports/smoke/results.xml', allowEmptyResults: true
            archiveArtifacts artifacts: 'reports/smoke/**,test-results/**', allowEmptyArchive: true
        }
    }
}`}
                </CodeSnippet>
              </div>
            ),
          },
          {
            number: '5.5',
            title: 'Triggering Remote Parameterized Builds from Studio',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  You can trigger targeted test runs on your remote Jenkins server without opening the Jenkins web interface:
                </p>
                <ol className="list-decimal list-inside text-xs text-text-secondary space-y-1.5 pl-1">
                  <li>Navigate to <strong>Jenkins CI Hub ➔ Trigger Remote Jenkins Build</strong>.</li>
                  <li><strong>Target Job:</strong> Select the target pipeline (e.g. <code>My-Project-Automation</code>).</li>
                  <li><strong>Target Suite:</strong> Choose which suite to run (e.g. <code>smoke</code> or <code>regression</code>).</li>
                  <li><strong>Target Browser:</strong> Select <code>Google Chrome</code>, <code>Microsoft Edge</code>, or both.</li>
                  <li><strong>Execution Parameters:</strong> Choose the environment (<code>Sandbox</code>, <code>QA</code>, <code>UAT</code>, <code>PROD</code>), set retry count, toggle Headed mode, and adjust parallel workers.</li>
                  <li>Click <strong>Trigger Remote Build</strong>. Automation Studio requests a parameterized build via the Jenkins REST API, monitors the build queue, and displays the assigned build number and live status!</li>
                </ol>
              </div>
            ),
          },
          {
            number: '5.6',
            title: 'Monitoring Builds, Filtered History & Console Output',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The <strong>Monitored Pipeline Hub</strong> is built to manage large enterprise build histories (including pipelines with over 450+ historical executions):
                </p>
                <div className="space-y-2 text-xs">
                  <div className="p-2.5 rounded bg-surface-2/40 border border-border-subtle flex items-start gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-accent/15 text-accent font-mono text-[10px] shrink-0">Pagination</span>
                    <span className="text-text-secondary text-[11px]">Displays 20 builds per page with First, Previous, Next, Last, and a direct <em>Go to Page</em> jump box.</span>
                  </div>
                  <div className="p-2.5 rounded bg-surface-2/40 border border-border-subtle flex items-start gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 font-mono text-[10px] shrink-0">Multi-Column Search</span>
                    <span className="text-text-secondary text-[11px]">Search builds by exact Build Number (<code>#452</code>), execution status (<code>SUCCESS</code>, <code>FAILURE</code>), date/time, duration, or parameters.</span>
                  </div>
                  <div className="p-2.5 rounded bg-surface-2/40 border border-border-subtle flex items-start gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-mono text-[10px] shrink-0">Console Viewer</span>
                    <span className="text-text-secondary text-[11px]">Click <strong>Console Output</strong> on any build row to open the live terminal modal with real-time autoscroll, keyword search, and copy tools.</span>
                  </div>
                </div>
              </div>
            ),
          },
          {
            number: '5.7',
            title: 'Local CI Pipeline Simulator (Offline Execution)',
            content: (
              <div className="space-y-3">
                <p className="text-xs text-text-secondary leading-relaxed">
                  The <strong>Local CI Pipeline Simulator</strong> tab allows you to run and debug the entire CI pipeline locally on Windows without needing a remote Jenkins server:
                </p>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle text-xs text-text-secondary space-y-2">
                  <div className="font-semibold text-text-primary">Why use the Simulator:</div>
                  <ul className="list-disc list-inside space-y-1 text-[11px] pl-1">
                    <li><strong>Fast Feedback:</strong> Validates pipeline stages and scripts before committing code to Git.</li>
                    <li><strong>Zero Dependencies:</strong> Runs entirely on your local machine using Node.js child processes.</li>
                    <li><strong>Stage Breakdown:</strong> Visualizes step-by-step stage progress (Checkout ➔ Environment Verify ➔ Dependency Install ➔ Test Run ➔ Artifacts) with live timers and logs.</li>
                  </ul>
                </div>
              </div>
            ),
          },
          {
            number: '5.8',
            title: 'Jenkins Troubleshooting & Common Error Resolutions',
            content: (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-2">
                  <div className="font-semibold text-rose-400 flex items-center gap-1.5">
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Common Jenkins Errors & Solutions</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1.5 text-[11px] text-text-secondary pl-1">
                    <li>
                      <strong>401 Unauthorized:</strong> Your Jenkins API token is invalid or expired. Generate a fresh API token in your Jenkins user profile and save it in Connection Settings.
                    </li>
                    <li>
                      <strong>403 Forbidden / No valid crumb:</strong> Ensure the user account has <code>Job/Build</code>, <code>Job/Read</code>, and <code>Job/Cancel</code> permissions on the Jenkins server. Verify <strong>Crumb Issuer</strong> is set to enabled.
                    </li>
                    <li>
                      <strong>ETIMEDOUT / ECONNREFUSED:</strong> The Jenkins server is offline or unreachable over the network. Confirm your corporate VPN is connected and that the port (e.g. <code>8080</code> or <code>35000</code>) is not blocked by local Windows Defender or firewall.
                    </li>
                    <li>
                      <strong>Executable &apos;chrome&apos; not found on Jenkins Agent:</strong> The remote agent lacks Google Chrome. Add <code>npx playwright install chrome</code> to the build stages in your <code>Jenkinsfile</code>.
                    </li>
                    <li>
                      <strong>Missing Reports / Empty Archive:</strong> In the <code>Jenkinsfile</code> post block, ensure <code>allowEmptyResults: true</code> and <code>allowEmptyArchive: true</code> are set on JUnit and artifact archivers.
                    </li>
                  </ul>
                </div>
              </div>
            ),
          },
        ],
      },
      {
        number: '6.0',
        title: 'Troubleshooting & Error Resolution Center',
        category: 'Troubleshooting',
        icon: AlertTriangle,
        subsections: [
          {
            number: '6.1',
            title: '"Another test execution is currently running" (409 Conflict)',
            content: (
              <div className="p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/10 space-y-2 text-xs">
                <div className="font-semibold text-amber-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Cause: Concurrency Execution Lock</span>
                </div>
                <p className="text-text-secondary leading-relaxed">
                  The studio enforces a strict single-active run lock so that multiple browser processes do not corrupt test reports or contend for local browser instances.
                </p>
                <div className="pt-1 border-t border-amber-500/20 text-text-primary">
                  <strong>Resolution:</strong>
                  <ul className="list-disc list-inside mt-1 space-y-1 pl-1 text-[11px] text-text-secondary">
                    <li>Navigate to <strong>Execution Studio</strong> and click <strong>Cancel Execution</strong>.</li>
                    <li>Or wait for the active run to complete naturally.</li>
                    <li>If a process was terminated abruptly in terminal, restart <code>start-automation.bat</code> to reset the server state.</li>
                  </ul>
                </div>
              </div>
            ),
          },
          {
            number: '6.2',
            title: '"Timeout 30000ms exceeded" / Element Not Found',
            content: (
              <div className="space-y-3 text-xs">
                <p className="text-text-secondary leading-relaxed">
                  <strong>Cause:</strong> Playwright waited 30 seconds for an element to appear or become clickable, but the page never reached the expected state.
                </p>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-2">
                  <div className="font-semibold text-text-primary">Resolution Checklist:</div>
                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-text-secondary pl-1">
                    <li>Verify the locator in <code>utilities/globalElements.js</code> matches the current application DOM.</li>
                    <li>If the operation involves heavy network processing or file uploads, raise the test timeout:
                      <CodeSnippet language="javascript">
{`test.setTimeout(60000); // 60 seconds`}
                      </CodeSnippet>
                    </li>
                    <li>Run the test in headed mode via <strong>Test Cases ➔ Run Spec ➔ Headed</strong> to observe where the page is getting stuck.</li>
                  </ol>
                </div>
              </div>
            ),
          },
          {
            number: '6.3',
            title: '"strict mode violation: locator resolved to 2 elements"',
            content: (
              <div className="space-y-3 text-xs">
                <p className="text-text-secondary leading-relaxed">
                  <strong>Cause:</strong> A selector matches more than one button or input on the page. Playwright refuses to click ambiguous elements to prevent false positives.
                </p>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-2">
                  <div className="font-semibold text-text-primary">Resolution:</div>
                  <p className="text-[11px] text-text-secondary">
                    Make your locator exact with accessible names, or scope it to the containing dialog:
                  </p>
                  <CodeSnippet language="javascript">
{`// Option 1: Accessible role with exact name match
page.getByRole('button', { name: 'Save', exact: true });

// Option 2: Scoped container locator
page.locator('.dialog-footer').getByRole('button', { name: 'Save' });`}
                  </CodeSnippet>
                </div>
              </div>
            ),
          },
          {
            number: '6.4',
            title: '"Chromium distribution \'chrome\' is not found"',
            content: (
              <div className="space-y-3 text-xs">
                <p className="text-text-secondary leading-relaxed">
                  <strong>Cause:</strong> Google Chrome or Microsoft Edge is not installed in the standard Windows directory.
                </p>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-2">
                  <div className="font-semibold text-text-primary">Resolution:</div>
                  <p className="text-[11px] text-text-secondary">
                    Install Chrome normally, or install browser binaries directly via Playwright:
                  </p>
                  <CodeSnippet language="bash">
{`npx playwright install chrome msedge`}
                  </CodeSnippet>
                </div>
              </div>
            ),
          },
          {
            number: '6.5',
            title: 'External IDE (VS Code / Cursor / Antigravity) Does Not Open',
            content: (
              <div className="space-y-3 text-xs">
                <p className="text-text-secondary leading-relaxed">
                  <strong>Cause:</strong> The IDE command (<code>code</code>, <code>cursor</code>, or <code>antigravity</code>) is not registered in your Windows <code>PATH</code>.
                </p>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-2">
                  <div className="font-semibold text-text-primary">How to enable the VS Code CLI:</div>
                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-text-secondary pl-1">
                    <li>Open VS Code on your desktop.</li>
                    <li>Press <kbd className="kbd text-[10px]">Ctrl+Shift+P</kbd> to open the Command Palette.</li>
                    <li>Type: <code>Shell Command: Install &apos;code&apos; command in PATH</code> and press Enter.</li>
                    <li>Restart your terminal and <code>start-automation.bat</code>. Clicking the IDE button will now open files instantly!</li>
                  </ol>
                </div>
              </div>
            ),
          },
          {
            number: '6.6',
            title: 'API Tests: 401 Unauthorized / ECONNREFUSED',
            content: (
              <div className="space-y-3 text-xs">
                <p className="text-text-secondary leading-relaxed">
                  <strong>Cause:</strong> Missing API tokens or unreachable server endpoint.
                </p>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary pl-1">
                  <li><strong>401 Unauthorized:</strong> Ensure <code>API_TOKEN</code> or <code>API_USERNAME</code> / <code>API_PASSWORD</code> are populated in <code>.env.local</code>.</li>
                  <li><strong>ECONNREFUSED / ENOTFOUND:</strong> Check your corporate VPN connection, verify that the environment is online, and confirm <code>API_BASE_URL</code>.</li>
                </ul>
              </div>
            ),
          },
          {
            number: '6.7',
            title: 'SMTP Email Authentication & Delivery Errors',
            content: (
              <div className="space-y-3 text-xs">
                <p className="text-text-secondary leading-relaxed">
                  <strong>Common Errors:</strong>
                </p>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-text-secondary pl-1">
                  <li><code>Invalid login: 535 Authentication unsuccessful</code>: Using normal account password with 2FA enabled. Create a Microsoft 365 or Gmail <em>App Password</em> and paste it into <code>SMTP_PASS</code> in <code>.env.local</code>.</li>
                  <li><code>SendAsDenied / 554 5.2.252</code>: The <code>from</code> address in <code>project.json</code> must match the <code>SMTP_USER</code> email address.</li>
                  <li><code>ETIMEDOUT on port 587</code>: Corporate firewall is blocking outbound SMTP port 587. Check with network IT.</li>
                </ul>
              </div>
            ),
          },
          {
            number: '6.8',
            title: 'Missing Screenshots or Traces in Reports',
            content: (
              <div className="space-y-3 text-xs">
                <p className="text-text-secondary leading-relaxed">
                  Playwright is configured to record traces only on test <strong>retries</strong> to optimize speed and disk storage.
                </p>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-1.5">
                  <div className="font-semibold text-text-primary">To guarantee traces on every failure:</div>
                  <p className="text-[11px] text-text-secondary">
                    Run tests with at least 1 retry (<code>--retries=1</code>) or pass <code>--trace on</code> in your runner options.
                  </p>
                </div>
              </div>
            ),
          },
          {
            number: '6.9',
            title: '"Cannot redeclare block-scoped variable" (SyntaxError / Duplicate Middleware)',
            content: (
              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/10 space-y-2">
                  <div className="font-semibold text-amber-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Cause: Duplicate Identifier in Same Scope</span>
                  </div>
                  <p className="text-text-secondary leading-relaxed">
                    In ES6+ JavaScript and TypeScript, variables declared with <code>const</code> or <code>let</code> are strictly block-scoped. Declaring the same identifier (e.g. <code>const excelUpload = ...</code>) multiple times in the same file raises a fatal <code>SyntaxError: Identifier has already been declared</code>.
                  </p>
                </div>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-2">
                  <div className="font-semibold text-text-primary">Resolution:</div>
                  <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-text-secondary pl-1">
                    <li>Search the file (e.g. <code>automation-ui/backend/src/server.js</code>) for the duplicated identifier (e.g. <code>excelUpload</code>).</li>
                    <li>Consolidate duplicate declarations into a single definition at the top of the file:
                      <CodeSnippet language="javascript">
{`// Maintain exactly one declaration per middleware or upload configuration
const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 2 },
});`}
                      </CodeSnippet>
                    </li>
                    <li>Remove any duplicate route definitions (e.g. duplicate <code>/api/comparison/excel/run</code> handlers).</li>
                    <li>Validate syntax cleanly before launching using Node's syntax check flag:
                      <CodeSnippet language="bash">
{`node -c automation-ui/backend/src/server.js`}
                      </CodeSnippet>
                    </li>
                  </ol>
                </div>
              </div>
            ),
          },
          {
            number: '6.10',
            title: 'Integrated Terminal: WebSocket Connection Error or "Connecting..." Status',
            content: (
              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/10 space-y-2">
                  <div className="font-semibold text-amber-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Cause: WebSocket Connection Interrupted or ConPTY Initialization Failure</span>
                  </div>
                  <p className="text-text-secondary leading-relaxed">
                    The terminal dock displays a pulsing rose indicator labeled <code>Connecting...</code> when the frontend cannot establish or maintain the WebSocket handshake with <code>ws://127.0.0.1:20000/api/terminal/ws</code>, or if Windows PowerShell execution is blocked by local execution policies.
                  </p>
                </div>
                <div className="p-3 rounded bg-surface-2/40 border border-border-subtle space-y-2">
                  <div className="font-semibold text-text-primary">Resolution Checklist:</div>
                  <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-text-secondary pl-1">
                    <li><strong>Verify Backend Server Status</strong>: Open <code>http://127.0.0.1:20000/api/terminal/info</code> in your browser. It should return a valid JSON object with <code>shell: "PowerShell"</code> and active session counts. If offline, run <code>start-automation.bat</code>.</li>
                    <li><strong>Check PowerShell Execution Policy</strong>: If PowerShell starts but fails to execute scripts or batch runners (<code>File cannot be loaded because running scripts is disabled on this system</code>), open a standard Windows PowerShell window as Administrator and execute:
                      <CodeSnippet language="powershell">
{`Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`}
                      </CodeSnippet>
                    </li>
                    <li><strong>Verify Corporate Proxy / Firewall Exceptions</strong>: Some corporate web proxies intercept or terminate persistent WebSocket upgrade requests on <code>localhost:20000</code>. Ensure <code>127.0.0.1</code> and <code>localhost</code> are configured in your Windows proxy bypass list.</li>
                    <li><strong>Reset Active Terminal Session</strong>: Click the <strong>Trash</strong> icon in the terminal toolbar to terminate any hung processes and click <strong>Launch PowerShell</strong> to spawn a fresh, clean instance.</li>
                  </ol>
                </div>
              </div>
            ),
          },
        ],
      },
      {
        number: '7.0',
        title: 'Frequently Asked Questions (FAQ)',
        category: 'FAQ',
        icon: HelpCircle,
        subsections: [
          {
            number: '7.1',
            title: 'How do I run only one specific test for debugging?',
            content: (
              <p className="text-xs text-text-secondary leading-relaxed">
                Go to <strong>Test Cases</strong> (/test-cases), expand the spec card, and click the <strong>Run</strong> button directly on that test. You can check the <strong>Headed Browser</strong> toggle to watch the browser execution in real-time.
              </p>
            ),
          },
          {
            number: '7.2',
            title: 'How do I add a new locator using Playwright best practices?',
            content: (
              <p className="text-xs text-text-secondary leading-relaxed">
                Go to <strong>Utilities & Locators</strong> (/utilities) and click <strong>+ Add Item</strong>. Choose <strong>getByRole</strong> (recommended by Playwright over CSS selectors), select the ARIA role (e.g. <code>button</code>, <code>textbox</code>), enter the button text or label, and click Add. It will automatically update <code>globalElements.js</code>.
              </p>
            ),
          },
          {
            number: '7.3',
            title: 'How do I record user interactions on a live page?',
            content: (
              <p className="text-xs text-text-secondary leading-relaxed">
                On the <strong>Test Cases</strong> page, click <strong>Record Flow</strong>. Enter your portal URL and click <strong>Launch Playwright Inspector</strong>. Once you finish clicking in the browser, paste the recorded code into the import wizard to extract locators or save as a new spec file.
              </p>
            ),
          },
          {
            number: '7.4',
            title: 'Where do I store credentials safely?',
            content: (
              <p className="text-xs text-text-secondary leading-relaxed">
                Store credentials and API tokens in <code>.env.local</code> in the workspace root. This file is git-ignored and never committed. In the Studio under <strong>Project Settings</strong>, you can verify which secrets are detected (boolean status only, values are masked for security).
              </p>
            ),
          },
          {
            number: '7.5',
            title: 'How do I prevent test flakiness and race conditions?',
            content: (
              <p className="text-xs text-text-secondary leading-relaxed">
                Avoid arbitrary fixed sleeps like <code>page.waitForTimeout(5000)</code>. Instead, rely on Playwright&apos;s automatic web-first assertions like <code>await expect(locator).toBeVisible()</code>. Ensure each test generates unique test data (e.g. <code>`User_\${Date.now()}`</code>) so parallel workers don&apos;t collide.
              </p>
            ),
          },
          {
            number: '7.6',
            title: 'Can I run tests if Jenkins is offline or unreachable?',
            content: (
              <p className="text-xs text-text-secondary leading-relaxed">
                Yes! Automation Studio is completely self-contained. You can execute individual tests on <strong>Test Cases</strong>, run entire test suites on <strong>Execution Studio</strong>, execute multi-step workflows on <strong>API Flows</strong>, and run full CI pipeline simulations locally on the <strong>Local CI Simulator</strong> tab without any active Jenkins server or internet connection.
              </p>
            ),
          },
          {
            number: '7.7',
            title: 'Where is my Jenkins API token stored? Is it safe to commit?',
            content: (
              <p className="text-xs text-text-secondary leading-relaxed">
                Your Jenkins API Token is stored strictly inside <code>.env.local</code> as <code>JENKINS_API_TOKEN=...</code>. The committed <code>test-plans/jenkins-config.json</code> file intentionally leaves <code>&quot;apiToken&quot;: &quot;&quot;</code> blank. Because <code>.env.local</code> is listed in <code>.gitignore</code>, your token is never exposed to Git or remote repositories.
              </p>
            ),
          },
          {
            number: '7.8',
            title: 'How do I add custom parameters to Jenkins build executions?',
            content: (
              <p className="text-xs text-text-secondary leading-relaxed">
                On the <strong>Trigger Remote Jenkins Build</strong> tab, the trigger wizard automatically dispatches standard parameters: <code>SUITE</code>, <code>BROWSER</code>, <code>ENVIRONMENT</code>, <code>HEADED</code>, <code>WORKERS</code>, and <code>RETRIES</code>. If your Jenkins job expects additional string or boolean parameters, configure them in your Jenkins Pipeline Job settings; the Jenkins REST API accepts matching query parameters seamlessly.
              </p>
            ),
          },
          {
            number: '7.9',
            title: 'How do I compare Excel workbooks and CSV exports against baseline data?',
            content: (
              <p className="text-xs text-text-secondary leading-relaxed">
                You can compare spreadsheets interactively on <strong>Comparison Tools ➔ Excel / CSV Compare</strong> (/comparison-tools), or programmatically inside your test specs using <code>assertExcelMatch(download, &apos;template.xlsx&apos;, &#123; keyColumns: [&apos;Account ID&apos;], numberTolerance: 0.01 &#125;)</code>. The shared engine automatically parses worksheets, matches rows by primary key or position, and catches cell-level data and type mismatches.
              </p>
            ),
          },
          {
            number: '7.10',
            title: 'How do I compare Word (.docx) documents against baseline templates in automated tests?',
            content: (
              <p className="text-xs text-text-secondary leading-relaxed">
                You can audit Word documents interactively on <strong>Comparison Tools ➔ Word / DOCX Compare</strong> (/comparison-tools), or programmatically inside your test specs using <code>assertWordMatch(download, &apos;sample-agreement.docx&apos;, &#123; textOptions: &#123; ignoredPatterns: [/\\d&#123;4&#125;-\\d&#123;2&#125;-\\d&#123;2&#125;/] &#125;, tableOptions: &#123; numberTolerance: 0.01 &#125; &#125;)</code>. The shared engine extracts text paragraphs, table cells, structural hierarchy, and core XML properties without needing Microsoft Office installed.
              </p>
            ),
          },
          {
            number: '7.11',
            title: 'How do I use the Integrated Windows PowerShell Terminal in the browser?',
            content: (
              <div className="space-y-2 text-xs text-text-secondary leading-relaxed">
                <p>
                  Press <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px] text-accent">Ctrl+`</kbd> (or <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px] text-accent">Cmd+`</kbd> on macOS) or click the <strong>Terminal</strong> button in the top header or sidebar navigation rail.
                </p>
                <p>
                  The terminal connects directly to an actual local Windows PowerShell session powered by ConPTY and <code>node-pty</code>. It provides full ANSI 256-color support, working directory persistence, environment variables, multi-tab concurrency, vertical resizing (160px to 85vh), and native execution of <code>git</code>, <code>npm</code>, <code>npx playwright test</code>, and PowerShell cmdlets without leaving Automation Studio.
                </p>
              </div>
            ),
          },
          {
            number: '7.12',
            title: 'Do terminal processes keep running if I minimize the panel or refresh the entire browser page?',
            content: (
              <div className="space-y-2 text-xs text-text-secondary leading-relaxed">
                <p>
                  <strong>Yes, absolutely!</strong> Terminal sessions are managed by a persistent backend session manager. Closing the terminal drawer (via <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px] text-accent">Ctrl+`</kbd> or <strong>X</strong>), navigating across pages, or refreshing the entire browser page (<kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px]">F5</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-surface-3 font-mono text-[10px]">Ctrl+R</kbd>) does <em>not</em> terminate running PowerShell processes.
                </p>
                <p>
                  Upon page reload, Automation Studio automatically discovers active backend sessions, reattaches to the exact same operating system PID, and replays the buffered terminal history seamlessly. Processes are only terminated when you explicitly click the <strong>Trash</strong> delete icon, execute <code>exit</code>, or shut down the backend server.
                </p>
              </div>
            ),
          },
          {
            number: '7.13',
            title: 'Can I run headed Playwright tests or launch the Playwright Inspector directly from the integrated terminal?',
            content: (
              <div className="space-y-2 text-xs text-text-secondary leading-relaxed">
                <p>
                  <strong>Yes, absolutely.</strong> Because the integrated terminal connects directly to your local Windows environment via ConPTY (rather than a sandboxed container), interactive graphical applications launch normally on your desktop.
                </p>
                <p>
                  For example, executing <code>npx playwright test --headed</code> will open a live Google Chrome or Microsoft Edge browser window, while executing <code>npx playwright test --debug</code> launches the visual Playwright Inspector with breakpoints, element pickers, and DOM exploration tools.
                </p>
              </div>
            ),
          },
          {
            number: '7.14',
            title: 'Can I run interactive CLI tools like AGY or long-running tasks in the integrated terminal?',
            content: (
              <div className="space-y-2 text-xs text-text-secondary leading-relaxed">
                <p>
                  <strong>Yes!</strong> Interactive command-line applications like <code>agy</code>, interactive Node.js scripts, and full Playwright test suites run natively inside PowerShell ConPTY.
                </p>
                <p>
                  Even if an interactive AGY session or test runner is actively waiting for input, refreshing the localhost website will not kill it. The session manager preserves the child process and continuous I/O stream, allowing you to reload the website and immediately resume interacting with AGY right where you left off.
                </p>
              </div>
            ),
          },
          {
            number: '7.15',
            title: 'How does Automation Studio start automatically on Windows logon, and how does crash recovery work?',
            content: (
              <div className="space-y-2 text-xs text-text-secondary leading-relaxed">
                <p>
                  Automation Studio registers a Windows Task Scheduler task named <code>AutomationStudioStartup</code> configured with trigger <code>AtLogon</code> for your interactive Windows user and <code>HighestAvailable</code> execution privileges. When you log in, Windows launches <code>scripts/startup-controller.ps1</code>, which verifies prerequisites, ensures Jenkins is RUNNING, starts the detached background supervisor (<code>scripts/backend-supervisor.ps1</code>), waits for <code>http://127.0.0.1:20000/api/health</code> to report ok, and launches your default web browser only once.
                </p>
                <p>
                  If the Node.js backend ever crashes unexpectedly, the background supervisor detects the exit, waits 5 seconds, restarts the process with a new PID, and verifies health—without reopening the browser. To install or test the task, see the full 6-step walkthrough in <strong>Section 1.4: Windows Lifecycle Management</strong>.
                </p>
              </div>
            ),
          },
        ],
      },
    ],
    [copiedCode]
  );

  // Filter sections and subsections based on search query
  const filteredSections = useMemo(() => {
    if (!search.trim()) return docSections;
    const q = search.toLowerCase();
    return docSections
      .map((sec) => {
        const matchingSubs = sec.subsections.filter(
          (sub) =>
            sub.number.includes(q) ||
            sub.title.toLowerCase().includes(q)
        );
        const secMatches =
          sec.number.includes(q) ||
          sec.title.toLowerCase().includes(q) ||
          sec.category.toLowerCase().includes(q);

        if (secMatches) return sec;
        if (matchingSubs.length > 0) {
          return {
            ...sec,
            subsections: matchingSubs,
          };
        }
        return null;
      })
      .filter(Boolean) as DocSection[];
  }, [docSections, search]);

  return (
    <div ref={pageContainerRef} className="space-y-5 font-sans">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <h1 className="text-base font-semibold text-text-primary tracking-tight flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-accent" />
            <span>Help Center & Knowledge Base</span>
          </h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Hierarchical reference for Automation Studio UI, Playwright Framework core, and troubleshooting center.
          </p>
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search topics (e.g., 2.3, timeout, locator)..."
            className="w-full bg-surface-2 border border-border-subtle rounded-md pl-10 pr-8 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-text-muted hover:text-text-primary"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start w-full">
        {/* Left Sticky Hierarchical Menu */}
        <aside className="w-full lg:w-80 xl:w-96 shrink-0 panel p-4 bg-surface-1 border border-border-subtle sticky top-4 max-h-[85vh] overflow-y-auto space-y-2 select-none rounded-xl shadow-sm">
          <div className="flex items-center justify-between px-1 py-1 border-b border-border-subtle/60">
            <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider font-mono">
              Documentation Tree
            </span>
            <span className="text-[10px] font-mono text-text-muted">
              {filteredSections.reduce((acc, s) => acc + s.subsections.length, 0)} Topics
            </span>
          </div>

          <div className="space-y-1.5 pt-1">
            {filteredSections.map((sec) => {
              const isExpanded = expandedSections[sec.number] ?? true;
              const isCategoryActive = sec.subsections.some((sub) => sub.number === activeNumber);
              const Icon = sec.icon;

              return (
                <div key={sec.number} className="space-y-0.5">
                  {/* Category Header */}
                  <button
                    onClick={() => toggleSection(sec.number)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs font-semibold transition text-left group gap-2 ${
                      isCategoryActive
                        ? 'text-accent bg-accent/5'
                        : 'text-text-primary hover:bg-surface-2'
                    }`}
                  >
                    <TruncatedTreeLabel
                      text={sec.title}
                      className={`text-xs font-semibold ${isCategoryActive ? 'text-accent' : 'text-text-primary'}`}
                      prefixBadge={
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Icon className={`w-3.5 h-3.5 shrink-0 ${isCategoryActive ? 'text-accent' : 'text-accent/80'}`} />
                          <span className="font-mono text-[11px] text-accent shrink-0">{sec.number}</span>
                        </div>
                      }
                    />
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-text-muted group-hover:text-text-primary shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-text-muted group-hover:text-text-primary shrink-0" />
                    )}
                  </button>

                  {/* Hierarchical Subsections */}
                  {isExpanded && (
                    <div className="ml-3.5 pl-2.5 border-l border-border-subtle space-y-0.5">
                      {sec.subsections.map((sub) => {
                        const isActive = activeNumber === sub.number;
                        return (
                          <button
                            key={sub.number}
                            id={`toc-${sub.number}`}
                            data-testid={`toc-item-${sub.number}`}
                            onClick={() => scrollToSubSection(sub.number)}
                            className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md text-[11px] transition text-left ${
                              isActive
                                ? 'bg-accent/15 text-accent font-semibold border-l-2 border-accent -ml-[11px] pl-[9px]'
                                : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
                            }`}
                          >
                            <TruncatedTreeLabel
                              text={sub.title}
                              className={`text-[11px] ${
                                isActive
                                  ? 'text-accent font-semibold'
                                  : 'text-text-secondary group-hover:text-text-primary'
                              }`}
                              prefixBadge={
                                <span className="font-mono text-[10px] text-text-muted shrink-0">
                                  {sub.number}
                                </span>
                              }
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right Content Stream (Expands to fill all remaining horizontal width) */}
        <main className="flex-1 min-w-0 flex flex-col gap-10">
          {filteredSections.length === 0 ? (
            <div className="panel p-12 text-center text-text-muted text-xs">
              No help topics match "{search}". Try searching for keywords like "timeout", "codegen", "locator", "ide", or "409".
            </div>
          ) : (
            filteredSections.map((sec) => (
              <div key={sec.number} className="flex flex-col gap-4">
                {/* Category Banner */}
                <div className="flex items-center gap-2.5 pb-3 border-b border-border-subtle">
                  <span className="px-2.5 py-1 rounded-md bg-surface-2 border border-border-subtle font-mono text-xs font-bold text-accent">
                    {sec.number}
                  </span>
                  <h2 className="text-sm font-semibold text-text-primary tracking-tight">
                    {sec.title}
                  </h2>
                  <span className="text-[10px] font-mono text-text-muted uppercase ml-auto tracking-wider">
                    {sec.category}
                  </span>
                </div>

                {/* Subsections Cards with guaranteed vertical gap and generous padding */}
                <div className="flex flex-col gap-6">
                  {sec.subsections.map((sub) => (
                    <div
                      key={sub.number}
                      id={`sub-${sub.number}`}
                      className={`panel p-6 bg-surface-1 border rounded-xl transition-all duration-200 scroll-mt-24 shadow-sm ${
                        activeNumber === sub.number
                          ? 'border-accent ring-2 ring-accent/30 shadow-md'
                          : 'border-border-subtle hover:border-border-hover'
                      }`}
                    >
                      <div className="flex items-center justify-between pb-3 mb-4 border-b border-border-subtle/50">
                        <div className="flex items-center gap-2.5">
                          <span className="px-2 py-0.5 rounded-md bg-surface-2 font-mono text-xs font-semibold text-text-primary border border-border-subtle">
                            {sub.number}
                          </span>
                          <h3 className="text-xs font-semibold text-text-primary">
                            {sub.title}
                          </h3>
                        </div>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(
                              `${window.location.origin}/#${sub.number}`
                            );
                            toast(`Section ${sub.number} link copied`, 'info');
                          }}
                          className="text-[10px] font-mono text-text-muted hover:text-text-primary flex items-center gap-1 transition px-1.5 py-0.5 rounded hover:bg-surface-2"
                          title="Copy section link"
                        >
                          <span>#{sub.number}</span>
                        </button>
                      </div>

                      <div className="space-y-3.5">{sub.content}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </main>
      </div>
    </div>
  );
};
