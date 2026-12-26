import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Cpu,
  Terminal,
  Globe,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Play,
  Square,
  RotateCw,
  Settings2,
  Trash2,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  Shield,
  Layers,
  Copy,
  Check,
  Code2,
  Eye,
  EyeOff,
  Filter,
  FileText,
  Activity,
  X,
  Sliders,
  Folder,
  DownloadCloud,
  Store,
  Sparkles,
  Lock,
  ArrowRight,
  Database,
  GitBranch,
  CheckSquare,
  Package,
} from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import type {
  McpServerConfig,
  McpTool,
  McpLogEntry,
  McpServersSummaryResponse,
  McpTransportType,
  McpConnectionStatus,
  MarketplaceCategory,
  MarketplaceServerCard,
  MarketplaceInstallPayload,
} from '../types';

interface EnvRow {
  key: string;
  value: string;
}

interface HeaderRow {
  key: string;
  value: string;
}

export const McpServersPage: React.FC = () => {
  const { toast } = useToast();

  // Active Main Tab: 'installed' vs 'marketplace'
  const [activeMainTab, setActiveMainTab] = useState<'installed' | 'marketplace'>('installed');

  // ---------------------------------------------------------------------------
  // Installed Servers State
  // ---------------------------------------------------------------------------
  const [servers, setServers] = useState<McpServerConfig[]>([]);
  const [summary, setSummary] = useState<McpServersSummaryResponse>({
    totalServers: 0,
    connected: 0,
    disconnected: 0,
    failed: 0,
    totalTools: 0,
    servers: [],
  });
  const [isInstalledLoading, setIsInstalledLoading] = useState<boolean>(true);
  const [installedSearchQuery, setInstalledSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [transportFilter, setTransportFilter] = useState<string>('all');

  // ---------------------------------------------------------------------------
  // Marketplace State
  // ---------------------------------------------------------------------------
  const [marketplaceServers, setMarketplaceServers] = useState<MarketplaceServerCard[]>([]);
  const [marketplaceCategories, setMarketplaceCategories] = useState<MarketplaceCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [marketplaceSearchQuery, setMarketplaceSearchQuery] = useState<string>('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>('');
  const [isMarketplaceLoading, setIsMarketplaceLoading] = useState<boolean>(false);
  const [marketplaceNextCursor, setMarketplaceNextCursor] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);

  // Installation Progress & Auth Modal
  const [installingServerName, setInstallingServerName] = useState<string | null>(null);
  const [installProgressStep, setInstallProgressStep] = useState<number>(0);
  const [authModalServer, setAuthModalServer] = useState<MarketplaceServerCard | null>(null);
  const [authFormValues, setAuthFormValues] = useState<Record<string, string>>({});
  const [showSecretMap, setShowSecretMap] = useState<Record<string, boolean>>({});

  // ---------------------------------------------------------------------------
  // Manual Add / Edit Modal (Preserved Phase 1 for custom internal scripts)
  // ---------------------------------------------------------------------------
  const [isManualModalOpen, setIsManualModalOpen] = useState<boolean>(false);
  const [editingServerId, setEditingServerId] = useState<string | null>(null);
  const [formTransport, setFormTransport] = useState<McpTransportType>('stdio');
  const [formName, setFormName] = useState<string>('');
  const [formTimeoutMs, setFormTimeoutMs] = useState<number>(30000);
  const [formAutoConnect, setFormAutoConnect] = useState<boolean>(true);
  const [formCommand, setFormCommand] = useState<string>('npx');
  const [formArgs, setFormArgs] = useState<string>('');
  const [formCwd, setFormCwd] = useState<string>('');
  const [formEnvRows, setFormEnvRows] = useState<EnvRow[]>([]);
  const [formUrl, setFormUrl] = useState<string>('');
  const [formAuthType, setFormAuthType] = useState<'none' | 'bearer' | 'custom'>('none');
  const [formAuthToken, setFormAuthToken] = useState<string>('');
  const [formHeaderRows, setFormHeaderRows] = useState<HeaderRow[]>([]);
  const [isTestingManual, setIsTestingManual] = useState<boolean>(false);
  const [manualTestResult, setManualTestResult] = useState<{
    success: boolean;
    message: string;
    tools?: McpTool[];
    latencyMs?: number;
  } | null>(null);

  // ---------------------------------------------------------------------------
  // Inspector Drawer & Modal
  // ---------------------------------------------------------------------------
  const [inspectServer, setInspectServer] = useState<McpServerConfig | null>(null);
  const [inspectTab, setInspectTab] = useState<'tools' | 'logs' | 'config'>('tools');
  const [inspectTools, setInspectTools] = useState<McpTool[]>([]);
  const [inspectLogs, setInspectLogs] = useState<McpLogEntry[]>([]);
  const [toolSearchQuery, setToolSearchQuery] = useState<string>('');
  const [expandedSchemas, setExpandedSchemas] = useState<Record<string, boolean>>({});
  const [copiedToolName, setCopiedToolName] = useState<string | null>(null);
  const [isTogglingTool, setIsTogglingTool] = useState<string | null>(null);
  const [logFilterLevel, setLogFilterLevel] = useState<string>('all');
  const [logAutoScroll, setLogAutoScroll] = useState<boolean>(true);
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  // Delete / Uninstall Confirmation
  const [serverToDelete, setServerToDelete] = useState<McpServerConfig | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Action in-progress map (connecting, disconnecting, etc.)
  const [actionInProgress, setActionInProgress] = useState<Record<string, string>>({});

  // ---------------------------------------------------------------------------
  // 1. Load Installed Servers
  // ---------------------------------------------------------------------------
  const loadInstalledServers = useCallback(async (silent = false) => {
    if (!silent) setIsInstalledLoading(true);
    try {
      const data = await api.getMcpServers();
      setSummary(data);
      setServers(data.servers || []);
      if (inspectServer) {
        const updated = (data.servers || []).find((s) => s.id === inspectServer.id);
        if (updated) setInspectServer(updated);
      }
    } catch (err: any) {
      if (!silent) toast(err.message || 'Failed to fetch MCP servers', 'error');
    } finally {
      if (!silent) setIsInstalledLoading(false);
    }
  }, [inspectServer, toast]);

  useEffect(() => {
    loadInstalledServers();
  }, []);

  // ---------------------------------------------------------------------------
  // 2. Load Marketplace Categories & Search (with 300ms debounce)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    api.getMarketplaceCategories()
      .then((res) => setMarketplaceCategories(res.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(marketplaceSearchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [marketplaceSearchQuery]);

  const loadMarketplace = useCallback(async (query: string, category: string, cursor = '', append = false) => {
    if (!append) setIsMarketplaceLoading(true);
    else setIsLoadingMore(true);

    try {
      const res = await api.searchMarketplace({
        q: query,
        category: category !== 'all' ? category : undefined,
        cursor: cursor || undefined,
        limit: 24,
      });

      if (append) {
        setMarketplaceServers((prev) => [...prev, ...res.servers]);
      } else {
        setMarketplaceServers(res.servers || []);
      }
      setMarketplaceNextCursor(res.nextCursor);
    } catch (err: any) {
      toast(err.message || 'Failed to load official MCP registry', 'error');
    } finally {
      setIsMarketplaceLoading(false);
      setIsLoadingMore(false);
    }
  }, [toast]);

  // Trigger search on query or category change
  useEffect(() => {
    if (activeMainTab === 'marketplace') {
      loadMarketplace(debouncedSearchQuery, selectedCategory);
    }
  }, [debouncedSearchQuery, selectedCategory, activeMainTab, loadMarketplace]);

  // ---------------------------------------------------------------------------
  // 3. Setup SSE for Real-Time Status Updates
  // ---------------------------------------------------------------------------
  useEffect(() => {
    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource('/api/mcp/status-stream');

      eventSource.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'initial' && payload.data) {
            setSummary(payload.data);
            setServers(payload.data.servers || []);
          } else if (
            payload.type === 'server-status-change' ||
            payload.type === 'tool-toggle' ||
            payload.type === 'server-created' ||
            payload.type === 'server-updated' ||
            payload.type === 'server-deleted'
          ) {
            loadInstalledServers(true);
          }
        } catch {}
      };
    } catch {
      const interval = setInterval(() => loadInstalledServers(true), 10000);
      return () => clearInterval(interval);
    }

    return () => {
      if (eventSource) eventSource.close();
    };
  }, [loadInstalledServers]);

  // ---------------------------------------------------------------------------
  // 4. One-Click Marketplace Installation Flow
  // ---------------------------------------------------------------------------
  const handleInitiateInstall = (card: MarketplaceServerCard) => {
    // If the server requires authentication/credentials, prompt with clean modal
    if (card.authRequirements?.requiresAuth && card.authRequirements.fields.length > 0) {
      const initialForm: Record<string, string> = {};
      for (const f of card.authRequirements.fields) {
        initialForm[f.name] = f.default || '';
      }
      setAuthFormValues(initialForm);
      setAuthModalServer(card);
      return;
    }

    // Direct 1-click install without extra credentials
    executeInstall(card, {});
  };

  const executeInstall = async (card: MarketplaceServerCard, envValues: Record<string, string>) => {
    setInstallingServerName(card.name);
    setInstallProgressStep(1); // 1: Retrieving server metadata

    const timer1 = setTimeout(() => setInstallProgressStep(2), 500); // 2: Validating configuration
    const timer2 = setTimeout(() => setInstallProgressStep(3), 1100); // 3: Configuring MCP connection
    const timer3 = setTimeout(() => setInstallProgressStep(4), 1800); // 4: Initializing client & discovery

    try {
      const payload: MarketplaceInstallPayload = {
        serverName: card.name,
        version: card.version,
        env: envValues,
      };

      const res = await api.installMarketplaceServer(payload);

      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);

      setInstallProgressStep(5); // 5: Discovered tools & finished

      if (res.success) {
        toast(`Successfully installed "${card.title}" with ${res.toolsCount ?? res.tools?.length ?? 0} tools ready!`, 'success');

        // Update card in-place to Installed
        setMarketplaceServers((prev) =>
          prev.map((s) =>
            s.name === card.name
              ? {
                  ...s,
                  isInstalled: true,
                  installedServerId: res.server?.id || null,
                  installedStatus: 'CONNECTED',
                  toolCount: res.toolsCount ?? (res.tools ? res.tools.length : 0),
                }
              : s
          )
        );

        // Refresh installed list
        await loadInstalledServers(true);

        // Close auth modal if open
        setAuthModalServer(null);
      } else {
        toast(res.error || 'Installation encountered an issue', 'error');
      }
    } catch (err: any) {
      toast(err.message || 'Installation failed', 'error');
    } finally {
      setTimeout(() => {
        setInstallingServerName(null);
        setInstallProgressStep(0);
      }, 1000);
    }
  };

  // ---------------------------------------------------------------------------
  // 5. Server Lifecycle (Connect, Disconnect, Reconnect)
  // ---------------------------------------------------------------------------
  const handleConnect = async (server: McpServerConfig) => {
    setActionInProgress((prev) => ({ ...prev, [server.id]: 'connecting' }));
    try {
      const res = await api.connectMcpServer(server.id);
      if (res.success) {
        toast(`Connected to "${server.name}" (${res.toolsCount ?? 0} tools discovered)`, 'success');
      } else {
        toast(`Failed to connect: ${res.error || 'Unknown error'}`, 'error');
      }
      await loadInstalledServers(true);
      if (inspectServer?.id === server.id) await fetchInspectDetails(server.id);
    } catch (err: any) {
      toast(err.message || 'Connection failed', 'error');
    } finally {
      setActionInProgress((prev) => {
        const copy = { ...prev };
        delete copy[server.id];
        return copy;
      });
    }
  };

  const handleDisconnect = async (server: McpServerConfig) => {
    setActionInProgress((prev) => ({ ...prev, [server.id]: 'disconnecting' }));
    try {
      const res = await api.disconnectMcpServer(server.id);
      if (res.success) {
        toast(`Disconnected "${server.name}"`, 'info');
      }
      await loadInstalledServers(true);
      if (inspectServer?.id === server.id) await fetchInspectDetails(server.id);
    } catch (err: any) {
      toast(err.message || 'Disconnect failed', 'error');
    } finally {
      setActionInProgress((prev) => {
        const copy = { ...prev };
        delete copy[server.id];
        return copy;
      });
    }
  };

  const handleReconnect = async (server: McpServerConfig) => {
    setActionInProgress((prev) => ({ ...prev, [server.id]: 'reconnecting' }));
    try {
      const res = await api.reconnectMcpServer(server.id);
      if (res.success) {
        toast(`Reconnected "${server.name}" (${res.toolsCount ?? 0} tools)`, 'success');
      } else {
        toast(`Failed to reconnect: ${res.error || 'Unknown error'}`, 'error');
      }
      await loadInstalledServers(true);
      if (inspectServer?.id === server.id) await fetchInspectDetails(server.id);
    } catch (err: any) {
      toast(err.message || 'Reconnect failed', 'error');
    } finally {
      setActionInProgress((prev) => {
        const copy = { ...prev };
        delete copy[server.id];
        return copy;
      });
    }
  };

  // ---------------------------------------------------------------------------
  // 6. Server Details & Inspector Drawer
  // ---------------------------------------------------------------------------
  const fetchInspectDetails = useCallback(async (serverId: string) => {
    try {
      const [toolsRes, logsRes] = await Promise.all([
        api.getMcpServerTools(serverId).catch(() => ({ tools: [] })),
        api.getMcpServerLogs(serverId, 300).catch(() => ({ logs: [] })),
      ]);
      setInspectTools(toolsRes.tools || []);
      setInspectLogs(logsRes.logs || []);
    } catch (err: any) {
      console.error('Error fetching server details:', err);
    }
  }, []);

  useEffect(() => {
    if (inspectServer) {
      fetchInspectDetails(inspectServer.id);
      const logPollInterval = setInterval(() => {
        api.getMcpServerLogs(inspectServer.id, 300)
          .then((res) => setInspectLogs(res.logs || []))
          .catch(() => {});
      }, 3000);
      return () => clearInterval(logPollInterval);
    }
  }, [inspectServer, fetchInspectDetails]);

  // Scroll to bottom of logs
  useEffect(() => {
    if (logAutoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [inspectLogs, logAutoScroll, inspectTab]);

  const handleToggleTool = async (toolName: string, currentEnabled: boolean) => {
    if (!inspectServer) return;
    const newEnabled = !currentEnabled;
    setIsTogglingTool(toolName);

    setInspectTools((prev) =>
      prev.map((t) => (t.name === toolName ? { ...t, enabled: newEnabled } : t))
    );

    try {
      const res = await api.toggleMcpToolEnabled(inspectServer.id, toolName, newEnabled);
      if (res.success) {
        toast(`Tool "${toolName}" ${newEnabled ? 'enabled' : 'disabled'}`, 'info');
      } else {
        setInspectTools((prev) =>
          prev.map((t) => (t.name === toolName ? { ...t, enabled: currentEnabled } : t))
        );
        toast('Failed to update tool state', 'error');
      }
    } catch (err: any) {
      setInspectTools((prev) =>
        prev.map((t) => (t.name === toolName ? { ...t, enabled: currentEnabled } : t))
      );
      toast(err.message || 'Failed to toggle tool', 'error');
    } finally {
      setIsTogglingTool(null);
    }
  };

  const handleCopySchema = (toolName: string, schema: any) => {
    try {
      navigator.clipboard.writeText(JSON.stringify(schema, null, 2));
      setCopiedToolName(toolName);
      setTimeout(() => setCopiedToolName(null), 2000);
      toast('Input schema copied to clipboard', 'info');
    } catch {
      toast('Failed to copy schema', 'error');
    }
  };

  // ---------------------------------------------------------------------------
  // 7. Delete / Uninstall Server
  // ---------------------------------------------------------------------------
  const handleDeleteServer = async () => {
    if (!serverToDelete) return;
    setIsDeleting(true);
    try {
      const res = await api.deleteMcpServer(serverToDelete.id);
      if (res.success) {
        toast(`Server "${serverToDelete.name}" uninstalled`, 'success');

        // Mark as uninstalled in marketplace if present
        if (serverToDelete.marketplaceServerName) {
          setMarketplaceServers((prev) =>
            prev.map((s) =>
              s.name === serverToDelete.marketplaceServerName
                ? { ...s, isInstalled: false, installedServerId: null, installedStatus: null }
                : s
            )
          );
        }

        setServerToDelete(null);
        if (inspectServer?.id === serverToDelete.id) {
          setInspectServer(null);
        }
        await loadInstalledServers(true);
      }
    } catch (err: any) {
      toast(err.message || 'Failed to delete server', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenEditModal = (server: McpServerConfig) => {
    setEditingServerId(server.id);
    setFormName(server.name);
    setFormTransport(server.transport);
    setFormTimeoutMs(server.timeoutMs || 30000);
    setFormCommand(server.command || '');
    setFormArgs(Array.isArray(server.args) ? server.args.join(' ') : '');
    setFormCwd(server.cwd || '');
    setFormUrl(server.url || '');
    const envEntries: EnvRow[] = server.env
      ? Object.entries(server.env).map(([key, value]) => ({ key, value: String(value) }))
      : [];
    setFormEnvRows(envEntries);
    setIsManualModalOpen(true);
  };

  // ---------------------------------------------------------------------------
  // 8. Filtered Lists
  // ---------------------------------------------------------------------------
  const filteredInstalledServers = useMemo(() => {
    return servers.filter((s) => {
      const q = installedSearchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.command && s.command.toLowerCase().includes(q)) ||
        (s.url && s.url.toLowerCase().includes(q)) ||
        (s.marketplaceServerName && s.marketplaceServerName.toLowerCase().includes(q));

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'connected' && s.status === 'CONNECTED') ||
        (statusFilter === 'disconnected' && (s.status === 'DISCONNECTED' || s.status === 'NOT_CONFIGURED')) ||
        (statusFilter === 'connecting' && (s.status === 'CONNECTING' || s.status === 'RECONNECTING')) ||
        (statusFilter === 'error' && s.status === 'ERROR');

      const matchesTransport =
        transportFilter === 'all' || s.transport === transportFilter;

      return matchesSearch && matchesStatus && matchesTransport;
    });
  }, [servers, installedSearchQuery, statusFilter, transportFilter]);

  const filteredInspectTools = useMemo(() => {
    if (!toolSearchQuery.trim()) return inspectTools;
    const q = toolSearchQuery.toLowerCase().trim();
    return inspectTools.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.description && t.description.toLowerCase().includes(q))
    );
  }, [inspectTools, toolSearchQuery]);

  const filteredInspectLogs = useMemo(() => {
    if (logFilterLevel === 'all') return inspectLogs;
    return inspectLogs.filter(
      (l) => l.level.toLowerCase() === logFilterLevel.toLowerCase()
    );
  }, [inspectLogs, logFilterLevel]);

  // Render Status Badge Pill
  const renderStatusPill = (status?: McpConnectionStatus) => {
    switch (status) {
      case 'CONNECTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Connected
          </span>
        );
      case 'CONNECTING':
      case 'RECONNECTING':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <RotateCw className="w-3 h-3 animate-spin text-amber-400" />
            {status === 'RECONNECTING' ? 'Reconnecting' : 'Connecting'}
          </span>
        );
      case 'ERROR':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <AlertTriangle className="w-3 h-3 text-rose-400" />
            Error
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-zinc-500/10 text-zinc-400 border border-zinc-500/20">
            <span className="w-2 h-2 rounded-full bg-zinc-500" />
            Disconnected
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Main Navigation Tabs: Installed vs Marketplace */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent shadow-sm">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-text-primary">
                Model Context Protocol (MCP) Servers
              </h1>
              <p className="text-xs text-text-muted">
                One-click marketplace & client manager for MCP tools, Jira, GitHub, Postman, and dynamic AI integrations.
              </p>
            </div>
          </div>
        </div>

        {/* View Switcher Pills */}
        <div className="flex items-center gap-1 p-1 bg-surface-2 rounded-xl border border-border-subtle shrink-0">
          <button
            onClick={() => setActiveMainTab('installed')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeMainTab === 'installed'
                ? 'bg-surface-1 text-accent shadow-sm border border-border-subtle'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Package className="w-4 h-4" />
            Installed Integrations
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-accent/15 text-accent font-bold">
              {servers.length}
            </span>
          </button>

          <button
            onClick={() => setActiveMainTab('marketplace')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeMainTab === 'marketplace'
                ? 'bg-surface-1 text-accent shadow-sm border border-border-subtle'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Store className="w-4 h-4" />
            MCP Marketplace
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-accent" />
            </span>
          </button>
        </div>
      </div>

      {/* =========================================================================
          TAB 1: INSTALLED INTEGRATIONS VIEW
      ========================================================================= */}
      {activeMainTab === 'installed' && (
        <div className="space-y-6">
          {/* Metrics Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            <div className="p-4 rounded-xl bg-surface-1 border border-border-subtle shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-text-muted">Total Servers</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-text-primary">{summary.totalServers}</span>
                <span className="p-1.5 rounded-lg bg-surface-2 text-text-muted">
                  <Package className="w-4 h-4" />
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-1 border border-border-subtle shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-emerald-400">Connected</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-emerald-400">{summary.connected}</span>
                <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-1 border border-border-subtle shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-zinc-400">Disconnected</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-zinc-400">{summary.disconnected}</span>
                <span className="p-1.5 rounded-lg bg-zinc-500/10 text-zinc-400">
                  <Square className="w-4 h-4" />
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-1 border border-border-subtle shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-rose-400">Error / Failed</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-rose-400">{summary.failed}</span>
                <span className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400">
                  <AlertTriangle className="w-4 h-4" />
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-1 border border-border-subtle shadow-sm flex flex-col justify-between">
              <span className="text-xs font-medium text-accent">Discovered Tools</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-accent">{summary.totalTools}</span>
                <span className="p-1.5 rounded-lg bg-accent/10 text-accent">
                  <Layers className="w-4 h-4" />
                </span>
              </div>
            </div>
          </div>

          {/* Action & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl bg-surface-1 border border-border-subtle shadow-sm">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                placeholder="Search installed integrations..."
                value={installedSearchQuery}
                onChange={(e) => setInstalledSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-surface-2 text-text-primary border border-border-subtle focus:outline-none focus:border-accent transition"
              />
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              <div className="flex items-center gap-1.5 text-xs text-text-muted">
                <Filter className="w-3.5 h-3.5" />
                <span>Status:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="py-1 px-2.5 text-xs rounded-lg bg-surface-2 text-text-primary border border-border-subtle focus:outline-none focus:border-accent"
                >
                  <option value="all">All</option>
                  <option value="connected">Connected</option>
                  <option value="disconnected">Disconnected</option>
                  <option value="error">Error</option>
                </select>
              </div>

              <button
                onClick={() => setActiveMainTab('marketplace')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-accent hover:bg-accent-hover text-white transition shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                Add MCP Server
              </button>
            </div>
          </div>

          {/* Installed Server Cards */}
          {isInstalledLoading && servers.length === 0 ? (
            <div className="py-20 text-center rounded-2xl bg-surface-1 border border-border-subtle">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-accent mb-3" />
              <p className="text-sm font-medium text-text-secondary">Loading installed integrations...</p>
            </div>
          ) : filteredInstalledServers.length === 0 ? (
            <div className="py-16 px-6 text-center rounded-2xl bg-surface-1 border border-dashed border-border-subtle">
              <div className="w-16 h-16 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mx-auto mb-4 shadow-sm">
                <Store className="w-8 h-8" />
              </div>
              <h3 className="text-base font-semibold text-text-primary mb-1">
                {servers.length === 0 ? 'No Integrations Installed Yet' : 'No Matching Installed Servers'}
              </h3>
              <p className="text-xs text-text-muted max-w-md mx-auto mb-6">
                {servers.length === 0
                  ? 'Browse the MCP Marketplace to add Jira, GitHub, Postman, databases, and local tools in 1-click!'
                  : 'Try clearing your search query or adjusting your filters.'}
              </p>

              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={() => setActiveMainTab('marketplace')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-accent hover:bg-accent-hover text-white transition shadow-sm"
                >
                  <Store className="w-4 h-4" />
                  Explore Marketplace
                </button>
                <button
                  onClick={() => {
                    setIsManualModalOpen(true);
                    setEditingServerId(null);
                  }}
                  className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition"
                >
                  <Terminal className="w-4 h-4" />
                  Configure Manually (Advanced)
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredInstalledServers.map((server) => {
                const isConnecting = actionInProgress[server.id] === 'connecting';
                const isDisconnecting = actionInProgress[server.id] === 'disconnecting';
                const isReconnecting = actionInProgress[server.id] === 'reconnecting';
                const isBusy = Boolean(actionInProgress[server.id]);

                return (
                  <div
                    key={server.id}
                    className="group relative rounded-xl bg-surface-1 border border-border-subtle hover:border-accent/40 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between overflow-hidden"
                  >
                    {/* Top status indicator strip */}
                    <div
                      className={`h-1 w-full ${
                        server.status === 'CONNECTED'
                          ? 'bg-emerald-500'
                          : server.status === 'ERROR'
                          ? 'bg-rose-500'
                          : server.status === 'CONNECTING' || server.status === 'RECONNECTING'
                          ? 'bg-amber-500'
                          : 'bg-zinc-600'
                      }`}
                    />

                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        {/* Header */}
                        <div className="flex items-start justify-between gap-3 mb-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                                server.transport === 'stdio'
                                  ? 'bg-zinc-800 text-cyan-400 border-zinc-700'
                                  : 'bg-blue-950 text-blue-400 border-blue-800'
                              }`}
                            >
                              {server.transport === 'stdio' ? (
                                <Terminal className="w-4 h-4" />
                              ) : (
                                <Globe className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-text-primary truncate">
                                {server.name}
                              </h3>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                                  {server.transport === 'stdio' ? 'STDIO' : 'HTTP Stream'}
                                </span>
                                {server.installedFromMarketplace && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] bg-accent/15 text-accent font-semibold">
                                    Official Registry
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0">{renderStatusPill(server.status)}</div>
                        </div>

                        {/* Runtime/Provenance Details */}
                        <div className="mt-3 p-2.5 rounded-lg bg-surface-2 border border-border-subtle font-mono text-[11px] text-text-secondary truncate select-all">
                          {server.transport === 'stdio' ? (
                            <span>
                              <span className="text-accent">{server.command}</span>{' '}
                              {Array.isArray(server.args) ? server.args.join(' ') : ''}
                            </span>
                          ) : (
                            <span className="text-info">{server.url}</span>
                          )}
                        </div>

                        {/* Error preview if error */}
                        {server.status === 'ERROR' && server.error && (
                          <div className="mt-2.5 p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-start gap-2">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span className="line-clamp-2">{server.error}</span>
                          </div>
                        )}

                        {/* Discovered Tools count & timestamps */}
                        <div className="mt-4 flex items-center justify-between text-xs text-text-muted">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <Layers className="w-3.5 h-3.5 text-accent" />
                            {server.toolCount ?? (server.tools ? server.tools.length : 0)} tools discovered
                          </span>
                          {server.installedVersion && (
                            <span className="text-[11px] font-mono text-text-muted">
                              v{server.installedVersion}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="mt-5 pt-3.5 border-t border-border-subtle flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {server.status === 'CONNECTED' ? (
                            <button
                              onClick={() => handleDisconnect(server)}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition disabled:opacity-50"
                              title="Disconnect server"
                            >
                              <Square className={`w-3 h-3 ${isDisconnecting ? 'animate-spin' : ''}`} />
                              Disconnect
                            </button>
                          ) : (
                            <button
                              onClick={() => handleConnect(server)}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition shadow-sm disabled:opacity-50"
                              title="Connect server"
                            >
                              <Play className={`w-3 h-3 ${isConnecting ? 'animate-spin' : ''}`} />
                              Connect
                            </button>
                          )}

                          <button
                            onClick={() => handleReconnect(server)}
                            disabled={isBusy}
                            className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-2 rounded-lg border border-transparent hover:border-border-subtle transition disabled:opacity-50"
                            title="Reconnect server"
                          >
                            <RotateCw className={`w-3.5 h-3.5 ${isReconnecting ? 'animate-spin' : ''}`} />
                          </button>

                          <button
                            onClick={() => {
                              setInspectServer(server);
                              setInspectTab('tools');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-surface-2 hover:bg-surface-3 text-text-primary border border-border-subtle transition"
                          >
                            <Eye className="w-3.5 h-3.5 text-accent" />
                            Tools & Logs
                          </button>

                          <button
                            onClick={() => handleOpenEditModal(server)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-surface-2 hover:bg-surface-3 text-text-primary border border-border-subtle transition"
                            title="Configure environment variables & settings"
                          >
                            <Settings2 className="w-3.5 h-3.5 text-accent" />
                            Configure
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setServerToDelete(server)}
                            className="p-1.5 text-text-muted hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition"
                            title="Uninstall Server"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Discreet link for advanced manual addition */}
          <div className="pt-4 text-center">
            <button
              onClick={() => {
                setIsManualModalOpen(true);
                setEditingServerId(null);
              }}
              className="text-xs text-text-muted hover:text-accent underline transition"
            >
              Configure an advanced local STDIO or private HTTP MCP server manually
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2: ONE-CLICK MCP MARKETPLACE VIEW
      ========================================================================= */}
      {activeMainTab === 'marketplace' && (
        <div className="space-y-6">
          {/* Marketplace Banner */}
          <div className="relative rounded-2xl bg-gradient-to-r from-accent/15 via-surface-1 to-surface-1 border border-accent/25 p-6 shadow-sm overflow-hidden">
            <div className="relative z-10 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-accent/20 border border-accent/30 text-[11px] font-semibold text-accent mb-3">
                <Sparkles className="w-3.5 h-3.5" /> Official MCP Registry Discovery
              </div>
              <h2 className="text-xl font-bold text-text-primary">
                MCP Server Marketplace
              </h2>
              <p className="text-xs text-text-muted mt-1 leading-relaxed">
                Discover and install official Model Context Protocol integrations to extend your Automation Studio AI capabilities.
                Click "Add" and Automation Studio configures, verifies, and connects the tools automatically.
              </p>
            </div>
          </div>

          {/* Search Bar & Categories */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                placeholder="Search MCP servers (e.g. Jira, GitHub, Postman, Postgres, Filesystem)..."
                value={marketplaceSearchQuery}
                onChange={(e) => setMarketplaceSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl bg-surface-1 text-text-primary border border-border-subtle focus:outline-none focus:border-accent shadow-sm transition placeholder:text-text-muted"
              />
              {isMarketplaceLoading && (
                <RefreshCw className="w-4 h-4 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2 text-accent" />
              )}
            </div>

            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {marketplaceCategories.map((cat) => {
                const isActive = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                      isActive
                        ? 'bg-accent text-white shadow-sm'
                        : 'bg-surface-1 text-text-secondary hover:text-text-primary hover:bg-surface-2 border border-border-subtle'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Marketplace Results Grid */}
          {isMarketplaceLoading && marketplaceServers.length === 0 ? (
            <div className="py-24 text-center rounded-2xl bg-surface-1 border border-border-subtle">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-accent mb-3" />
              <p className="text-sm font-medium text-text-secondary">Searching official MCP Registry...</p>
            </div>
          ) : marketplaceServers.length === 0 ? (
            <div className="py-16 text-center rounded-2xl bg-surface-1 border border-dashed border-border-subtle">
              <Search className="w-10 h-10 text-text-muted mx-auto mb-2 opacity-50" />
              <h3 className="text-sm font-semibold text-text-primary">No Matching MCP Servers Found</h3>
              <p className="text-xs text-text-muted max-w-sm mx-auto mt-1">
                Try searching for broader keywords like "github", "jira", "database", or choose "All Integrations".
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {marketplaceServers.map((server) => {
                const isInstalling = installingServerName === server.name;

                return (
                  <div
                    key={server.name}
                    className="relative rounded-xl bg-surface-1 border border-border-subtle hover:border-accent/40 shadow-sm hover:shadow-md transition-all duration-200 p-5 flex flex-col justify-between"
                  >
                    <div>
                      {/* Top Row: Icon, Title, Version */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-surface-2 border border-border-subtle flex items-center justify-center text-accent font-bold text-sm shrink-0">
                            {server.title.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-text-primary truncate">
                              {server.title}
                            </h3>
                            <p className="text-[11px] text-text-muted truncate">
                              by <span className="font-medium text-text-secondary">{server.publisher}</span>
                            </p>
                          </div>
                        </div>

                        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-surface-2 text-text-muted shrink-0 border border-border-subtle">
                          v{server.version}
                        </span>
                      </div>

                      {/* Description */}
                      <p className="text-xs text-text-secondary mt-3 line-clamp-3 leading-relaxed">
                        {server.description}
                      </p>

                      {/* Badges */}
                      <div className="mt-4 flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-2 text-text-muted border border-border-subtle">
                          {server.transportType === 'http' ? 'Streamable HTTP' : 'STDIO Child Process'}
                        </span>
                        {server.category && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-2 text-text-muted border border-border-subtle capitalize">
                            {server.category.replace('-', ' ')}
                          </span>
                        )}
                        {server.authRequirements?.requiresAuth && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            <Lock className="w-2.5 h-2.5" /> Requires Auth
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Bottom Action Row */}
                    <div className="mt-5 pt-3.5 border-t border-border-subtle flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs">
                        {server.repositoryUrl && (
                          <a
                            href={server.repositoryUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-text-muted hover:text-accent transition flex items-center gap-1 text-[11px]"
                            title="View Source on GitHub"
                          >
                            <ExternalLink className="w-3 h-3" /> Source
                          </a>
                        )}
                      </div>

                      {server.isInstalled ? (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          <Check className="w-3.5 h-3.5" />
                          Installed
                        </div>
                      ) : (
                        <button
                          onClick={() => handleInitiateInstall(server)}
                          disabled={Boolean(installingServerName)}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-accent hover:bg-accent-hover text-white transition shadow-sm disabled:opacity-50"
                        >
                          <DownloadCloud className={`w-3.5 h-3.5 ${isInstalling ? 'animate-bounce' : ''}`} />
                          {isInstalling ? 'Installing...' : 'Add'}
                        </button>
                      )}
                    </div>

                    {/* In-Card Installation Progress Overlay */}
                    {isInstalling && (
                      <div className="absolute inset-0 bg-surface-1/95 backdrop-blur-xs rounded-xl p-5 flex flex-col justify-center items-center text-center z-20">
                        <RefreshCw className="w-7 h-7 text-accent animate-spin mb-3" />
                        <h4 className="text-xs font-bold text-text-primary mb-1">
                          Installing {server.title}...
                        </h4>
                        <p className="text-[11px] text-text-muted">
                          {installProgressStep === 1 && '1. Retrieving server metadata...'}
                          {installProgressStep === 2 && '2. Validating installation configuration...'}
                          {installProgressStep === 3 && '3. Configuring MCP connection...'}
                          {installProgressStep === 4 && '4. Initializing MCP client & discovering tools...'}
                          {installProgressStep === 5 && '5. Finalizing integration...'}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Load More Button */}
          {marketplaceNextCursor && !isMarketplaceLoading && (
            <div className="text-center pt-4">
              <button
                onClick={() => loadMarketplace(debouncedSearchQuery, selectedCategory, marketplaceNextCursor, true)}
                disabled={isLoadingMore}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-surface-1 hover:bg-surface-2 text-text-primary border border-border-subtle text-xs font-semibold shadow-sm transition disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMore ? 'animate-spin' : ''}`} />
                {isLoadingMore ? 'Loading More Integrations...' : 'Load More Integrations'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          GUIDED AUTHENTICATION MODAL (Triggered when server requires credentials)
      ========================================================================= */}
      {authModalServer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-2xl bg-surface-1 border border-border-subtle shadow-2xl p-6 overflow-hidden">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-text-primary">
                    Connect {authModalServer.title}
                  </h3>
                  <p className="text-[11px] text-text-muted">
                    This integration requires authentication credentials to access its tools.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAuthModalServer(null)}
                className="p-1.5 text-text-muted hover:text-text-primary rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 my-4 max-h-[60vh] overflow-y-auto pr-1">
              {authModalServer.authRequirements?.fields.map((f) => {
                const isSecret = f.isSecret;
                const isRevealed = Boolean(showSecretMap[f.name]);

                return (
                  <div key={f.name}>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-text-primary flex items-center gap-1">
                        {f.name}
                        {f.required && <span className="text-rose-400">*</span>}
                      </label>
                      {isSecret && (
                        <button
                          type="button"
                          onClick={() => setShowSecretMap((p) => ({ ...p, [f.name]: !p[f.name] }))}
                          className="text-[11px] text-text-muted hover:text-text-primary flex items-center gap-1"
                        >
                          {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          {isRevealed ? 'Hide' : 'Show'}
                        </button>
                      )}
                    </div>

                    <input
                      type={isSecret && !isRevealed ? 'password' : 'text'}
                      value={authFormValues[f.name] || ''}
                      onChange={(e) => setAuthFormValues((p) => ({ ...p, [f.name]: e.target.value }))}
                      placeholder={f.description || `Enter ${f.name}`}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-surface-2 text-text-primary border border-border-subtle focus:outline-none focus:border-accent font-mono"
                    />
                    {f.description && (
                      <p className="text-[11px] text-text-muted mt-1">{f.description}</p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="p-3 rounded-lg bg-surface-2 text-[11px] text-text-muted flex items-start gap-2 mb-5">
              <Shield className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
              <span>
                All credentials are encrypted at rest with AES-256-GCM and never exposed to the browser or console logs.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAuthModalServer(null)}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg text-text-secondary hover:text-text-primary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeInstall(authModalServer, authFormValues)}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-accent hover:bg-accent-hover text-white transition shadow-sm"
              >
                Install & Connect
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          SERVER DETAILS & TOOL DISCOVERY DRAWER
      ========================================================================= */}
      {inspectServer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-hidden">
          <div className="relative w-full max-w-4xl h-[90vh] rounded-2xl bg-surface-1 border border-border-subtle shadow-2xl flex flex-col overflow-hidden">
            {/* Drawer Header */}
            <div className="p-5 border-b border-border-subtle flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                    inspectServer.transport === 'stdio'
                      ? 'bg-zinc-800 text-cyan-400 border-zinc-700'
                      : 'bg-blue-950 text-blue-400 border-blue-800'
                  }`}
                >
                  {inspectServer.transport === 'stdio' ? (
                    <Terminal className="w-4 h-4" />
                  ) : (
                    <Globe className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-base font-bold text-text-primary">
                      {inspectServer.name}
                    </h3>
                    {renderStatusPill(inspectServer.status)}
                  </div>
                  <p className="text-xs font-mono text-text-muted mt-0.5">
                    {inspectServer.transport === 'stdio'
                      ? `${inspectServer.command} ${(inspectServer.args || []).join(' ')}`
                      : inspectServer.url}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {inspectServer.status === 'CONNECTED' ? (
                  <button
                    onClick={() => handleDisconnect(inspectServer)}
                    disabled={Boolean(actionInProgress[inspectServer.id])}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition disabled:opacity-50"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Disconnect
                  </button>
                ) : (
                  <button
                    onClick={() => handleConnect(inspectServer)}
                    disabled={Boolean(actionInProgress[inspectServer.id])}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Connect
                  </button>
                )}

                <button
                  onClick={() => handleReconnect(inspectServer)}
                  disabled={Boolean(actionInProgress[inspectServer.id])}
                  className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-2 rounded-lg border border-border-subtle transition disabled:opacity-50"
                  title="Reconnect"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => setInspectServer(null)}
                  className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-2 rounded-lg transition ml-2"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="px-5 border-b border-border-subtle flex items-center gap-6 text-xs font-medium shrink-0 bg-surface-2/40">
              <button
                onClick={() => setInspectTab('tools')}
                className={`py-3 flex items-center gap-2 border-b-2 transition ${
                  inspectTab === 'tools'
                    ? 'border-accent text-accent font-semibold'
                    : 'border-transparent text-text-muted hover:text-text-primary'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Discovered Tools
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-accent/15 text-accent font-bold">
                  {inspectTools.length}
                </span>
              </button>

              <button
                onClick={() => setInspectTab('logs')}
                className={`py-3 flex items-center gap-2 border-b-2 transition ${
                  inspectTab === 'logs'
                    ? 'border-accent text-accent font-semibold'
                    : 'border-transparent text-text-muted hover:text-text-primary'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Real-Time Logs
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-surface-2 text-text-muted font-bold">
                  {inspectLogs.length}
                </span>
              </button>

              <button
                onClick={() => setInspectTab('config')}
                className={`py-3 flex items-center gap-2 border-b-2 transition ${
                  inspectTab === 'config'
                    ? 'border-accent text-accent font-semibold'
                    : 'border-transparent text-text-muted hover:text-text-primary'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
                Configuration
              </button>
            </div>

            {/* Tab 1: Discovered Tools */}
            {inspectTab === 'tools' && (
              <div className="flex-1 flex flex-col min-h-0 p-5 overflow-hidden">
                <div className="flex items-center justify-between gap-3 mb-4 shrink-0">
                  <div className="relative w-72">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                    <input
                      type="text"
                      placeholder="Search discovered tools..."
                      value={toolSearchQuery}
                      onChange={(e) => setToolSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-surface-2 text-text-primary border border-border-subtle focus:outline-none focus:border-accent"
                    />
                  </div>

                  <span className="text-xs text-text-muted">
                    Toggle switches to enable or disable individual tools dynamically.
                  </span>
                </div>

                {inspectTools.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-8 rounded-xl bg-surface-2/40 border border-dashed border-border-subtle">
                    <Layers className="w-10 h-10 text-text-muted mb-2 opacity-50" />
                    <h4 className="text-sm font-semibold text-text-primary">No Tools Discovered Yet</h4>
                    <p className="text-xs text-text-muted max-w-sm mt-1 mb-4">
                      {inspectServer.status === 'CONNECTED'
                        ? 'This MCP server did not register any tools or the tools/list handshake returned 0 capabilities.'
                        : 'Connect this MCP server to initiate handshake and discover available tools.'}
                    </p>
                    {inspectServer.status !== 'CONNECTED' && (
                      <button
                        onClick={() => handleConnect(inspectServer)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-accent hover:bg-accent-hover text-white transition"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Connect Now
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                    {filteredInspectTools.map((tool) => {
                      const isExpanded = Boolean(expandedSchemas[tool.name]);
                      const isCopied = copiedToolName === tool.name;
                      const isToggling = isTogglingTool === tool.name;

                      return (
                        <div
                          key={tool.name}
                          className={`rounded-xl border transition ${
                            tool.enabled
                              ? 'bg-surface-1 border-border-subtle hover:border-accent/40'
                              : 'bg-surface-2/40 border-border-subtle/60 opacity-70'
                          }`}
                        >
                          <div className="p-4 flex items-start justify-between gap-4">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2.5">
                                <span className="font-mono text-xs font-bold text-accent">
                                  {tool.name}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                    tool.enabled
                                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                      : 'bg-zinc-500/10 text-zinc-400 border border-zinc-500/20'
                                  }`}
                                >
                                  {tool.enabled ? 'Enabled' : 'Disabled'}
                                </span>
                              </div>
                              <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
                                {tool.description || 'No description provided by server.'}
                              </p>
                            </div>

                            {/* Enable/Disable switch */}
                            <div className="shrink-0 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleToggleTool(tool.name, tool.enabled)}
                                disabled={isToggling}
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                  tool.enabled ? 'bg-accent' : 'bg-zinc-700'
                                } ${isToggling ? 'opacity-50 cursor-wait' : ''}`}
                                title={tool.enabled ? 'Disable Tool' : 'Enable Tool'}
                              >
                                <span
                                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                                    tool.enabled ? 'translate-x-4' : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>
                          </div>

                          {/* Schema Drawer Bar */}
                          <div className="px-4 py-2 bg-surface-2/60 border-t border-border-subtle flex items-center justify-between text-xs">
                            <button
                              onClick={() =>
                                setExpandedSchemas((prev) => ({
                                  ...prev,
                                  [tool.name]: !prev[tool.name],
                                }))
                              }
                              className="inline-flex items-center gap-1.5 text-text-muted hover:text-text-primary font-medium"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-accent" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                              Input Schema
                              {tool.inputSchema?.properties && (
                                <span className="text-[11px] text-text-muted">
                                  ({Object.keys(tool.inputSchema.properties).length} arguments)
                                </span>
                              )}
                            </button>

                            {isExpanded && (
                              <button
                                onClick={() => handleCopySchema(tool.name, tool.inputSchema)}
                                className="inline-flex items-center gap-1 text-[11px] text-text-muted hover:text-text-primary"
                              >
                                {isCopied ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span className="text-emerald-400">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy JSON</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          {/* Collapsible Schema Viewer */}
                          {isExpanded && (
                            <div className="p-4 bg-zinc-950 border-t border-border-subtle text-xs font-mono overflow-x-auto text-emerald-400 select-all max-h-60 overflow-y-auto">
                              <pre className="text-[11px] leading-snug">
                                {JSON.stringify(tool.inputSchema, null, 2)}
                              </pre>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Connection Logs */}
            {inspectTab === 'logs' && (
              <div className="flex-1 flex flex-col min-h-0 p-5 overflow-hidden">
                <div className="flex items-center justify-between gap-3 mb-3 shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-text-muted">Filter Level:</span>
                    <select
                      value={logFilterLevel}
                      onChange={(e) => setLogFilterLevel(e.target.value)}
                      className="py-1 px-2.5 text-xs rounded-lg bg-surface-2 text-text-primary border border-border-subtle"
                    >
                      <option value="all">All Levels</option>
                      <option value="info">INFO</option>
                      <option value="warn">WARN</option>
                      <option value="error">ERROR</option>
                      <option value="debug">DEBUG</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs text-text-muted cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={logAutoScroll}
                        onChange={(e) => setLogAutoScroll(e.target.checked)}
                        className="rounded border-border-subtle text-accent focus:ring-accent"
                      />
                      Auto-scroll
                    </label>

                    <button
                      onClick={() => setInspectLogs([])}
                      className="px-2.5 py-1 text-xs rounded-lg bg-surface-2 hover:bg-surface-3 text-text-muted hover:text-text-primary transition"
                    >
                      Clear Display
                    </button>
                  </div>
                </div>

                <div
                  ref={logContainerRef}
                  className="flex-1 rounded-xl bg-zinc-950 border border-zinc-800 p-4 font-mono text-[11px] overflow-y-auto space-y-1"
                >
                  {filteredInspectLogs.length === 0 ? (
                    <div className="text-zinc-600 text-center py-10">No logs captured yet.</div>
                  ) : (
                    filteredInspectLogs.map((log, i) => {
                      const levelUpper = log.level.toUpperCase();
                      const levelColor =
                        levelUpper === 'ERROR'
                          ? 'text-rose-400 bg-rose-500/10'
                          : levelUpper === 'WARN'
                          ? 'text-amber-400 bg-amber-500/10'
                          : levelUpper === 'DEBUG'
                          ? 'text-zinc-500 bg-zinc-800/40'
                          : 'text-cyan-400 bg-cyan-500/10';

                      return (
                        <div key={i} className="flex items-start gap-2 leading-tight">
                          <span className="text-zinc-600 shrink-0">
                            {new Date(log.timestamp).toLocaleTimeString([], { hour12: false })}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-bold shrink-0 ${levelColor}`}
                          >
                            {levelUpper}
                          </span>
                          <span className="text-zinc-300 break-all whitespace-pre-wrap flex-1">
                            {log.message}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Tab 3: Configuration Summary */}
            {inspectTab === 'config' && (
              <div className="flex-1 p-6 overflow-y-auto space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-surface-2 border border-border-subtle">
                    <span className="text-xs text-text-muted">Transport</span>
                    <p className="text-xs font-bold text-text-primary mt-1 uppercase">
                      {inspectServer.transport}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-surface-2 border border-border-subtle">
                    <span className="text-xs text-text-muted">Timeout</span>
                    <p className="text-xs font-bold text-text-primary mt-1 font-mono">
                      {inspectServer.timeoutMs || 30000} ms
                    </p>
                  </div>
                </div>

                {inspectServer.transport === 'stdio' ? (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-surface-2 border border-border-subtle">
                      <span className="text-xs text-text-muted">Command & Arguments</span>
                      <p className="text-xs font-mono text-text-primary mt-1">
                        <span className="text-accent">{inspectServer.command}</span>{' '}
                        {Array.isArray(inspectServer.args) ? inspectServer.args.join(' ') : ''}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-surface-2 border border-border-subtle">
                      <span className="text-xs text-text-muted">Working Directory</span>
                      <p className="text-xs font-mono text-text-primary mt-1">
                        {inspectServer.cwd || 'Default (project root)'}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-surface-2 border border-border-subtle">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs text-text-muted">Environment Variables</span>
                        <button
                          onClick={() => handleOpenEditModal(inspectServer)}
                          className="text-xs text-accent hover:underline flex items-center gap-1 font-medium"
                        >
                          <Settings2 className="w-3.5 h-3.5" />
                          Configure Variables
                        </button>
                      </div>
                      {inspectServer.env && Object.keys(inspectServer.env).length > 0 ? (
                        <div className="space-y-1">
                          {Object.entries(inspectServer.env).map(([k, v]) => (
                            <div key={k} className="flex items-center gap-2 font-mono text-xs">
                              <span className="text-text-secondary">{k}=</span>
                              <span className="text-text-muted">{String(v)}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-text-muted italic">
                          No environment variables set. Click "Configure Variables" to add Jira domain, tokens, or credentials.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-surface-2 border border-border-subtle">
                      <span className="text-xs text-text-muted">Endpoint URL</span>
                      <p className="text-xs font-mono text-info mt-1">{inspectServer.url}</p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-surface-2 border border-border-subtle">
                      <span className="text-xs text-text-muted">Authentication</span>
                      <p className="text-xs font-mono text-text-primary mt-1 uppercase">
                        {inspectServer.authType || 'none'}
                        {inspectServer.hasAuthToken && ' (Token configured)'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          UNINSTALL CONFIRMATION MODAL
      ========================================================================= */}
      {serverToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-2xl bg-surface-1 border border-border-subtle shadow-2xl p-6">
            <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 mx-auto mb-4">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-center text-text-primary">
              Uninstall MCP Integration?
            </h3>
            <p className="text-xs text-center text-text-muted mt-1.5 leading-relaxed">
              Are you sure you want to uninstall <span className="font-semibold text-text-primary">"{serverToDelete.name}"</span>?
              Its process will be terminated and all integration configurations removed.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setServerToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-medium rounded-lg text-text-secondary hover:text-text-primary transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteServer}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-500 text-white transition disabled:opacity-50"
              >
                {isDeleting ? 'Uninstalling...' : 'Uninstall'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MCP SERVER CONFIGURATION & MANUAL MODAL
      ========================================================================= */}
      {isManualModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-2xl rounded-2xl bg-surface-1 border border-border-subtle shadow-2xl overflow-hidden my-8">
            <div className="p-5 border-b border-border-subtle flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center text-accent">
                  <Terminal className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-text-primary">
                    {editingServerId ? `Configure ${formName || 'MCP Server'}` : 'Manual MCP Server Configuration'}
                  </h3>
                  <p className="text-xs text-text-muted">
                    {editingServerId
                      ? 'Update command, arguments, and environment variables'
                      : 'Configure custom private scripts or non-registry MCP transports'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsManualModalOpen(false);
                  setEditingServerId(null);
                }}
                className="p-1.5 text-text-muted hover:text-text-primary rounded-lg hover:bg-surface-2 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setFormTransport('stdio')}
                  className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition ${
                    formTransport === 'stdio'
                      ? 'border-accent bg-accent/10'
                      : 'border-border-subtle bg-surface-2'
                  }`}
                >
                  <Terminal className="w-4 h-4 text-accent mt-0.5" />
                  <div>
                    <div className="text-xs font-bold text-text-primary">STDIO Process</div>
                    <div className="text-[11px] text-text-muted">Local CLI command</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFormTransport('http')}
                  className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition ${
                    formTransport === 'http'
                      ? 'border-accent bg-accent/10'
                      : 'border-border-subtle bg-surface-2'
                  }`}
                >
                  <Globe className="w-4 h-4 text-accent mt-0.5" />
                  <div>
                    <div className="text-xs font-bold text-text-primary">Streamable HTTP</div>
                    <div className="text-[11px] text-text-muted">HTTP Stream URL</div>
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Server Name *</label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Custom MCP Server"
                    className="w-full px-3 py-2 text-xs rounded-lg bg-surface-2 text-text-primary border border-border-subtle"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Timeout (ms)</label>
                  <input
                    type="number"
                    value={formTimeoutMs}
                    onChange={(e) => setFormTimeoutMs(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-surface-2 text-text-primary border border-border-subtle font-mono"
                  />
                </div>
              </div>

              {formTransport === 'stdio' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-text-secondary mb-1">Command *</label>
                      <input
                        type="text"
                        value={formCommand}
                        onChange={(e) => setFormCommand(e.target.value)}
                        placeholder="node, npx, python, uvx"
                        className="w-full px-3 py-2 text-xs rounded-lg bg-surface-2 text-text-primary border border-border-subtle font-mono"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-text-secondary mb-1">Arguments</label>
                      <input
                        type="text"
                        value={formArgs}
                        onChange={(e) => setFormArgs(e.target.value)}
                        placeholder="mcparmory-atlassian-jira"
                        className="w-full px-3 py-2 text-xs rounded-lg bg-surface-2 text-text-primary border border-border-subtle font-mono"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Endpoint URL *</label>
                  <input
                    type="url"
                    value={formUrl}
                    onChange={(e) => setFormUrl(e.target.value)}
                    placeholder="http://127.0.0.1:8000/mcp"
                    className="w-full px-3 py-2 text-xs rounded-lg bg-surface-2 text-text-primary border border-border-subtle font-mono"
                  />
                </div>
              )}

              {/* Environment Variables Editor */}
              <div className="space-y-2 pt-3 border-t border-border-subtle">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-medium text-text-secondary">
                      Environment Variables
                    </label>
                    <p className="text-[11px] text-text-muted">
                      Authentication tokens, passwords, and service URLs
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormEnvRows((prev) => [...prev, { key: '', value: '' }])}
                    className="text-xs text-accent hover:underline flex items-center gap-1 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Variable
                  </button>
                </div>

                {formName === 'atlassian-jira' && (
                  <div className="p-2.5 rounded-lg bg-accent/5 border border-accent/20 text-xs space-y-1.5">
                    <span className="font-semibold text-accent text-[11px]">Recommended for Jira Cloud:</span>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {['SERVER_YOUR_DOMAIN', 'BASIC_AUTH_USERNAME', 'BASIC_AUTH_PASSWORD'].map((varName) => {
                        const exists = formEnvRows.some((r) => r.key === varName);
                        if (exists) return null;
                        return (
                          <button
                            key={varName}
                            type="button"
                            onClick={() => setFormEnvRows((prev) => [...prev, { key: varName, value: '' }])}
                            className="text-[11px] px-2 py-0.5 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary font-mono border border-border-subtle transition"
                          >
                            + {varName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {formEnvRows.length === 0 ? (
                  <div className="p-3 text-center text-xs text-text-muted bg-surface-2 rounded-lg border border-dashed border-border-subtle">
                    No environment variables configured.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {formEnvRows.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={row.key}
                          onChange={(e) => {
                            const next = [...formEnvRows];
                            next[idx] = { ...next[idx], key: e.target.value };
                            setFormEnvRows(next);
                          }}
                          placeholder="VARIABLE_NAME"
                          className="flex-1 px-3 py-1.5 text-xs rounded-lg bg-surface-2 text-text-primary border border-border-subtle font-mono"
                        />
                        <span className="text-text-muted font-mono">=</span>
                        <input
                          type={row.key.toLowerCase().includes('password') || row.key.toLowerCase().includes('token') || row.key.toLowerCase().includes('secret') ? 'password' : 'text'}
                          value={row.value}
                          onChange={(e) => {
                            const next = [...formEnvRows];
                            next[idx] = { ...next[idx], value: e.target.value };
                            setFormEnvRows(next);
                          }}
                          placeholder="value"
                          className="flex-1 px-3 py-1.5 text-xs rounded-lg bg-surface-2 text-text-primary border border-border-subtle font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setFormEnvRows((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="p-1.5 text-text-muted hover:text-rose-400 rounded transition"
                          title="Remove variable"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 bg-surface-2 border-t border-border-subtle flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIsManualModalOpen(false);
                  setEditingServerId(null);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg text-text-secondary hover:text-text-primary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!formName.trim()) return toast('Server name required', 'error');
                  try {
                    const argsArray = formArgs.trim() ? formArgs.trim().split(/\s+/) : [];
                    const envObj: Record<string, string> = {};
                    for (const r of formEnvRows) {
                      if (r.key.trim()) {
                        envObj[r.key.trim()] = r.value;
                      }
                    }

                    if (editingServerId) {
                      await api.updateMcpServer(editingServerId, {
                        name: formName.trim(),
                        transport: formTransport,
                        timeoutMs: formTimeoutMs,
                        command: formTransport === 'stdio' ? formCommand.trim() : undefined,
                        args: formTransport === 'stdio' ? argsArray : undefined,
                        url: formTransport === 'http' ? formUrl.trim() : undefined,
                        env: envObj,
                      });
                      toast('Server configuration updated', 'success');
                    } else {
                      await api.createMcpServer({
                        name: formName.trim(),
                        transport: formTransport,
                        timeoutMs: formTimeoutMs,
                        command: formTransport === 'stdio' ? formCommand.trim() : undefined,
                        args: formTransport === 'stdio' ? argsArray : undefined,
                        url: formTransport === 'http' ? formUrl.trim() : undefined,
                        env: envObj,
                        enabled: true,
                      });
                      toast('Manual server created', 'success');
                    }

                    setIsManualModalOpen(false);
                    setEditingServerId(null);
                    await loadInstalledServers(true);
                  } catch (err: any) {
                    toast(err.message || 'Operation failed', 'error');
                  }
                }}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-accent hover:bg-accent-hover text-white transition shadow-sm"
              >
                {editingServerId ? 'Save Configuration' : 'Save Server'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
