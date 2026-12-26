import React, { useEffect, useState, useMemo } from 'react';
import {
  History,
  CheckCircle2,
  XCircle,
  Search,
  ExternalLink,
  RefreshCw,
  Laptop,
  User,
  ShieldCheck,
  FileCode,
  Wrench,
  FolderKanban,
  Globe,
  Settings,
  Network,
  Trash2,
  Eye,
  X,
  Activity,
  Clock,
  FileText,
  GitCompare,
  Split,
  RotateCcw,
  Terminal,
  Copy,
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Filter,
  SlidersHorizontal,
  Calendar,
  ArrowUpDown,
  Layers,
} from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { RunLogsModal } from '../components/RunLogsModal';
import type { HistoryResponse, HistoryRun, RunLogsResponse, AuditLogResponse, AuditLogItem } from '../types';

// Helper to determine if date matches selected range
const isWithinDateRange = (dateStr?: string, range: string = 'all') => {
  if (range === 'all' || !dateStr) return true;
  const d = new Date(dateStr).getTime();
  if (isNaN(d)) return true;
  const now = Date.now();
  if (range === 'today') {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return d >= today.getTime();
  }
  if (range === '7days') return now - d <= 7 * 24 * 60 * 60 * 1000;
  if (range === '30days') return now - d <= 30 * 24 * 60 * 60 * 1000;
  return true;
};

// Helper to generate pagination page numbers with ellipsis
const getPageNumbers = (current: number, total: number) => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | '...')[] = [1];
  if (current > 3) pages.push('...');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) pages.push(i);
  if (current < total - 2) pages.push('...');
  pages.push(total);
  return pages;
};

// Helper to render code lines with numbers and diff tint
const renderCodeWithLineNumbers = (text: string, emptyLabel: string, type: 'prev' | 'curr') => {
  if (!text || text.trim() === '') {
    return (
      <div className="p-8 text-center text-xs text-text-muted italic font-sans">
        {emptyLabel}
      </div>
    );
  }
  const lines = text.split(/\r?\n/);
  return (
    <div className="font-mono text-[11px] leading-5 overflow-x-auto max-h-72 select-text p-1">
      {lines.map((line, idx) => (
        <div
          key={idx}
          className={`flex items-start px-2 py-0.5 rounded-xs transition-colors ${
            type === 'prev' ? 'hover:bg-rose-500/10' : 'hover:bg-emerald-500/10'
          }`}
        >
          <span className="w-8 shrink-0 text-right pr-3 select-none text-[10px] text-text-muted font-mono">
            {idx + 1}
          </span>
          <span className="text-text-primary whitespace-pre">{line || ' '}</span>
        </div>
      ))}
    </div>
  );
};

// Helper to render colored unified patch
const renderUnifiedPatch = (patch: string) => {
  if (!patch || patch.trim() === '') {
    return (
      <div className="p-6 text-center text-xs text-text-muted italic font-sans">
        No textual patch available for this event.
      </div>
    );
  }
  const lines = patch.split(/\r?\n/);
  return (
    <div className="font-mono text-[11px] leading-5 overflow-x-auto max-h-72 select-text p-2 bg-surface-2 rounded-lg border border-border-subtle">
      {lines.map((line, idx) => {
        let cls = 'text-text-muted';
        if (line.startsWith('+')) {
          cls = 'bg-emerald-500/15 text-emerald-400 font-medium px-1 rounded-xs';
        } else if (line.startsWith('-')) {
          cls = 'bg-rose-500/15 text-rose-400 font-medium px-1 rounded-xs';
        } else if (line.startsWith('@@')) {
          cls = 'bg-blue-500/10 text-cyan-400 font-bold px-1 rounded-xs';
        }
        return (
          <div key={idx} className={`whitespace-pre py-0.5 ${cls}`}>
            {line || ' '}
          </div>
        );
      })}
    </div>
  );
};

