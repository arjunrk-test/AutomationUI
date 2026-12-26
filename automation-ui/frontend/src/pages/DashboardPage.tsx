import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  FileCode2,
  FolderKanban,
  Globe,
  CheckCircle2,
  XCircle,
  PlayCircle,
  ExternalLink,
  ArrowRight,
  Clock,
  Calendar,
  RotateCcw,
  RefreshCw,
  Activity,
  ShieldCheck,
  Search,
  Filter,
  BarChart3,
  Layers,
  Terminal,
  Cpu,
  Zap,
  Download,
} from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { RunLogsModal } from '../components/RunLogsModal';
import type { TestDiscoveryResponse, Suite, HistoryResponse, HistoryRun, Execution, ReportItem } from '../types';
import type { PageId } from '../components/Sidebar';

interface DashboardProps {
  onNavigate: (page: PageId) => void;
  onRunSuite: (suiteName: string) => void;
}

export const DashboardPage: React.FC<DashboardProps> = ({ onNavigate, onRunSuite }) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [discovery, setDiscovery] = useState<TestDiscoveryResponse | null>(null);
  const [suites, setSuites] = useState<Suite[]>([]);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [activeExec, setActiveExec] = useState<Execution | null>(null);

  // Filter state for suites
  const [suiteFilter, setSuiteFilter] = useState<'all' | 'smoke' | 'regression' | 'sanity'>('all');
  const [suiteSearch, setSuiteSearch] = useState('');

  // Find the most recent reports for direct linking
  const latestHtmlReport = useMemo(() => reports.find((r) => r.hasHtmlReport), [reports]);
  const latestHtmlUrl = useMemo(() => {
    if (!latestHtmlReport) return '/api/reports/playwright';
    if (latestHtmlReport.id === 'playwright-report') return '/api/reports/view/index.html';
    return `/api/reports/view/${latestHtmlReport.suiteName}/html/index.html`;
  }, [latestHtmlReport]);

  const latestDashboardReport = useMemo(() => reports.find((r) => r.hasDashboard), [reports]);
  const latestDashboardUrl = useMemo(() => {
    if (!latestDashboardReport) return '/api/reports/dashboard';
    return `/api/reports/view/${latestDashboardReport.suiteName}/dashboard.html`;
  }, [latestDashboardReport]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [discData, suitesData, histData, reportsData, execsData] = await Promise.all([
        api.getTests().catch(() => null),
        api.getSuites().catch(() => ({ suites: [] })),
        api.getHistory().catch(() => null),
        api.getReports().catch(() => ({ reports: [] })),
        api.getExecutions().catch(() => ({ active: null, recent: [] })),
      ]);

      setDiscovery(discData);
      setSuites(suitesData.suites);
      setHistory(histData);
      setReports(reportsData.reports);
      setActiveExec(execsData.active);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const latestRun = history?.latestRun;

  const [versions, setVersions] = useState({ playwright: '', node: '' });
  useEffect(() => {
    api.getSystemInfo()
      .then((info) => setVersions({ playwright: info.playwrightVersion, node: info.nodeVersion }))
      .catch(() => {});
  }, []);

  // Trend Filter States
  type TrendPreset = 'all' | 'today' | '7days' | '30days' | '7runs' | '15runs' | 'custom';
  const [trendPreset, setTrendPreset] = useState<TrendPreset>('all');
  const [trendStartDate, setTrendStartDate] = useState<string>('');
  const [trendEndDate, setTrendEndDate] = useState<string>('');
  const [trendStatusFilter, setTrendStatusFilter] = useState<'all' | 'passed' | 'failed'>('all');
  const chartScrollRef = useRef<HTMLDivElement>(null);
  const [hoveredRun, setHoveredRun] = useState<{
    run: HistoryRun;
    x: number;
    y: number;
  } | null>(null);
  const [selectedRunForLogs, setSelectedRunForLogs] = useState<HistoryRun | null>(null);

  const totalRunsCount = history?.totalRuns || (history?.runs?.length ?? 0);
  const passedRunsCount = (history?.runs || []).filter((r) => r.status === 'passed').length;
  const failedRunsCount = (history?.runs || []).filter((r) => r.status === 'failed').length;
  const passRate = history?.passRate ?? (totalRunsCount > 0 ? Math.round((passedRunsCount / totalRunsCount) * 100) : null);
  const passRateText = passRate === null ? '—' : `${passRate}%`;
  const latestDuration = latestRun ? `${(latestRun.durationMs / 1000).toFixed(1)}s` : '—';
  const avgRunDuration = history?.runs?.length
    ? `${(history.runs.reduce((sum, r) => sum + (r.durationMs || 0), 0) / history.runs.length / 1000).toFixed(1)}s`
    : '—';

  // Filtered runs for trend visualization (whole history available with range filtering)
  const filteredTrendRuns = useMemo(() => {
    const allRuns = history?.runs || [];
    if (allRuns.length === 0) return [];

    let matched = allRuns.filter((run) => {
      // Status filter
      if (trendStatusFilter !== 'all') {
        const isFailed = run.status === 'failed' || (run.totals && run.totals.failed > 0);
        if (trendStatusFilter === 'passed' && isFailed) return false;
        if (trendStatusFilter === 'failed' && !isFailed) return false;
      }

      const runTime = new Date(run.startTime).getTime();
      if (isNaN(runTime)) return true;

      if (trendPreset === 'custom') {
        if (trendStartDate) {
          let start = new Date(trendStartDate).getTime();
          if (trendStartDate.length === 10) {
            start = new Date(`${trendStartDate}T00:00:00.000`).getTime();
          }
          if (!isNaN(start) && runTime < start) return false;
        }
        if (trendEndDate) {
          let end = new Date(trendEndDate).getTime();
          if (trendEndDate.length === 10) {
            end = new Date(`${trendEndDate}T23:59:59.999`).getTime();
          }
          if (!isNaN(end) && runTime > end) return false;
        }
        return true;
      }

      const now = Date.now();
      if (trendPreset === 'today') {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return runTime >= today.getTime();
      }
      if (trendPreset === '7days') {
        return now - runTime <= 7 * 24 * 60 * 60 * 1000;
      }
      if (trendPreset === '30days') {
        return now - runTime <= 30 * 24 * 60 * 60 * 1000;
      }

      return true;
    });

    if (trendPreset === '7runs') {
      matched = matched.slice(0, 7);
    } else if (trendPreset === '15runs') {
      matched = matched.slice(0, 15);
    }

    // Chronological order for chart timeline (oldest to newest, left to right)
    return [...matched].reverse();
  }, [history?.runs, trendPreset, trendStartDate, trendEndDate, trendStatusFilter]);

  // Aggregate stats for currently filtered trend range
  const trendStats = useMemo(() => {
    const total = filteredTrendRuns.length;
    const passed = filteredTrendRuns.filter((r) => r.status === 'passed' && (!r.totals || r.totals.failed === 0)).length;
    const failed = filteredTrendRuns.filter((r) => r.status === 'failed' || (r.totals && r.totals.failed > 0)).length;
    const rate = total > 0 ? Math.round((passed / total) * 100) : 0;
    const avgDuration = total > 0
      ? (filteredTrendRuns.reduce((acc, r) => acc + (r.durationMs || 0), 0) / total / 1000).toFixed(1)
      : '0';
    return { total, passed, failed, rate, avgDuration };
  }, [filteredTrendRuns]);

  // Auto-scroll chart to latest run on right
  useEffect(() => {
    if (chartScrollRef.current) {
      chartScrollRef.current.scrollLeft = chartScrollRef.current.scrollWidth;
    }
  }, [filteredTrendRuns.length, trendPreset]);

  // Filtered suites
  const filteredSuites = suites.filter((s) => {
    if (suiteFilter !== 'all' && !s.id.toLowerCase().includes(suiteFilter)) return false;
    if (suiteSearch.trim()) {
      const term = suiteSearch.toLowerCase();
      return s.name.toLowerCase().includes(term) || s.id.toLowerCase().includes(term);
    }
    return true;
  });

  const handleExportJson = async () => {
    setExporting(true);
    try {
      const jsonReport = reports.find((r) => r.hasResultsJson);
      if (jsonReport) {
        const response = await fetch(`/api/reports/view/${jsonReport.suiteName}/results.json`);
        if (response.ok) {
          const blob = await response.blob();
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `${jsonReport.suiteName}-results.json`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
          toast('Exported test results JSON successfully', 'info');
          return;
        }
      }

      // Fallback: Export current Smart Report insights & telemetry
      const insightsData = {
        title: 'Smart Report — Playwright Test Insights',
        exportedAt: new Date().toISOString(),
        passRate,
        summary: {
          totalRuns: totalRunsCount,
          passed: latestRun?.totals.passed ?? passedRunsCount,
          failed: latestRun?.totals.failed ?? failedRunsCount,
          skipped: latestRun?.totals.skipped ?? 0,
          flaky: 0,
          duration: latestDuration,
        },
        latestRun: latestRun || null,
        recentRuns: filteredTrendRuns.length > 0 ? filteredTrendRuns : [],
        discovery: discovery
          ? {
              totalTests: discovery.totalTests,
              totalFiles: discovery.totalFiles,
              suites: suites.map((s) => ({ id: s.id, name: s.name })),
            }
          : null,
      };

      const blob = new Blob([JSON.stringify(insightsData, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `playwright-test-insights-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast('Exported test insights JSON successfully', 'info');
    } catch (err) {
      console.error('Export JSON error:', err);
      toast('Failed to export JSON report', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Top Header Strip with Sync and New Run */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <h1 className="text-base font-semibold text-text-primary tracking-tight flex items-center gap-2">
            <span>Engineering Telemetry</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-secondary">
              Playwright Enterprise
            </span>
          </h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Real-time execution telemetry, test discovery conformance, and browser matrix orchestration.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border-hover transition text-xs font-medium"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
          <button
            onClick={() => onNavigate('test-execution')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white transition text-xs font-medium shadow-sm"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            <span>Run Suite</span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-black/25 text-white border border-white/25 inline-flex items-center justify-center leading-none select-none">
              R
            </span>
          </button>
        </div>
      </div>

      {/* REFERENCE B: High-Density 3-Panel Engineering Metric Strip */}
      <div className="panel overflow-hidden border border-border-subtle grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-border-subtle bg-surface-1">
        {/* Panel 1: Runs & Pass Velocity */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider font-mono">
              Runs & Velocity
            </span>
            <Activity className="w-3.5 h-3.5 text-text-muted" />
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-2xl font-bold tracking-tight text-text-primary data-number">
              {totalRunsCount > 0 ? totalRunsCount : '0'}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-success-subtle text-success-text border border-success-border data-number">
                <CheckCircle2 className="w-3 h-3 text-success" />
                {passedRunsCount} passed
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-danger-subtle text-danger-text border border-danger-border data-number">
                <XCircle className="w-3 h-3 text-danger" />
                {failedRunsCount} failed
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-border-subtle grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <span className="text-text-muted block text-[10px] uppercase font-mono">Pass Rate</span>
              <span className="font-semibold text-text-primary data-number">{passRateText}</span>
            </div>
            <div>
              <span className="text-text-muted block text-[10px] uppercase font-mono">Avg Duration</span>
              <span className="font-semibold text-text-primary data-number">
                {avgRunDuration}
              </span>
            </div>
          </div>
        </div>

        {/* Panel 2: Test Conformance & Coverage */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider font-mono">
              Suite Conformance
            </span>
            <FolderKanban className="w-3.5 h-3.5 text-text-muted" />
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-2xl font-bold tracking-tight text-text-primary data-number">
              {discovery?.totalTests ?? '—'}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-surface-2 text-text-secondary border border-border-subtle">
                {suites.length} Suites
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-surface-2 text-text-secondary border border-border-subtle">
                {discovery?.totalFiles ?? '—'} Specs
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-border-subtle grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <span className="text-text-muted block text-[10px] uppercase font-mono">Report Sets</span>
              <span className="font-semibold text-text-primary data-number">{reports.length}</span>
            </div>
            <div>
              <span className="text-text-muted block text-[10px] uppercase font-mono">Browser Matrix</span>
              <span className="font-semibold text-text-primary">Chrome, Edge</span>
            </div>
          </div>
        </div>

        {/* Panel 3: Runtime & Framework Health */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider font-mono">
              Runtime Engine
            </span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold tracking-tight text-text-primary font-mono">
              Playwright {versions.playwright}
            </span>
            <span className="text-[10px] font-mono text-text-muted">Node.js</span>
          </div>

          <div className="pt-2 border-t border-border-subtle grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <span className="text-text-muted block text-[10px] uppercase font-mono">Execution Lock</span>
              <span className="font-medium text-emerald-400 font-mono">
                {activeExec ? 'RUNNING (LOCK)' : 'IDLE / READY'}
              </span>
            </div>
            <div>
              <span className="text-text-muted block text-[10px] uppercase font-mono">Node.js Version</span>
              <span className="font-semibold text-text-primary data-number">{versions.node || '—'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* REFERENCE D: Smart Report Test Insights & Run Trends */}
      <div className="panel p-5 bg-surface-1 border border-border-subtle space-y-4">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border-subtle">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-xs font-mono">
              S
            </div>
            <div>
              <h2 className="text-xs font-semibold text-text-primary uppercase tracking-wider">
                Smart Report — Playwright Test Insights
              </h2>
              <p className="text-[11px] text-text-muted">
                Execution status breakdown and historical run distribution.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportJson}
              disabled={exporting}
              title="Export Playwright test results as JSON"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-2 hover:bg-surface-3 border border-border-subtle text-[11px] text-text-secondary hover:text-text-primary font-medium transition disabled:opacity-50"
            >
              <Download className={`w-3 h-3 text-text-muted ${exporting ? 'animate-pulse' : ''}`} />
              <span>{exporting ? 'Exporting...' : 'Export JSON'}</span>
            </button>
            <span className="text-[11px] font-mono text-text-muted">
              {latestRun ? new Date(latestRun.startTime).toLocaleTimeString() : 'Current'}
            </span>
          </div>
        </div>

        {/* Reference D KPI Cards Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Circular Pass Rate */}
          <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle flex items-center gap-3">
            <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
              <svg className="w-11 h-11 -rotate-90">
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  className="stroke-surface-3"
                  strokeWidth="3.5"
                  fill="none"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  className="stroke-emerald-400 transition-all duration-500"
                  strokeWidth="3.5"
                  strokeDasharray="113"
                  strokeDashoffset={113 - (113 * (passRate ?? 0)) / 100}
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
              <span className="absolute text-xs font-bold text-text-primary data-number">
                {passRateText}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-text-muted uppercase font-mono block">Pass Rate</span>
              <span className="text-xs font-semibold text-text-primary">{passRate === null ? 'No runs yet' : passRate >= 90 ? 'Healthy' : 'Needs attention'}</span>
            </div>
          </div>

          {/* Passed */}
          <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle border-t-2 border-t-emerald-500">
            <span className="text-[10px] text-text-muted uppercase font-mono block">Passed</span>
            <span className="text-xl font-bold text-emerald-400 font-mono mt-0.5 block data-number">
              {latestRun?.totals.passed ?? 0}
            </span>
          </div>

          {/* Failed */}
          <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle border-t-2 border-t-rose-500">
            <span className="text-[10px] text-text-muted uppercase font-mono block">Failed</span>
            <span className="text-xl font-bold text-rose-400 font-mono mt-0.5 block data-number">
              {latestRun?.totals.failed ?? 0}
            </span>
          </div>

          {/* Skipped */}
          <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle border-t-2 border-t-slate-500">
            <span className="text-[10px] text-text-muted uppercase font-mono block">Skipped</span>
            <span className="text-xl font-bold text-text-secondary font-mono mt-0.5 block data-number">
              {latestRun?.totals.skipped ?? 0}
            </span>
          </div>

          {/* Flaky */}
          <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle border-t-2 border-t-amber-500">
            <span className="text-[10px] text-text-muted uppercase font-mono block">Flaky</span>
            <span className="text-xl font-bold text-amber-400 font-mono mt-0.5 block data-number">
              0
            </span>
          </div>

          {/* Duration */}
          <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle border-t-2 border-t-blue-500">
            <span className="text-[10px] text-text-muted uppercase font-mono block">Duration</span>
            <span className="text-xl font-bold text-blue-400 font-mono mt-0.5 block data-number">
              {latestDuration}
            </span>
          </div>
        </div>

        {/* Visual Test Run Trends Stacked Bar Chart */}
        <div className="p-4 rounded-lg bg-surface-2/60 border border-border-subtle space-y-3.5">
          {/* Header Row: Title & Range Preset Selector */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <BarChart3 className="w-4 h-4 text-accent shrink-0" />
              <span className="font-semibold text-text-primary text-xs uppercase tracking-wider font-mono">
                Test Run Trends
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-3 border border-border-subtle text-text-muted">
                {trendStats.total} {trendStats.total === 1 ? 'run' : 'runs'}
              </span>
              {trendPreset !== 'all' && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-accent/15 text-accent border border-accent/30 font-semibold">
                  Filtered
                </span>
              )}
            </div>

            {/* Range Presets and Custom Range Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All History (${totalRunsCount})` },
                  { id: 'today', label: 'Today' },
                  { id: '7days', label: 'Last 7 Days' },
                  { id: '30days', label: 'Last 30 Days' },
                  { id: '7runs', label: 'Last 7' },
                  { id: '15runs', label: 'Last 15' },
                  { id: 'custom', label: 'Custom Range...' },
                ] as const
              ).map((preset) => {
                const isActive = trendPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => setTrendPreset(preset.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition cursor-pointer flex items-center gap-1 select-none ${
                      isActive
                        ? 'bg-accent text-white shadow-sm font-semibold'
                        : 'bg-surface-3/80 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle'
                    }`}
                  >
                    {preset.id === 'custom' && <Calendar className="w-3 h-3" />}
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Date & Time Picker Controls (Visible when 'custom' is selected) */}
          {trendPreset === 'custom' && (
            <div className="p-3 rounded-md bg-surface-3 border border-border-subtle flex flex-wrap items-center gap-3 text-xs animate-fade-in">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-text-muted font-medium flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-accent" /> Start:
                </span>
                <input
                  type="datetime-local"
                  value={trendStartDate}
                  onChange={(e) => setTrendStartDate(e.target.value)}
                  className="px-2.5 py-1 rounded bg-surface-1 border border-border-subtle text-text-primary text-[11px] font-mono focus:border-accent focus:outline-none"
                  title="Filter runs starting from this date and time"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-text-muted font-medium flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-accent" /> End:
                </span>
                <input
                  type="datetime-local"
                  value={trendEndDate}
                  onChange={(e) => setTrendEndDate(e.target.value)}
                  className="px-2.5 py-1 rounded bg-surface-1 border border-border-subtle text-text-primary text-[11px] font-mono focus:border-accent focus:outline-none"
                  title="Filter runs up to this date and time"
                />
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1.5 ml-auto">
                <span className="text-[11px] text-text-muted font-medium">Status:</span>
                <div className="flex items-center rounded bg-surface-1 border border-border-subtle p-0.5">
                  {(['all', 'passed', 'failed'] as const).map((st) => (
                    <button
                      key={st}
                      onClick={() => setTrendStatusFilter(st)}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium capitalize transition cursor-pointer ${
                        trendStatusFilter === st
                          ? 'bg-accent text-white font-semibold'
                          : 'text-text-muted hover:text-text-primary'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                {(trendStartDate || trendEndDate || trendStatusFilter !== 'all') && (
                  <button
                    onClick={() => {
                      setTrendStartDate('');
                      setTrendEndDate('');
                      setTrendStatusFilter('all');
                    }}
                    className="px-2 py-1 rounded bg-surface-2 hover:bg-surface-1 border border-border-subtle text-text-muted hover:text-text-primary text-[11px] transition flex items-center gap-1 cursor-pointer"
                    title="Reset date and time range"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Diverging Center-Baseline Bar Chart Representation */}
          <div className="flex border-b border-border-subtle pb-2 pt-1 bg-surface-1/40 rounded-lg p-2.5">
            {/* Left Y-Axis Scale Indicator */}
            <div className="flex flex-col justify-between py-1 pr-2.5 text-[9px] font-mono text-text-muted border-r border-border-subtle shrink-0 select-none w-20">
              {/* Upper Zone: Passed */}
              <div className="h-20 flex flex-col justify-between items-end">
                <span className="text-emerald-400 font-semibold uppercase tracking-wider flex items-center gap-0.5 text-[9px]">
                  ▲ Pass
                </span>
                <span className="text-emerald-400/80 font-mono text-[10px]">100%</span>
              </div>

              {/* Center Baseline Indicator */}
              <div className="h-4 flex items-center justify-end my-0.5">
                <span className="text-[9px] font-mono font-bold text-text-secondary px-1 py-0.2 rounded bg-surface-3 border border-border-subtle shadow-xs">
                  0 Line
                </span>
              </div>

              {/* Lower Zone: Failed */}
              <div className="h-20 flex flex-col justify-between items-end">
                <span className="text-rose-400/80 font-mono text-[10px]">100%</span>
                <span className="text-rose-400 font-semibold uppercase tracking-wider flex items-center gap-0.5 text-[9px]">
                  ▼ Fail
                </span>
              </div>

              {/* Label spacer below matching timestamp height */}
              <div className="h-7 flex items-center justify-end text-[9px] text-text-muted/70">
                Time
              </div>
            </div>

            {/* Scrollable Timeline with Center Baseline */}
            <div
              ref={chartScrollRef}
              className="flex-1 overflow-x-auto relative select-none px-2"
            >
              {/* Background Reference Lines across whole width */}
              <div className="absolute inset-x-0 top-0 bottom-7 pointer-events-none min-w-full w-full">
                {/* 50% pass dashed line */}
                <div className="absolute top-[42px] left-0 right-0 border-t border-dashed border-border-subtle/40" />
                {/* Center Solid Baseline */}
                <div className="absolute top-[88px] left-0 right-0 h-[2px] bg-border-strong/90 shadow-xs" />
                {/* 50% fail dashed line */}
                <div className="absolute top-[134px] left-0 right-0 border-t border-dashed border-border-subtle/40" />
              </div>

              {/* Bars Container - Stretches across 100% width with equal spacing between bars */}
              {filteredTrendRuns.length > 0 ? (
                <div className="flex items-center w-full min-w-full h-full relative z-10 py-1">
                  {filteredTrendRuns.map((run, i) => {
                    const passed = run.totals.passed || 0;
                    const failed = run.totals.failed || 0;
                    const total = Math.max(run.totals.total || (passed + failed), 1);
                    const passHeight = passed > 0 ? Math.max(Math.round((passed / total) * 100), 12) : 0;
                    const failHeight = failed > 0 ? Math.max(Math.round((failed / total) * 100), 14) : 0;
                    const isFailed = run.status === 'failed' || failed > 0;
                    const dateObj = new Date(run.startTime);

                    return (
                      <div
                        key={run.runId || i}
                        onClick={() => setSelectedRunForLogs(run)}
                        onMouseEnter={(e) => {
                          setHoveredRun({ run, x: e.clientX, y: e.clientY });
                        }}
                        onMouseMove={(e) => {
                          setHoveredRun({ run, x: e.clientX, y: e.clientY });
                        }}
                        onMouseLeave={() => setHoveredRun(null)}
                        className="flex-1 min-w-[36px] flex flex-col items-center group cursor-pointer px-1"
                      >
                        {/* Top Half (Height 80px): Passed tests grow UP from center baseline */}
                        <div className="h-20 w-full flex items-end justify-center">
                          {passed > 0 ? (
                            <div
                              style={{ height: `${passHeight}%` }}
                              className="w-full max-w-[32px] sm:max-w-[40px] bg-emerald-500 rounded-t border-t border-x border-emerald-400/50 group-hover:bg-emerald-400 group-hover:brightness-125 transition-all flex items-start justify-center pt-0.5 shadow-sm"
                            >
                              {passHeight >= 30 && (
                                <span className="text-[9px] font-mono text-white font-bold leading-none select-none">
                                  {passed}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="h-[2px] w-full max-w-[32px] sm:max-w-[40px] bg-emerald-500/15" />
                          )}
                        </div>

                        {/* Center Baseline Indicator Dot */}
                        <div className="w-full h-4 flex items-center justify-center relative my-0.5">
                          <div
                            className={`w-2.5 h-2.5 rounded-full border border-canvas shadow-xs transition-transform ${
                              isFailed
                                ? 'bg-rose-500 group-hover:scale-125'
                                : 'bg-emerald-500 group-hover:scale-125'
                            }`}
                            title={isFailed ? 'Contains failed tests' : 'All tests passed'}
                          />
                        </div>

                        {/* Bottom Half (Height 80px): Failed tests grow DOWN from center baseline */}
                        <div className="h-20 w-full flex items-start justify-center">
                          {failed > 0 ? (
                            <div
                              style={{ height: `${failHeight}%` }}
                              className="w-full max-w-[32px] sm:max-w-[40px] bg-rose-500 rounded-b border-b border-x border-rose-400/50 group-hover:bg-rose-400 group-hover:brightness-125 transition-all flex items-end justify-center pb-0.5 shadow-sm"
                            >
                              {failHeight >= 30 && (
                                <span className="text-[9px] font-mono text-white font-bold leading-none select-none">
                                  {failed}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="h-[2px] w-full max-w-[32px] sm:max-w-[40px] bg-rose-500/15" />
                          )}
                        </div>

                        {/* Timestamp & Date beneath */}
                        <div className="h-7 flex flex-col items-center justify-center mt-1 max-w-full">
                          <span className="text-[10px] font-mono text-text-primary font-medium truncate leading-tight group-hover:text-accent transition-colors">
                            {dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <span className="text-[9px] font-mono text-text-muted truncate leading-tight">
                            {dateObj.toLocaleDateString([], { month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="w-full h-48 flex flex-col items-center justify-center text-text-muted gap-2 py-8">
                  <BarChart3 className="w-6 h-6 text-text-muted/60" />
                  <span className="text-xs font-medium">No test runs found in the selected range.</span>
                  <button
                    onClick={() => {
                      setTrendPreset('all');
                      setTrendStartDate('');
                      setTrendEndDate('');
                      setTrendStatusFilter('all');
                    }}
                    className="px-2.5 py-1 rounded bg-accent text-white text-[11px] font-semibold hover:bg-accent-hover transition shadow-sm mt-1 cursor-pointer"
                  >
                    Show All History
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Telemetry Summary & Legend Footer */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs pt-1">
            <div className="flex items-center gap-3 text-[11px] font-mono text-text-secondary flex-wrap">
              <span>
                Range Pass Rate: <strong className="text-emerald-400">{trendStats.rate}%</strong> ({trendStats.passed} of {trendStats.total})
              </span>
              <span>•</span>
              <span>
                Avg Duration: <strong className="text-blue-400">{trendStats.avgDuration}s</strong>
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px] shrink-0">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                <span className="text-text-muted">▲ Above (Passed)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                <span className="text-text-muted">▼ Below (Failed)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-border-strong" />
                <span className="text-text-muted">— Center Line (0)</span>
              </div>
              <button
                onClick={() => onNavigate('execution-history')}
                className="text-[11px] text-accent hover:text-accent-hover font-medium flex items-center gap-1 ml-2 cursor-pointer"
              >
                Full History <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* REFERENCE B: Split Main Section (Suites List + Contextual Metadata Panel) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left Column (65% width): Segmented Filter Pills & Suites List */}
        <div className="panel lg:col-span-2 flex flex-col bg-surface-1 border border-border-subtle overflow-hidden">
          {/* Header & Segmented Pill Controls */}
          <div className="p-4 border-b border-border-subtle space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                  Configured Test Suites
                </h2>
                <p className="text-[11px] text-text-muted mt-0.5">
                  Launch test suites directly or inspect worker concurrency configurations.
                </p>
              </div>
              <button
                onClick={() => onNavigate('test-suites')}
                className="text-[11px] text-accent hover:text-accent-hover font-medium flex items-center gap-1"
              >
                Manage All <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {/* Segmented Filter Pills & Search Input (Reference B) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
              {/* Filter Pills */}
              <div className="flex items-center gap-1 p-0.5 rounded-md bg-surface-2 border border-border-subtle">
                {(['all', 'smoke', 'regression', 'sanity'] as const).map((filterKey) => (
                  <button
                    key={filterKey}
                    onClick={() => setSuiteFilter(filterKey)}
                    className={`tab-pill capitalize ${
                      suiteFilter === filterKey ? 'tab-pill-active' : 'tab-pill-inactive'
                    }`}
                  >
                    {filterKey}
                    {filterKey === 'all' && (
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.2 rounded transition ${
                          suiteFilter === filterKey
                            ? 'bg-white/25 text-white'
                            : 'bg-surface-3 text-text-muted'
                        }`}
                      >
                        {suites.length}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={suiteSearch}
                  onChange={(e) => setSuiteSearch(e.target.value)}
                  placeholder="Filter suites..."
                  className="bg-surface-2 border border-border-subtle rounded-md pl-7 pr-3 py-1 text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent w-full sm:w-48"
                />
              </div>
            </div>
          </div>

          {/* Suites List */}
          <div className="divide-y divide-border-subtle flex-1">
            {filteredSuites.length === 0 ? (
              <div className="p-8 text-center text-xs text-text-muted">
                No suites match the selected criteria.
              </div>
            ) : (
              filteredSuites.map((suite) => (
                <div
                  key={suite.id}
                  className="p-4 flex items-center justify-between hover:bg-surface-2/40 transition gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                      <span className="text-xs font-semibold text-text-primary truncate">
                        {suite.name}
                      </span>
                      <span className="text-[10px] font-mono text-text-muted px-1.5 py-0.5 rounded bg-surface-2 border border-border-subtle">
                        {suite.id}.json
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-[11px] text-text-muted mt-1.5">
                      <span>{suite.files.length} test spec{suite.files.length === 1 ? '' : 's'}</span>
                      <span className="text-border-subtle">·</span>
                      <span>Workers: {suite.workers ?? 'Auto'}</span>
                      <span className="text-border-subtle">·</span>
                      <span>Retries: {suite.retries ?? 0}</span>
                      <span className="text-border-subtle">·</span>
                      <span>Browsers: Chrome</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onRunSuite(suite.id)}
                      disabled={activeExec !== null}
                      className="px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-primary text-xs font-medium flex items-center gap-1.5 transition disabled:opacity-40 shadow-sm"
                    >
                      <PlayCircle className="w-3.5 h-3.5 text-accent" />
                      <span>Run</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Column (35% width): Technical Metadata & Quick Inspector Panel */}
        <div className="panel p-5 flex flex-col justify-between bg-surface-1 border border-border-subtle space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <span className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                Environment Inspector
              </span>
              <span className="kbd text-[10px]">Localhost</span>
            </div>

            {/* Architecture Metadata */}
            <div className="space-y-2.5 text-xs">
              <div>
                <span className="text-[10px] text-text-muted uppercase font-mono block">Framework Core</span>
                <span className="font-semibold text-text-primary font-mono block mt-0.5">
                  Playwright {versions.playwright} (Node {versions.node})
                </span>
              </div>

              <div>
                <span className="text-[10px] text-text-muted uppercase font-mono block">Windows CLI Launcher</span>
                <span className="font-mono text-text-secondary text-[11px] block mt-0.5 bg-surface-2 p-1.5 rounded border border-border-subtle">
                  .\suite.bat [suite] [--headed]
                </span>
              </div>

              <div>
                <span className="text-[10px] text-text-muted uppercase font-mono block">Active Chrome Executable</span>
                <span className="font-mono text-text-secondary text-[11px] block mt-0.5 truncate">
                  C:\Program Files\Google\Chrome\Application\chrome.exe
                </span>
              </div>
            </div>

            {/* Quick Report Artifacts Access */}
            <div className="pt-3 border-t border-border-subtle space-y-2">
              <span className="text-[10px] text-text-muted uppercase font-mono block">Report Artifacts</span>
              <div className="space-y-1.5">
                <a
                  href={latestHtmlUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full flex items-center justify-between p-2 rounded bg-surface-2 hover:bg-surface-3 border border-border-subtle text-xs text-text-secondary hover:text-text-primary transition group"
                  title={latestHtmlReport ? `Open Playwright HTML Report (${latestHtmlReport.name})` : 'Open Playwright HTML Report'}
                >
                  <span className="flex items-center gap-2">
                    <BarChart3 className="w-3.5 h-3.5 text-accent" />
                    <span>Playwright HTML Report</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {latestHtmlReport && (
                      <span className="text-[10px] font-mono text-text-muted px-1.5 py-0.2 rounded bg-surface-3">
                        {latestHtmlReport.suiteName}
                      </span>
                    )}
                    <ExternalLink className="w-3 h-3 text-text-muted group-hover:text-text-primary transition" />
                  </div>
                </a>

                <a
                  href={latestDashboardUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full flex items-center justify-between p-2 rounded bg-surface-2 hover:bg-surface-3 border border-border-subtle text-xs text-text-secondary hover:text-text-primary transition group"
                  title={latestDashboardReport ? `Open Smart Dashboard Report (${latestDashboardReport.name})` : 'Open Smart Dashboard Report'}
                >
                  <span className="flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Smart Dashboard Report</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {latestDashboardReport && (
                      <span className="text-[10px] font-mono text-text-muted px-1.5 py-0.2 rounded bg-surface-3">
                        {latestDashboardReport.suiteName}
                      </span>
                    )}
                    <ExternalLink className="w-3 h-3 text-text-muted group-hover:text-text-primary transition" />
                  </div>
                </a>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-border-subtle">
            <button
              onClick={() => onNavigate('reports')}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-primary text-xs font-medium transition"
            >
              <ExternalLink className="w-3.5 h-3.5 text-text-muted" />
              <span>Open All Artifacts</span>
            </button>
          </div>
        </div>
      </div>

      {/* Floating Fixed Tooltip immune to scroll overflow clipping and header overlapping */}
      {hoveredRun && (
        <div
          style={{
            position: 'fixed',
            left: Math.min(hoveredRun.x + 14, window.innerWidth - 250),
            top: Math.max(hoveredRun.y - 180, 16),
            pointerEvents: 'none',
            zIndex: 9999,
          }}
          className="p-3 rounded-lg bg-surface-3/95 backdrop-blur-md border border-border-subtle text-[11px] text-text-primary shadow-2xl font-mono min-w-[210px] animate-fade-in"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-1.5 mb-2">
            <span className="font-semibold text-text-primary truncate">{hoveredRun.run.runId}</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] uppercase font-bold ${
                hoveredRun.run.status === 'failed' || (hoveredRun.run.totals && hoveredRun.run.totals.failed > 0)
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                  : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
              }`}
            >
              {hoveredRun.run.status}
            </span>
          </div>

          <div className="space-y-1.5 text-text-secondary text-[10px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-text-muted">Timestamp:</span>
              <span className="text-text-primary">{new Date(hoveredRun.run.startTime).toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-emerald-400 font-medium">▲ Above (Pass):</span>
              <span className="text-emerald-400 font-bold">{hoveredRun.run.totals.passed || 0} passed</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-rose-400 font-medium">▼ Below (Fail):</span>
              <span className="text-rose-400 font-bold">{hoveredRun.run.totals.failed || 0} failed</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-text-muted">Total Tests:</span>
              <span>{hoveredRun.run.totals.total || ((hoveredRun.run.totals.passed || 0) + (hoveredRun.run.totals.failed || 0))}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-text-muted">Duration:</span>
              <span>{(hoveredRun.run.durationMs / 1000).toFixed(1)}s</span>
            </div>
            {hoveredRun.run.suites && hoveredRun.run.suites.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-text-muted">Suite:</span>
                <span className="truncate max-w-[120px] text-text-primary">
                  {hoveredRun.run.suites.map((s) => s.name).join(', ')}
                </span>
              </div>
            )}
          </div>

          <div className="mt-2 pt-1.5 border-t border-border-subtle text-[9px] text-accent flex items-center justify-between font-sans">
            <span>Click bar to view execution logs</span>
            <span>→</span>
          </div>
        </div>
      )}

      {/* Execution Stream Logs Popup Modal */}
      <RunLogsModal
        run={selectedRunForLogs}
        onClose={() => setSelectedRunForLogs(null)}
        onNavigateToHistory={() => onNavigate('execution-history')}
      />
    </div>
  );
};
