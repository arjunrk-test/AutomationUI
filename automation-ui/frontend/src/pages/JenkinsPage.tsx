import React, { useEffect, useState, useRef, useMemo } from 'react';
import Editor from '@monaco-editor/react';
import {
  Server,
  Workflow,
  PlayCircle,
  Settings,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Terminal,
  ShieldCheck,
  FileCode2,
  ArrowRight,
  Send,
  Eye,
  X,
  Copy,
  Layers,
  Search,
  Lock,
  Activity,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Filter,
  SlidersHorizontal,
  Calendar,
  Timer,
  Hash,
} from 'lucide-react';
import { api } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../components/Toast';
import { SaveConfirmModal } from '../components/SaveConfirmModal';
import { useRouter } from '../context/RouterContext';
import { MonacoThemeToggle } from '../components/MonacoThemeToggle';
import { defineMonacoThemes, getMonacoTheme } from '../utils/monacoTheme';
import type {
  JenkinsConfig,
  JenkinsConnectionResult,
  JenkinsJobItem,
  JenkinsBuildItem,
  JenkinsPipelineResponse,
  CiSimulation,
} from '../types';

const VALID_JENKINS_TABS = ['hub', 'pipeline', 'simulator', 'trigger', 'settings'] as const;
type JenkinsTab = (typeof VALID_JENKINS_TABS)[number];

