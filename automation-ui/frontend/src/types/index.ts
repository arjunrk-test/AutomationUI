export interface DiscoveredSpec {
  title: string;
  line: number;
  column: number;
  projects: string[];
  configuredBrowsers: string[];
  suites: string[];
}

export interface DiscoveredFile {
  file: string;
  name: string;
  suites: string[];
  testCount: number;
  tests: DiscoveredSpec[];
}

export interface TestDiscoveryResponse {
  testFiles: DiscoveredFile[];
  totalFiles: number;
  totalTests: number;
  supportedBrowsers: string[];
  defaultBrowsers: string[];
  suitesCount: number;
  listingError: string | null;
}

export interface BrowserConfig {
  defaultBrowsers: string[];
  tests: Record<string, string[]>;
  supportedBrowsers: string[];
}

export interface Suite {
  id: string;
  name: string;
  workers?: number | null;
  retries?: number | null;
  files: string[];
  tests: string[];
  teamsProject?: string | null;
  fileCount?: number;
  testCount?: number;
}

export interface ExecutionLog {
  stream: 'stdout' | 'stderr';
  line: string;
  time: string;
}

export interface Execution {
  id: string;
  status: 'running' | 'passed' | 'failed' | 'startup_failed' | 'cancelled' | 'error';
  suites: string[];
  options: {
    headed?: boolean;
    noEmail?: boolean;
    emailDryRun?: boolean;
    noTeams?: boolean;
    teamsDryRun?: boolean;
    browser?: string | null;
    grep?: string | null;
  };
  args: string[];
  startTime: string;
  endTime?: string | null;
  durationMs?: number | null;
  exitCode?: number | null;
  logs: ExecutionLog[];
  pid?: number;
  isCancelled?: boolean;
  errorSummary?: string | null;
}

export interface ReportItem {
  id: string;
  name: string;
  suiteName: string;
  modifiedTime: string | null;
  hasDashboard: boolean;
  hasHtmlReport: boolean;
  hasResultsXml: boolean;
  hasResultsJson: boolean;
  hasEmailHtml: boolean;
}

export interface HistoryRun {
  runId: string;
  executionId?: string;
  runNumber: number;
  status: 'passed' | 'failed' | 'partial' | 'error' | string;
  totals: {
    total: number;
    passed: number;
    failed: number;
    flaky: number;
    skipped: number;
  };
  suites: Array<{
    name: string;
    status: string;
    total: number;
    passed: number;
    failed: number;
    flaky: number;
    skipped: number;
    durationMs: number;
  }>;
  startTime: string;
  endTime: string;
  durationMs: number;
  environment?: string;
  hasLogs?: boolean;
  notifications?: {
    email?: string;
    teams?: string;
  };
}

export interface HistoryResponse {
  runs: HistoryRun[];
  totalRuns: number;
  passedRuns: number;
  failedRuns: number;
  passRate: number | null;
  latestRun: HistoryRun | null;
  availableSuites?: string[];
}

export interface RunLogsResponse {
  runId: string;
  executionId?: string;
  status: string;
  durationMs?: number;
  startTime?: string;
  logs: ExecutionLog[];
  isSynthetic?: boolean;
}

export interface ProjectSettings {
  projectName?: string;
  description?: string;
  team?: string;
  environment?: string;
  applicationUrl?: string;
  email?: {
    enabled: boolean;
    sendOn: string;
    from: string;
    to: string[];
    cc: string[];
    bcc: string[];
    subjectPrefix: string;
    charts: boolean;
    attachReports: boolean;
    smtp?: {
      host: string;
      port: number;
      secure: boolean;
    };
  };
  teams?: {
    enabled: boolean;
    project: string;
    historySize: number;
  };
}

export interface SecretsStatus {
  exists: boolean;
  variables: Record<string, { isConfigured: boolean }>;
}

export interface EnvVariableItem {
  key: string;
  value: string;
  isConfigured: boolean;
  comment?: string;
}

export interface EnvVariablesResponse {
  exists: boolean;
  variables: EnvVariableItem[];
  error?: string;
}

export interface SettingsResponse {
  project: ProjectSettings;
  secretsStatus: SecretsStatus;
}

export interface EditorInfo {
  id: string;
  name: string;
  executable: string | null;
  available: boolean;
  isDefault: boolean;
}

export interface EditorsResponse {
  editors: EditorInfo[];
  defaultEditor: string | null;
}

export interface TestFileContent {
  file: string;
  fullPath: string;
  content: string;
  hash: string;
  mtime: string;
  sizeBytes: number;
  lines: number;
}

export interface TestFileSaveResult {
  success: boolean;
  file: string;
  hash: string;
  mtime: string;
  sizeBytes: number;
  lines: number;
  conflict?: boolean;
  currentContent?: string;
  currentHash?: string;
}

