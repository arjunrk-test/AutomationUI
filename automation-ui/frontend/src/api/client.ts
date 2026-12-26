import {
  TestDiscoveryResponse,
  BrowserConfig,
  Suite,
  Execution,
  ReportItem,
  HistoryResponse,
  RunLogsResponse,
  SettingsResponse,
  ProjectSettings,
  EnvVariableItem,
  EnvVariablesResponse,
  EditorInfo,
  EditorsResponse,
  TestFileContent,
  TestFileSaveResult,
  TestFileCreateResult,
  TestTemplate,
  GitStatusResponse,
  GitDiffResponse,
  UtilitiesResponse,
  UtilityContent,
  AddUtilityPayload,
  AddUtilityResult,
  AdHocExecutionPayload,
  AdHocExecutionResponse,
  CodeGenLaunchPayload,
  CodeGenStatusResponse,
  ApiFlow,
  ApiFlowsResponse,
  AvailableStepsResponse,
  AuditLogResponse,
  JenkinsConfig,
  JenkinsConnectionResult,
  JenkinsJobsResponse,
  JenkinsBuildsResponse,
  JenkinsPipelineResponse,
  CiSimulation,
  CiSimulationStatusResponse,
  UploadedFileItem,
  FilesListResponse,
  FilePreviewResponse,
  McpServerConfig,
  McpTool,
  McpLogEntry,
  McpServersSummaryResponse,
  McpServerDetailsResponse,
  McpConnectionResult,
  MarketplaceCategory,
  MarketplaceServerCard,
  MarketplaceSearchResponse,
  MarketplaceInstallPayload,
  MarketplaceInstallResponse,
  AgentCliInfo,
  AgentMcpServer,
  AgentSessionLaunchResponse,
  AgentSessionInfo,
} from '../types';

const BASE_URL = '/api';

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${url}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  });

  if (!res.ok) {
    let errorMsg = `HTTP Error ${res.status}`;
    let errorData: any = null;
    try {
      errorData = await res.json();
      if (errorData.error) errorMsg = errorData.error;
    } catch {}
    const err: any = new Error(errorMsg);
    err.status = res.status;
    if (errorData) {
      Object.assign(err, errorData);
    }
    throw err;
  }

  return res.json();
}