export const JenkinsPage: React.FC = () => {
  const { resolvedTheme, resolvedMonacoTheme } = useTheme();
  const { toast } = useToast();
  const { searchParams, setSearchParam } = useRouter();

  const tabFromQuery = searchParams.get('tab') as JenkinsTab | null;
  const [activeTab, setActiveTabState] = useState<JenkinsTab>(
    tabFromQuery && VALID_JENKINS_TABS.includes(tabFromQuery) ? tabFromQuery : 'hub'
  );

  const setActiveTab = (tab: JenkinsTab) => {
    setActiveTabState(tab);
    setSearchParam('tab', tab === 'hub' ? null : tab, true);
  };

  useEffect(() => {
    const currentParam = searchParams.get('tab') as JenkinsTab | null;
    if (currentParam && VALID_JENKINS_TABS.includes(currentParam)) {
      if (currentParam !== activeTab) setActiveTabState(currentParam);
    } else if (!currentParam && activeTab !== 'hub') {
      setActiveTabState('hub');
    }
  }, [searchParams]);

  // Connection & Config State
  const [config, setConfig] = useState<JenkinsConfig | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [connResult, setConnResult] = useState<JenkinsConnectionResult | null>(null);
  const [testingConn, setTestingConn] = useState(false);

  // Multi-Job Discovery & Filtering State
  const [jobs, setJobs] = useState<JenkinsJobItem[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [selectedJobFilter, setSelectedJobFilter] = useState<string>('My-Project-Automation');

  // Builds State
  const [builds, setBuilds] = useState<JenkinsBuildItem[]>([]);
  const [loadingBuilds, setLoadingBuilds] = useState(false);
  const [selectedConsoleBuild, setSelectedConsoleBuild] = useState<JenkinsBuildItem | null>(null);
  const [consoleLog, setConsoleLog] = useState<string>('');
  const [loadingConsole, setLoadingConsole] = useState(false);

  // Builds Search & Pagination State
  const [globalSearch, setGlobalSearch] = useState('');
  const [filterBuildNumber, setFilterBuildNumber] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterDate, setFilterDate] = useState('');
  const [filterDuration, setFilterDuration] = useState('');
  const [filterParam, setFilterParam] = useState('');
  const [showColumnSearch, setShowColumnSearch] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageJumpInput, setPageJumpInput] = useState('');
  const pageSize = 20;

  // Reset to page 1 whenever any filter or job selection changes
  useEffect(() => {
    setCurrentPage(1);
    setPageJumpInput('');
  }, [globalSearch, filterBuildNumber, filterStatus, filterDate, filterDuration, filterParam, selectedJobFilter]);

  const hasActiveFilters = Boolean(
    globalSearch.trim() ||
    filterBuildNumber.trim() ||
    filterStatus !== 'ALL' ||
    filterDate.trim() ||
    filterDuration.trim() ||
    filterParam.trim()
  );

  const resetAllFilters = () => {
    setGlobalSearch('');
    setFilterBuildNumber('');
    setFilterStatus('ALL');
    setFilterDate('');
    setFilterDuration('');
    setFilterParam('');
    setCurrentPage(1);
    setPageJumpInput('');
  };

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: builds.length, SUCCESS: 0, FAILURE: 0, BUILDING: 0, UNSTABLE: 0 };
    for (const b of builds) {
      const s = (b.status || '').toUpperCase();
      if (s in counts) {
        counts[s]++;
      }
    }
    return counts;
  }, [builds]);

  const filteredBuilds = useMemo(() => {
    return builds.filter((b) => {
      // 1. Status Filter
      if (filterStatus !== 'ALL') {
        const bStatus = (b.status || '').toUpperCase();
        if (bStatus !== filterStatus.toUpperCase()) return false;
      }

      // 2. Build Number Filter
      if (filterBuildNumber.trim()) {
        const cleanQuery = filterBuildNumber.trim().replace(/^#/, '');
        const numStr = String(b.number || '');
        if (!numStr.includes(cleanQuery)) return false;
      }

      // 3. Date & Time Filter
      if (filterDate.trim()) {
        const qDate = filterDate.trim().toLowerCase();
        const dateStr = b.timestamp ? new Date(b.timestamp).toLocaleString().toLowerCase() : '';
        const isoStr = (b.startTime || '').toLowerCase();
        if (!dateStr.includes(qDate) && !isoStr.includes(qDate)) return false;
      }

      // 4. Duration Filter
      if (filterDuration.trim()) {
        const qDur = filterDuration.trim().toLowerCase();
        const durSec = b.durationMs > 0 ? (b.durationMs / 1000).toFixed(1) : '';
        const durText = b.durationMs > 0 ? `${durSec}s` : 'in progress';
        if (!durText.toLowerCase().includes(qDur) && !durSec.includes(qDur)) return false;
      }

      // 5. Parameters Filter
      if (filterParam.trim()) {
        const qParam = filterParam.trim().toLowerCase();
        const paramsEntries = Object.entries(b.parameters || {});
        const paramMatches = paramsEntries.some(([k, v]) => {
          const keyMatch = k.toLowerCase().includes(qParam);
          const valMatch = String(v).toLowerCase().includes(qParam);
          const pairMatch = `${k}=${v}`.toLowerCase().includes(qParam);
          return keyMatch || valMatch || pairMatch;
        });
        if (!paramMatches) return false;
      }

      // 6. Global Search
      if (globalSearch.trim()) {
        const q = globalSearch.trim().toLowerCase();
        const cleanQNum = q.replace(/^#/, '');
        const numStr = String(b.number || '');
        const statusStr = (b.status || '').toLowerCase();
        const dateStr = b.timestamp ? new Date(b.timestamp).toLocaleString().toLowerCase() : '';
        const isoStr = (b.startTime || '').toLowerCase();
        const durSec = b.durationMs > 0 ? (b.durationMs / 1000).toFixed(1) : '';
        const durText = b.durationMs > 0 ? `${durSec}s` : 'in progress';
        const paramsStr = Object.entries(b.parameters || {})
          .map(([k, v]) => `${k}=${v} ${k} ${v}`)
          .join(' ')
          .toLowerCase();
        const jobStr = (b.jobName || '').toLowerCase();

        const match =
          numStr.includes(cleanQNum) ||
          statusStr.includes(q) ||
          dateStr.includes(q) ||
          isoStr.includes(q) ||
          durText.includes(q) ||
          durSec.includes(q) ||
          paramsStr.includes(q) ||
          jobStr.includes(q);

        if (!match) return false;
      }

      return true;
    });
  }, [builds, globalSearch, filterBuildNumber, filterStatus, filterDate, filterDuration, filterParam]);

  const totalPages = Math.max(1, Math.ceil(filteredBuilds.length / pageSize));
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (validCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredBuilds.length);
  const paginatedBuilds = filteredBuilds.slice(startIndex, endIndex);

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (validCurrentPage > 3) {
        pages.push('...');
      }
      const start = Math.max(2, validCurrentPage - 1);
      const end = Math.min(totalPages - 1, validCurrentPage + 1);
      for (let i = start; i <= end; i++) {
        if (!pages.includes(i)) pages.push(i);
      }
      if (validCurrentPage < totalPages - 2) {
        pages.push('...');
      }
      if (!pages.includes(totalPages)) {
        pages.push(totalPages);
      }
    }
    return pages;
  };

  const handlePageJump = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseInt(pageJumpInput, 10);
    if (!isNaN(p) && p >= 1 && p <= totalPages) {
      setCurrentPage(p);
    }
  };

  // Trigger Build State
  const [triggeringJob, setTriggeringJob] = useState<string | null>(null);
  const [triggering, setTriggering] = useState(false);

  // Pipeline / Jenkinsfile State
  const [pipelineData, setPipelineData] = useState<JenkinsPipelineResponse | null>(null);
  const [jenkinsfileContent, setJenkinsfileContent] = useState('');
  const [savedJenkinsfile, setSavedJenkinsfile] = useState('');
  const [loadingPipeline, setLoadingPipeline] = useState(false);
  const [showPipelineSaveConfirm, setShowPipelineSaveConfirm] = useState(false);
  const [savingPipeline, setSavingPipeline] = useState(false);

  // Local CI Simulation State
  const [simSuite, setSimSuite] = useState('smoke');
  const [simulation, setSimulation] = useState<CiSimulation | null>(null);
  const [startingSim, setStartingSim] = useState(false);
  const logTerminalRef = useRef<HTMLDivElement>(null);

  // Settings Form State
  const [serverUrl, setServerUrl] = useState('');
  const [jobName, setJobName] = useState('My-Project-Automation');
  const [username, setUsername] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [crumbIssuer, setCrumbIssuer] = useState(true);
  const [timeoutSec, setTimeoutSec] = useState(12);
  const [savingSettings, setSavingSettings] = useState(false);

  // Load config and initial test connection
  const loadConfig = async () => {
    setLoadingConfig(true);
    try {
      const cfg = await api.getJenkinsConfig();
      setConfig(cfg);
      setServerUrl(cfg.serverUrl);
      if (cfg.jobName && cfg.jobName !== 'all') {
        setJobName(cfg.jobName);
        setSelectedJobFilter(cfg.jobName);
      }
      setUsername(cfg.username);
      setCrumbIssuer(cfg.crumbIssuer);
      setTimeoutSec(cfg.timeoutSec);
    } catch {
      toast('Failed to load Jenkins configuration', 'error');
    } finally {
      setLoadingConfig(false);
    }
  };

  const handleTestConnection = async (override?: Partial<JenkinsConfig>) => {
    setTestingConn(true);
    try {
      const res = await api.testJenkinsConnection(override);
      setConnResult(res);
      if (res.ok) {
        toast(`Connected to Jenkins (${res.version || 'OK'})`, 'success');
      } else {
        toast(res.error || 'Connection failed', 'error');
      }
    } catch (err: any) {
      setConnResult({ ok: false, error: err.message });
      toast('Failed to communicate with Jenkins server', 'error');
    } finally {
      setTestingConn(false);
    }
  };

  const loadJobs = async () => {
    setLoadingJobs(true);
    try {
      const res = await api.getJenkinsJobs();
      if (res.connected && res.jobs && res.jobs.length > 0) {
        setJobs(res.jobs);
        const fallbackJob =
          res.defaultJob && res.defaultJob !== 'all' && res.jobs.some((j) => j.name === res.defaultJob)
            ? res.defaultJob
            : res.jobs[0].name;

        setSelectedJobFilter((prev) =>
          prev && prev !== 'all' && res.jobs.some((j) => j.name === prev) ? prev : fallbackJob
        );
        setJobName((prev) =>
          prev && prev !== 'all' && res.jobs.some((j) => j.name === prev) ? prev : fallbackJob
        );
      }
    } catch {
      // Non-blocking
    } finally {
      setLoadingJobs(false);
    }
  };

  const loadBuilds = async (jobFilter: string = selectedJobFilter) => {
    setLoadingBuilds(true);
    try {
      const res = await api.getJenkinsBuilds(jobFilter);
      setBuilds(res.builds || []);
      if (!res.connected && res.error) {
        setConnResult({ ok: false, error: res.error });
      } else if (res.connected) {
        setConnResult({ ok: true, statusCode: 200 });
      }
    } catch {
      toast('Failed to fetch Jenkins builds', 'error');
    } finally {
      setLoadingBuilds(false);
    }
  };

  const handleSelectJobFilter = (jobName: string) => {
    setSelectedJobFilter(jobName);
    loadBuilds(jobName);
  };

  const loadPipeline = async () => {
    setLoadingPipeline(true);
    try {
      const data = await api.getJenkinsPipeline();
      setPipelineData(data);
      setJenkinsfileContent(data.content);
      setSavedJenkinsfile(data.content);
    } catch {
      toast('Failed to load Jenkinsfile', 'error');
    } finally {
      setLoadingPipeline(false);
    }
  };

  const loadSimulationStatus = async () => {
    try {
      const status = await api.getCiSimulationStatus();
      if (status.active) {
        setSimulation(status.active);
      } else if (status.history.length > 0) {
        setSimulation(status.history[0]);
      }
    } catch {}
  };

  useEffect(() => {
    loadConfig();
    loadJobs();
    loadPipeline();
    loadSimulationStatus();
  }, []);

  useEffect(() => {
    if (config) {
      loadBuilds(selectedJobFilter);
      loadJobs();
    }
  }, [config]);

  // Subscribe to CI simulation events
  useEffect(() => {
    const unsubscribe = api.subscribeCiSimulation(
      (data) => {
        setSimulation((prev) => {
          if (!prev) return prev;
          const nextStages = prev.stages.map((st) => {
            if (st.id === data.stageId) {
              return { ...st, logs: [...st.logs, data.line] };
            }
            return st;
          });
          return {
            ...prev,
            logs: [...prev.logs, data.line],
            stages: nextStages,
          };
        });
      },
      (data) => {
        setSimulation((prev) => {
          if (!prev) return prev;
          const nextStages = prev.stages.map((st) => {
            if (st.id === data.stageId) {
              return { ...st, status: data.status, durationMs: data.durationMs || st.durationMs };
            }
            return st;
          });
          return { ...prev, stages: nextStages };
        });
      },
      (data) => {
        setSimulation((prev) => {
          if (!prev) return prev;
          return { ...prev, status: data.status };
        });
        toast(`Local CI Simulation completed: ${data.status}`, data.status === 'PASSED' ? 'success' : 'error');
      }
    );

    return () => unsubscribe();
  }, []);

  // Auto-scroll simulator logs
  useEffect(() => {
    if (logTerminalRef.current) {
      logTerminalRef.current.scrollTop = logTerminalRef.current.scrollHeight;
    }
  }, [simulation?.logs]);

  // Trigger Remote Build (Parameterless - handled in Jenkinsfile)
  const handleTriggerJob = async (jobName: string) => {
    setTriggering(true);
    setTriggeringJob(jobName);
    try {
      const res = await api.triggerJenkinsBuild({ jobName });
      toast(res.message || `Build successfully queued for "${jobName}"!`, 'success');
      setTimeout(() => {
        loadBuilds(jobName);
        loadJobs();
        setSelectedJobFilter(jobName);
        setActiveTab('hub');
      }, 2500);
    } catch (err: any) {
      toast(err.message || 'Failed to trigger Jenkins build', 'error');
    } finally {
      setTriggering(false);
      setTriggeringJob(null);
    }
  };

  // Helper to ensure build URL always targets the user-configured Jenkins server URL
  const getNormalizedBuildUrl = (b: JenkinsBuildItem) => {
    const base = (config?.serverUrl || 'http://localhost:8080').replace(/\/+$/, '');
    const job = b.jobName || config?.jobName || 'My-Project-Automation';
    if (!b.url) {
      return `${base}/job/${encodeURIComponent(job)}/${b.number}/`;
    }
    try {
      const parsed = new URL(b.url);
      return `${base}${parsed.pathname}${parsed.search}`;
    } catch {
      return `${base}/job/${encodeURIComponent(job)}/${b.number}/`;
    }
  };

  // View Console Log
  const handleOpenConsole = async (b: JenkinsBuildItem) => {
    setSelectedConsoleBuild(b);
    setLoadingConsole(true);
    try {
      const job = b.jobName || (selectedJobFilter !== 'all' ? selectedJobFilter : config?.jobName);
      const res = await api.getJenkinsConsoleLog(b.number, job);
      setConsoleLog(res.log || 'No console log text available.');
    } catch (err: any) {
      setConsoleLog(`Error fetching console log: ${err.message}`);
    } finally {
      setLoadingConsole(false);
    }
  };

  // Save Jenkinsfile
  const handleExecuteSavePipeline = async () => {
    setShowPipelineSaveConfirm(false);
    setSavingPipeline(true);
    try {
      const res = await api.saveJenkinsPipeline(jenkinsfileContent);
      setPipelineData(res);
      setSavedJenkinsfile(res.content);
      toast('Jenkinsfile saved directly to workspace', 'success');
    } catch (err: any) {
      toast(err.message || 'Failed to save Jenkinsfile', 'error');
    } finally {
      setSavingPipeline(false);
    }
  };

  // Run Local Simulation
  const handleStartSimulation = async () => {
    setStartingSim(true);
    try {
      const sim = await api.runCiSimulation(simSuite);
      setSimulation(sim);
      toast(`Started local CI pipeline dry-run for '${simSuite}'`, 'info');
    } catch (err: any) {
      toast(err.message || 'Failed to start CI simulation', 'error');
    } finally {
      setStartingSim(false);
    }
  };

  // Save Settings
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const updated = await api.saveJenkinsConfig({
        serverUrl,
        jobName,
        username,
        apiToken: apiToken.trim(),
        crumbIssuer,
        timeoutSec,
      });
      setConfig(updated);
      setApiToken('');
      toast('Jenkins settings saved successfully', 'success');
      handleTestConnection({ serverUrl, jobName, username });
    } catch (err: any) {
      toast(err.message || 'Failed to save settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const isJenkinsfileDirty = jenkinsfileContent !== savedJenkinsfile;

  return (
    <div className="space-y-5 font-sans">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold text-text-primary tracking-tight flex items-center gap-2">
              <Server className="w-4 h-4 text-accent" />
              <span>CI / Jenkins Studio</span>
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-medium ${
                connResult?.ok
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  connResult?.ok ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              {connResult?.ok
                ? `Online (${connResult.version || 'Jenkins'})`
                : 'Offline / Standalone'}
            </span>
          </div>
          <p className="text-xs text-text-secondary mt-1">
            Orchestrate remote Jenkins CI jobs, manage declarative <code>Jenkinsfile</code> pipelines, and test CI runs locally.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleTestConnection()}
            disabled={testingConn}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition text-xs font-medium"
            title="Test connection to Jenkins"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testingConn ? 'animate-spin' : ''}`} />
            <span>{testingConn ? 'Testing...' : 'Test Connection'}</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-surface-2 rounded-lg border border-border-subtle w-fit">
        <button
          onClick={() => setActiveTab('hub')}
          className={`tab-pill text-xs ${activeTab === 'hub' ? 'tab-pill-active' : 'tab-pill-inactive'}`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Jenkins CI Hub</span>
        </button>
        <button
          onClick={() => setActiveTab('pipeline')}
          className={`tab-pill text-xs ${activeTab === 'pipeline' ? 'tab-pill-active' : 'tab-pill-inactive'}`}
        >
          <Workflow className="w-3.5 h-3.5" />
          <span>Jenkinsfile Studio</span>
          {isJenkinsfileDirty && (
            <span className={`w-1.5 h-1.5 rounded-full ${activeTab === 'pipeline' ? 'bg-amber-300 ring-1 ring-white/50' : 'bg-amber-400'}`} />
          )}
        </button>
        <button
          onClick={() => setActiveTab('simulator')}
          className={`tab-pill text-xs ${activeTab === 'simulator' ? 'tab-pill-active' : 'tab-pill-inactive'}`}
        >
          <PlayCircle className="w-3.5 h-3.5" />
          <span>Local CI Simulator</span>
          {simulation?.status === 'RUNNING' && (
            <span className={`w-1.5 h-1.5 rounded-full ${activeTab === 'simulator' ? 'bg-white' : 'bg-accent'} animate-pulse`} />
          )}
        </button>
        <button
          onClick={() => setActiveTab('trigger')}
          className={`tab-pill text-xs ${activeTab === 'trigger' ? 'tab-pill-active' : 'tab-pill-inactive'}`}
        >
          <Send className="w-3.5 h-3.5" />
          <span>Trigger Remote Build</span>
        </button>
        <button
          onClick={() => setActiveTab('settings')}
          className={`tab-pill text-xs ${activeTab === 'settings' ? 'tab-pill-active' : 'tab-pill-inactive'}`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Connection Settings</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: JENKINS CI HUB */}
      {/* ========================================================================= */}
      {activeTab === 'hub' && (
        <div className="space-y-5">
          {/* Summary Strip */}
          <div className="panel overflow-hidden border border-border-subtle grid grid-cols-1 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border-subtle bg-surface-1">
            <div className="p-4 space-y-1">
              <span className="text-[10px] font-medium text-text-muted uppercase tracking-wider font-mono">
                Jenkins Server URL
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-text-primary font-mono truncate">
                  {config?.serverUrl || 'http://localhost:8080'}
                </span>
              </div>
              <span className="text-[11px] text-text-muted block">
                Auth: {config?.username || 'admin'}
              </span>
            </div>

            <div className="p-4 space-y-1">
              <span className="text-[10px] font-medium text-text-muted uppercase tracking-wider font-mono">
                Active Pipelines
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-accent data-number">
                  {jobs.length}
                </span>
                <span className="text-xs text-text-muted">monitored jobs</span>
              </div>
              <span className="text-[11px] text-text-muted truncate block" title={jobs.map((j) => j.name).join(' · ')}>
                {jobs.length > 0 ? jobs.map((j) => j.name).join(' · ') : 'Detecting jobs...'}
              </span>
            </div>

            <div className="p-4 space-y-1">
              <span className="text-[10px] font-medium text-text-muted uppercase tracking-wider font-mono">
                Loaded Builds
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-text-primary data-number">
                  {filteredBuilds.length !== builds.length ? `${filteredBuilds.length} / ${builds.length}` : builds.length}
                </span>
                <span className="text-xs text-text-muted">
                  {filteredBuilds.length !== builds.length ? 'matching filters' : 'in active filter'}
                </span>
              </div>
              <span className="text-[11px] text-text-muted font-mono block truncate">
                View: {selectedJobFilter}
              </span>
            </div>

            <div className="p-4 space-y-1">
              <span className="text-[10px] font-medium text-text-muted uppercase tracking-wider font-mono">
                Connection Status
              </span>
              <div className="flex items-center gap-2">
                {connResult?.ok ? (
                  <span className="text-emerald-400 font-semibold text-sm flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" /> Ready for Builds
                  </span>
                ) : (
                  <span className="text-amber-400 font-semibold text-sm flex items-center gap-1">
                    <AlertTriangle className="w-4 h-4" /> Standalone / Disconnected
                  </span>
                )}
              </div>
              <p className="text-[11px] text-text-muted truncate">
                {connResult?.error || 'REST API online'}
              </p>
            </div>
          </div>

          {/* Interactive Multi-Job Switcher Dashboard */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-accent" />
                <h2 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                  Monitored Jenkins Jobs ({jobs.length})
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-text-muted">Viewing:</span>
                <span className="px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-accent/10 text-accent border border-accent/20">
                  {selectedJobFilter}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Each Discovered Job */}
              {jobs.map((j) => {
                const isSelected = selectedJobFilter === j.name;
                const isSmoke = j.name.toLowerCase().includes('smoke');
                return (
                  <div
                    key={j.name}
                    onClick={() => handleSelectJobFilter(j.name)}
                    className={`cursor-pointer p-4 rounded-lg border transition-all duration-150 relative flex flex-col justify-between ${
                      isSelected
                        ? 'bg-accent/10 border-accent shadow-sm ring-1 ring-accent/30'
                        : 'bg-surface-1 border-border-subtle hover:border-border-muted hover:bg-surface-2/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Workflow className={`w-4 h-4 shrink-0 ${isSelected ? 'text-accent' : isSmoke ? 'text-purple-400' : 'text-cyan-400'}`} />
                          <h3 className="text-xs font-bold text-text-primary truncate font-mono" title={j.name}>
                            {j.name}
                          </h3>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider font-mono ${
                            j.status === 'SUCCESS'
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : j.status === 'BUILDING'
                              ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20 animate-pulse'
                              : j.status === 'UNSTABLE'
                              ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          }`}
                        >
                          {j.status === 'SUCCESS' && <CheckCircle2 className="w-3 h-3" />}
                          {j.status === 'FAILURE' && <XCircle className="w-3 h-3" />}
                          {j.status === 'BUILDING' && <RefreshCw className="w-3 h-3 animate-spin" />}
                          {j.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-text-muted mt-2 line-clamp-2 leading-relaxed" title={j.description || j.name}>
                        {j.description || 'Continuous integration and test automation pipeline.'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between mt-4 pt-2.5 border-t border-border-subtle/50 text-[11px] font-mono">
                      <span className="text-text-secondary">
                        Last Build: {j.lastBuild ? `#${j.lastBuild.number}` : 'None'}
                        {j.lastBuild?.durationMs ? ` (${(j.lastBuild.durationMs / 1000).toFixed(1)}s)` : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        <a
                          href={j.url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-accent hover:text-accent-hover text-[11px] transition"
                          title="Open job in Jenkins"
                        >
                          <span>Jenkins</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Builds History Table */}
          <div className="panel overflow-hidden border border-border-subtle bg-surface-1">
            {/* Top Toolbar */}
            <div className="p-3 border-b border-border-subtle flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-accent" />
                <h3 className="text-xs font-semibold text-text-primary">
                  Recent CI Build History
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-surface-2 text-text-muted border border-border-subtle">
                  {selectedJobFilter}
                </span>
                <span className="text-[11px] font-mono text-text-muted">
                  ({filteredBuilds.length}{filteredBuilds.length !== builds.length ? ` of ${builds.length}` : ''} builds)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    loadBuilds(selectedJobFilter);
                    loadJobs();
                  }}
                  disabled={loadingBuilds || loadingJobs}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-[11px] font-medium transition"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingBuilds || loadingJobs ? 'animate-spin' : ''}`} />
                  <span>Refresh Builds</span>
                </button>
                <button
                  onClick={() => setActiveTab('trigger')}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-accent hover:bg-accent-hover text-white text-[11px] font-semibold transition shadow-sm"
                >
                  <Send className="w-3 h-3" />
                  <span>Trigger Remote Build</span>
                </button>
              </div>
            </div>

            {/* Search & Filter Controls Toolbar */}
            <div className="p-3 bg-surface-2/30 border-b border-border-subtle space-y-3">
              {/* Row 1: Omni Search + Status Pills + Toggle + Clear */}
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
                {/* Omni Search Box */}
                <div className="relative flex-1 min-w-[260px]">
                  <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={globalSearch}
                    onChange={(e) => setGlobalSearch(e.target.value)}
                    placeholder="Search builds by #number, status, date, duration, parameters..."
                    className="w-full pl-9 pr-8 py-1.5 bg-surface-1 border border-border-subtle rounded text-xs text-text-primary placeholder:text-text-muted/60 focus:outline-none focus:border-accent font-mono transition"
                  />
                  {globalSearch && (
                    <button
                      onClick={() => setGlobalSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition"
                      title="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Status Filter Quick Tabs / Pills */}
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none">
                  {(['ALL', 'SUCCESS', 'FAILURE', 'BUILDING', 'UNSTABLE'] as const).map((st) => {
                    const count = statusCounts[st] || 0;
                    const isSelected = filterStatus === st;
                    return (
                      <button
                        key={st}
                        onClick={() => setFilterStatus(st)}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono transition whitespace-nowrap ${
                          isSelected
                            ? 'bg-accent text-white font-semibold shadow-sm'
                            : 'bg-surface-1 text-text-secondary hover:text-text-primary hover:bg-surface-2 border border-border-subtle'
                        }`}
                      >
                        <span>{st === 'ALL' ? 'All' : st}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[9px] ${
                            isSelected ? 'bg-white/20 text-white' : 'bg-surface-2 text-text-muted'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Field Search Boxes Toggle & Clear All Button */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setShowColumnSearch(!showColumnSearch)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-mono transition ${
                      showColumnSearch || Boolean(filterBuildNumber || filterDate || filterDuration || filterParam)
                        ? 'bg-accent/10 border-accent/40 text-accent font-medium'
                        : 'bg-surface-1 border-border-subtle text-text-secondary hover:bg-surface-2 hover:text-text-primary'
                    }`}
                    title="Toggle dedicated search boxes for build number, status, date, duration, parameters"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Field Search Boxes</span>
                  </button>

                  {hasActiveFilters && (
                    <button
                      onClick={resetAllFilters}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 text-[11px] font-mono transition"
                      title="Reset all search queries and filters"
                    >
                      <X className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Row 2: Dedicated Search Boxes for each column (Build #, Status, Date Time, Duration, Parameters) */}
              {showColumnSearch && (
                <div className="pt-2 border-t border-border-subtle/40">
                  <div className="text-[10px] uppercase tracking-wider font-mono text-text-muted mb-2 flex items-center gap-1.5">
                    <Filter className="w-3 h-3 text-accent" />
                    <span>Dedicated Field Search Boxes</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 font-mono text-xs">
                    {/* Search Box 1: Build Number */}
                    <div className="space-y-1">
                      <label className="text-[10px] text-text-muted flex items-center gap-1">
                        <Hash className="w-3 h-3 text-accent" />
                        <span>Build Number</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={filterBuildNumber}
                          onChange={(e) => setFilterBuildNumber(e.target.value)}
                          placeholder="e.g. 455, 450"
                          className="w-full px-2.5 py-1 bg-surface-1 border border-border-subtle rounded text-[11px] text-text-primary placeholder:text-text-muted/50 focus:outline-none focus:border-accent"
                        />
                        {filterBuildNumber && (
                          <button
                            onClick={() => setFilterBuildNumber('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Search Box 2: Status */}
                    <div className="space-y-1">
                      <label className="text-[10px] text-text-muted flex items-center gap-1">
                        <Activity className="w-3 h-3 text-cyan-400" />
                        <span>Status</span>
                      </label>
                      <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        className="w-full px-2 py-1 bg-surface-1 border border-border-subtle rounded text-[11px] text-text-primary focus:outline-none focus:border-accent"
                      >
                        <option value="ALL">All Statuses ({builds.length})</option>
                        <option value="SUCCESS">SUCCESS ({statusCounts.SUCCESS})</option>
                        <option value="FAILURE">FAILURE ({statusCounts.FAILURE})</option>
                        <option value="BUILDING">BUILDING ({statusCounts.BUILDING})</option>
                        <option value="UNSTABLE">UNSTABLE ({statusCounts.UNSTABLE})</option>
                      </select>
                    </div>

                    {/* Search Box 3: Date & Time */}
                    <div className="space-y-1">
                      <label className="text-[10px] text-text-muted flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-purple-400" />
                        <span>Date & Time</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={filterDate}
                          onChange={(e) => setFilterDate(e.target.value)}
                          placeholder="e.g. 2026-10-26, Oct"
                          className="w-full px-2.5 py-1 bg-surface-1 border border-border-subtle rounded text-[11px] text-text-primary placeholder:text-text-muted/50 focus:outline-none focus:border-accent"
                        />
                        {filterDate && (
                          <button
                            onClick={() => setFilterDate('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Search Box 4: Duration */}
                    <div className="space-y-1">
                      <label className="text-[10px] text-text-muted flex items-center gap-1">
                        <Timer className="w-3 h-3 text-amber-400" />
                        <span>Duration</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={filterDuration}
                          onChange={(e) => setFilterDuration(e.target.value)}
                          placeholder="e.g. 3.6s, 10s"
                          className="w-full px-2.5 py-1 bg-surface-1 border border-border-subtle rounded text-[11px] text-text-primary placeholder:text-text-muted/50 focus:outline-none focus:border-accent"
                        />
                        {filterDuration && (
                          <button
                            onClick={() => setFilterDuration('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Search Box 5: Parameters */}
                    <div className="space-y-1">
                      <label className="text-[10px] text-text-muted flex items-center gap-1">
                        <SlidersHorizontal className="w-3 h-3 text-emerald-400" />
                        <span>Parameters</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={filterParam}
                          onChange={(e) => setFilterParam(e.target.value)}
                          placeholder="e.g. suite=smoke, chrome"
                          className="w-full px-2.5 py-1 bg-surface-1 border border-border-subtle rounded text-[11px] text-text-primary placeholder:text-text-muted/50 focus:outline-none focus:border-accent"
                        />
                        {filterParam && (
                          <button
                            onClick={() => setFilterParam('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {filteredBuilds.length === 0 ? (
              <div className="p-12 text-center text-xs text-text-muted italic space-y-2">
                {builds.length === 0 ? (
                  <>
                    <p>No remote Jenkins builds found or server is offline.</p>
                    <p className="text-[11px] font-mono text-text-secondary">
                      Ensure Jenkins is reachable and credentials in <strong>Connection Settings</strong> are valid.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-text-primary not-italic">No builds match your search criteria</p>
                    <p className="text-[11px] font-mono text-text-secondary not-italic">
                      Try clearing or adjusting your search queries.
                    </p>
                    <button
                      onClick={resetAllFilters}
                      className="mt-2 inline-flex items-center gap-1 px-3 py-1.5 rounded bg-accent/10 text-accent border border-accent/20 hover:bg-accent/20 text-xs font-mono font-medium transition not-italic"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Clear All Filters</span>
                    </button>
                  </>
                )}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-2/60 border-b border-border-subtle text-text-muted uppercase tracking-wider text-[10px] font-mono">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Pipeline / Job</th>
                        <th className="px-4 py-2.5 font-medium">Build</th>
                        <th className="px-4 py-2.5 font-medium">Status</th>
                        <th className="px-4 py-2.5 font-medium">Date & Time</th>
                        <th className="px-4 py-2.5 font-medium">Duration</th>
                        <th className="px-4 py-2.5 font-medium">Parameters</th>
                        <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle/50 font-mono text-[11px]">
                      {paginatedBuilds.map((b, idx) => {
                        const isSmoke = b.jobName?.toLowerCase().includes('smoke');
                        return (
                          <tr key={`${b.jobName || 'job'}-${b.number}-${idx}`} className="hover:bg-surface-2/40 transition">
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-medium ${
                                  isSmoke
                                    ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                                    : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                                }`}
                              >
                                <Workflow className="w-3 h-3" />
                                <span className="truncate max-w-[170px]" title={b.jobName || config?.jobName}>
                                  {b.jobName || config?.jobName}
                                </span>
                              </span>
                            </td>
                            <td className="px-4 py-3 font-semibold text-text-primary">
                              #{b.number}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider ${
                                  b.status === 'SUCCESS'
                                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                    : b.status === 'BUILDING'
                                    ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20 animate-pulse'
                                    : b.status === 'UNSTABLE'
                                    ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                                    : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                }`}
                              >
                                {b.status === 'SUCCESS' && <CheckCircle2 className="w-3 h-3" />}
                                {b.status === 'FAILURE' && <XCircle className="w-3 h-3" />}
                                {b.status === 'BUILDING' && <RefreshCw className="w-3 h-3 animate-spin" />}
                                {b.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-text-secondary whitespace-nowrap">
                              {b.timestamp ? new Date(b.timestamp).toLocaleString() : '—'}
                            </td>
                            <td className="px-4 py-3 text-text-secondary whitespace-nowrap">
                              {b.durationMs > 0 ? `${(b.durationMs / 1000).toFixed(1)}s` : 'In progress'}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1 flex-wrap">
                                {Object.entries(b.parameters || {}).length > 0 ? (
                                  Object.entries(b.parameters || {}).map(([k, v]) => (
                                    <span
                                      key={k}
                                      className="px-1.5 py-0.2 rounded bg-surface-2 text-text-secondary border border-border-subtle text-[10px]"
                                    >
                                      {k}={String(v)}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-text-muted text-[10px] italic">none</span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => handleOpenConsole(b)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-[10px] transition"
                                >
                                  <Terminal className="w-3 h-3" />
                                  <span>Console</span>
                                </button>
                                {b.number && (
                                  <a
                                    href={getNormalizedBuildUrl(b)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-accent hover:text-accent-hover text-[11px] font-medium"
                                  >
                                    <span>Jenkins</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Controls Footer */}
                <div className="p-3 border-t border-border-subtle bg-surface-2/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono">
                  {/* Left: Summary Count */}
                  <div className="flex items-center gap-2 text-text-secondary text-[11px]">
                    <span>
                      Showing <strong className="text-text-primary">{startIndex + 1}</strong>–<strong className="text-text-primary">{endIndex}</strong> of{' '}
                      <strong className="text-text-primary">{filteredBuilds.length}</strong> builds
                    </span>
                    {filteredBuilds.length !== builds.length && (
                      <span className="text-text-muted">({builds.length} total loaded)</span>
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-surface-2 text-[10px] text-text-muted border border-border-subtle">
                      20 / page
                    </span>
                  </div>

                  {/* Right: Pagination Actions */}
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {/* First Page */}
                    <button
                      onClick={() => setCurrentPage(1)}
                      disabled={validCurrentPage === 1}
                      className="p-1.5 rounded bg-surface-1 border border-border-subtle hover:bg-surface-2 disabled:opacity-40 disabled:pointer-events-none text-text-secondary hover:text-text-primary transition"
                      title="First page"
                    >
                      <ChevronsLeft className="w-3.5 h-3.5" />
                    </button>

                    {/* Previous Page */}
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={validCurrentPage === 1}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-surface-1 border border-border-subtle hover:bg-surface-2 disabled:opacity-40 disabled:pointer-events-none text-text-secondary hover:text-text-primary text-[11px] transition"
                    >
                      <ChevronLeft className="w-3 h-3" />
                      <span>Prev</span>
                    </button>

                    {/* Page Number Pills */}
                    <div className="flex items-center gap-1">
                      {getPageNumbers().map((p, i) => {
                        if (p === '...') {
                          return (
                            <span key={`dots-${i}`} className="px-2 py-1 text-text-muted text-[11px]">
                              ...
                            </span>
                          );
                        }
                        const isCurrent = p === validCurrentPage;
                        return (
                          <button
                            key={`page-${p}`}
                            onClick={() => setCurrentPage(Number(p))}
                            className={`min-w-[28px] h-7 px-2 rounded text-[11px] font-mono transition ${
                              isCurrent
                                ? 'bg-accent text-white font-bold shadow-sm'
                                : 'bg-surface-1 border border-border-subtle hover:bg-surface-2 text-text-secondary hover:text-text-primary'
                            }`}
                          >
                            {p}
                          </button>
                        );
                      })}
                    </div>

                    {/* Next Page */}
                    <button
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={validCurrentPage === totalPages}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-surface-1 border border-border-subtle hover:bg-surface-2 disabled:opacity-40 disabled:pointer-events-none text-text-secondary hover:text-text-primary text-[11px] transition"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>

                    {/* Last Page */}
                    <button
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={validCurrentPage === totalPages}
                      className="p-1.5 rounded bg-surface-1 border border-border-subtle hover:bg-surface-2 disabled:opacity-40 disabled:pointer-events-none text-text-secondary hover:text-text-primary transition"
                      title="Last page"
                    >
                      <ChevronsRight className="w-3.5 h-3.5" />
                    </button>

                    {/* Direct Page Jump */}
                    {totalPages > 3 && (
                      <form onSubmit={handlePageJump} className="flex items-center gap-1 ml-1.5 pl-1.5 border-l border-border-subtle/60">
                        <span className="text-[10px] text-text-muted">Go to:</span>
                        <input
                          type="number"
                          min={1}
                          max={totalPages}
                          value={pageJumpInput}
                          onChange={(e) => setPageJumpInput(e.target.value)}
                          placeholder={String(validCurrentPage)}
                          className="w-12 px-1.5 py-0.5 bg-surface-1 border border-border-subtle rounded text-[11px] text-center text-text-primary focus:outline-none focus:border-accent"
                        />
                        <button
                          type="submit"
                          className="px-2 py-0.5 rounded bg-surface-2 hover:bg-surface-3 border border-border-subtle text-[10px] text-text-secondary hover:text-text-primary transition"
                        >
                          Go
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: JENKINSFILE STUDIO */}
      {/* ========================================================================= */}
      {activeTab === 'pipeline' && (
        <div className="space-y-5">
          {/* Visual Stage Map */}
          <div className="panel p-4 bg-surface-1 border border-border-subtle space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Workflow className="w-4 h-4 text-accent" />
                <h3 className="text-xs font-semibold text-text-primary tracking-tight">
                  Declarative Pipeline Stage Map
                </h3>
              </div>
              <span className="text-[10px] font-mono text-text-muted">
                Parsed from Jenkinsfile ({pipelineData?.stages.length || 0} stages)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1">
              {(pipelineData?.stages || []).map((stage, idx) => (
                <div
                  key={stage.id}
                  className="p-3 rounded-lg bg-surface-2/60 border border-border-subtle space-y-2 relative group hover:border-accent transition"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.2 rounded bg-surface-3 text-text-muted">
                      Stage {idx + 1}
                    </span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <h4 className="text-xs font-semibold text-text-primary line-clamp-1" title={stage.name}>
                    {stage.name}
                  </h4>
                  <div className="space-y-1">
                    {stage.commands.slice(0, 2).map((cmd, i) => (
                      <div
                        key={i}
                        className="text-[10px] font-mono text-text-muted bg-surface-3/80 px-1.5 py-0.5 rounded truncate"
                        title={cmd}
                      >
                        {cmd}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Monaco Editor for Jenkinsfile */}
          <div className="panel overflow-hidden border border-border-subtle bg-surface-1 flex flex-col h-[520px]">
            <div className="h-12 px-4 border-b border-border-subtle flex items-center justify-between bg-surface-2/60">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-accent" />
                <span className="text-xs font-mono font-semibold text-text-primary">
                  Jenkinsfile
                </span>
                {isJenkinsfileDirty && (
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                    Unsaved
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <MonacoThemeToggle variant="segmented" />
                <button
                  onClick={() => setJenkinsfileContent(savedJenkinsfile)}
                  disabled={!isJenkinsfileDirty || savingPipeline}
                  className="px-2.5 py-1 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-xs transition disabled:opacity-50"
                >
                  Revert
                </button>
                <button
                  onClick={() => setShowPipelineSaveConfirm(true)}
                  disabled={!isJenkinsfileDirty || savingPipeline}
                  className="px-3.5 py-1 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold shadow-sm transition disabled:opacity-50"
                >
                  Save Pipeline
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0">
              <Editor
                height="100%"
                language="groovy"
                value={jenkinsfileContent}
                onChange={(val) => setJenkinsfileContent(val || '')}
                theme={getMonacoTheme(resolvedMonacoTheme)}
                beforeMount={defineMonacoThemes}
                options={{
                  fontSize: 13,
                  lineNumbers: 'on',
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  wordWrap: 'on',
                  automaticLayout: true,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: LOCAL CI DRY-RUN SIMULATOR */}
      {/* ========================================================================= */}
      {activeTab === 'simulator' && (
        <div className="space-y-5">
          {/* Controls Bar */}
          <div className="panel p-4 bg-surface-1 border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-semibold text-text-primary flex items-center gap-2">
                <Terminal className="w-4 h-4 text-accent" />
                <span>Local CI Pipeline Simulator</span>
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                Execute and validate the exact Jenkins CI stages locally on your machine before pushing.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={simSuite}
                onChange={(e) => setSimSuite(e.target.value)}
                disabled={simulation?.status === 'RUNNING'}
                className="bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="smoke">Suite: smoke</option>
                <option value="regression">Suite: regression</option>
                <option value="api">Suite: api</option>
              </select>

              <button
                onClick={handleStartSimulation}
                disabled={startingSim || simulation?.status === 'RUNNING'}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold shadow-sm transition disabled:opacity-50"
              >
                <PlayCircle className={`w-3.5 h-3.5 ${simulation?.status === 'RUNNING' ? 'animate-spin' : ''}`} />
                <span>{simulation?.status === 'RUNNING' ? 'Running CI...' : 'Run Simulation'}</span>
              </button>
            </div>
          </div>

          {/* Simulation Stages Tracker */}
          {simulation && (
            <div className="panel p-4 bg-surface-1 border border-border-subtle space-y-3">
              <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-medium text-text-secondary">
                    Run ID: {simulation.id}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold font-mono tracking-wider ${
                      simulation.status === 'PASSED'
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        : simulation.status === 'RUNNING'
                        ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20 animate-pulse'
                        : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                    }`}
                  >
                    {simulation.status}
                  </span>
                </div>
                <span className="text-[11px] text-text-muted font-mono">
                  Started: {new Date(simulation.startTime).toLocaleTimeString()}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
                {simulation.stages.map((st, i) => (
                  <div
                    key={st.id}
                    className={`p-3 rounded-lg border transition-all ${
                      st.status === 'PASSED'
                        ? 'bg-emerald-500/5 border-emerald-500/30'
                        : st.status === 'RUNNING'
                        ? 'bg-blue-500/5 border-blue-500/30 ring-1 ring-blue-500/20'
                        : st.status === 'FAILED'
                        ? 'bg-rose-500/5 border-rose-500/30'
                        : 'bg-surface-2/40 border-border-subtle opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[9px] font-mono text-text-muted">Step {i + 1}</span>
                      {st.status === 'PASSED' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                      {st.status === 'RUNNING' && <RefreshCw className="w-3.5 h-3.5 text-blue-400 animate-spin" />}
                      {st.status === 'FAILED' && <XCircle className="w-3.5 h-3.5 text-rose-400" />}
                      {st.status === 'PENDING' && <Clock className="w-3.5 h-3.5 text-text-muted" />}
                    </div>
                    <div className="text-xs font-semibold text-text-primary line-clamp-1">{st.name}</div>
                    <div className="text-[10px] font-mono text-text-muted mt-1">
                      {st.durationMs > 0 ? `${(st.durationMs / 1000).toFixed(1)}s` : st.status}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Real-Time Terminal Logs Output */}
          <div className="panel overflow-hidden border border-border-subtle bg-surface-1 flex flex-col h-80">
            <div className="h-9 px-4 border-b border-border-subtle flex items-center justify-between bg-surface-2/60">
              <span className="text-[11px] font-mono font-medium text-text-secondary flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-accent" />
                Live CI Execution Console
              </span>
              <span className="text-[10px] font-mono text-text-muted">
                {simulation?.logs.length || 0} lines output
              </span>
            </div>

            <div
              ref={logTerminalRef}
              className="flex-1 p-3 font-mono text-[11px] leading-5 text-text-secondary bg-sidebar overflow-y-auto select-text space-y-0.5"
            >
              {simulation && simulation.logs.length > 0 ? (
                simulation.logs.map((line, idx) => {
                  let cls = 'text-text-secondary';
                  if (line.includes('passed') || line.includes('PASSED') || line.includes('successfully')) {
                    cls = 'text-emerald-400 font-medium';
                  } else if (line.includes('error') || line.includes('failed') || line.includes('FAILED')) {
                    cls = 'text-rose-400 font-medium';
                  } else if (line.includes('Starting') || line.includes('Executing')) {
                    cls = 'text-blue-400 font-medium';
                  }
                  return (
                    <div key={idx} className={cls}>
                      {line}
                    </div>
                  );
                })
              ) : (
                <div className="text-text-muted italic p-4 text-center">
                  Terminal ready. Click "Run Simulation" above to execute the local CI pipeline stages.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: TRIGGER REMOTE BUILD */}
      {/* ========================================================================= */}
      {activeTab === 'trigger' && (
        <div className="space-y-5">
          <div className="panel p-6 bg-surface-1 border border-border-subtle space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border-subtle">
              <div>
                <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                  <PlayCircle className="w-4 h-4 text-accent" />
                  <span>Trigger Remote Jenkins Pipeline</span>
                </h2>
                <p className="text-xs text-text-muted mt-1">
                  Launch test suites directly on Jenkins with a single click. Execution parameters, browser targets, and reporting are handled automatically by the Jenkinsfile.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => loadJobs()}
                  disabled={loadingJobs}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition text-xs font-medium"
                  title="Refresh Jenkins Jobs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingJobs ? 'animate-spin' : ''}`} />
                  <span>Refresh Jobs</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('hub')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition text-xs font-medium"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>View CI Hub Timeline</span>
                </button>
              </div>
            </div>

            {/* Jobs List */}
            {loadingJobs ? (
              <div className="p-12 text-center text-text-muted space-y-3">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto text-accent" />
                <p className="text-xs">Loading discovered Jenkins pipelines...</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(jobs.length > 0
                  ? jobs
                  : [
                      {
                        name: config?.jobName || 'My-Project-Automation',
                        status: 'SUCCESS',
                        description: 'Default Playwright test automation pipeline configured in Jenkins.',
                        buildable: true,
                        inQueue: false,
                        lastBuild: null,
                      } as JenkinsJobItem,
                    ]
                ).map((j) => {
                  const isCurrentTriggering = triggering && triggeringJob === j.name;
                  const isSmoke = j.name.toLowerCase().includes('smoke');
                  return (
                    <div
                      key={j.name}
                      className="p-5 rounded-lg border border-border-subtle bg-surface-2/60 hover:bg-surface-2 hover:border-border-muted transition flex flex-col justify-between space-y-4 shadow-sm"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Workflow
                              className={`w-4 h-4 shrink-0 ${isSmoke ? 'text-purple-400' : 'text-accent'}`}
                            />
                            <h3 className="text-xs font-bold text-text-primary truncate font-mono">
                              {j.name}
                            </h3>
                          </div>
                          <span
                            className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                              j.status === 'SUCCESS'
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : j.status === 'FAILURE'
                                ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                : j.status === 'BUILDING'
                                ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20 animate-pulse'
                                : 'bg-surface-3 text-text-muted border border-border-subtle'
                            }`}
                          >
                            {j.status}
                          </span>
                        </div>

                        <p className="text-[11px] text-text-muted leading-relaxed line-clamp-2">
                          {j.description || 'Automated Playwright test execution pipeline configured via Jenkinsfile.'}
                        </p>

                        <div className="flex items-center justify-between pt-2 border-t border-border-subtle/50 text-[11px] font-mono text-text-muted">
                          <span>
                            Last Build: {j.lastBuild ? `#${j.lastBuild.number}` : 'None'}
                            {j.lastBuild?.durationMs ? ` (${(j.lastBuild.durationMs / 1000).toFixed(1)}s)` : ''}
                          </span>
                          {j.inQueue && (
                            <span className="text-amber-400 font-medium">In Queue</span>
                          )}
                        </div>
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() => handleTriggerJob(j.name)}
                          disabled={triggering}
                          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold shadow-sm transition disabled:opacity-50"
                        >
                          <PlayCircle className={`w-4 h-4 ${isCurrentTriggering ? 'animate-spin' : ''}`} />
                          <span>
                            {isCurrentTriggering
                              ? 'Queueing Build...'
                              : j.inQueue
                              ? 'In Queue (Click to Re-trigger)'
                              : 'Trigger Build'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: CONNECTION SETTINGS */}
      {/* ========================================================================= */}
      {activeTab === 'settings' && (
        <div className="max-w-2xl panel p-6 bg-surface-1 border border-border-subtle space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <Lock className="w-4 h-4 text-accent" />
              <span>Jenkins Server Configuration</span>
            </h3>
            <p className="text-xs text-text-muted mt-1">
              Configure credentials and endpoints to communicate directly with your remote or local Jenkins master.
            </p>
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label className="text-[11px] font-mono text-text-muted uppercase tracking-wider block mb-1">
                Jenkins Server URL
              </label>
              <input
                type="text"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="http://localhost:8080 or https://jenkins.corp.internal"
                required
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-mono text-text-muted uppercase tracking-wider block mb-1">
                  Default Primary Pipeline
                </label>
                <select
                  value={jobName}
                  onChange={(e) => setJobName(e.target.value)}
                  className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent font-mono"
                >
                  {jobs.map((j) => (
                    <option key={j.name} value={j.name}>
                      {j.name} ({j.status})
                    </option>
                  ))}
                  {jobs.length === 0 && jobName && (
                    <option value={jobName}>{jobName}</option>
                  )}
                </select>
                <span className="text-[10px] text-text-muted mt-1 block">
                  Auto-discovered from Jenkins API ({jobs.length} available). Sets the default view on the CI Hub.
                </span>
              </div>

              <div>
                <label className="text-[11px] font-mono text-text-muted uppercase tracking-wider block mb-1">
                  Username
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin or CI user"
                  className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent font-mono"
                />
                <span className="text-[10px] text-text-muted mt-1 block">
                  Jenkins account username used for API authentication.
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-mono text-text-muted uppercase tracking-wider">
                  API Token or Password
                </label>
                {config?.hasToken && (
                  <span className="text-[10px] font-mono text-emerald-400">
                    Token is securely stored
                  </span>
                )}
              </div>
              <input
                type="password"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                placeholder={config?.hasToken ? '•••••••••••••••• (Leave blank to keep existing)' : 'Enter API Token'}
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent font-mono"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="crumbIssuer"
                checked={crumbIssuer}
                onChange={(e) => setCrumbIssuer(e.target.checked)}
                className="rounded border-border-subtle bg-surface-2 text-accent focus:ring-accent w-4 h-4"
              />
              <label htmlFor="crumbIssuer" className="text-xs text-text-secondary cursor-pointer select-none">
                Enable CSRF Crumb handling (Standard on Jenkins 2.x and enterprise instances)
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
              <button
                type="button"
                onClick={() => handleTestConnection({ serverUrl, jobName, username })}
                disabled={testingConn}
                className="px-3.5 py-2 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-xs font-medium transition"
              >
                {testingConn ? 'Testing...' : 'Test Connection'}
              </button>
              <button
                type="submit"
                disabled={savingSettings}
                className="px-4 py-2 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold shadow-sm transition"
              >
                {savingSettings ? 'Saving...' : 'Save Configuration'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CONSOLE LOG VIEWER */}
      {/* ========================================================================= */}
      {selectedConsoleBuild && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setSelectedConsoleBuild(null)}
        >
          <div
            className="w-full max-w-4xl bg-surface-1 border border-border-subtle rounded-xl shadow-2xl p-6 space-y-4 max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <div className="flex items-center gap-2">
                <Terminal className="w-5 h-5 text-accent" />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-text-primary">
                      Jenkins Build Console: #{selectedConsoleBuild.number}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold tracking-wider font-mono ${
                        selectedConsoleBuild.status === 'SUCCESS'
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : selectedConsoleBuild.status === 'BUILDING'
                          ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20 animate-pulse'
                          : selectedConsoleBuild.status === 'UNSTABLE'
                          ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                          : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                      }`}
                    >
                      {selectedConsoleBuild.status}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-accent">
                    Pipeline: {selectedConsoleBuild.jobName || config?.jobName}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedConsoleBuild(null)}
                className="text-text-muted hover:text-text-primary p-1 rounded-md hover:bg-surface-2 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 bg-sidebar p-3 rounded-lg border border-border-subtle font-mono text-[11px] leading-5 text-text-secondary overflow-y-auto select-text whitespace-pre-wrap">
              {loadingConsole ? (
                <div className="p-8 text-center text-text-muted">
                  <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                  Fetching console output from Jenkins...
                </div>
              ) : (
                consoleLog
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-border-subtle">
              <a
                href={getNormalizedBuildUrl(selectedConsoleBuild)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-accent hover:text-accent-hover text-xs font-medium transition"
              >
                <span>View Full Build on Jenkins</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                onClick={() => setSelectedConsoleBuild(null)}
                className="px-3.5 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-primary border border-border-subtle text-xs font-medium transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}



      {/* Confirmation Modal for Saving Jenkinsfile */}
      <SaveConfirmModal
        isOpen={showPipelineSaveConfirm}
        onClose={() => setShowPipelineSaveConfirm(false)}
        onConfirm={handleExecuteSavePipeline}
        fileName="Jenkinsfile"
        category="settings"
        lineCount={jenkinsfileContent ? jenkinsfileContent.split('\n').length : 0}
        saving={savingPipeline}
      />
    </div>
  );
};
