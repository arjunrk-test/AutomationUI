import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Square,
  CheckCircle2,
  XCircle,
  Clock,
  Terminal,
  ExternalLink,
  Code2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Layers,
  Copy,
  Check,
} from 'lucide-react';
import { Modal } from './Modal';
import { api } from '../api/client';
import { useToast } from './Toast';
import type { AdHocExecutionResponse } from '../types';

interface AdHocExecutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  specFile: string;
  testTitle?: string | null;
  onOpenInEditor?: (file: string, line?: number) => void;
}

export const AdHocExecutionModal: React.FC<AdHocExecutionModalProps> = ({
  isOpen,
  onClose,
  specFile,
  testTitle,
  onOpenInEditor,
}) => {
  const { toast } = useToast();

  const [headed, setHeaded] = useState(false);
  const [browser, setBrowser] = useState<'chrome' | 'edge'>('chrome');
  const [trace, setTrace] = useState(false);
  const [running, setRunning] = useState(false);
  const [activeExec, setActiveExec] = useState<AdHocExecutionResponse | null>(null);
  const [logs, setLogs] = useState<{ stream: string; line: string; time: string }[]>([]);
  const [status, setStatus] = useState<'idle' | 'running' | 'passed' | 'failed' | 'cancelled'>('idle');
  const [startTime, setStartTime] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [copiedLogs, setCopiedLogs] = useState(false);

  const logsEndRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<any>(null);

  useEffect(() => {
    if (!isOpen) {
      if (timerRef.current) clearInterval(timerRef.current);
      setRunning(false);
      setActiveExec(null);
      setLogs([]);
      setStatus('idle');
      setStartTime(null);
      setElapsedSec(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (running && startTime) {
      timerRef.current = setInterval(() => {
        setElapsedSec(Math.floor((Date.now() - startTime) / 1000));
      }, 500);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [running, startTime]);

  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const handleStartRun = async () => {
    setRunning(true);
    setStatus('running');
    setLogs([]);
    setStartTime(Date.now());
    setElapsedSec(0);

    try {
      const res = await api.startAdHocExecution({
        specFile,
        testTitle: testTitle || undefined,
        headed,
        browser,
        trace,
      });

      setActiveExec(res);

      api.subscribeExecution(
        res.id,
        (logEntry) => {
          setLogs((prev) => [...prev, logEntry]);
        },
        (completedData) => {
          setRunning(false);
          const finalStatus = completedData.status === 'passed' ? 'passed' : 'failed';
          setStatus(finalStatus);
          toast(
            finalStatus === 'passed' ? 'Ad-hoc run completed successfully' : 'Ad-hoc run finished with failures',
            finalStatus === 'passed' ? 'success' : 'error'
          );
        },
        (err) => {
          setRunning(false);
          setStatus('failed');
          toast(err.message || 'Stream error during execution', 'error');
        }
      );
    } catch (err: any) {
      setRunning(false);
      setStatus('failed');
      toast(err.message || 'Failed to start ad-hoc test execution', 'error');
    }
  };

  const handleCancel = async () => {
    if (!activeExec) return;
    try {
      await api.cancelExecution(activeExec.id);
      setStatus('cancelled');
      setRunning(false);
      toast('Test execution cancelled by user', 'info');
    } catch (err: any) {
      toast(err.message || 'Failed to cancel execution', 'error');
    }
  };

  const handleCopyLogs = () => {
    const text = logs.map((l) => l.line).join('\n');
    navigator.clipboard.writeText(text);
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 2000);
    toast('Terminal output copied to clipboard', 'info');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!running) onClose();
      }}
      title="Ad-Hoc Playwright Test Runner"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Target Header Card */}
        <div className="p-3.5 rounded-lg border border-border-subtle bg-surface-2/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-mono text-accent uppercase tracking-wider block font-semibold">
              Target Test File
            </span>
            <p className="text-xs font-semibold text-text-primary font-mono truncate mt-0.5">
              tests/{specFile}
            </p>
            {testTitle && (
              <p className="text-[11px] text-text-secondary truncate mt-0.5">
                Spec: <span className="text-text-primary font-medium">{testTitle}</span>
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {status === 'running' && (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-accent/15 text-accent text-xs font-semibold animate-pulse border border-accent/30 font-mono">
                <Clock className="w-3.5 h-3.5" />
                <span>{elapsedSec}s</span>
              </span>
            )}
            {status === 'passed' && (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-500 text-xs font-semibold border border-emerald-500/30">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>PASSED ({elapsedSec}s)</span>
              </span>
            )}
            {status === 'failed' && (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-status-failed/15 text-status-failed text-xs font-semibold border border-status-failed/30">
                <XCircle className="w-3.5 h-3.5" />
                <span>FAILED ({elapsedSec}s)</span>
              </span>
            )}
            {status === 'cancelled' && (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/15 text-amber-500 text-xs font-semibold border border-amber-500/30">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>CANCELLED</span>
              </span>
            )}
          </div>
        </div>

        {/* Execution Controls Strip (When not running) */}
        {!running && status === 'idle' && (
          <div className="p-3.5 rounded-lg border border-border-subtle bg-surface-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-text-secondary mb-1">
                Target Browser
              </label>
              <select
                value={browser}
                onChange={(e) => setBrowser(e.target.value as any)}
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
              >
                <option value="chrome">Google Chrome</option>
                <option value="edge">Microsoft Edge</option>
              </select>
            </div>

            <div className="flex flex-col justify-center gap-2 pt-2 sm:pt-0">
              <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-text-primary">
                <input
                  type="checkbox"
                  checked={headed}
                  onChange={(e) => setHeaded(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-accent accent-accent"
                />
                <span>Headed Browser (Watch UI)</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-text-primary">
                <input
                  type="checkbox"
                  checked={trace}
                  onChange={(e) => setTrace(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-accent accent-accent"
                />
                <span>Record Playwright Trace</span>
              </label>
            </div>

            <div className="flex items-end justify-end">
              <button
                type="button"
                onClick={handleStartRun}
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition shadow-sm"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Launch Test</span>
              </button>
            </div>
          </div>
        )}

        {/* Live Terminal Output Panel */}
        <div className="rounded-lg border border-border-subtle bg-[#0c0e12] overflow-hidden flex flex-col h-80">
          <div className="h-8 px-3 border-b border-border-subtle/50 bg-[#14171f] flex items-center justify-between text-[11px] font-mono text-text-muted">
            <div className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-accent" />
              <span>Console Stream ({logs.length} lines)</span>
            </div>
            <div className="flex items-center gap-2">
              {logs.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopyLogs}
                  className="flex items-center gap-1 hover:text-text-primary transition"
                >
                  {copiedLogs ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedLogs ? 'Copied' : 'Copy'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 p-3 overflow-y-auto font-mono text-[11px] leading-relaxed text-[#c9d1d9] space-y-0.5 select-text">
            {logs.length === 0 ? (
              <div className="h-full flex items-center justify-center text-text-muted text-xs italic">
                {status === 'idle'
                  ? 'Configure options above and click Launch Test to begin.'
                  : 'Starting Playwright runner...'}
              </div>
            ) : (
              logs.map((log, index) => {
                const isErr = log.stream === 'stderr' || log.line.includes('Error:') || log.line.includes('FAILED');
                const isPass = log.line.includes('passed') || log.line.includes('✓');
                return (
                  <div
                    key={index}
                    className={`whitespace-pre-wrap break-all ${
                      isErr ? 'text-red-400 font-semibold' : isPass ? 'text-emerald-400' : 'text-[#c9d1d9]'
                    }`}
                  >
                    {log.line}
                  </div>
                );
              })
            )}
            <div ref={logsEndRef} />
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-border-subtle">
          <div className="flex items-center gap-2">
            {status !== 'idle' && !running && (
              <button
                type="button"
                onClick={handleStartRun}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 text-text-primary border border-border-subtle hover:border-border-hover text-xs font-medium transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rerun</span>
              </button>
            )}

            {onOpenInEditor && status === 'failed' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenInEditor(specFile);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent/15 text-accent border border-accent/30 text-xs font-semibold hover:bg-accent/25 transition"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Debug in Monaco Studio</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {running && (
              <button
                type="button"
                onClick={handleCancel}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-status-failed text-white text-xs font-semibold hover:bg-status-failed/90 transition shadow-sm"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop Test</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={running}
              className="px-3.5 py-1.5 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-2 transition disabled:opacity-50"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
