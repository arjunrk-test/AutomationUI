import React, { useEffect, useState, useRef } from 'react';
import {
  PlayCircle,
  StopCircle,
  Terminal,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Copy,
  Trash2,
  Sliders,
  Clock,
  Download,
  ShieldAlert,
  Layers,
  Cpu,
} from 'lucide-react';
import { api } from '../api/client';
import type { Suite, Execution, ExecutionLog } from '../types';
import { useToast } from '../components/Toast';

interface TestExecutionProps {
  initialSuite?: string | null;
}

export const TestExecutionPage: React.FC<TestExecutionProps> = ({ initialSuite }) => {
  const { toast } = useToast();
  const [suites, setSuites] = useState<Suite[]>([]);

  // Execution options
  const [selectedSuite, setSelectedSuite] = useState<string>(initialSuite || 'smoke');
  const [runAll, setRunAll] = useState(false);
  const [headed, setHeaded] = useState(false);
  const [noEmail, setNoEmail] = useState(true);
  const [noTeams, setNoTeams] = useState(false);
  const [browserFilter, setBrowserFilter] = useState<string>('');
  const [grepFilter, setGrepFilter] = useState<string>('');

  // Active execution state
  const [activeExec, setActiveExec] = useState<Execution | null>(null);
  const [logs, setLogs] = useState<ExecutionLog[]>([]);
  const [autoScroll, setAutoScroll] = useState(true);
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const logsEndRef = useRef<HTMLDivElement>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  const loadInitialData = async () => {
    try {
      const [suitesData, execData] = await Promise.all([
        api.getSuites(),
        api.getExecutions(),
      ]);

      setSuites(suitesData.suites);
      if (suitesData.suites.length > 0 && !initialSuite) {
        setSelectedSuite(suitesData.suites[0].id);
      }

      if (execData.active) {
        setActiveExec(execData.active);
        setLogs(execData.active.logs || []);
        subscribeToEvents(execData.active.id);
      } else if (execData.recent.length > 0) {
        const recent = await api.getExecution(execData.recent[0].id).catch(() => null);
        if (recent) {
          setActiveExec(recent);
          setLogs(recent.logs || []);
        }
      }
    } catch (err: any) {
      toast(`Failed to load execution setup: ${err.message}`, 'error');
    }
  };

  useEffect(() => {
    loadInitialData();
    return () => {
      if (unsubscribeRef.current) unsubscribeRef.current();
    };
  }, []);

  useEffect(() => {
    if (initialSuite) {
      setSelectedSuite(initialSuite);
    }
  }, [initialSuite]);

  // Elapsed time counter
  useEffect(() => {
    let interval: any = null;
    if (activeExec?.status === 'running') {
      const start = new Date(activeExec.startTime).getTime();
      interval = setInterval(() => {
        setElapsedSeconds(Math.max(0, Math.floor((Date.now() - start) / 1000)));
      }, 1000);
    } else if (activeExec?.durationMs) {
      setElapsedSeconds(Math.round(activeExec.durationMs / 1000));
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [activeExec?.status, activeExec?.startTime, activeExec?.durationMs]);

  useEffect(() => {
    if (autoScroll && logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  const subscribeToEvents = (id: string) => {
    if (unsubscribeRef.current) unsubscribeRef.current();

    const unsubscribe = api.subscribeExecution(
      id,
      (logEntry) => {
        setLogs((prev) => [...prev, logEntry]);
      },
      (completionData) => {
        setActiveExec((prev) => (prev ? { ...prev, ...completionData } : null));
        if (completionData.status === 'passed') {
          toast('Execution passed successfully.', 'success');
        } else if (completionData.status === 'failed') {
          toast('Execution finished with test failures.', 'error');
        } else if (completionData.status === 'cancelled') {
          toast('Execution cancelled.', 'info');
        } else {
          toast(`Execution ended: ${completionData.status}`, 'error');
        }
      },
      (err) => {
        console.error('SSE Error:', err);
      }
    );

    unsubscribeRef.current = unsubscribe;
  };

  const handleStartRun = async () => {
    setStarting(true);
    try {
      const payload = {
        suites: runAll ? [] : [selectedSuite],
        runAll,
        headed,
        noEmail,
        noTeams,
        browser: browserFilter || null,
        grep: grepFilter.trim() || null,
      };

      const res = await api.startExecution(payload);
      setActiveExec(res);
      setLogs([]);
      setElapsedSeconds(0);
      toast(`Started test execution for ${runAll ? 'All Suites' : selectedSuite}`, 'success');
      subscribeToEvents(res.id);
    } catch (err: any) {
      toast(`Execution request failed: ${err.message}`, 'error');
    } finally {
      setStarting(false);
    }
  };

  const handleCancelRun = async () => {
    if (!activeExec) return;
    setCancelling(true);
    try {
      await api.cancelExecution(activeExec.id);
      toast('Process cancellation signal sent', 'info');
    } catch (err: any) {
      toast(`Failed to cancel: ${err.message}`, 'error');
    } finally {
      setCancelling(false);
    }
  };

  const copyLogs = () => {
    const raw = logs.map((l) => l.line).join('\n');
    navigator.clipboard.writeText(raw);
    toast('Terminal output copied to clipboard', 'info');
  };

  const downloadLogs = () => {
    const raw = logs.map((l) => l.line).join('\n');
    const blob = new Blob([raw], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeExec?.id || 'execution'}-log.txt`;
    link.click();
    URL.revokeObjectURL(url);
    toast('Downloaded execution logs', 'info');
  };

  const clearTerminal = () => {
    setLogs([]);
    toast('Terminal logs cleared from view', 'info');
  };

  const isRunning = activeExec?.status === 'running';

  // Format log lines with color coding
  const getLineClass = (line: string, stream: string) => {
    if (stream === 'stderr') return 'text-rose-400';
    if (line.includes('passed') || line.includes('PASSED') || line.includes('✓') || line.includes('Passed')) {
      return 'text-emerald-400 font-medium';
    }
    if (line.includes('failed') || line.includes('FAILED') || line.includes('✕') || line.includes('Error:')) {
      return 'text-rose-400 font-medium';
    }
    if (line.includes('Running') || line.includes('Starting') || line.includes('Playwright')) {
      return 'text-blue-400';
    }
    if (line.includes('warning') || line.includes('WARN')) {
      return 'text-amber-400';
    }
    return 'text-[#D1D5DB]';
  };

  return (
    <div className="space-y-5 font-sans">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <h1 className="text-base font-semibold text-text-primary tracking-tight flex items-center gap-2">
            <span>Execution Runner Studio</span>
            {isRunning && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono bg-amber-400/10 border border-amber-400/20 text-amber-400 animate-pulse">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                Active Process
              </span>
            )}
          </h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Deterministic Playwright test execution using single-process safety lock and live SSE telemetry.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isRunning ? (
            <button
              onClick={handleCancelRun}
              disabled={cancelling}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white transition text-xs font-medium shadow-sm"
            >
              <StopCircle className="w-3.5 h-3.5" />
              <span>{cancelling ? 'Terminating...' : 'Stop Execution'}</span>
            </button>
          ) : (
            <button
              onClick={handleStartRun}
              disabled={starting}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-accent hover:bg-accent-hover disabled:opacity-40 text-white transition text-xs font-medium shadow-sm"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              <span>{starting ? 'Spawning...' : 'Run Selected Suite'}</span>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-black/25 text-white border border-white/25 inline-flex items-center justify-center leading-none select-none">
                R
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Execution Parameter Controls */}
      <div className="panel p-4 bg-surface-1 border border-border-subtle space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono flex items-center gap-2">
            <Sliders className="w-3.5 h-3.5 text-accent" />
            Execution Parameters
          </h2>
          <span className="kbd text-[10px]">Windows Process Spawner</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-1">
          {/* Suite Selection */}
          <div>
            <label className="block text-text-secondary font-medium mb-1 text-[11px] uppercase font-mono">
              Target Suite
            </label>
            <div className="space-y-1.5">
              <select
                disabled={isRunning || runAll}
                value={selectedSuite}
                onChange={(e) => setSelectedSuite(e.target.value)}
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-2.5 py-1.5 text-text-primary focus:outline-none focus:border-accent disabled:opacity-40 font-mono text-xs"
              >
                {suites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.id})
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 cursor-pointer text-text-secondary pt-0.5 select-none">
                <input
                  type="checkbox"
                  disabled={isRunning}
                  checked={runAll}
                  onChange={(e) => setRunAll(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-0 bg-surface-2"
                />
                <span className="text-[11px]">Run All Suites (--all)</span>
              </label>
            </div>
          </div>

          {/* Browser Filter */}
          <div>
            <label className="block text-text-secondary font-medium mb-1 text-[11px] uppercase font-mono">
              Browser Engine
            </label>
            <select
              disabled={isRunning}
              value={browserFilter}
              onChange={(e) => setBrowserFilter(e.target.value)}
              className="w-full bg-surface-2 border border-border-subtle rounded-md px-2.5 py-1.5 text-text-primary focus:outline-none focus:border-accent disabled:opacity-40 text-xs"
            >
              <option value="">Configured in browsers.json</option>
              <option value="chrome">Google Chrome (--project=chrome)</option>
              <option value="edge">Microsoft Edge (--project=edge)</option>
            </select>
            <p className="text-[10px] text-text-muted mt-1">Default respects per-test assignments.</p>
          </div>

          {/* Grep Filter */}
          <div>
            <label className="block text-text-secondary font-medium mb-1 text-[11px] uppercase font-mono">
              Title Filter (-g)
            </label>
            <input
              type="text"
              disabled={isRunning}
              value={grepFilter}
              onChange={(e) => setGrepFilter(e.target.value)}
              placeholder="e.g. login or single account"
              className="w-full bg-surface-2 border border-border-subtle rounded-md px-2.5 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-accent disabled:opacity-40 text-xs"
            />
            <p className="text-[10px] text-text-muted mt-1">Regex pattern or substring match.</p>
          </div>

          {/* Execution Flags */}
          <div>
            <label className="block text-text-secondary font-medium mb-1 text-[11px] uppercase font-mono">
              Runtime Flags
            </label>
            <div className="space-y-1.5 pt-0.5">
              <label className="flex items-center gap-2 cursor-pointer text-text-secondary select-none">
                <input
                  type="checkbox"
                  disabled={isRunning}
                  checked={headed}
                  onChange={(e) => setHeaded(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-0 bg-surface-2"
                />
                <span className="text-[11px]">Headed Mode (--headed)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-text-secondary select-none">
                <input
                  type="checkbox"
                  disabled={isRunning}
                  checked={!noEmail}
                  onChange={(e) => setNoEmail(!e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-0 bg-surface-2"
                />
                <span className="text-[11px]">Send Email Notification</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-text-secondary select-none">
                <input
                  type="checkbox"
                  disabled={isRunning}
                  checked={!noTeams}
                  onChange={(e) => setNoTeams(!e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-0 bg-surface-2"
                />
                <span className="text-[11px]">Send Teams Notification</span>
              </label>
            </div>
          </div>
        </div>

        {/* Command Line Preview Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-border-subtle">
          <div className="flex items-center gap-2 text-[11px] font-mono text-text-muted overflow-x-auto py-0.5">
            <span className="shrink-0 text-text-secondary font-semibold">Command:</span>
            <span className="px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-primary font-mono text-[10px] whitespace-nowrap">
              suite.bat {runAll ? '--all' : selectedSuite} {headed ? '--headed ' : ''}
              {noEmail ? '--no-email ' : ''}
              {noTeams ? '--no-teams ' : ''}
              {browserFilter ? `--project=${browserFilter} ` : ''}
              {grepFilter ? `-g "${grepFilter}"` : ''}
            </span>
          </div>

          <div className="text-[10px] font-mono text-text-muted shrink-0">
            Concurrency: 1 Active Runner
          </div>
        </div>
      </div>

      {/* Telemetry Status Strip (When execution is active or recent) */}
      {activeExec && (
        <div className="panel p-3 bg-surface-1 border border-border-subtle flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1.5 font-mono">
              <span className="text-text-muted text-[10px]">RUN ID:</span>
              <span className="font-semibold text-text-primary text-[11px]">{activeExec.id}</span>
            </div>

            <span className="text-border-subtle">·</span>

            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-text-muted" />
              <span className="font-mono text-text-primary data-number">
                {elapsedSeconds}s elapsed
              </span>
            </div>

            {activeExec.pid && (
              <>
                <span className="text-border-subtle">·</span>
                <div className="flex items-center gap-1.5 font-mono text-[11px] text-text-muted">
                  <Cpu className="w-3 h-3 text-text-muted" />
                  <span>PID: {activeExec.pid}</span>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider font-mono ${
                activeExec.status === 'running'
                  ? 'bg-amber-400/10 text-amber-400 border border-amber-400/30 animate-pulse'
                  : activeExec.status === 'passed'
                  ? 'bg-emerald-400/10 text-emerald-400 border border-emerald-400/30'
                  : activeExec.status === 'cancelled'
                  ? 'bg-surface-3 text-text-muted border border-border-subtle'
                  : 'bg-rose-400/10 text-rose-400 border border-rose-400/30'
              }`}
            >
              {activeExec.status}
            </span>
          </div>
        </div>
      )}

      {/* Obsidian Terminal Chrome (JetBrains Mono) */}
      <div className="panel overflow-hidden border border-border-subtle flex flex-col bg-sidebar">
        {/* Terminal Title Bar */}
        <div className="px-3.5 py-2 bg-surface-1 border-b border-border-subtle flex items-center justify-between text-xs select-none">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56] border border-[#E0443E]/50" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E] border border-[#DEA123]/50" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F] border border-[#1AAB29]/50" />
            </div>
            <span className="font-mono text-[11px] text-text-secondary ml-2 font-medium">
              bash — Playwright CLI Execution Stream
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 text-text-muted cursor-pointer select-none text-[11px]">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="rounded border-border-subtle text-accent focus:ring-0 bg-surface-2"
              />
              Auto-scroll
            </label>
            <span className="text-border-subtle">|</span>
            <button
              onClick={copyLogs}
              className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-2 transition"
              title="Copy Output"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={downloadLogs}
              className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-2 transition"
              title="Download Log File"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={clearTerminal}
              className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-2 transition"
              title="Clear Terminal"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Terminal Monospace Output Area */}
        <div className="p-4 font-mono text-[11px] leading-relaxed max-h-[460px] min-h-[300px] overflow-y-auto space-y-0.5 bg-sidebar select-text">
          {logs.length === 0 ? (
            <div className="text-text-muted italic py-16 text-center text-xs font-mono">
              Execution console idle. Select a suite above and click "Run Selected Suite".
            </div>
          ) : (
            logs.map((log, index) => (
              <div key={index} className="flex items-start gap-3">
                <span className="text-[#3B4252] select-none w-8 text-right shrink-0 data-number font-mono text-[10px]">
                  {index + 1}
                </span>
                <span className={`break-all whitespace-pre-wrap font-mono ${getLineClass(log.line, log.stream)}`}>
                  {log.line}
                </span>
              </div>
            ))
          )}
          <div ref={logsEndRef} />
        </div>

        {/* Terminal Completion Footer */}
        {activeExec && activeExec.status !== 'running' && (
          <div className="p-3 bg-surface-1 border-t border-border-subtle flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-text-secondary">
              {activeExec.status === 'passed' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              )}
              {activeExec.status === 'failed' && <AlertCircle className="w-4 h-4 text-rose-400" />}
              {activeExec.status === 'cancelled' && <XCircle className="w-4 h-4 text-text-muted" />}
              <span className="font-mono text-[11px]">
                Completed in {activeExec.durationMs ? (activeExec.durationMs / 1000).toFixed(1) : 0}s{' '}
                with exit code {activeExec.exitCode ?? 0}.
              </span>
            </div>

            <a
              href={
                activeExec?.suites?.[0]
                  ? `/api/reports/view/${activeExec.suites[0]}/html/index.html`
                  : '/api/reports/playwright'
              }
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-primary text-xs font-medium transition"
            >
              <ExternalLink className="w-3.5 h-3.5 text-text-muted" />
              <span>Inspect HTML Report</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