export const ExecutionHistoryPage: React.FC = () => {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<'runs' | 'files'>('runs');

  // Test Run History state
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'passed' | 'failed' | 'error'>('all');
  const [suiteFilter, setSuiteFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'duration-desc' | 'duration-asc'>('newest');
  const [pageSize, setPageSize] = useState<number>(20);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageJumpInput, setPageJumpInput] = useState<string>('');

  // Auto-reset runs page when filters change
  useEffect(() => {
    setCurrentPage(1);
    setPageJumpInput('');
  }, [search, statusFilter, suiteFilter, dateFilter, sortBy, pageSize]);

  // Test Run Logs Modal state
  const [selectedRunForLogs, setSelectedRunForLogs] = useState<HistoryRun | null>(null);

  const handleOpenLogs = (run: HistoryRun) => {
    setSelectedRunForLogs(run);
  };

  const handleCloseLogs = () => {
    setSelectedRunForLogs(null);
  };

  // File Change Audit Log state
  const [auditData, setAuditData] = useState<AuditLogResponse | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<'ALL' | 'UPDATE' | 'CREATE' | 'DELETE'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [auditDateFilter, setAuditDateFilter] = useState<string>('all');
  const [auditSortBy, setAuditSortBy] = useState<'newest' | 'oldest'>('newest');
  const [auditPageSize, setAuditPageSize] = useState<number>(20);
  const [auditCurrentPage, setAuditCurrentPage] = useState<number>(1);
  const [auditPageJumpInput, setAuditPageJumpInput] = useState<string>('');
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const [diffViewMode, setDiffViewMode] = useState<'split' | 'unified'>('split');
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearing, setClearing] = useState(false);

  // Close audit modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedLog) setSelectedLog(null);
        if (showClearModal && !clearing) setShowClearModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedLog, showClearModal, clearing]);

  // Auto-reset audit page when filters change
  useEffect(() => {
    setAuditCurrentPage(1);
    setAuditPageJumpInput('');
  }, [auditSearch, actionFilter, categoryFilter, auditDateFilter, auditSortBy, auditPageSize]);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await api.getHistory();
      setData(res);
    } catch {
      toast('Failed to load execution history', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadAuditLogs = async () => {
    setAuditLoading(true);
    try {
      const res = await api.getAuditLogs();
      setAuditData(res);
    } catch {
      toast('Failed to load file audit logs', 'error');
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
    loadAuditLogs();
  }, []);

  const handleRefresh = () => {
    if (activeTab === 'runs') {
      loadHistory();
    } else {
      loadAuditLogs();
    }
  };

  const handleConfirmClearAudit = async () => {
    setClearing(true);
    try {
      await api.clearAuditLogs();
      toast('File audit logs cleared successfully', 'success');
      setShowClearModal(false);
      loadAuditLogs();
    } catch {
      toast('Failed to clear audit logs', 'error');
    } finally {
      setClearing(false);
    }
  };

  // Extract unique suites across all runs
  const availableSuites = useMemo(() => {
    const set = new Set<string>();
    if (data?.availableSuites) {
      data.availableSuites.forEach((s) => set.add(s));
    }
    (data?.runs || []).forEach((r) => {
      (r.suites || []).forEach((s) => {
        if (s && s.name) set.add(s.name);
      });
    });
    return Array.from(set).sort();
  }, [data]);

  // Status counts for test runs
  const runStatusCounts = useMemo(() => {
    const runs = data?.runs || [];
    return {
      all: runs.length,
      passed: runs.filter((r) => r.status === 'passed').length,
      failed: runs.filter((r) => r.status === 'failed').length,
      error: runs.filter((r) => r.status !== 'passed' && r.status !== 'failed').length,
    };
  }, [data?.runs]);

  const hasActiveRunFilters = Boolean(
    search.trim() || statusFilter !== 'all' || suiteFilter !== 'all' || dateFilter !== 'all' || sortBy !== 'newest'
  );

  const resetRunFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setSuiteFilter('all');
    setDateFilter('all');
    setSortBy('newest');
    setCurrentPage(1);
    setPageJumpInput('');
  };

  // Test Run filtering & pagination
  const runs = data?.runs || [];
  const filteredRuns = useMemo(() => {
    return runs.filter((r) => {
      // Status filter
      if (statusFilter !== 'all') {
        if (statusFilter === 'passed' && r.status !== 'passed') return false;
        if (statusFilter === 'failed' && r.status !== 'failed') return false;
        if (statusFilter === 'error' && (r.status === 'passed' || r.status === 'failed')) return false;
      }

      // Suite filter
      if (suiteFilter !== 'all') {
        const hasSuite = (r.suites || []).some((s) => s && s.name && s.name.toLowerCase() === suiteFilter.toLowerCase());
        if (!hasSuite) return false;
      }

      // Date filter
      if (!isWithinDateRange(r.startTime, dateFilter)) return false;

      // Text search
      if (search.trim()) {
        const term = search.toLowerCase();
        const matchesId = r.runId.toLowerCase().includes(term);
        const matchesSuite = (r.suites || []).some((s) => s && s.name && s.name.toLowerCase().includes(term));
        const matchesEnv = (r.environment || '').toLowerCase().includes(term);
        const matchesDate = new Date(r.startTime).toLocaleString().toLowerCase().includes(term);
        const matchesStatus = (r.status || '').toLowerCase().includes(term);
        if (!matchesId && !matchesSuite && !matchesEnv && !matchesDate && !matchesStatus) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'oldest') return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
      if (sortBy === 'duration-desc') return (b.durationMs || 0) - (a.durationMs || 0);
      if (sortBy === 'duration-asc') return (a.durationMs || 0) - (b.durationMs || 0);
      return new Date(b.startTime).getTime() - new Date(a.startTime).getTime(); // newest
    });
  }, [runs, statusFilter, suiteFilter, dateFilter, search, sortBy]);

  const totalRunPages = Math.max(1, Math.ceil(filteredRuns.length / pageSize));
  const validRunPage = Math.min(Math.max(1, currentPage), totalRunPages);
  const runStartIndex = (validRunPage - 1) * pageSize;
  const runEndIndex = Math.min(runStartIndex + pageSize, filteredRuns.length);
  const paginatedRuns = filteredRuns.slice(runStartIndex, runEndIndex);

  const passRate =
    data?.passRate ??
    (data && data.totalRuns > 0 ? Math.round((data.passedRuns / data.totalRuns) * 100) : null);

  // Audit filtering & pagination
  const auditLogs = auditData?.logs || [];
  const hasActiveAuditFilters = Boolean(
    auditSearch.trim() || actionFilter !== 'ALL' || categoryFilter !== 'all' || auditDateFilter !== 'all' || auditSortBy !== 'newest'
  );

  const resetAuditFilters = () => {
    setAuditSearch('');
    setActionFilter('ALL');
    setCategoryFilter('all');
    setAuditDateFilter('all');
    setAuditSortBy('newest');
    setAuditCurrentPage(1);
    setAuditPageJumpInput('');
  };

  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;
      if (categoryFilter !== 'all' && log.category !== categoryFilter) return false;
      if (!isWithinDateRange(log.timestamp, auditDateFilter)) return false;

      if (auditSearch.trim()) {
        const term = auditSearch.toLowerCase();
        const matches =
          log.file.toLowerCase().includes(term) ||
          log.machineName.toLowerCase().includes(term) ||
          log.author.toLowerCase().includes(term) ||
          log.summary.toLowerCase().includes(term) ||
          (log.category && log.category.toLowerCase().includes(term)) ||
          new Date(log.timestamp).toLocaleString().toLowerCase().includes(term);
        if (!matches) return false;
      }
      return true;
    }).sort((a, b) => {
      if (auditSortBy === 'oldest') return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });
  }, [auditLogs, actionFilter, categoryFilter, auditDateFilter, auditSearch, auditSortBy]);

  const totalAuditPages = Math.max(1, Math.ceil(filteredAuditLogs.length / auditPageSize));
  const validAuditPage = Math.min(Math.max(1, auditCurrentPage), totalAuditPages);
  const auditStartIndex = (validAuditPage - 1) * auditPageSize;
  const auditEndIndex = Math.min(auditStartIndex + auditPageSize, filteredAuditLogs.length);
  const paginatedAuditLogs = filteredAuditLogs.slice(auditStartIndex, auditEndIndex);

  const updateCount = auditLogs.filter((l) => l.action === 'UPDATE').length;
  const createCount = auditLogs.filter((l) => l.action === 'CREATE').length;
  const deleteCount = auditLogs.filter((l) => l.action === 'DELETE').length;

  const renderCategoryBadge = (category: string) => {
    switch (category) {
      case 'test':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[10px] font-mono">
            <FileCode className="w-3 h-3" /> Test
          </span>
        );
      case 'utility':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[10px] font-mono">
            <Wrench className="w-3 h-3" /> Utility
          </span>
        );
      case 'suite':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20 text-[10px] font-mono">
            <FolderKanban className="w-3 h-3" /> Suite
          </span>
        );
      case 'browser-config':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-mono">
            <Globe className="w-3 h-3" /> Browser
          </span>
        );
      case 'settings':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 text-[10px] font-mono">
            <Settings className="w-3 h-3" /> Settings
          </span>
        );
      case 'api-flow':
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[10px] font-mono">
            <Network className="w-3 h-3" /> API Flow
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface-2 text-text-secondary border border-border-subtle text-[10px] font-mono">
            {category}
          </span>
        );
    }
  };

  const renderActionBadge = (action: string) => {
    if (action === 'UPDATE') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold font-mono tracking-wider bg-blue-500/10 text-blue-400 border border-blue-500/20">
          UPDATE
        </span>
      );
    }
    if (action === 'CREATE') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold font-mono tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          CREATE
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold font-mono tracking-wider bg-rose-500/10 text-rose-400 border border-rose-500/20">
        DELETE
      </span>
    );
  };

  return (
    <div className="space-y-5 font-sans">
      {/* Page Header with Dual-Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold text-text-primary tracking-tight">
              Audit & Execution Trail
            </h1>
            <div className="flex items-center p-0.5 rounded-lg bg-surface-2 border border-border-subtle ml-2">
              <button
                onClick={() => setActiveTab('runs')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                  activeTab === 'runs'
                    ? 'bg-accent text-white shadow-sm border border-accent'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
                }`}
              >
                <Activity className={`w-3.5 h-3.5 ${activeTab === 'runs' ? 'text-white' : 'text-accent'}`} />
                <span>Test Run History</span>
                <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                  activeTab === 'runs' ? 'bg-white/20 text-white' : 'bg-surface-3 text-text-secondary'
                }`}>
                  {data?.totalRuns || 0}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('files')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                  activeTab === 'files'
                    ? 'bg-accent text-white shadow-sm border border-accent'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
                }`}
              >
                <ShieldCheck className={`w-3.5 h-3.5 ${activeTab === 'files' ? 'text-white' : 'text-emerald-400'}`} />
                <span>File Audit Logs</span>
                <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                  activeTab === 'files' ? 'bg-white/20 text-white' : 'bg-surface-3 text-text-secondary'
                }`}>
                  {auditData?.totalLogs || 0}
                </span>
              </button>
            </div>
          </div>
          <p className="text-xs text-text-secondary mt-1">
            {activeTab === 'runs'
              ? 'Immutable audit log of historical test runs persisted atomically in reports/history/.'
              : 'Centralized audit log tracking every test file, utility, and configuration change in audit-log.json.'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {activeTab === 'files' && auditLogs.length > 0 && (
            <button
              onClick={() => setShowClearModal(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition text-xs font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Logs</span>
            </button>
          )}
          <button
            onClick={handleRefresh}
            disabled={loading || auditLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border-hover transition text-xs font-medium"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${(activeTab === 'runs' ? loading : auditLoading) ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: TEST RUN HISTORY */}
      {/* ========================================================================= */}
      {activeTab === 'runs' && (
        <>
          {/* Engineering Summary Strip */}
          <div className="panel overflow-hidden border border-border-subtle grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border-subtle bg-surface-1">
            <div className="p-4 space-y-1">
              <span className="text-[10px] font-medium text-text-muted uppercase tracking-wider font-mono">
                Total Recorded Runs
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-text-primary data-number">
                  {data?.totalRuns || 0}
                </span>
                <span className="text-xs text-text-muted">executions</span>
              </div>
            </div>

            <div className="p-4 space-y-1">
              <span className="text-[10px] font-medium text-text-muted uppercase tracking-wider font-mono">
                Historical Pass Rate
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-emerald-400 data-number">
                  {passRate === null ? "—" : `${passRate}%`}
                </span>
                <span className="text-xs text-text-muted font-mono">
                  ({data?.passedRuns || 0} passed / {data?.failedRuns || 0} failed)
                </span>
              </div>
            </div>

            <div className="p-4 space-y-1">
              <span className="text-[10px] font-medium text-text-muted uppercase tracking-wider font-mono">
                Latest Duration
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-blue-400 data-number">
                  {data?.latestRun ? `${(data.latestRun.durationMs / 1000).toFixed(1)}s` : '—'}
                </span>
                <span className="text-xs text-text-muted">execution time</span>
              </div>
            </div>
          </div>

          {/* Search and Multi-Faceted Filter Bar */}
          <div className="panel p-3 bg-surface-1 border border-border-subtle space-y-2.5">
            {/* Row 1: Search and Status Pills */}
            <div className="flex flex-col md:flex-row items-center gap-2.5">
              <div className="relative flex-1 w-full">
                <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search runs by ID, suite, environment, date, or status..."
                  className="w-full bg-surface-2 border border-border-subtle rounded-md pl-9 pr-8 py-1.5 text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent font-sans"
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Status Pills */}
              <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto">
                <button
                  onClick={() => setStatusFilter('all')}
                  className={`tab-pill text-[11px] py-1 px-2.5 ${
                    statusFilter === 'all' ? 'tab-pill-active' : 'tab-pill-inactive'
                  }`}
                >
                  All ({runStatusCounts.all})
                </button>
                <button
                  onClick={() => setStatusFilter('passed')}
                  className={`tab-pill text-[11px] py-1 px-2.5 flex items-center gap-1 ${
                    statusFilter === 'passed' ? 'tab-pill-active' : 'tab-pill-inactive'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  Passed ({runStatusCounts.passed})
                </button>
                <button
                  onClick={() => setStatusFilter('failed')}
                  className={`tab-pill text-[11px] py-1 px-2.5 flex items-center gap-1 ${
                    statusFilter === 'failed' ? 'tab-pill-active' : 'tab-pill-inactive'
                  }`}
                >
                  <XCircle className="w-3 h-3 text-rose-400" />
                  Failed ({runStatusCounts.failed})
                </button>
              </div>
            </div>

            {/* Row 2: Secondary Dropdowns (Suite, Date, Sort, Page Size, Reset) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle/50 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {/* Suite Filter */}
                <div className="flex items-center gap-1 bg-surface-2 border border-border-subtle rounded-md px-2 py-1">
                  <Layers className="w-3.5 h-3.5 text-text-muted" />
                  <select
                    value={suiteFilter}
                    onChange={(e) => setSuiteFilter(e.target.value)}
                    className="bg-transparent text-text-primary text-xs focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Suites ({availableSuites.length})</option>
                    {availableSuites.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Date Filter */}
                <div className="flex items-center gap-1 bg-surface-2 border border-border-subtle rounded-md px-2 py-1">
                  <Calendar className="w-3.5 h-3.5 text-text-muted" />
                  <select
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="bg-transparent text-text-primary text-xs focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Time</option>
                    <option value="today">Today</option>
                    <option value="7days">Last 7 Days</option>
                    <option value="30days">Last 30 Days</option>
                  </select>
                </div>

                {/* Sort Order */}
                <div className="flex items-center gap-1 bg-surface-2 border border-border-subtle rounded-md px-2 py-1">
                  <ArrowUpDown className="w-3.5 h-3.5 text-text-muted" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="bg-transparent text-text-primary text-xs focus:outline-none cursor-pointer"
                  >
                    <option value="newest">Newest First</option>
                    <option value="oldest">Oldest First</option>
                    <option value="duration-desc">Duration (Longest)</option>
                    <option value="duration-asc">Duration (Shortest)</option>
                  </select>
                </div>

                {/* Reset Filters */}
                {hasActiveRunFilters && (
                  <button
                    onClick={resetRunFilters}
                    className="inline-flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300 px-2 py-1 rounded bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/20 transition"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {/* Page size selector & Results count summary */}
              <div className="flex items-center gap-2 text-text-muted text-[11px] ml-auto">
                <span>Show:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="bg-surface-2 border border-border-subtle rounded px-1.5 py-0.5 text-text-primary text-xs focus:outline-none cursor-pointer font-mono"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
                <span className="font-mono text-text-secondary">
                  Showing {filteredRuns.length > 0 ? runStartIndex + 1 : 0}–{runEndIndex} of {filteredRuns.length}
                  {filteredRuns.length !== runs.length && ` (${runs.length} total)`}
                </span>
              </div>
            </div>
          </div>

          {/* Runs Table */}
          <div className="panel overflow-hidden border border-border-subtle bg-surface-1">
            {filteredRuns.length === 0 ? (
              <div className="p-12 text-center text-xs text-text-muted italic">
                No execution history records match your search and filter criteria.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2/60 border-b border-border-subtle text-text-muted uppercase tracking-wider text-[10px] font-mono">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Run ID</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium">Suites</th>
                      <th className="px-4 py-2.5 font-medium">Results</th>
                      <th className="px-4 py-2.5 font-medium">Duration</th>
                      <th className="px-4 py-2.5 font-medium">Date & Time</th>
                      <th className="px-4 py-2.5 font-medium text-right">Actions / Logs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/50">
                    {paginatedRuns.map((run) => (
                      <tr
                        key={run.runId}
                        onClick={() => handleOpenLogs(run)}
                        className="hover:bg-surface-2/60 transition cursor-pointer group"
                      >
                        <td className="px-4 py-3 font-mono font-medium text-text-primary text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <span className="group-hover:text-accent transition-colors">{run.runId}</span>
                            <Terminal className="w-3 h-3 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity text-accent" />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider font-mono ${
                              run.status === 'passed'
                                ? 'bg-emerald-400/10 text-emerald-400 border border-emerald-400/20'
                                : 'bg-rose-400/10 text-rose-400 border border-rose-400/20'
                            }`}
                          >
                            {run.status === 'passed' ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <XCircle className="w-3 h-3 text-rose-400" />
                            )}
                            {run.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1 flex-wrap">
                            {run.suites.map((s) => (
                              <span
                                key={s.name}
                                className="px-1.5 py-0.5 rounded bg-surface-2 text-text-secondary border border-border-subtle text-[10px] font-mono"
                              >
                                {s.name}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono">
                          <div className="flex items-center gap-1.5 data-number text-[11px]">
                            <span className="text-emerald-400 font-semibold">{run.totals.passed}✓</span>
                            {run.totals.failed > 0 && (
                              <span className="text-rose-400 font-semibold">{run.totals.failed}✕</span>
                            )}
                            <span className="text-text-muted">/ {run.totals.total}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-text-secondary font-mono data-number text-[11px]">
                          {((run.durationMs || 0) / 1000).toFixed(1)}s
                        </td>
                        <td className="px-4 py-3 text-text-muted text-[11px] font-mono">
                          {new Date(run.startTime).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => handleOpenLogs(run)}
                              className="inline-flex items-center gap-1 text-text-secondary hover:text-text-primary px-2 py-1 rounded bg-surface-2 hover:bg-surface-3 border border-border-subtle text-[11px] transition font-medium"
                              title="View Playwright Execution Stream"
                            >
                              <Terminal className="w-3 h-3 text-accent" />
                              <span>Logs</span>
                            </button>
                            {run.suites.length > 0 && (
                              <a
                                href={`/api/reports/view/${run.suites[0].name}/dashboard.html`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-accent hover:text-accent-hover font-medium text-[11px] px-2 py-1"
                              >
                                <span>Dashboard</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            {filteredRuns.length > 0 && (
              <div className="px-4 py-3 bg-surface-2/40 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <div className="text-text-muted font-mono text-[11px]">
                  Page <span className="text-text-primary font-semibold">{validRunPage}</span> of{' '}
                  <span className="text-text-primary font-semibold">{totalRunPages}</span>{' '}
                  <span className="text-text-muted">({filteredRuns.length} total runs)</span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCurrentPage(1)}
                    disabled={validRunPage <= 1}
                    className="p-1 rounded border border-border-subtle bg-surface-2 text-text-secondary hover:text-text-primary hover:bg-surface-3 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    title="First Page"
                  >
                    <ChevronsLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={validRunPage <= 1}
                    className="p-1 rounded border border-border-subtle bg-surface-2 text-text-secondary hover:text-text-primary hover:bg-surface-3 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    title="Previous Page"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-1 px-1">
                    {getPageNumbers(validRunPage, totalRunPages).map((p, idx) =>
                      p === '...' ? (
                        <span key={`dots-${idx}`} className="px-1 text-text-muted select-none">
                          …
                        </span>
                      ) : (
                        <button
                          key={p}
                          onClick={() => setCurrentPage(Number(p))}
                          className={`min-w-6 h-6 px-1.5 rounded text-xs font-mono font-medium transition ${
                            validRunPage === p
                              ? 'bg-accent text-accent-foreground font-bold shadow-xs'
                              : 'bg-surface-2 border border-border-subtle text-text-secondary hover:text-text-primary hover:bg-surface-3'
                          }`}
                        >
                          {p}
                        </button>
                      )
                    )}
                  </div>

                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalRunPages, p + 1))}
                    disabled={validRunPage >= totalRunPages}
                    className="p-1 rounded border border-border-subtle bg-surface-2 text-text-secondary hover:text-text-primary hover:bg-surface-3 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    title="Next Page"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setCurrentPage(totalRunPages)}
                    disabled={validRunPage >= totalRunPages}
                    className="p-1 rounded border border-border-subtle bg-surface-2 text-text-secondary hover:text-text-primary hover:bg-surface-3 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    title="Last Page"
                  >
                    <ChevronsRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Jump to page form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const page = parseInt(pageJumpInput, 10);
                    if (!isNaN(page) && page >= 1 && page <= totalRunPages) {
                      setCurrentPage(page);
                      setPageJumpInput('');
                    }
                  }}
                  className="flex items-center gap-1.5"
                >
                  <span className="text-[11px] text-text-muted">Go to:</span>
                  <input
                    type="number"
                    min={1}
                    max={totalRunPages}
                    value={pageJumpInput}
                    onChange={(e) => setPageJumpInput(e.target.value)}
                    placeholder={String(validRunPage)}
                    className="w-12 bg-surface-2 border border-border-subtle rounded px-1.5 py-0.5 text-center text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
                  />
                  <button
                    type="submit"
                    className="px-2 py-0.5 rounded bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-secondary hover:text-text-primary text-[11px] font-mono transition"
                  >
                    Go
                  </button>
                </form>
              </div>
            )}
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: FILE CHANGE AUDIT LOG */}
      {/* ========================================================================= */}
      {activeTab === 'files' && (
        <>
          {/* Engineering Summary Strip for Audit */}
          <div className="panel overflow-hidden border border-border-subtle grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border-subtle bg-surface-1">
            <div className="p-4 space-y-1">
              <span className="text-[10px] font-medium text-text-muted uppercase tracking-wider font-mono">
                Total File Modifications
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-text-primary data-number">
                  {auditData?.totalLogs || 0}
                </span>
                <span className="text-xs text-text-muted">changes recorded</span>
              </div>
              <p className="text-[11px] text-text-muted font-mono truncate">
                Single log source: <code>audit-log.json</code>
              </p>
            </div>

            <div className="p-4 space-y-1">
              <span className="text-[10px] font-medium text-text-muted uppercase tracking-wider font-mono">
                Host Machine & User
              </span>
              <div className="flex items-center gap-2">
                <Laptop className="w-4 h-4 text-accent" />
                <span className="text-base font-bold text-text-primary font-mono">
                  {auditData?.machineName || 'localhost'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-text-muted">
                <User className="w-3.5 h-3.5" />
                <span>Active author: </span>
                <span className="font-mono text-text-secondary font-medium">
                  {auditData?.currentUser || 'unknown'}
                </span>
              </div>
            </div>

            <div className="p-4 space-y-1">
              <span className="text-[10px] font-medium text-text-muted uppercase tracking-wider font-mono">
                Action Breakdown
              </span>
              <div className="flex items-center gap-3 pt-0.5">
                <div className="flex items-center gap-1.5 font-mono text-xs">
                  <span className="w-2 h-2 rounded-full bg-blue-400"></span>
                  <span className="text-text-secondary">{updateCount} Update</span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  <span className="text-text-secondary">{createCount} Create</span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-xs">
                  <span className="w-2 h-2 rounded-full bg-rose-400"></span>
                  <span className="text-text-secondary">{deleteCount} Delete</span>
                </div>
              </div>
              <p className="text-[11px] text-text-muted">
                All modifications confirmed via modal dialog (no .bak files)
              </p>
            </div>
          </div>

          {/* Search, Action Filter, and Multi-Faceted Category Filter Bar */}
          <div className="panel p-3 bg-surface-1 border border-border-subtle space-y-2.5">
            {/* Row 1: Search and Action Pills */}
            <div className="flex flex-col md:flex-row items-center gap-2.5">
              <div className="relative flex-1 w-full">
                <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search by file name, machine name, author, or change summary..."
                  className="w-full bg-surface-2 border border-border-subtle rounded-md pl-9 pr-8 py-1.5 text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent font-sans"
                />
                {auditSearch && (
                  <button
                    onClick={() => setAuditSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Action Filter Pills */}
              <div className="flex items-center gap-1 w-full md:w-auto overflow-x-auto">
                {(['ALL', 'UPDATE', 'CREATE', 'DELETE'] as const).map((act) => {
                  const count =
                    act === 'ALL'
                      ? auditLogs.length
                      : act === 'UPDATE'
                      ? updateCount
                      : act === 'CREATE'
                      ? createCount
                      : deleteCount;
                  return (
                    <button
                      key={act}
                      onClick={() => setActionFilter(act)}
                      className={`tab-pill text-[11px] py-1 px-2.5 ${
                        actionFilter === act ? 'tab-pill-active' : 'tab-pill-inactive'
                      }`}
                    >
                      {act} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 2: Secondary Dropdowns (Category, Date, Sort, Page Size, Reset) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle/50 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {/* Category Dropdown */}
                <div className="flex items-center gap-1 bg-surface-2 border border-border-subtle rounded-md px-2 py-1">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-text-muted" />
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="bg-transparent text-text-primary text-xs focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Categories</option>
                    <option value="test">Test Cases</option>
                    <option value="utility">Utilities & Locators</option>
                    <option value="suite">Test Suites</option>
                    <option value="browser-config">Browser Plan</option>
                    <option value="settings">Project Settings</option>
                    <option value="api-flow">API Flows</option>
                  </select>
                </div>

                {/* Date Filter */}
                <div className="flex items-center gap-1 bg-surface-2 border border-border-subtle rounded-md px-2 py-1">
                  <Calendar className="w-3.5 h-3.5 text-text-muted" />
                  <select
                    value={auditDateFilter}
                    onChange={(e) => setAuditDateFilter(e.target.value)}
                    className="bg-transparent text-text-primary text-xs focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Time</option>
                    <option value="today">Today</option>
                    <option value="7days">Last 7 Days</option>
                    <option value="30days">Last 30 Days</option>
                  </select>
                </div>

                {/* Sort Order */}
                <div className="flex items-center gap-1 bg-surface-2 border border-border-subtle rounded-md px-2 py-1">
                  <ArrowUpDown className="w-3.5 h-3.5 text-text-muted" />
                  <select
                    value={auditSortBy}
                    onChange={(e) => setAuditSortBy(e.target.value as any)}
                    className="bg-transparent text-text-primary text-xs focus:outline-none cursor-pointer"
                  >
                    <option value="newest">Newest First</option>
                    <option value="oldest">Oldest First</option>
                  </select>
                </div>

                {/* Reset Filters */}
                {hasActiveAuditFilters && (
                  <button
                    onClick={resetAuditFilters}
                    className="inline-flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300 px-2 py-1 rounded bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/20 transition"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {/* Page size selector & Results count summary */}
              <div className="flex items-center gap-2 text-text-muted text-[11px] ml-auto">
                <span>Show:</span>
                <select
                  value={auditPageSize}
                  onChange={(e) => setAuditPageSize(Number(e.target.value))}
                  className="bg-surface-2 border border-border-subtle rounded px-1.5 py-0.5 text-text-primary text-xs focus:outline-none cursor-pointer font-mono"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
                <span className="font-mono text-text-secondary">
                  Showing {filteredAuditLogs.length > 0 ? auditStartIndex + 1 : 0}–{auditEndIndex} of{' '}
                  {filteredAuditLogs.length}
                  {filteredAuditLogs.length !== auditLogs.length && ` (${auditLogs.length} total)`}
                </span>
              </div>
            </div>
          </div>

          {/* Audit Logs Table */}
          <div className="panel overflow-hidden border border-border-subtle bg-surface-1">
            {filteredAuditLogs.length === 0 ? (
              <div className="p-12 text-center text-xs text-text-muted italic">
                {auditLogs.length === 0
                  ? 'No file modifications recorded yet. Any save made in the application will be logged here.'
                  : 'No audit records match your current search and filter criteria.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2/60 border-b border-border-subtle text-text-muted uppercase tracking-wider text-[10px] font-mono">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Date & Time</th>
                      <th className="px-4 py-2.5 font-medium">Machine & Author</th>
                      <th className="px-4 py-2.5 font-medium">Action</th>
                      <th className="px-4 py-2.5 font-medium">Category</th>
                      <th className="px-4 py-2.5 font-medium">Target File</th>
                      <th className="px-4 py-2.5 font-medium">What Got Changed</th>
                      <th className="px-4 py-2.5 font-medium text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/50">
                    {paginatedAuditLogs.map((log) => (
                      <tr
                        key={log.id}
                        className="hover:bg-surface-2/40 transition group cursor-pointer"
                        onClick={() => setSelectedLog(log)}
                      >
                        {/* Timestamp */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-text-primary font-mono text-[11px]">
                            <Clock className="w-3 h-3 text-text-muted shrink-0" />
                            <span>{log.formattedDate || new Date(log.timestamp).toLocaleString()}</span>
                          </div>
                          <span className="text-[10px] text-text-muted font-mono block mt-0.5">
                            {new Date(log.timestamp).toISOString().slice(11, 19)} UTC
                          </span>
                        </td>

                        {/* Machine Name & Author */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <Laptop className="w-3.5 h-3.5 text-accent shrink-0" />
                            <span className="font-mono font-semibold text-text-primary text-[11px]">
                              {log.machineName}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 text-[10px] text-text-muted mt-0.5 font-mono">
                            <User className="w-3 h-3 text-text-muted" />
                            <span>{log.author}</span>
                          </div>
                        </td>

                        {/* Action badge */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          {renderActionBadge(log.action)}
                        </td>

                        {/* Category badge */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          {renderCategoryBadge(log.category)}
                        </td>

                        {/* Target File */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-text-muted shrink-0" />
                            <span className="font-mono text-text-primary text-[11px] font-medium break-all">
                              {log.file}
                            </span>
                          </div>
                        </td>

                        {/* Change Summary */}
                        <td className="px-4 py-3 text-text-secondary text-xs max-w-md">
                          <div className="line-clamp-2">{log.summary}</div>
                          {log.diff && (log.diff.additions > 0 || log.diff.deletions > 0) && (
                            <div className="flex items-center gap-1.5 mt-1 font-mono text-[10px]">
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-400 font-bold border border-emerald-500/20">
                                +{log.diff.additions}
                              </span>
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-rose-500/10 text-rose-400 font-bold border border-rose-500/20">
                                -{log.diff.deletions}
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Details Button */}
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedLog(log);
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-[11px] font-mono transition"
                          >
                            <GitCompare className="w-3 h-3 text-accent" />
                            <span>View Diff</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Audit Pagination Controls */}
            {filteredAuditLogs.length > 0 && (
              <div className="px-4 py-3 bg-surface-2/40 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <div className="text-text-muted font-mono text-[11px]">
                  Page <span className="text-text-primary font-semibold">{validAuditPage}</span> of{' '}
                  <span className="text-text-primary font-semibold">{totalAuditPages}</span>{' '}
                  <span className="text-text-muted">({filteredAuditLogs.length} total events)</span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setAuditCurrentPage(1)}
                    disabled={validAuditPage <= 1}
                    className="p-1 rounded border border-border-subtle bg-surface-2 text-text-secondary hover:text-text-primary hover:bg-surface-3 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    title="First Page"
                  >
                    <ChevronsLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setAuditCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={validAuditPage <= 1}
                    className="p-1 rounded border border-border-subtle bg-surface-2 text-text-secondary hover:text-text-primary hover:bg-surface-3 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    title="Previous Page"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-1 px-1">
                    {getPageNumbers(validAuditPage, totalAuditPages).map((p, idx) =>
                      p === '...' ? (
                        <span key={`audit-dots-${idx}`} className="px-1 text-text-muted select-none">
                          …
                        </span>
                      ) : (
                        <button
                          key={p}
                          onClick={() => setAuditCurrentPage(Number(p))}
                          className={`min-w-6 h-6 px-1.5 rounded text-xs font-mono font-medium transition ${
                            validAuditPage === p
                              ? 'bg-accent text-accent-foreground font-bold shadow-xs'
                              : 'bg-surface-2 border border-border-subtle text-text-secondary hover:text-text-primary hover:bg-surface-3'
                          }`}
                        >
                          {p}
                        </button>
                      )
                    )}
                  </div>

                  <button
                    onClick={() => setAuditCurrentPage((p) => Math.min(totalAuditPages, p + 1))}
                    disabled={validAuditPage >= totalAuditPages}
                    className="p-1 rounded border border-border-subtle bg-surface-2 text-text-secondary hover:text-text-primary hover:bg-surface-3 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    title="Next Page"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setAuditCurrentPage(totalAuditPages)}
                    disabled={validAuditPage >= totalAuditPages}
                    className="p-1 rounded border border-border-subtle bg-surface-2 text-text-secondary hover:text-text-primary hover:bg-surface-3 disabled:opacity-40 disabled:cursor-not-allowed transition"
                    title="Last Page"
                  >
                    <ChevronsRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Jump to page form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const page = parseInt(auditPageJumpInput, 10);
                    if (!isNaN(page) && page >= 1 && page <= totalAuditPages) {
                      setAuditCurrentPage(page);
                      setAuditPageJumpInput('');
                    }
                  }}
                  className="flex items-center gap-1.5"
                >
                  <span className="text-[11px] text-text-muted">Go to:</span>
                  <input
                    type="number"
                    min={1}
                    max={totalAuditPages}
                    value={auditPageJumpInput}
                    onChange={(e) => setAuditPageJumpInput(e.target.value)}
                    placeholder={String(validAuditPage)}
                    className="w-12 bg-surface-2 border border-border-subtle rounded px-1.5 py-0.5 text-center text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
                  />
                  <button
                    type="submit"
                    className="px-2 py-0.5 rounded bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-secondary hover:text-text-primary text-[11px] font-mono transition"
                  >
                    Go
                  </button>
                </form>
              </div>
            )}
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* MODAL: INSPECT AUDIT ENTRY DETAILS */}
      {/* ========================================================================= */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent animate-in fade-in duration-150"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="w-full max-w-4xl lg:max-w-5xl bg-surface-1 border border-border-strong rounded-xl shadow-2xl shadow-black/90 p-6 space-y-4 max-h-[92vh] overflow-y-auto animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-border-subtle pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-accent" />
                <div>
                  <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                    <span>Audit Entry & Diff Inspector</span>
                    {selectedLog.diff && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-secondary">
                        +{selectedLog.diff.additions} / -{selectedLog.diff.deletions} lines
                      </span>
                    )}
                  </h3>
                  <p className="text-[11px] font-mono text-text-muted mt-0.5">
                    {selectedLog.id}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="text-text-muted hover:text-text-primary p-1 rounded-md hover:bg-surface-2 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Metadata Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-surface-2 p-3.5 rounded-lg border border-border-subtle font-mono">
              <div>
                <span className="text-[10px] text-text-muted uppercase tracking-wider block">
                  Date & Time
                </span>
                <span className="text-text-primary font-medium">
                  {selectedLog.formattedDate || new Date(selectedLog.timestamp).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-text-muted uppercase tracking-wider block">
                  Host Machine
                </span>
                <span className="text-accent font-semibold flex items-center gap-1 mt-0.5">
                  <Laptop className="w-3.5 h-3.5" />
                  {selectedLog.machineName}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-text-muted uppercase tracking-wider block">
                  Author / User
                </span>
                <span className="text-text-secondary flex items-center gap-1 mt-0.5">
                  <User className="w-3.5 h-3.5" />
                  {selectedLog.author}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-text-muted uppercase tracking-wider block">
                  Action & Category
                </span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  {renderActionBadge(selectedLog.action)}
                  {renderCategoryBadge(selectedLog.category)}
                </div>
              </div>
            </div>

            {/* Target File */}
            <div className="space-y-1">
              <label className="text-[10px] font-mono text-text-muted uppercase tracking-wider">
                Target File Path
              </label>
              <div className="p-2.5 rounded bg-surface-2 border border-border-subtle font-mono text-xs text-text-primary break-all flex items-center justify-between">
                <span>{selectedLog.file}</span>
                <span className="text-[10px] text-text-muted">Direct Original Save</span>
              </div>
            </div>

            {/* Change Summary */}
            <div className="space-y-1">
              <label className="text-[10px] font-mono text-text-muted uppercase tracking-wider">
                Change Summary
              </label>
              <div className="p-2.5 rounded bg-surface-2 border border-border-subtle text-xs text-text-secondary leading-relaxed">
                {selectedLog.summary}
              </div>
            </div>

            {/* ========================================================================= */}
            {/* DIFF SECTION: PREVIOUSLY IT WAS LIKE THIS vs CURRENTLY IT IS LIKE THIS */}
            {/* ========================================================================= */}
            {selectedLog.diff && (
              <div className="space-y-3 border-t border-border-subtle pt-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GitCompare className="w-4 h-4 text-accent" />
                    <span className="text-xs font-semibold text-text-primary tracking-tight">
                      Content Changes Diff
                    </span>
                    <div className="flex items-center gap-1 font-mono text-[10px]">
                      <span className="px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-400 font-bold border border-emerald-500/20">
                        +{selectedLog.diff.additions} added
                      </span>
                      <span className="px-1.5 py-0.2 rounded bg-rose-500/10 text-rose-400 font-bold border border-rose-500/20">
                        -{selectedLog.diff.deletions} removed
                      </span>
                    </div>
                  </div>

                  {/* Diff View Mode Switcher */}
                  <div className="flex items-center gap-1 p-0.5 rounded-md bg-surface-2 border border-border-subtle">
                    <button
                      onClick={() => setDiffViewMode('split')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                        diffViewMode === 'split'
                          ? 'bg-accent text-white shadow-xs border border-accent'
                          : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
                      }`}
                    >
                      <Split className={`w-3 h-3 ${diffViewMode === 'split' ? 'text-white' : ''}`} />
                      <span>Side-by-Side</span>
                    </button>
                    <button
                      onClick={() => setDiffViewMode('unified')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                        diffViewMode === 'unified'
                          ? 'bg-accent text-white shadow-xs border border-accent'
                          : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
                      }`}
                    >
                      <FileText className={`w-3 h-3 ${diffViewMode === 'unified' ? 'text-white' : ''}`} />
                      <span>Unified Patch</span>
                    </button>
                  </div>
                </div>

                {/* Side-by-Side View */}
                {diffViewMode === 'split' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Left Panel: PREVIOUSLY IT WAS LIKE THIS */}
                    <div className="border border-rose-500/30 rounded-lg overflow-hidden bg-surface-2/40">
                      <div className="px-3 py-2 bg-rose-500/10 border-b border-rose-500/20 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
                          <span className="text-xs font-semibold text-rose-400">
                            Previously it was like this
                          </span>
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 font-medium">
                          Before Modification
                        </span>
                      </div>
                      <div className="p-1">
                        {renderCodeWithLineNumbers(
                          selectedLog.diff.previous,
                          '(No previous content - file was created)',
                          'prev'
                        )}
                      </div>
                    </div>

                    {/* Right Panel: CURRENTLY IT IS LIKE THIS */}
                    <div className="border border-emerald-500/30 rounded-lg overflow-hidden bg-surface-2/40">
                      <div className="px-3 py-2 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-xs font-semibold text-emerald-400">
                            Currently it is like this
                          </span>
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-medium">
                          Current Modification
                        </span>
                      </div>
                      <div className="p-1">
                        {renderCodeWithLineNumbers(
                          selectedLog.diff.current,
                          '(No current content - file was deleted)',
                          'curr'
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Unified Patch View */}
                {diffViewMode === 'unified' && renderUnifiedPatch(selectedLog.diff.patch)}
              </div>
            )}

            {/* Details JSON Payload */}
            {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
              <div className="space-y-1 border-t border-border-subtle pt-2">
                <label className="text-[10px] font-mono text-text-muted uppercase tracking-wider">
                  Event Metadata & Metrics
                </label>
                <pre className="p-3 rounded-lg bg-surface-3/80 border border-border-subtle font-mono text-[11px] text-text-primary overflow-x-auto leading-relaxed max-h-40">
                  {JSON.stringify(selectedLog.details, null, 2)}
                </pre>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-border-subtle">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-3.5 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-primary border border-border-subtle text-xs font-medium transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CONFIRM CLEAR AUDIT LOG */}
      {/* ========================================================================= */}
      {showClearModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent animate-in fade-in duration-150"
          onClick={() => !clearing && setShowClearModal(false)}
        >
          <div
            className="w-full max-w-md bg-surface-1 border border-border-strong rounded-xl shadow-2xl shadow-black/90 p-6 space-y-4 animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  Clear File Audit Log?
                </h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  This will reset all recorded file change events in <code>audit-log.json</code>.
                </p>
              </div>
            </div>

            <p className="text-xs text-text-muted bg-surface-2 p-3 rounded-lg border border-border-subtle">
              Are you sure? This action will permanently remove the history of who changed which file and on which machine.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-border-subtle">
              <button
                disabled={clearing}
                onClick={() => setShowClearModal(false)}
                className="px-3 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle text-xs font-medium transition"
              >
                Cancel
              </button>
              <button
                disabled={clearing}
                onClick={handleConfirmClearAudit}
                className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium transition flex items-center gap-1.5 shadow-sm"
              >
                {clearing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Clearing...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear All Records</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Execution Stream Modal */}
      {selectedRunForLogs && (
        <RunLogsModal
          run={selectedRunForLogs}
          onClose={handleCloseLogs}
        />
      )}
    </div>
  );
};