export interface TestFileCreateResult {
  success: boolean;
  file: string;
  fullPath: string;
  templateId: string;
  content: string;
  hash: string;
  lines: number;
}

export interface TestTemplate {
  id: string;
  name: string;
  description: string;
}

export interface GitStatusItem {
  path: string;
  code: string;
  status: 'modified' | 'added' | 'deleted' | 'untracked' | 'renamed' | 'unknown';
  isTestFile: boolean;
}

export interface GitStatusResponse {
  isRepo: boolean;
  branch: string;
  files: GitStatusItem[];
  clean: boolean;
  error?: string;
}

export interface GitDiffResponse {
  file: string;
  diff: string;
  clean?: boolean;
}

export interface UtilityItem {
  name: string;
  type: 'locator' | 'action' | 'constant' | 'url';
  file: string;
  line: number;
  category: string;
  expression?: string;
  signature?: string;
  description?: string;
  value?: string;
  snippet: string;
  fillSnippet?: string;
}

export interface UtilityFile {
  file: string;
  name: string;
  sizeBytes: number;
  lines: number;
  category: string;
  mtime: string;
  itemsCount: number;
  items: UtilityItem[];
}

export interface UtilitiesResponse {
  files: UtilityFile[];
  totalFiles: number;
  totalLocators: number;
  totalActions: number;
  totalConstants: number;
}

export interface UtilityContent {
  file: string;
  fullPath: string;
  content: string;
  hash: string;
  mtime: string;
  sizeBytes: number;
  lines: number;
}

export interface AddUtilityPayload {
  itemType: 'locator' | 'action' | 'constant' | 'url';
  name: string;
  category?: string;
  expression?: string;
  params?: string | string[];
  description?: string;
  body?: string;
  value?: any;
  pathValue?: string;
}

export interface AddUtilityResult {
  success: boolean;
  file: string;
  itemType: string;
  name: string;
  category?: string;
  snippet: string;
  signature?: string;
  value?: any;
}

// Feature 1: Ad-Hoc Execution
export interface AdHocExecutionPayload {
  specFile: string;
  testTitle?: string | null;
  headed?: boolean;
  browser?: string;
  trace?: boolean;
  debug?: boolean;
}

export interface AdHocExecutionResponse {
  id: string;
  status: 'running';
  type: 'ad-hoc';
  specFile: string;
  testTitle: string | null;
  startTime: string;
  browser: string;
}

// Feature 2: Playwright CodeGen
export interface CodeGenLaunchPayload {
  url?: string;
  browser?: 'chrome' | 'edge';
}

export interface CodeGenStatusResponse {
  running: boolean;
  pid: number | null;
  url: string | null;
  browser: string | null;
  startTime: string | null;
  alreadyRunning?: boolean;
  message?: string;
}

// Feature 3: API Flows
export interface ApiFlowStep {
  step: string;
  with?: Record<string, any>;
  expect?: Record<string, any>;
  save?: Record<string, string>;
  auth?: boolean;
}

export interface ApiFlow {
  fileName: string;
  name: string;
  tags: string[];
  stepsCount: number;
  steps: ApiFlowStep[];
  sizeBytes?: number;
  mtime?: string;
  parseError?: string;
}

export interface ApiFlowsResponse {
  flows: ApiFlow[];
  totalFlows: number;
}

export interface AvailableStep {
  name: string;
  file: string;
  method: string;
}

export interface AvailableStepsResponse {
  steps: AvailableStep[];
}

// File Change Audit Log
export interface AuditDiff {
  previous: string;
  current: string;
  patch: string;
  additions: number;
  deletions: number;
}

export interface AuditLogItem {
  id: string;
  timestamp: string;
  formattedDate: string;
  machineName: string;
  author: string;
  action: 'UPDATE' | 'CREATE' | 'DELETE';
  file: string;
  category: 'test' | 'utility' | 'suite' | 'browser-config' | 'settings' | 'api-flow';
  summary: string;
  diff?: AuditDiff;
  details: Record<string, any>;
}

export interface AuditLogResponse {
  machineName: string;
  currentUser: string;
  totalLogs: number;
  logs: AuditLogItem[];
}

// Jenkins & CI Studio
export interface JenkinsConfig {
  serverUrl: string;
  jobName: string;
  username: string;
  hasToken: boolean;
  crumbIssuer: boolean;
  defaultSuite: string;
  defaultBrowser: string;
  timeoutSec: number;
}

export interface JenkinsConnectionResult {
  ok: boolean;
  statusCode?: number;
  version?: string;
  serverUrl?: string;
  username?: string;
  hasCrumb?: boolean;
  serverInfo?: {
    nodeDescription: string;
    numExecutors: number;
    useSecurity: boolean;
    mode: string;
    jobsCount: number;
  };
  error?: string;
}

