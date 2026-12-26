import React, { useEffect, useState } from 'react';
import { Copy, Download, X, RefreshCw, Check } from 'lucide-react';
import { api } from '../api/client';
import { useToast } from './Toast';
import type { HistoryRun, RunLogsResponse } from '../types';

interface RunLogsModalProps {
  run: HistoryRun | null;
  onClose: () => void;
  onNavigateToHistory?: (runId: string) => void;
}

export const RunLogsModal: React.FC<RunLogsModalProps> = ({
  run,
  onClose,
  onNavigateToHistory,
}) => {
  const { toast } = useToast();
  const [logsData, setLogsData] = useState<RunLogsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!run) return;

    let isMounted = true;
    setLoading(true);
    setError(null);
    setLogsData(null);

    api
      .getRunLogs(run.runId)
      .then((res) => {
        if (isMounted) {
          setLogsData(res);
        }
      })
      .catch((err: any) => {
        if (isMounted) {
          setError(err.message || 'Failed to retrieve execution stream logs');
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [run]);

  // Close on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!run) return null;

  const copyLogs = () => {
    if (!logsData || logsData.logs.length === 0) return;
    const text = logsData.logs.map((l) => l.line).join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast('Copied run logs to clipboard', 'info');
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadLogs = () => {
    if (!logsData || logsData.logs.length === 0) return;
    const text = logsData.logs.map((l) => l.line).join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${logsData.runId || run.runId || 'execution'}.log`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast('Downloaded execution logs', 'info');
  };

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
    return 'text-text-secondary';
  };

  if (!run) return null;

  const isFailed = run.status === 'failed' || (run.totals && run.totals.failed > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-transparent"
      onClick={onClose}
    >
      <div
        className="bg-canvas border border-border-strong rounded-xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl shadow-black/90 animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Terminal Window Header */}
        <div className="px-4 py-2.5 bg-surface-1 border-b border-border-subtle flex items-center justify-between text-xs select-none shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {/* macOS / Unix Style Window Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56] border border-[#E0443E]/50" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E] border border-[#DEA123]/50" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F] border border-[#1AAB29]/50" />
            </div>

            <div className="flex items-center gap-2 ml-2 min-w-0">
              <span className="font-mono text-[11px] text-text-secondary font-medium hidden sm:inline">
                Playwright CLI Stream:
              </span>
              <span className="font-mono text-[11px] font-semibold text-text-primary px-1.5 py-0.5 rounded bg-surface-2 border border-border-subtle truncate">
                {run.runId}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider font-mono shrink-0 ${
                  isFailed
                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                    : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                }`}
              >
                {run.status}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-[11px] font-mono text-text-muted hidden sm:inline">
              {((run.durationMs || 0) / 1000).toFixed(1)}s duration
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={copyLogs}
                disabled={!logsData || logsData.logs.length === 0}
                className="p-1.5 rounded text-text-muted hover:text-text-primary hover:bg-surface-2 transition cursor-pointer disabled:opacity-40"
                title="Copy Logs"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={downloadLogs}
                disabled={!logsData || logsData.logs.length === 0}
                className="p-1.5 rounded text-text-muted hover:text-text-primary hover:bg-surface-2 transition cursor-pointer disabled:opacity-40"
                title="Download Log File (.log)"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onClose}
                className="p-1.5 rounded text-text-muted hover:text-text-primary hover:bg-surface-2 transition ml-1 cursor-pointer"
                title="Close (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Terminal Output Area */}
        <div className="p-4 font-mono text-[11px] leading-relaxed flex-1 overflow-y-auto space-y-0.5 bg-canvas select-text min-h-[300px] max-h-[60vh]">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-text-muted gap-2 font-mono text-xs">
              <RefreshCw className="w-5 h-5 animate-spin text-accent" />
              <span>Loading execution stream...</span>
            </div>
          ) : error ? (
            <div className="p-8 text-center text-rose-400 font-mono text-xs">
              {error}
            </div>
          ) : !logsData || logsData.logs.length === 0 ? (
            <div className="text-text-muted italic py-16 text-center text-xs font-mono">
              No execution log stream recorded for this run.
            </div>
          ) : (
            logsData.logs.map((log, index) => (
              <div key={index} className="flex items-start gap-3">
                <span className="text-text-muted/60 select-none w-8 text-right shrink-0 data-number font-mono text-[10px]">
                  {index + 1}
                </span>
                <span className={`break-all whitespace-pre-wrap font-mono ${getLineClass(log.line, log.stream)}`}>
                  {log.line}
                </span>
              </div>
            ))
          )}
        </div>

        {/* Terminal Window Footer */}
        <div className="px-4 py-2.5 bg-surface-1 border-t border-border-subtle flex items-center justify-between text-xs text-text-muted font-mono shrink-0">
          <div className="flex items-center gap-2">
            <span>
              {logsData?.logs.length || 0} lines recorded
            </span>
            {logsData?.isSynthetic && (
              <span className="text-amber-400 text-[10px]">
                (reconstructed summary)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {onNavigateToHistory && (
              <button
                onClick={() => {
                  onClose();
                  onNavigateToHistory(run.runId);
                }}
                className="px-2.5 py-1 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-xs transition cursor-pointer"
              >
                View in History Page →
              </button>
            )}
            <button
              onClick={onClose}
              className="px-3 py-1 rounded bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle text-xs transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