export const api = {
  // Health
  getHealth: () =>
    fetchJson<{
      status: string;
      app: string;
      frameworkRoot: string;
      projectName?: string;
      machineName?: string;
      hostname?: string;
      username?: string;
      platform?: string;
    }>('/health'),

  // Tests
  getTests: () => fetchJson<TestDiscoveryResponse>('/tests'),

  // Browser Config
  getBrowserConfig: () => fetchJson<BrowserConfig>('/config/browsers'),
  updateBrowserConfig: (config: { defaultBrowsers: string[]; tests: Record<string, string[]> }) =>
    fetchJson<{ success: boolean; config: BrowserConfig }>('/config/browsers', {
      method: 'PUT',
      body: JSON.stringify(config),
    }),

  // Suites
  getSuites: () => fetchJson<{ suites: Suite[] }>('/suites'),
  getSuite: (name: string) => fetchJson<{ suite: Suite }>(`/suites/${encodeURIComponent(name)}`),
  createSuite: (name: string, data: Partial<Suite>) =>
    fetchJson<{ success: boolean; suite: Suite }>('/suites', {
      method: 'POST',
      body: JSON.stringify({ name, data }),
    }),
  updateSuite: (name: string, data: Partial<Suite>) =>
    fetchJson<{ success: boolean; suite: Suite }>(`/suites/${encodeURIComponent(name)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteSuite: (name: string) =>
    fetchJson<{ success: boolean; deleted: string }>(`/suites/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    }),

  // Executions
  getExecutions: () => fetchJson<{ active: Execution | null; recent: Execution[] }>('/executions'),
  startExecution: (payload: {
    suites?: string[];
    runAll?: boolean;
    headed?: boolean;
    noEmail?: boolean;
    emailDryRun?: boolean;
    noTeams?: boolean;
    teamsDryRun?: boolean;
    browser?: string | null;
    grep?: string | null;
  }) =>
    fetchJson<Execution>('/executions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getExecution: (id: string) => fetchJson<Execution>(`/executions/${encodeURIComponent(id)}`),
  cancelExecution: (id: string) =>
    fetchJson<{ success: boolean; message: string }>(`/executions/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
    }),
  startAdHocExecution: (payload: AdHocExecutionPayload) =>
    fetchJson<AdHocExecutionResponse>('/executions/ad-hoc', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Reports
  getReports: () => fetchJson<{ reports: ReportItem[] }>('/reports'),

  // History & Run Logs
  getHistory: () => fetchJson<HistoryResponse>('/history'),
  getRunLogs: (runId: string) =>
    fetchJson<RunLogsResponse>(`/history/${encodeURIComponent(runId)}/logs`),

  // Settings
  getSettings: () => fetchJson<SettingsResponse>('/settings'),
  updateSettings: (updates: Partial<ProjectSettings>) =>
    fetchJson<{ success: boolean; project: ProjectSettings }>('/settings', {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),
  getEnvVariables: () => fetchJson<EnvVariablesResponse>('/settings/env'),
  saveEnvVariable: (data: { key: string; value: string; originalKey?: string }) =>
    fetchJson<{ success: boolean; variable: EnvVariableItem; message: string }>('/settings/env', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  deleteEnvVariable: (key: string) =>
    fetchJson<{ success: boolean; key: string }>('/settings/env/' + encodeURIComponent(key), {
      method: 'DELETE',
    }),

  // Test Files & Authoring
  getTestTemplates: () => fetchJson<{ templates: TestTemplate[] }>('/test-files/templates'),
  readTestFile: (file: string) => fetchJson<TestFileContent>(`/test-files/read?file=${encodeURIComponent(file)}`),
  saveTestFile: (file: string, content: string, expectedHash?: string) =>
    fetchJson<TestFileSaveResult>('/test-files/save', {
      method: 'POST',
      body: JSON.stringify({ file, content, expectedHash }),
    }),
  createTestFile: (fileName: string, destinationSubdir?: string, templateId?: string) =>
    fetchJson<TestFileCreateResult>('/test-files/create', {
      method: 'POST',
      body: JSON.stringify({ fileName, destinationSubdir, templateId }),
    }),

  // External Editors
  getEditors: () => fetchJson<EditorsResponse>('/editors'),
  launchEditor: (editorId: string, file: string, line?: number, column?: number, customPath?: string) =>
    fetchJson<{ success: boolean; message?: string }>('/editors/launch', {
      method: 'POST',
      body: JSON.stringify({ editorId, file, line, column, customPath }),
    }),
  setDefaultEditor: (editorId: string) =>
    fetchJson<{ success: boolean; defaultEditor: string }>('/editors/default', {
      method: 'PUT',
      body: JSON.stringify({ editorId }),
    }),

  // Git Integration
  getGitStatus: () => fetchJson<GitStatusResponse>('/git/status'),
  getGitDiff: (file: string) => fetchJson<GitDiffResponse>(`/git/diff?file=${encodeURIComponent(file)}`),
  commitFiles: (files: string[], message: string) =>
    fetchJson<{ success: boolean; commitHash?: string; files: string[] }>('/git/commit', {
      method: 'POST',
      body: JSON.stringify({ files, message }),
    }),

  // Framework Utilities & Locators
  getUtilities: () => fetchJson<UtilitiesResponse>('/utilities'),
  readUtilityFile: (file: string) => fetchJson<UtilityContent>(`/utilities/read?file=${encodeURIComponent(file)}`),
  saveUtilityFile: (file: string, content: string, expectedHash?: string) =>
    fetchJson<TestFileSaveResult>('/utilities/save', {
      method: 'POST',
      body: JSON.stringify({ file, content, expectedHash }),
    }),
  addUtilityItem: (payload: AddUtilityPayload) =>
    fetchJson<AddUtilityResult>('/utilities/add', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Playwright CodeGen & Flow Recorder
  launchCodeGen: (payload: CodeGenLaunchPayload = {}) =>
    fetchJson<CodeGenStatusResponse>('/codegen/launch', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCodeGenStatus: () => fetchJson<CodeGenStatusResponse>('/codegen/status'),
  stopCodeGen: () =>
    fetchJson<{ success: boolean; message: string }>('/codegen/stop', {
      method: 'POST',
    }),

  // API Flows Studio
  getApiFlows: () => fetchJson<ApiFlowsResponse>('/api-flows'),
  getApiFlowSteps: () => fetchJson<AvailableStepsResponse>('/api-flows/steps'),
  getApiFlow: (fileName: string) =>
    fetchJson<{ fileName: string; content: string; flow: ApiFlow; mtime: string }>(
      `/api-flows/${encodeURIComponent(fileName)}`
    ),
  saveApiFlow: (fileName: string, flowData: Partial<ApiFlow>) =>
    fetchJson<{ success: boolean; fileName: string; name: string }>('/api-flows', {
      method: 'POST',
      body: JSON.stringify({ fileName, flowData }),
    }),
  runApiFlow: (fileName: string, headed = false) =>
    fetchJson<AdHocExecutionResponse>(`/api-flows/${encodeURIComponent(fileName)}/run`, {
      method: 'POST',
      body: JSON.stringify({ headed }),
    }),

  // File Change Audit Logs
  getAuditLogs: () => fetchJson<AuditLogResponse>('/audit-logs'),
  clearAuditLogs: () =>
    fetchJson<{ success: boolean }>('/audit-logs', {
      method: 'DELETE',
    }),

  // CI & Jenkins Studio
  getJenkinsConfig: () => fetchJson<JenkinsConfig>('/jenkins/config'),
  saveJenkinsConfig: (config: Partial<JenkinsConfig> & { apiToken?: string; clearToken?: boolean }) =>
    fetchJson<JenkinsConfig>('/jenkins/config', {
      method: 'POST',
      body: JSON.stringify(config),
    }),
  testJenkinsConnection: (override?: Partial<JenkinsConfig>) =>
    fetchJson<JenkinsConnectionResult>('/jenkins/test-connection', {
      method: 'POST',
      body: JSON.stringify(override || {}),
    }),
  getJenkinsJobs: () => fetchJson<JenkinsJobsResponse>('/jenkins/jobs'),
  getJenkinsBuilds: (job?: string) =>
    fetchJson<JenkinsBuildsResponse>(`/jenkins/builds${job ? `?job=${encodeURIComponent(job)}` : ''}`),
  triggerJenkinsBuild: (params: Record<string, any> = {}) =>
    fetchJson<{ success: boolean; job: string; queueUrl: string; message: string }>('/jenkins/build', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  getJenkinsConsoleLog: (buildNumber: number | string, job?: string) =>
    fetchJson<{ job: string; buildNumber: string | number; log: string }>(
      `/jenkins/builds/${encodeURIComponent(String(buildNumber))}/console${job ? `?job=${encodeURIComponent(job)}` : ''}`
    ),
  getJenkinsPipeline: () => fetchJson<JenkinsPipelineResponse>('/jenkins/pipeline'),
  saveJenkinsPipeline: (content: string) =>
    fetchJson<JenkinsPipelineResponse>('/jenkins/pipeline', {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),
  runCiSimulation: (suiteName: string = 'smoke') =>
    fetchJson<CiSimulation>('/jenkins/simulate', {
      method: 'POST',
      body: JSON.stringify({ suiteName }),
    }),
  getCiSimulationStatus: () => fetchJson<CiSimulationStatusResponse>('/jenkins/simulate/status'),
  subscribeCiSimulation: (
    onLog: (data: any) => void,
    onStage: (data: any) => void,
    onComplete: (data: any) => void
  ) => {
    const eventSource = new EventSource(`${BASE_URL}/jenkins/simulate/events`);
    eventSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.type === 'log') onLog(parsed);
        else if (parsed.type === 'stage') onStage(parsed);
        else if (parsed.type === 'complete') onComplete(parsed);
      } catch {}
    };
    return () => eventSource.close();
  },

  // Live SSE Subscription
  subscribeExecution: (
    id: string,
    onLog: (data: any) => void,
    onComplete: (data: any) => void,
    onError?: (err: any) => void
  ) => {
    const eventSource = new EventSource(`${BASE_URL}/executions/${encodeURIComponent(id)}/events`);

    eventSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.type === 'log') {
          onLog(parsed);
        } else if (parsed.type === 'initial') {
          if (Array.isArray(parsed.logs)) {
            parsed.logs.forEach(onLog);
          }
        } else if (parsed.type === 'completed') {
          onComplete(parsed);
          eventSource.close();
        }
      } catch (err) {
        if (onError) onError(err);
      }
    };

    eventSource.onerror = (err) => {
      if (onError) onError(err);
    };

    return () => {
      eventSource.close();
    };
  },

  // Comparison Templates
  getComparisonTemplates: () =>
    fetchJson<{ templates: Array<{ name: string; sizeBytes: number; mtime: string }> }>('/comparison/templates'),
  getComparisonTemplateContent: (fileName: string) =>
    fetchJson<{ name: string; content: string }>(`/comparison/templates/${encodeURIComponent(fileName)}`),
  // PDF Comparison API
  getPdfTemplates: () =>
    fetchJson<{ templates: Array<{ name: string; sizeBytes: number; formattedSize: string; mtime: string }> }>(
      '/comparison/pdf/templates'
    ),
  runPdfComparison: async (formData: FormData) => {
    const res = await fetch('/api/comparison/pdf/run', {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || 'PDF comparison failed');
    }
    return res.json() as Promise<{ sessionId: string; result: any }>;
  },
  getPdfDiffImageUrl: (sessionId: string, page: number) =>
    `/api/comparison/pdf/diff-image/${encodeURIComponent(sessionId)}/${page}`,
  // Screenshot & Image Comparison API
  getImageTemplates: () =>
    fetchJson<{ templates: Array<{ name: string; extension: string; sizeBytes: number; formattedSize: string; mtime: string }> }>(
      '/comparison/image/templates'
    ),
  runImageComparison: async (formData: FormData) => {
    const res = await fetch('/api/comparison/image/run', {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || 'Image comparison failed');
    }
    return res.json() as Promise<{ sessionId: string; result: any }>;
  },
  getImageDiffUrl: (sessionId: string) =>
    `/api/comparison/image/diff-image/${encodeURIComponent(sessionId)}`,
  // Excel & CSV Spreadsheet Comparison API
  getExcelTemplates: () =>
    fetchJson<{ templates: Array<{ name: string; extension: string; sizeBytes: number; formattedSize: string; mtime: string }> }>(
      '/comparison/excel/templates'
    ),
  runExcelComparison: async (formData: FormData) => {
    const res = await fetch('/api/comparison/excel/run', {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || 'Excel comparison failed');
    }
    return res.json() as Promise<{ sessionId: string; result: any }>;
  },
  // Word / DOCX Comparison API
  getWordTemplates: () =>
    fetchJson<{ templates: Array<{ name: string; extension: string; sizeBytes: number; formattedSize: string; mtime: string }> }>(
      '/comparison/word/templates'
    ),
  runWordComparison: async (formData: FormData) => {
    const res = await fetch('/api/comparison/word/run', {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || 'Word document comparison failed');
    }
    return res.json() as Promise<{ sessionId: string; result: any }>;
  },
  // File Uploads & Multi-Format Vault
  getUploadedFiles: () =>
    fetchJson<FilesListResponse>('/files'),
  getFilePreview: (fileName: string) =>
    fetchJson<FilePreviewResponse>(`/files/preview/${encodeURIComponent(fileName)}`),
  uploadFiles: async (files: File[]) => {
    const formData = new FormData();
    files.forEach((f) => formData.append('files', f));
    const res = await fetch(`/api/files/upload`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Upload failed' }));
      throw new Error(err.error || 'Failed to upload files');
    }
    return res.json() as Promise<{ success: boolean; count: number; files: any[] }>;
  },
  deleteUploadedFile: (fileName: string) =>
    fetchJson<{ success: boolean; deleted: string }>(`/files/${encodeURIComponent(fileName)}`, {
      method: 'DELETE',
    }),
  openFileInDesktop: (fileName: string) =>
    fetchJson<{ success: boolean; message: string; file: string }>(
      `/files/open-desktop/${encodeURIComponent(fileName)}`,
      {
        method: 'POST',
      }
    ),
  getFileRawUrl: (fileName: string) => `/api/files/raw/${encodeURIComponent(fileName)}`,
  getFileDownloadUrl: (fileName: string) => `/api/files/download/${encodeURIComponent(fileName)}`,
  // Terminal API & WebSocket Helper
  getTerminalInfo: () =>
    fetchJson<{ defaultRoot: string; shell: string; activeSessions: any[] }>('/terminal/info'),
  getTerminalSessions: () =>
    fetchJson<{ sessions: any[]; defaultRoot: string }>('/terminal/sessions'),
  getTerminalWsUrl: () => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/api/terminal/ws`;
  },
  // System Management & Machine Info
  getSystemInfo: () =>
    fetchJson<{
      machineName: string;
      hostname: string;
      username: string;
      platform: string;
      arch: string;
      nodeVersion: string;
      playwrightVersion: string;
      frameworkRoot: string;
      uptime?: number;
    }>('/system/info'),
  stopServices: () =>
    fetchJson<{
      success: boolean;
      message: string;
      machineName: string;
      username?: string;
      script?: string;
    }>('/system/stop', {
      method: 'POST',
    }),
  // God Mode (VS Code code-server)
  getGodModeStatus: () =>
    fetchJson<{
      available: boolean;
      running: boolean;
      port: number;
      host: string;
      url: string;
      rootDir: string;
      binaryPath: string | null;
      error?: string;
    }>('/god-mode/status'),
  startGodMode: () =>
    fetchJson<{
      success: boolean;
      running: boolean;
      alreadyRunning?: boolean;
      port: number;
      host: string;
      url: string;
      rootDir: string;
      pid?: number;
      error?: string;
    }>('/god-mode/start', {
      method: 'POST',
    }),
  stopGodMode: () =>
    fetchJson<{
      success: boolean;
      stopped: boolean;
      error?: string;
    }>('/god-mode/stop', {
      method: 'POST',
    }),
  // Model Context Protocol (MCP)
  getMcpServers: () =>
    fetchJson<McpServersSummaryResponse>('/mcp/servers'),
  getMcpServer: (id: string) =>
    fetchJson<McpServerDetailsResponse>(`/mcp/servers/${id}`),
  createMcpServer: (payload: Partial<McpServerConfig>) =>
    fetchJson<{ success: boolean; server: McpServerConfig }>('/mcp/servers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMcpServer: (id: string, payload: Partial<McpServerConfig>) =>
    fetchJson<{ success: boolean; server: McpServerConfig }>(`/mcp/servers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteMcpServer: (id: string) =>
    fetchJson<{ success: boolean; message: string }>(`/mcp/servers/${id}`, {
      method: 'DELETE',
    }),
  connectMcpServer: (id: string) =>
    fetchJson<McpConnectionResult>(`/mcp/servers/${id}/connect`, {
      method: 'POST',
    }),
  disconnectMcpServer: (id: string) =>
    fetchJson<{ success: boolean; status: string }>(`/mcp/servers/${id}/disconnect`, {
      method: 'POST',
    }),
  reconnectMcpServer: (id: string) =>
    fetchJson<McpConnectionResult>(`/mcp/servers/${id}/reconnect`, {
      method: 'POST',
    }),
  testMcpServer: (payload: Partial<McpServerConfig>) =>
    fetchJson<{ success: boolean; tools?: McpTool[]; count?: number; latencyMs?: number; error?: string }>('/mcp/servers/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMcpServerTools: (id: string) =>
    fetchJson<{ serverId: string; count: number; tools: McpTool[] }>(`/mcp/servers/${id}/tools`),
  toggleMcpToolEnabled: (id: string, toolName: string, enabled: boolean) =>
    fetchJson<{ success: boolean; toolName: string; enabled: boolean }>(`/mcp/servers/${id}/tools/${encodeURIComponent(toolName)}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),
  getMcpServerLogs: (id: string, limit = 200) =>
    fetchJson<{ serverId: string; logs: McpLogEntry[] }>(`/mcp/servers/${id}/logs?limit=${limit}`),
  // MCP Marketplace
  getMarketplaceCategories: () =>
    fetchJson<{ categories: MarketplaceCategory[] }>('/mcp/marketplace/categories'),
  searchMarketplace: (params: { q?: string; category?: string; cursor?: string; limit?: number } = {}) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.category && params.category !== 'all') sp.set('category', params.category);
    if (params.cursor) sp.set('cursor', params.cursor);
    if (params.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return fetchJson<MarketplaceSearchResponse>(`/mcp/marketplace/search${qs ? `?${qs}` : ''}`);
  },
  getMarketplaceServerDetails: (serverName: string) =>
    fetchJson<MarketplaceServerCard>(`/mcp/marketplace/servers/${encodeURIComponent(serverName)}`),
  installMarketplaceServer: (payload: MarketplaceInstallPayload) =>
    fetchJson<MarketplaceInstallResponse>('/mcp/marketplace/install', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getInstalledServers: () =>
    fetchJson<McpServersSummaryResponse>('/mcp/installed'),

  // AI Agent Workspace APIs (Phase 3: Native AI CLI Integration)
  getAvailableAgents: (refresh = false) =>
    fetchJson<{ agents: AgentCliInfo[] }>(`/agents/available${refresh ? '?refresh=true' : ''}`),

  detectAgent: (agentId: string) =>
    fetchJson<AgentCliInfo>(`/agents/${agentId}/detect`, { method: 'POST' }),

  getAgentWorkspaces: () =>
    fetchJson<{ defaultWorkspace: string; currentWorkspace: string; recentWorkspaces: string[] }>('/agents/workspaces'),

  validateAgentWorkspace: (dirPath: string) =>
    fetchJson<{ valid: boolean; workspace: string; workspaces: any }>('/agents/workspaces', {
      method: 'POST',
      body: JSON.stringify({ path: dirPath }),
    }),

  getAvailableAgentMcp: () =>
    fetchJson<{ servers: AgentMcpServer[]; total: number }>('/agents/mcp/available'),

  previewAgentMcpSync: (agentId: string, workspaceDir?: string, selectedServerIds?: string[]) =>
    fetchJson<{
      agentId: string;
      workspaceDir: string;
      targetPath: string;
      previewConfig: any;
      preservedCount: number;
      syncedCount: number;
      incompatible: Array<{ server: any; reason: string }>;
    }>('/agents/mcp/preview', {
      method: 'POST',
      body: JSON.stringify({ agentId, workspaceDir, selectedServerIds }),
    }),

  launchAgentSession: (payload: {
    agentId: string;
    workspaceDir?: string;
    selectedServerIds?: string[];
    sessionName?: string;
    args?: string[];
    dangerouslySkipPermissions?: boolean;
    allowAllTools?: boolean;
    model?: string;
  }) =>
    fetchJson<AgentSessionLaunchResponse>(`/agents/${payload.agentId}/launch`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAgentSessions: () =>
    fetchJson<{ sessions: AgentSessionInfo[]; count: number }>('/agents/sessions'),

  getAgentSession: (sessionId: string) =>
    fetchJson<AgentSessionInfo>(`/agents/sessions/${sessionId}`),

  stopAgentSession: (sessionId: string) =>
    fetchJson<{ success: boolean }>(`/agents/sessions/${sessionId}/stop`, { method: 'POST' }),

  restartAgentSession: (sessionId: string) =>
    fetchJson<AgentSessionLaunchResponse>(`/agents/sessions/${sessionId}/restart`, { method: 'POST' }),

  closeAgentSession: (sessionId: string) =>
    fetchJson<{ success: boolean }>(`/agents/sessions/${sessionId}`, { method: 'DELETE' }),
};