export interface JenkinsJobItem {
  name: string;
  url: string;
  color: string;
  description: string;
  buildable: boolean;
  inQueue: boolean;
  status: 'SUCCESS' | 'FAILURE' | 'BUILDING' | 'UNSTABLE' | 'DISABLED' | 'ABORTED' | 'NOT_BUILT' | 'IDLE' | 'UNKNOWN';
  lastBuild: {
    number: number;
    url: string;
    result: string;
    timestamp: number;
    durationMs: number;
    building: boolean;
  } | null;
}

export interface JenkinsJobsResponse {
  connected: boolean;
  serverUrl: string;
  defaultJob?: string;
  totalJobs: number;
  jobs: JenkinsJobItem[];
  error?: string;
}

export interface JenkinsBuildItem {
  jobName?: string;
  number: number;
  url: string;
  status: 'SUCCESS' | 'FAILURE' | 'UNSTABLE' | 'BUILDING' | 'ABORTED' | 'UNKNOWN';
  durationMs: number;
  timestamp: number;
  startTime: string;
  parameters: Record<string, any>;
}

export interface JenkinsBuildsResponse {
  connected: boolean;
  jobExists: boolean;
  jobName: string;
  serverUrl?: string;
  totalBuilds: number;
  builds: JenkinsBuildItem[];
  error?: string;
}

export interface JenkinsPipelineStage {
  id: string;
  name: string;
  commands: string[];
}

export interface JenkinsPipelineResponse {
  exists: boolean;
  content: string;
  stages: JenkinsPipelineStage[];
  mtime: string | null;
}

export interface CiSimulationStage {
  id: string;
  name: string;
  status: 'PENDING' | 'RUNNING' | 'PASSED' | 'FAILED';
  durationMs: number;
  logs: string[];
}

export interface CiSimulation {
  id: string;
  suiteName: string;
  startTime: string;
  completedTime?: string;
  status: 'RUNNING' | 'PASSED' | 'FAILED';
  currentStageIndex: number;
  stages: CiSimulationStage[];
  logs: string[];
  exitCode: number | null;
}

export interface CiSimulationStatusResponse {
  active: CiSimulation | null;
  history: CiSimulation[];
}


export type FileCategory = 'pdf' | 'excel' | 'csv' | 'image' | 'json' | 'text' | 'other';

export interface UploadedFileItem {
  name: string;
  ext: string;
  category: FileCategory;
  sizeBytes: number;
  formattedSize: string;
  mtime: string;
  createdAt: string;
}

export interface ExcelSheetData {
  name: string;
  totalRows: number;
  totalCols: number;
  headers: string[];
  rows: (string | number | boolean | null)[][];
  truncated: boolean;
}

export interface FilePreviewResponse {
  name: string;
  ext: string;
  category: FileCategory;
  sizeBytes: number;
  formattedSize: string;
  mtime: string;
  rawUrl: string;
  downloadUrl: string;
  rawText?: string;
  parsedJson?: any;
  isValidJson?: boolean;
  keyCount?: number;
  syntaxError?: string;
  sheetNames?: string[];
  sheets?: ExcelSheetData[];
  headers?: string[];
  rows?: (string | number | boolean | null)[][];
  totalRows?: number;
  totalCols?: number;
  lineCount?: number;
  error?: string;
}

export interface FilesListResponse {
  files: UploadedFileItem[];
}

// ---------------------------------------------------------------------------
// Model Context Protocol (MCP) Types
// ---------------------------------------------------------------------------

export type McpTransportType = 'stdio' | 'http';

export type McpConnectionStatus =
  | 'NOT_CONFIGURED'
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'ERROR';

export interface McpServerConfig {
  id: string;
  name: string;
  transport: McpTransportType;
  enabled: boolean;
  timeoutMs: number;
  // STDIO specific
  command?: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  // Streamable HTTP specific
  url?: string;
  authType?: 'none' | 'bearer' | 'custom';
  authToken?: string;
  hasAuthToken?: boolean;
  headers?: Record<string, string>;
  // Runtime status & metadata
  status?: McpConnectionStatus;
  error?: string | null;
  toolCount?: number;
  tools?: McpTool[];
  lastConnectedAt?: string | null;
  connectedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  toolPreferences?: Record<string, { enabled?: boolean; updatedAt?: string }>;
  marketplaceServerName?: string | null;
  installedFromMarketplace?: boolean;
  installedVersion?: string | null;
  installedAt?: string | null;
  repositoryUrl?: string | null;
  websiteUrl?: string | null;
}

export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, any>;
  enabled: boolean;
  annotations?: Record<string, any>;
}

export interface McpLogEntry {
  timestamp: string;
  level: string;
  message: string;
}

