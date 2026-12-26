import React, { useState, useEffect, useRef } from 'react';
import { ToastProvider } from './components/Toast';
import { ThemeProvider } from './context/ThemeContext';
import { RouterProvider, useRouter } from './context/RouterContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardPage } from './pages/DashboardPage';
import { TestCasesPage } from './pages/TestCasesPage';
import { UtilitiesPage } from './pages/UtilitiesPage';
import { ApiFlowsPage } from './pages/ApiFlowsPage';
import { ComparisonToolsPage } from './pages/ComparisonToolsPage';
import { FileUploadsPage } from './pages/FileUploadsPage';
import { TestSuitesPage } from './pages/TestSuitesPage';
import { BrowserConfigPage } from './pages/BrowserConfigPage';
import { TestExecutionPage } from './pages/TestExecutionPage';
import { ExecutionHistoryPage } from './pages/ExecutionHistoryPage';
import { ReportsPage } from './pages/ReportsPage';
import { ProjectSettingsPage } from './pages/ProjectSettingsPage';
import { HelpPage } from './pages/HelpPage';
import { JenkinsPage } from './pages/JenkinsPage';
import { McpServersPage } from './pages/McpServersPage';
import { AiAgentWorkspacePage } from './pages/AiAgentWorkspacePage';
import { TerminalPanel } from './components/TerminalPanel';
import { TerminalReloadConfirmModal } from './components/TerminalReloadConfirmModal';
import { GodModeView } from './components/GodModeView';
import type { Execution } from './types';
import { api } from './api/client';