export interface McpServersSummaryResponse {
  totalServers: number;
  connected: number;
  disconnected: number;
  failed: number;
  totalTools: number;
  servers: McpServerConfig[];
}

export interface McpServerDetailsResponse extends McpServerConfig {
  tools: McpTool[];
}

export interface McpConnectionResult {
  success: boolean;
  status: McpConnectionStatus;
  tools?: McpTool[];
  toolsCount?: number;
  error?: string;
}

// ---------------------------------------------------------------------------
// Model Context Protocol (MCP) Marketplace Types
// ---------------------------------------------------------------------------

export interface MarketplaceCategory {
  id: string;
  label: string;
}

export interface MarketplaceAuthField {
  name: string;
  description: string;
  required: boolean;
  isSecret: boolean;
  default?: string;
}

export interface MarketplaceAuthRequirements {
  requiresAuth: boolean;
  fields: MarketplaceAuthField[];
}

export interface MarketplaceServerCard {
  name: string;
  title: string;
  description: string;
  publisher: string;
  version: string;
  transportType: 'stdio' | 'http' | 'both';
  category: string;
  repositoryUrl: string | null;
  websiteUrl: string | null;
  isInstalled: boolean;
  installedServerId: string | null;
  installedStatus: McpConnectionStatus | null;
  toolCount: number;
  packages: any[];
  remotes: any[];
  authRequirements: MarketplaceAuthRequirements;
}

export interface MarketplaceSearchResponse {
  servers: MarketplaceServerCard[];
  nextCursor: string | null;
  total: number;
}

export interface MarketplaceInstallPayload {
  serverName: string;
  version?: string;
  env?: Record<string, string>;
  authToken?: string;
  headers?: Record<string, string>;
  preferredStrategy?: 'auto' | 'npm' | 'pypi' | 'http';
}

export interface MarketplaceInstallResponse {
  success: boolean;
  server?: McpServerConfig;
  toolsCount?: number;
  tools?: McpTool[];
  message?: string;
  error?: string;
  requiresAuthCheck?: boolean;
}

// -------------------------------------------------------------
// Phase 3: Native AI CLI Integration (Claude Code & Antigravity)
// -------------------------------------------------------------

export interface AgentCliInfo {
  id: 'claude' | 'antigravity' | 'copilot' | 'ollama';
  name: string;
  executable: string;
  executableName: string;
  installed: boolean;
  executablePath: string | null;
  resolvedPath?: string | null;
  version: string | null;
  authStatus: 'Authenticated' | 'Not Authenticated' | 'Unknown';
  canLaunch: boolean;
  mcpConfigPath: string;
  lastCheckedAt: string;
  details?: string | null;
  error?: string | null;
}

export interface AgentMcpServer {
  id: string;
  name: string;
  transport: 'stdio' | 'http' | 'sse' | 'streamable-http';
  enabled: boolean;
  command: string | null;
  args: string[];
  url: string | null;
  installedAt?: string;
  claudeCompatible: boolean;
  antigravityCompatible: boolean;
  copilotCompatible?: boolean;
  ollamaCompatible?: boolean;
}

export interface AgentSessionLaunchResponse {
  sessionId: string;
  pid: number;
  agentId: 'claude' | 'antigravity' | 'copilot' | 'ollama';
  agentName: string;
  executablePath: string;
  workspaceDir: string;
  args?: string[];
  dangerouslySkipPermissions?: boolean;
  allowAllTools?: boolean;
  model?: string;
  title: string;
  status: string;
  createdAt: string;
  selectedServers?: string[];
  mcpConfigPath?: string;
  mcpSync: {
    targetPath: string;
    backupPath: string | null;
    syncedCount: number;
    preservedCount: number;
    incompatible: Array<{ server: any; reason: string }>;
  };
}

export interface AgentSessionInfo {
  id: string;
  sessionId: string;
  pid: number;
  shell: string;
  cwd: string;
  title: string;
  agentType: 'claude' | 'antigravity' | 'copilot' | 'ollama' | 'powershell';
  agentId?: 'claude' | 'antigravity' | 'copilot' | 'ollama';
  agentName?: string;
  workspaceDir?: string;
  args?: string[];
  dangerouslySkipPermissions?: boolean;
  allowAllTools?: boolean;
  model?: string;
  selectedServers?: string[];
  mcpConfigPath?: string;
  metadata?: {
    agentId?: string;
    agentName?: string;
    executablePath?: string;
    workspaceDir?: string;
    args?: string[];
    dangerouslySkipPermissions?: boolean;
    allowAllTools?: boolean;
    model?: string;
    selectedServerIds?: string[];
    mcpTargetPath?: string;
    backupPath?: string | null;
    syncedCount?: number;
  };
  createdAt: string;
  lastActivity: number;
  status: 'running' | 'exited';
  exitCode?: number | null;
}