export const AppContent: React.FC = () => {
  const { currentPage, navigate, searchParams } = useRouter();
  const [activeExecution, setActiveExecution] = useState<Execution | null>(null);
  const [serverOnline, setServerOnline] = useState(true);
  const [projectName, setProjectName] = useState<string>('Automation');
  const [frameworkRoot, setFrameworkRoot] = useState<string>('');
  const [machineName, setMachineName] = useState<string>('');
  const [username, setUsername] = useState<string>('');
  const [isGodModeActive, setIsGodModeActive] = useState<boolean>(false);
  const [terminalCommandToRun, setTerminalCommandToRun] = useState<string | null>(null);
  const [isTerminalOpen, setIsTerminalOpen] = useState<boolean>(() => {
    return localStorage.getItem('studio_terminal_panel_open') === 'true';
  });
  const [showReloadConfirmModal, setShowReloadConfirmModal] = useState<boolean>(false);
  const isReloadingRef = useRef<boolean>(false);

  useEffect(() => {
    localStorage.setItem('studio_terminal_panel_open', String(isTerminalOpen));
  }, [isTerminalOpen]);

  // Quick suite from URL query param (?suite=...)
  const quickSuite = searchParams.get('suite');

  // Sync God Mode page route
  useEffect(() => {
    if (currentPage === 'godmode') {
      setIsGodModeActive(true);
    }
  }, [currentPage]);

  const handleCloseGodMode = () => {
    setIsGodModeActive(false);
    if (currentPage === 'godmode') {
      navigate('dashboard');
    }
  };

  // Keyboard Shortcuts: Toggle terminal or intercept reload shortcuts (Ctrl+R, Cmd+R, F5)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Toggle PowerShell Terminal on Ctrl+` or Ctrl+~ or Ctrl+\
      if ((e.ctrlKey || e.metaKey) && (e.key === '`' || e.key === '~' || e.key === '\\')) {
        e.preventDefault();
        setIsTerminalOpen((prev) => !prev);
        return;
      }

      // Intercept reload shortcuts (Ctrl+R, Cmd+R, F5) when terminal is open to show custom confirmation modal
      const isReloadShortcut =
        e.key === 'F5' ||
        ((e.ctrlKey || e.metaKey) && (e.key === 'r' || e.key === 'R'));

      if (isReloadShortcut && isTerminalOpen) {
        e.preventDefault();
        setShowReloadConfirmModal(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTerminalOpen]);

  // Intercept browser toolbar reload button or tab closing when terminal is open
  useEffect(() => {
    if (!isTerminalOpen) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isReloadingRef.current) return;
      e.preventDefault();
      // Provide custom text for browsers that support it; modern Chromium shows its localized standard prompt
      e.returnValue = 'Your terminal is opened and on reload if any process is running it will be persisted after reload wait for few seconds.';
      return e.returnValue;
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isTerminalOpen]);

  const handleConfirmReload = () => {
    isReloadingRef.current = true;
    window.location.reload();
  };

  // Poll server health and active execution status every 8 seconds
  useEffect(() => {
    const checkStatus = async () => {
      try {
        const health = await api.getHealth();
        setServerOnline(true);
        if (health.projectName) {
          setProjectName(health.projectName);
          document.title = `${health.projectName} — Automation Studio`;
        }
        if (health.frameworkRoot) {
          setFrameworkRoot(health.frameworkRoot);
        }
        if (health.machineName || health.hostname) {
          setMachineName(health.machineName || health.hostname || '');
        }
        if (health.username) {
          setUsername(health.username);
        }
        const execData = await api.getExecutions();
        setActiveExecution(execData.active);
      } catch {
        setServerOnline(false);
      }
    };

    checkStatus();
    const interval = setInterval(checkStatus, 8000);
    return () => clearInterval(interval);
  }, []);

  const handleRunSuiteFromDashboard = (suiteName: string) => {
    navigate('test-execution', { params: { suite: suiteName } });
  };

  const handleExecuteTerminalCommand = (command: string) => {
    setIsTerminalOpen(true);
    setTerminalCommandToRun(command);
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-canvas text-text-primary">
      {/* Persistent Sidebar Navigation - Height permanently locked to 100vh */}
      <Sidebar
        currentPage={currentPage}
        onSelectPage={(page) => navigate(page)}
        activeExecution={activeExecution}
        serverOnline={serverOnline}
        projectName={projectName}
        isTerminalOpen={isTerminalOpen}
        onToggleTerminal={() => setIsTerminalOpen((prev) => !prev)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <Header
          currentPage={currentPage}
          activeExecution={activeExecution}
          onNavigate={(page) => navigate(page)}
          serverOnline={serverOnline}
          isTerminalOpen={isTerminalOpen}
          onToggleTerminal={() => setIsTerminalOpen((prev) => !prev)}
          machineName={machineName}
          username={username}
          onExecuteTerminalCommand={handleExecuteTerminalCommand}
          onActivateGodMode={() => setIsGodModeActive(true)}
        />

        <main
          className={`flex-1 w-full min-h-0 max-w-none px-6 lg:px-8 ${
            currentPage === 'utilities' || currentPage === 'test-cases' || currentPage === 'file-uploads' || currentPage === 'ai-agents'
              ? 'py-4 overflow-hidden flex flex-col'
              : 'p-6 overflow-y-auto'
          }`}
        >
          {currentPage === 'dashboard' && (
            <DashboardPage
              onNavigate={(page) => navigate(page)}
              onRunSuite={handleRunSuiteFromDashboard}
            />
          )}
          {currentPage === 'test-cases' && <TestCasesPage />}
          {currentPage === 'utilities' && <UtilitiesPage />}
          {currentPage === 'api-flows' && <ApiFlowsPage />}
          {currentPage === 'comparison-tools' && <ComparisonToolsPage />}
          {currentPage === 'file-uploads' && <FileUploadsPage />}
          {currentPage === 'test-suites' && <TestSuitesPage />}
          {currentPage === 'browser-config' && <BrowserConfigPage />}
          {currentPage === 'test-execution' && (
            <TestExecutionPage initialSuite={quickSuite} />
          )}
          {currentPage === 'execution-history' && <ExecutionHistoryPage />}
          {currentPage === 'reports' && <ReportsPage />}
          {currentPage === 'ai-agents' && <AiAgentWorkspacePage />}
          {currentPage === 'mcp-servers' && <McpServersPage />}
          {currentPage === 'jenkins' && <JenkinsPage />}
          {currentPage === 'project-settings' && <ProjectSettingsPage />}
          {currentPage === 'help' && <HelpPage />}
        </main>

        {/* Integrated Windows PowerShell Terminal Panel (VS Code Style) */}
        <TerminalPanel
          isOpen={isTerminalOpen}
          onClose={() => setIsTerminalOpen(false)}
          defaultCwd={frameworkRoot}
          projectName={projectName}
          commandToExecute={terminalCommandToRun}
          onCommandExecuted={() => setTerminalCommandToRun(null)}
        />

        {/* Hidden God Mode: Full VS Code Web Integration */}
        <GodModeView
          isOpen={isGodModeActive || currentPage === 'godmode'}
          onClose={handleCloseGodMode}
          frameworkRoot={frameworkRoot}
          projectName={projectName}
        />

        {/* Custom Terminal Reload Confirmation Modal */}
        <TerminalReloadConfirmModal
          isOpen={showReloadConfirmModal}
          onClose={() => setShowReloadConfirmModal(false)}
          onConfirm={handleConfirmReload}
        />
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <RouterProvider>
          <AppContent />
        </RouterProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
