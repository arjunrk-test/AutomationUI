import React, { useEffect, useState, useRef, useMemo } from 'react';
import Editor, { DiffEditor, Monaco } from '@monaco-editor/react';
import {
  Search,
  FileCode2,
  ChevronDown,
  ChevronRight,
  Globe,
  Layers,
  AlertTriangle,
  RefreshCw,
  PlayCircle,
  Copy,
  Check,
  Plus,
  Edit3,
  ExternalLink,
  GitBranch,
  Play,
  Video,
  PanelLeft,
  FolderTree,
  RotateCcw,
  Save,
  Loader2,
  X,
  Flame,
  Zap,
  Shield,
  Tag,
  Code2,
} from 'lucide-react';
import { api } from '../api/client';
import type { TestDiscoveryResponse, DiscoveredFile, DiscoveredSpec, EditorInfo, Suite } from '../types';
import { useToast } from '../components/Toast';
import { useTheme } from '../context/ThemeContext';
import { CreateTestModal } from '../components/CreateTestModal';
import { AdHocExecutionModal } from '../components/AdHocExecutionModal';
import { CodeGenRecorderModal } from '../components/CodeGenRecorderModal';
import { SaveConfirmModal } from '../components/SaveConfirmModal';
import { MonacoThemeToggle } from '../components/MonacoThemeToggle';
import { defineMonacoThemes, getMonacoTheme } from '../utils/monacoTheme';

interface TestCasesPageProps {
  onRunTestGrep?: (testTitle: string) => void;
}

export const TestCasesPage: React.FC<TestCasesPageProps> = ({ onRunTestGrep }) => {
  const { resolvedMonacoTheme } = useTheme();
  const { toast } = useToast();

  const [data, setData] = useState<TestDiscoveryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [suiteFilter, setSuiteFilter] = useState<string>('all');
  const [suitesList, setSuitesList] = useState<Suite[]>([]);
  const [expandedFiles, setExpandedFiles] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Layout & Workspace states
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [editorMode, setEditorMode] = useState<'editor' | 'diff'>('editor');
  const [selectedFile, setSelectedFile] = useState<string>('');
  const [selectedTestTitle, setSelectedTestTitle] = useState<string | null>(null);
  const [selectedLine, setSelectedLine] = useState<number | null>(null);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });

  // Resizable split pane states
  const containerRef = useRef<HTMLDivElement>(null);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const saved = localStorage.getItem('studio_testcases_sidebar_width');
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 200) {
        return parsed;
      }
    }
    return 320;
  });
  const [isResizing, setIsResizing] = useState(false);

  // Multi-file editor buffers
  const [fileBuffers, setFileBuffers] = useState<
    Record<string, { content: string; savedContent: string; expectedHash: string }>
  >({});
  const fileBuffersRef = useRef(fileBuffers);
  fileBuffersRef.current = fileBuffers;

  const [editorLoading, setEditorLoading] = useState(false);
  const [editorSaving, setEditorSaving] = useState(false);
  const [showSaveConfirm, setShowSaveConfirm] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<{
    targetFile: string;
    targetTitle?: string | null;
    targetLine?: number | null;
  } | null>(null);

  // Authoring & Runner modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [codeGenModalOpen, setCodeGenModalOpen] = useState(false);
  const [adHocModalOpen, setAdHocModalOpen] = useState(false);
  const [adHocTarget, setAdHocTarget] = useState<{ specFile: string; testTitle?: string | null } | null>(null);

  // Git & External IDEs
  const [gitStatusMap, setGitStatusMap] = useState<Record<string, string>>({});
  const [editors, setEditors] = useState<EditorInfo[]>([]);
  const [defaultEditor, setDefaultEditor] = useState<EditorInfo | null>(null);

  const editorRef = useRef<any>(null);

  // Active buffer helpers
  const activeBuffer = fileBuffers[selectedFile];
  const content = activeBuffer ? activeBuffer.content : '';
  const savedContent = activeBuffer ? activeBuffer.savedContent : '';
  const expectedHash = activeBuffer ? activeBuffer.expectedHash : '';
  const isDirty = activeBuffer ? activeBuffer.content !== activeBuffer.savedContent : false;

  const isFileDirty = (fileName: string) => {
    const buf = fileBuffers[fileName];
    if (!buf) return false;
    return buf.content !== buf.savedContent;
  };

  // Warn before leaving if any file buffer has unsaved changes
  useEffect(() => {
    const hasAnyDirty = Object.values(fileBuffers).some((b) => b.content !== b.savedContent);
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasAnyDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [fileBuffers]);

  // Handle start dragging to resize sidebar
  const handleMouseDownResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  };

  // Drag mousemove and mouseup listeners
  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const containerRect = containerRef.current.getBoundingClientRect();
      const currentMouseX = e.clientX;
      const newWidth = currentMouseX - containerRect.left;

      const minWidth = 200;
      // Maximum width: 50% of container width (each section cannot exceed 50% of space)
      const maxWidth = Math.floor(containerRect.width * 0.5);
      const clampedWidth = Math.min(maxWidth, Math.max(minWidth, newWidth));

      setSidebarWidth(clampedWidth);
      if (editorRef.current) {
        editorRef.current.layout();
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      localStorage.setItem('studio_testcases_sidebar_width', sidebarWidth.toString());
      if (editorRef.current) {
        editorRef.current.layout();
      }
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizing, sidebarWidth]);

  // Auto-clamp sidebar width if window is resized
  useEffect(() => {
    const handleWindowResize = () => {
      if (!containerRef.current) return;
      const maxAllowed = Math.floor(containerRef.current.getBoundingClientRect().width * 0.5);
      if (sidebarWidth > maxAllowed && maxAllowed >= 200) {
        setSidebarWidth(maxAllowed);
      }
      if (editorRef.current) {
        editorRef.current.layout();
      }
    };

    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, [sidebarWidth]);

  // Relayout editor when sidebar toggles, width changes, or mode changes
  useEffect(() => {
    if (editorRef.current) {
      const timer = setTimeout(() => {
        editorRef.current?.layout();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [sidebarOpen, sidebarWidth, editorMode]);

  // Load content of a specific test file
  const loadFileContent = async (fileName: string, line?: number | null, testTitle?: string | null) => {
    if (!fileName) return;

    if (fileBuffersRef.current[fileName]) {
      setSelectedFile(fileName);
      setSelectedTestTitle(testTitle !== undefined ? testTitle : null);
      setSelectedLine(line || null);
      return;
    }

    setEditorLoading(true);
    try {
      const res = await api.readTestFile(fileName);
      setFileBuffers((prev) => ({
        ...prev,
        [fileName]: {
          content: res.content,
          savedContent: res.content,
          expectedHash: res.hash,
        },
      }));
      setSelectedFile(fileName);
      setSelectedTestTitle(testTitle !== undefined ? testTitle : null);
      setSelectedLine(line || null);
    } catch (err: any) {
      toast(err.message || `Failed to read tests/${fileName}`, 'error');
    } finally {
      setEditorLoading(false);
    }
  };

  // Jump editor to selected line when it changes
  useEffect(() => {
    if (editorRef.current && selectedLine && selectedLine > 0) {
      try {
        editorRef.current.revealLineInCenter(selectedLine);
        editorRef.current.setPosition({ lineNumber: selectedLine, column: 1 });
        editorRef.current.focus();
      } catch {}
    }
  }, [selectedLine]);

  // Initial load
  const loadTests = async (autoSelect = true) => {
    setLoading(true);
    try {
      const res = await api.getTests();
      setData(res);

      if (autoSelect && res.testFiles.length > 0) {
        setSelectedFile((cur) => {
          const isValid = cur && res.testFiles.some((f) => f.file === cur);
          const target = isValid ? cur : res.testFiles[0].file;
          loadFileContent(target);
          return target;
        });
      }
    } catch (err: any) {
      toast(err.message || 'Failed to discover test cases', 'error');
    } finally {
      setLoading(false);
    }

    // Load Git Status
    api
      .getGitStatus()
      .then((res) => {
        if (res.files) {
          const map: Record<string, string> = {};
          res.files.forEach((f) => {
            const clean = f.path.replace(/\\/g, '/').replace(/^tests\//, '');
            map[clean] = f.status;
            map[f.path.replace(/\\/g, '/')] = f.status;
          });
          setGitStatusMap(map);
        }
      })
      .catch(() => {});

    // Load Editors
    api
      .getEditors()
      .then((res) => {
        if (res.editors) {
          setEditors(res.editors);
          const def = res.editors.find((e) => e.isDefault) || res.editors.find((e) => e.available) || null;
          setDefaultEditor(def);
        }
      })
      .catch(() => {});

    // Load Suites dynamically
    api
      .getSuites()
      .then((res) => {
        if (res.suites) {
          setSuitesList(res.suites);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadTests(true);
  }, []);

  // Monaco Editor Mounting
  const handleEditorDidMount = (editor: any, monaco: Monaco) => {
    defineMonacoThemes(monaco);
    editorRef.current = editor;

    editor.onDidChangeCursorPosition((e: any) => {
      setCursorPos({
        line: e.position.lineNumber,
        col: e.position.column,
      });
    });

    // Keyboard shortcut: Ctrl+S / Cmd+S
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      handleRequestSave();
    });

    if (selectedLine && selectedLine > 0) {
      editor.revealLineInCenter(selectedLine);
      editor.setPosition({ lineNumber: selectedLine, column: 1 });
    }
  };

  // Safe file switching with unsaved changes guard
  const handleRequestFileSwitch = (
    targetFile: string,
    targetTitle?: string | null,
    targetLine?: number | null
  ) => {
    if (targetFile === selectedFile) {
      if (targetTitle !== undefined) {
        setSelectedTestTitle(targetTitle);
      }
      if (targetLine !== undefined && targetLine !== null) {
        setSelectedLine(targetLine);
        if (editorRef.current) {
          editorRef.current.revealLineInCenter(targetLine);
          editorRef.current.setPosition({ lineNumber: targetLine, column: 1 });
          editorRef.current.focus();
        }
      }
      return;
    }

    if (isDirty) {
      setPendingNavigation({ targetFile, targetTitle, targetLine });
      return;
    }

    loadFileContent(targetFile, targetLine, targetTitle);
  };

  const handleSaveAndNavigate = async () => {
    if (!pendingNavigation) return;
    try {
      await executeSave(selectedFile);
      const nav = pendingNavigation;
      setPendingNavigation(null);
      loadFileContent(nav.targetFile, nav.targetLine, nav.targetTitle);
    } catch {}
  };

  const handleKeepDraftAndNavigate = () => {
    if (!pendingNavigation) return;
    const nav = pendingNavigation;
    setPendingNavigation(null);
    loadFileContent(nav.targetFile, nav.targetLine, nav.targetTitle);
  };

  const handleDiscardAndNavigate = () => {
    if (!pendingNavigation) return;
    handleDiscard(selectedFile);
    const nav = pendingNavigation;
    setPendingNavigation(null);
    loadFileContent(nav.targetFile, nav.targetLine, nav.targetTitle);
  };

  const handleDiscard = (fileName: string = selectedFile) => {
    setFileBuffers((prev) => {
      const cur = prev[fileName];
      if (!cur) return prev;
      return {
        ...prev,
        [fileName]: {
          ...cur,
          content: cur.savedContent,
        },
      };
    });
    toast(`Discarded unsaved changes in tests/${fileName}`, 'info');
  };

  const handleRequestSave = () => {
    if (editorSaving || !isDirty) return;
    setShowSaveConfirm(true);
  };

  const executeSave = async (fileToSave: string = selectedFile) => {
    const buf = fileBuffersRef.current[fileToSave];
    if (!buf || editorSaving) return;
    setShowSaveConfirm(false);
    setEditorSaving(true);
    try {
      const res = await api.saveTestFile(fileToSave, buf.content, buf.expectedHash);
      setFileBuffers((prev) => ({
        ...prev,
        [fileToSave]: {
          content: buf.content,
          savedContent: buf.content,
          expectedHash: res.hash,
        },
      }));
      toast(`Saved tests/${fileToSave}`, 'success');
      loadTests(false);
    } catch (err: any) {
      toast(err.message || 'Failed to save test file', 'error');
      throw err;
    } finally {
      setEditorSaving(false);
    }
  };

  // Launch in external IDE (e.g. VS Code)
  const handleLaunchExternal = async (
    file: string = selectedFile,
    line?: number,
    column = 1,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    const ed = defaultEditor || editors.find((e) => e.available);
    if (!ed) {
      toast('No supported external editor detected on PATH', 'error');
      return;
    }
    const targetLine = line || cursorPos.line || 1;
    try {
      await api.launchEditor(ed.id, file, targetLine, column);
      toast(`Launched ${ed.name} at tests/${file}:${targetLine}`, 'info');
    } catch (err: any) {
      toast(err.message || 'Failed to launch external editor', 'error');
    }
  };

  // Open Ad-Hoc runner
  const handleRunTarget = (specFile: string = selectedFile, testTitle?: string | null) => {
    if (onRunTestGrep && testTitle) {
      onRunTestGrep(testTitle);
      return;
    }
    setAdHocTarget({ specFile, testTitle });
    setAdHocModalOpen(true);
  };

  const toggleExpand = (file: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setExpandedFiles((prev) => ({ ...prev, [file]: !prev[file] }));
  };

  const toggleAll = (expand: boolean) => {
    if (!data) return;
    const updated: Record<string, boolean> = {};
    data.testFiles.forEach((f) => (updated[f.file] = expand));
    setExpandedFiles(updated);
  };

  const copyTestTitle = (title: string, id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(title);
    setCopiedId(id);
    toast('Test title copied to clipboard', 'info');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Dynamic Suite definitions (from api.getSuites() + discovered test files, completely dynamic)
  const dynamicSuites = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();

    // 1. Registered Suites from test-plans/suites/*.json
    suitesList.forEach((s) => {
      const key = s.id.toLowerCase();
      map.set(key, {
        id: s.id,
        name: s.name || (s.id.charAt(0).toUpperCase() + s.id.slice(1)),
      });
    });

    // 2. Discover any additional suites dynamically from testFiles and individual specs
    (data?.testFiles || []).forEach((f) => {
      (f.suites || []).forEach((s) => {
        const key = s.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            id: s,
            name: s.charAt(0).toUpperCase() + s.slice(1),
          });
        }
      });
      (f.tests || []).forEach((t) => {
        (t.suites || []).forEach((s) => {
          const key = s.toLowerCase();
          if (!map.has(key)) {
            map.set(key, {
              id: s,
              name: s.charAt(0).toUpperCase() + s.slice(1),
            });
          }
        });
      });
    });

    // Calculate real-time file and test counts
    const result: Array<{ id: string; name: string; fileCount: number; testCount: number }> = [];

    map.forEach((val, key) => {
      let matchingFiles = 0;
      let matchingTests = 0;

      (data?.testFiles || []).forEach((f) => {
        const fileMatches = f.suites.some((s) => s.toLowerCase() === key);
        const testMatches = f.tests.filter((t) => t.suites.some((s) => s.toLowerCase() === key));

        if (fileMatches || testMatches.length > 0) {
          matchingFiles++;
          matchingTests += fileMatches ? f.tests.length : testMatches.length;
        }
      });

      result.push({
        id: val.id,
        name: val.name,
        fileCount: matchingFiles,
        testCount: matchingTests,
      });
    });

    return result.sort((a, b) => a.name.localeCompare(b.name));
  }, [suitesList, data]);

  // Handle suite filter changes from either the top control bar select or sidebar pills
  const handleSuiteFilterChange = (newSuite: string) => {
    setSuiteFilter(newSuite);

    // If currently selected file does not match the new suite, automatically switch to the first matching file
    const willIncludeCurrent = (data?.testFiles || []).some((f) => {
      if (f.file !== selectedFile) return false;
      if (newSuite === 'all') return true;
      const fileMatches = f.suites.some((s) => s.toLowerCase() === newSuite.toLowerCase());
      const testMatches = f.tests.some((t) => t.suites.some((s) => s.toLowerCase() === newSuite.toLowerCase()));
      return fileMatches || testMatches;
    });

    if (!willIncludeCurrent) {
      const firstMatching = (data?.testFiles || []).find((f) => {
        if (newSuite === 'all') return true;
        const fileMatches = f.suites.some((s) => s.toLowerCase() === newSuite.toLowerCase());
        const testMatches = f.tests.some((t) => t.suites.some((s) => s.toLowerCase() === newSuite.toLowerCase()));
        return fileMatches || testMatches;
      });

      if (firstMatching) {
        handleRequestFileSwitch(firstMatching.file);
      }
    }
  };

  const filteredFiles = useMemo(() => {
    const list = data?.testFiles || [];
    return list
      .map((fileObj) => {
        const fileMatchesSuite =
          suiteFilter === 'all' ||
          fileObj.suites.some((s) => s.toLowerCase() === suiteFilter.toLowerCase());

        const matchingTests = fileObj.tests.filter((t) => {
          const testMatchesSuite =
            suiteFilter === 'all' ||
            fileMatchesSuite ||
            t.suites.some((s) => s.toLowerCase() === suiteFilter.toLowerCase());

          if (!testMatchesSuite) return false;
          if (!search.trim()) return true;

          const term = search.toLowerCase();
          return (
            t.title.toLowerCase().includes(term) ||
            fileObj.file.toLowerCase().includes(term)
          );
        });

        const fileMatchesSearch =
          !search.trim() ||
          fileObj.file.toLowerCase().includes(search.toLowerCase());

        const shouldInclude =
          matchingTests.length > 0 || (fileMatchesSuite && fileMatchesSearch);

        return {
          ...fileObj,
          matchingTests,
          shouldInclude,
        };
      })
      .filter((f) => f.shouldInclude);
  }, [data, suiteFilter, search]);

  const totalFilteredTests = useMemo(() => {
    return filteredFiles.reduce((acc, f) => acc + f.matchingTests.length, 0);
  }, [filteredFiles]);

  // Active file & test object helpers
  const activeFileObj = useMemo(() => {
    return (data?.testFiles || []).find((f) => f.file === selectedFile) || null;
  }, [data, selectedFile]);

  const activeTestObj = useMemo(() => {
    if (!activeFileObj || !selectedTestTitle) return null;
    return activeFileObj.tests.find((t) => t.title === selectedTestTitle) || null;
  }, [activeFileObj, selectedTestTitle]);

  const activeTags = useMemo(() => {
    if (!activeFileObj) return [];
    const set = new Set<string>();
    (activeFileObj.suites || []).forEach((s) => set.add(s.toLowerCase()));
    if (activeTestObj && activeTestObj.suites) {
      activeTestObj.suites.forEach((s) => set.add(s.toLowerCase()));
    }
    return Array.from(set);
  }, [activeFileObj, activeTestObj]);

  const activeBrowsers = useMemo(() => {
    if (activeTestObj && activeTestObj.configuredBrowsers && activeTestObj.configuredBrowsers.length > 0) {
      return activeTestObj.configuredBrowsers;
    }
    return data?.defaultBrowsers || ['chromium'];
  }, [activeTestObj, data]);

  // Badge formatter for Smoke, Regression, Sanity and custom suites
  const renderTagBadge = (suite: string, size: 'sm' | 'md' = 'md') => {
    const s = suite.toLowerCase();
    const isSmoke = s === 'smoke';
    const isRegression = s === 'regression';
    const isSanity = s === 'sanity';

    const baseCls =
      size === 'sm'
        ? 'px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold flex items-center gap-1 border'
        : 'px-2 py-0.5 rounded text-xs font-mono font-semibold flex items-center gap-1.5 border shadow-xs';

    if (isSmoke) {
      return (
        <span
          key={suite}
          className={`${baseCls} bg-rose-500/15 text-rose-400 border-rose-500/30`}
          title="Smoke Suite"
        >
          <Flame className={size === 'sm' ? 'w-2.5 h-2.5 text-rose-400' : 'w-3 h-3 text-rose-400'} />
          <span>Smoke</span>
        </span>
      );
    }
    if (isRegression) {
      return (
        <span
          key={suite}
          className={`${baseCls} bg-indigo-500/15 text-indigo-400 border-indigo-500/30`}
          title="Regression Suite"
        >
          <Zap className={size === 'sm' ? 'w-2.5 h-2.5 text-indigo-400' : 'w-3 h-3 text-indigo-400'} />
          <span>Regression</span>
        </span>
      );
    }
    if (isSanity) {
      return (
        <span
          key={suite}
          className={`${baseCls} bg-amber-500/15 text-amber-400 border-amber-500/30`}
          title="Sanity Suite"
        >
          <Shield className={size === 'sm' ? 'w-2.5 h-2.5 text-amber-400' : 'w-3 h-3 text-amber-400'} />
          <span>Sanity</span>
        </span>
      );
    }
    return (
      <span
        key={suite}
        className={`${baseCls} bg-surface-2 text-text-secondary border-border-subtle capitalize`}
      >
        <Tag className={size === 'sm' ? 'w-2.5 h-2.5 text-text-muted' : 'w-3 h-3 text-text-muted'} />
        <span>{suite}</span>
      </span>
    );
  };

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 space-y-3 font-sans">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2.5 border-b border-border-subtle shrink-0">
        <div>
          <h1 className="text-base font-semibold text-text-primary tracking-tight flex items-center gap-2">
            <span>Test Cases & Monaco Studio</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-secondary data-number">
              {data ? `${data.totalFiles} Files (${data.totalTests} Specs)` : '—'}
            </span>
            {Object.keys(gitStatusMap).length > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-500 text-[10px] font-mono flex items-center gap-1">
                <GitBranch className="w-3 h-3" />
                <span>{Object.keys(gitStatusMap).length} Modified in Git</span>
              </span>
            )}
          </h1>
          <p className="text-xs text-text-secondary mt-0.5">
            VS Code sidebar explorer with interactive Monaco Editor, instant run, suite tags, and external IDE integration.
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCodeGenModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-primary border border-border-subtle transition text-xs font-semibold shadow-sm cursor-pointer"
            title="Launch Playwright CodeGen Flow Recorder"
          >
            <Video className="w-3.5 h-3.5 text-accent" />
            <span>Record Flow</span>
          </button>
          <button
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white transition text-xs font-semibold shadow-sm cursor-pointer"
            title="Create a new Playwright test spec from template"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Test</span>
          </button>
          <button
            onClick={() => loadTests(false)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border-hover transition text-xs font-medium cursor-pointer"
            title="Re-discover Playwright specs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Re-discover</span>
          </button>
        </div>
      </div>

      {/* Warning banner if listing had issue */}
      {data?.listingError && (
        <div className="p-3 rounded-lg bg-warning-subtle border border-warning-border text-warning-text flex items-start gap-2.5 text-xs shrink-0">
          <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Discovery Notice</p>
            <p className="text-text-secondary mt-0.5">{data.listingError}</p>
          </div>
        </div>
      )}

      {/* Main Studio Body: VS Code Sidebar + Monaco Workspace */}
      <div className="panel border border-border-subtle rounded-lg overflow-hidden flex flex-col bg-surface-1 flex-1 min-h-0">
        {/* Top Control Bar: Active File, Breadcrumb, Tags, Run, VS Code, Edit/Diff, Save */}
        <div className="px-3.5 py-2 bg-surface-2/40 border-b border-border-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shrink-0">
          {/* Left: Sidebar Toggle, File Switcher, Breadcrumbs, and Suite Tags */}
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            {/* Sidebar Rail Toggle */}
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className={`px-2.5 py-1 rounded-md border text-xs transition flex items-center gap-1.5 cursor-pointer ${
                sidebarOpen
                  ? 'bg-surface-2 text-text-primary border-border-subtle hover:bg-surface-3'
                  : 'bg-accent/15 text-accent border-accent/40 font-semibold hover:bg-accent/20'
              }`}
              title={sidebarOpen ? 'Collapse Explorer Sidebar' : 'Expand Explorer Sidebar'}
            >
              <PanelLeft className="w-3.5 h-3.5" />
              <span className="text-[11px] font-mono hidden md:inline">
                {sidebarOpen ? 'Explorer' : 'Show Explorer'}
              </span>
              <span className="text-[10px] font-mono px-1 rounded bg-surface-3 text-text-secondary">
                {data?.testFiles?.length || 0}
              </span>
            </button>

            <span className="w-px h-4 bg-border-subtle hidden sm:inline" />

            {/* Dynamic Suite Filter Dropdown */}
            <div className="relative flex items-center">
              <Layers className="w-3.5 h-3.5 text-accent absolute left-2.5 pointer-events-none" />
              <select
                value={suiteFilter}
                onChange={(e) => handleSuiteFilterChange(e.target.value)}
                className="bg-surface-1 hover:bg-surface-2 text-text-primary font-mono text-xs font-semibold rounded-md pl-8 pr-7 py-1 border border-border-subtle hover:border-border-hover focus:outline-none focus:border-accent appearance-none cursor-pointer shadow-xs min-w-[130px] max-w-[190px] truncate"
                title="Filter tests by suite"
              >
                <option value="all">All Suites ({data?.totalFiles || 0} files)</option>
                {dynamicSuites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.fileCount} {s.fileCount === 1 ? 'file' : 'files'})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-text-muted pointer-events-none absolute right-2" />
            </div>

            {/* Active Spec File Breadcrumb */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-2 border border-border-subtle text-xs font-mono">
              <FileCode2 className="w-3.5 h-3.5 text-accent shrink-0" />
              <span
                className="font-semibold text-text-primary truncate max-w-[150px] sm:max-w-[210px]"
                title={selectedFile ? `tests/${selectedFile}` : ''}
              >
                {selectedFile ? `tests/${selectedFile}` : 'No file selected'}
              </span>
              {activeFileObj && (
                <span className="text-[10px] text-text-muted hidden md:inline">
                  ({activeFileObj.testCount} tests)
                </span>
              )}
            </div>

            {/* Test Selection Breadcrumb (if focused on a specific test) */}
            {activeTestObj && (
              <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-xs font-mono">
                <span className="text-text-muted font-bold">L{activeTestObj.line}</span>
                <span
                  className="text-text-primary font-semibold truncate max-w-[160px] sm:max-w-[220px]"
                  title={activeTestObj.title}
                >
                  {activeTestObj.title}
                </span>
                <button
                  onClick={() => {
                    setSelectedTestTitle(null);
                    setSelectedLine(null);
                  }}
                  className="p-0.5 rounded hover:bg-surface-3 text-text-muted hover:text-text-primary cursor-pointer"
                  title="Clear test focus to view entire spec"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            <span className="w-px h-4 bg-border-subtle hidden sm:inline" />

            {/* SUITE TAGS (Smoke, Regression, Sanity) */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {activeTags.length > 0 ? (
                activeTags.map((t) => renderTagBadge(t, 'md'))
              ) : (
                <span className="px-2 py-0.5 rounded text-[11px] font-mono text-text-muted bg-surface-2 border border-border-subtle">
                  Untagged
                </span>
              )}

              {/* Configured Browsers */}
              {activeBrowsers.length > 0 && (
                <div className="hidden xl:flex items-center gap-1 text-[11px] font-mono text-text-muted bg-surface-2 px-2 py-0.5 rounded border border-border-subtle">
                  <Globe className="w-3 h-3 text-text-muted" />
                  <span>{activeBrowsers.join(', ')}</span>
                </div>
              )}

              {/* Git Status Tag */}
              {gitStatusMap[selectedFile] && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-500/10 border border-amber-500/30 text-amber-500 flex items-center gap-1">
                  <GitBranch className="w-3 h-3" />
                  <span className="capitalize">{gitStatusMap[selectedFile]}</span>
                </span>
              )}

              {/* Unsaved Changes Indicator */}
              {isDirty && (
                <div className="flex items-center gap-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-amber-400/15 text-amber-500 border border-amber-400/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                    Unsaved Changes
                  </span>
                  <button
                    onClick={() => handleDiscard(selectedFile)}
                    className="p-1 rounded text-text-muted hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                    title="Discard unsaved changes in this test file"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right: Actions (Run, Edit/Diff, Open in VS Code, Save, Monaco Theme) */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Primary RUN Button */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => handleRunTarget(selectedFile, selectedTestTitle)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white transition text-xs font-semibold shadow-sm cursor-pointer"
                title={
                  selectedTestTitle
                    ? `Run test "${selectedTestTitle}"`
                    : `Run all tests in ${selectedFile}`
                }
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{selectedTestTitle ? 'Run Test' : 'Run Spec'}</span>
              </button>

              {selectedTestTitle && (
                <button
                  onClick={() => handleRunTarget(selectedFile, null)}
                  className="px-2 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary hover:bg-surface-3 border border-border-subtle text-xs font-medium transition cursor-pointer"
                  title={`Run entire ${selectedFile} spec file`}
                >
                  <span>Run Spec</span>
                </button>
              )}
            </div>

            {/* EDIT / DIFF Segmented Control */}
            <div className="flex items-center gap-1 p-0.5 bg-surface-2 border border-border-subtle rounded-lg">
              <button
                onClick={() => setEditorMode('editor')}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition cursor-pointer ${
                  editorMode === 'editor'
                    ? 'bg-accent text-white shadow-sm border border-accent'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
                }`}
              >
                Edit
              </button>
              <button
                onClick={() => setEditorMode('diff')}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition cursor-pointer ${
                  editorMode === 'diff'
                    ? 'bg-accent text-white shadow-sm border border-accent'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
                }`}
              >
                Diff
              </button>
            </div>

            {/* OPEN IN VS CODE Button */}
            <button
              onClick={(e) => handleLaunchExternal(selectedFile, selectedLine || cursorPos.line, 1, e)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary hover:bg-surface-3 border border-border-subtle text-xs font-medium transition cursor-pointer"
              title={`Open tests/${selectedFile} in ${defaultEditor ? defaultEditor.name : 'VS Code'}`}
            >
              <ExternalLink className="w-3.5 h-3.5 text-accent" />
              <span className="hidden sm:inline">
                {defaultEditor ? defaultEditor.name : 'Open in VS Code'}
              </span>
            </button>

            {/* SAVE Button */}
            <button
              onClick={handleRequestSave}
              disabled={editorSaving || !isDirty}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition shadow-sm cursor-pointer ${
                isDirty
                  ? 'bg-accent hover:bg-accent-hover text-white'
                  : 'bg-surface-2 text-text-muted border border-border-subtle opacity-60 cursor-not-allowed'
              }`}
            >
              {editorSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Save</span>
              <span className="kbd text-[9px] bg-black/20 text-white/80 border-none ml-0.5">
                Ctrl+S
              </span>
            </button>

            {/* Monaco Theme Toggle */}
            <MonacoThemeToggle variant="segmented" />
          </div>
        </div>

        {/* Split Container: Left Sidebar & Right Monaco Editor */}
        <div ref={containerRef} className="flex flex-1 min-h-[450px] overflow-hidden relative">
          {/* Prevent Monaco from capturing mouse pointer events while resizing */}
          {isResizing && <div className="absolute inset-0 z-30 cursor-col-resize select-none" />}

          {sidebarOpen ? (
            /* ========================================================================= */
            /* EXPANDED VS CODE STYLE FILE & TEST EXPLORER SIDEBAR                       */
            /* ========================================================================= */
            <aside
              style={{ width: `${sidebarWidth}px`, maxWidth: '50%' }}
              className="border-r border-border-subtle bg-surface-1 flex flex-col shrink-0 min-h-0 select-none"
            >
              {/* Explorer Header */}
              <div className="h-9 px-3 border-b border-border-subtle flex items-center justify-between bg-surface-2/30 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <FolderTree className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                    Test Explorer
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => toggleAll(true)}
                    className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-2 transition cursor-pointer"
                    title="Expand all test files"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => toggleAll(false)}
                    className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-2 transition cursor-pointer"
                    title="Collapse all test files"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => loadTests(false)}
                    className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-2 transition cursor-pointer"
                    title="Refresh test explorer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Search Filter Input (Suite filter is managed via the top control bar select) */}
              <div className="p-2 border-b border-border-subtle bg-surface-1/50 shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter files or tests..."
                    className="w-full bg-surface-2 border border-border-subtle rounded-md pl-8 pr-7 py-1 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent font-sans"
                  />
                  {search && (
                    <button
                      onClick={() => setSearch('')}
                      className="p-1 rounded text-text-muted hover:text-text-primary absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                      title="Clear search"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable Test Explorer Tree */}
              <div className="flex-1 overflow-y-auto p-1.5 space-y-1 min-h-0">
                {filteredFiles.length === 0 ? (
                  <div className="p-6 text-center text-xs text-text-muted italic space-y-2">
                    <p>No test files match your search criteria.</p>
                    {search && (
                      <button
                        onClick={() => {
                          setSearch('');
                          setSuiteFilter('all');
                        }}
                        className="text-accent text-[11px] underline font-mono cursor-pointer"
                      >
                        Reset filters
                      </button>
                    )}
                  </div>
                ) : (
                  filteredFiles.map((fileObj) => {
                    const isFileActive = selectedFile === fileObj.file;
                    const isFileExpanded =
                      !!expandedFiles[fileObj.file] ||
                      (search.trim().length > 0 && fileObj.matchingTests.length > 0);
                    const isFileDirtyState = isFileDirty(fileObj.file);

                    return (
                      <div
                        key={fileObj.file}
                        className={`rounded-md border transition-all ${
                          isFileActive
                            ? 'border-accent/40 bg-accent/5'
                            : 'border-transparent hover:border-border-subtle hover:bg-surface-2/60 bg-surface-1'
                        }`}
                      >
                        {/* File Row Header */}
                        <div
                          onClick={() => handleRequestFileSwitch(fileObj.file)}
                          className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-1.5 cursor-pointer group select-none ${
                            isFileActive && !selectedTestTitle
                              ? 'bg-accent text-white shadow-xs'
                              : 'text-text-primary'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {/* Chevron to expand/collapse tests within file */}
                            <button
                              onClick={(e) => toggleExpand(fileObj.file, e)}
                              className={`p-0.5 rounded transition ${
                                isFileActive && !selectedTestTitle
                                  ? 'text-white/80 hover:text-white hover:bg-white/20'
                                  : 'text-text-muted hover:text-text-primary hover:bg-surface-3'
                              }`}
                              title={isFileExpanded ? 'Collapse tests' : 'Expand tests'}
                            >
                              {isFileExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <FileCode2
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isFileActive && !selectedTestTitle ? 'text-white' : 'text-accent'
                              }`}
                            />

                            <span
                              className={`text-xs font-mono font-medium truncate ${
                                isFileActive && !selectedTestTitle ? 'text-white font-semibold' : 'text-text-primary'
                              }`}
                              title={fileObj.file}
                            >
                              {fileObj.file}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {/* Unsaved Dot */}
                            {isFileDirtyState && (
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  isFileActive && !selectedTestTitle
                                    ? 'bg-amber-300 ring-1 ring-white/50'
                                    : 'bg-amber-400'
                                } animate-pulse`}
                                title="Unsaved changes in editor"
                              />
                            )}

                            {/* Git Status Badge */}
                            {gitStatusMap[fileObj.file] && (
                              <span
                                className={`px-1 py-0.2 rounded text-[9px] font-mono border capitalize ${
                                  isFileActive && !selectedTestTitle
                                    ? 'bg-white/20 text-white border-white/30'
                                    : 'bg-amber-500/10 border-amber-500/30 text-amber-500'
                                }`}
                              >
                                {gitStatusMap[fileObj.file]}
                              </span>
                            )}

                            {/* Suite Pills for File (Smoke, Regression, Sanity) */}
                            {fileObj.suites.slice(0, 2).map((s) => (
                              <span
                                key={s}
                                className={`px-1 py-0.2 rounded text-[9px] font-mono font-medium capitalize border ${
                                  isFileActive && !selectedTestTitle
                                    ? 'bg-white/20 text-white border-white/30'
                                    : s.toLowerCase() === 'smoke'
                                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                                    : s.toLowerCase() === 'regression'
                                    ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
                                    : s.toLowerCase() === 'sanity'
                                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                    : 'bg-surface-2 text-text-muted border-border-subtle'
                                }`}
                              >
                                {s}
                              </span>
                            ))}

                            {/* Test count pill */}
                            <span
                              className={`text-[10px] font-mono px-1 py-0.2 rounded ${
                                isFileActive && !selectedTestTitle
                                  ? 'bg-white/20 text-white'
                                  : 'bg-surface-2 text-text-muted'
                              }`}
                            >
                              {fileObj.testCount}
                            </span>
                          </div>
                        </div>

                        {/* Expanded Test Items Inside File */}
                        {isFileExpanded && (
                          <div className="pl-6 pr-1 pb-1 pt-0.5 space-y-0.5 border-t border-border-subtle/40 bg-surface-2/20">
                            {fileObj.matchingTests.map((spec, idx) => {
                              const isTestActive =
                                isFileActive && selectedTestTitle === spec.title;
                              const specKey = `${fileObj.file}-${idx}`;

                              return (
                                <div
                                  key={specKey}
                                  onClick={() =>
                                    handleRequestFileSwitch(fileObj.file, spec.title, spec.line)
                                  }
                                  className={`px-2 py-1.5 rounded flex items-center justify-between gap-1.5 cursor-pointer text-xs group transition select-none ${
                                    isTestActive
                                      ? 'bg-accent text-white font-medium shadow-xs'
                                      : 'hover:bg-surface-2 text-text-secondary hover:text-text-primary'
                                  }`}
                                  title={`${spec.title} (tests/${fileObj.file}:${spec.line})`}
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className={`text-[9px] font-mono shrink-0 w-6 ${
                                        isTestActive ? 'text-white/80' : 'text-text-muted'
                                      }`}
                                    >
                                      L{spec.line}
                                    </span>
                                    <PlayCircle
                                      className={`w-3 h-3 shrink-0 ${
                                        isTestActive ? 'text-white' : 'text-accent/70'
                                      }`}
                                    />
                                    <span className="truncate text-[11px] font-sans">
                                      {spec.title}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                    {/* Quick Run Test */}
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleRunTarget(fileObj.file, spec.title);
                                      }}
                                      className={`p-1 rounded transition ${
                                        isTestActive
                                          ? 'hover:bg-white/20 text-white'
                                          : 'hover:bg-surface-3 text-accent'
                                      }`}
                                      title={`Run "${spec.title}"`}
                                    >
                                      <Play className="w-2.5 h-2.5 fill-current" />
                                    </button>

                                    {/* Quick Copy Title */}
                                    <button
                                      onClick={(e) => copyTestTitle(spec.title, specKey, e)}
                                      className={`p-1 rounded transition ${
                                        isTestActive
                                          ? 'hover:bg-white/20 text-white'
                                          : 'hover:bg-surface-3 text-text-muted'
                                      }`}
                                      title="Copy test title"
                                    >
                                      {copiedId === specKey ? (
                                        <Check className="w-2.5 h-2.5 text-emerald-300" />
                                      ) : (
                                        <Copy className="w-2.5 h-2.5" />
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Sidebar Footer */}
              <div className="h-7 px-3 border-t border-border-subtle text-[10px] text-text-muted font-mono flex items-center justify-between bg-surface-2/20 shrink-0">
                <span>tests/</span>
                <span>
                  {filteredFiles.length} of {data?.testFiles?.length || 0} files ({totalFilteredTests} tests)
                </span>
              </div>
            </aside>
          ) : (
            /* ========================================================================= */
            /* COLLAPSED RAIL MODE                                                       */
            /* ========================================================================= */
            <aside className="w-11 border-r border-border-subtle bg-surface-1 flex flex-col items-center py-2 shrink-0 gap-1.5 select-none">
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-1.5 rounded-md text-accent hover:bg-accent/10 transition cursor-pointer"
                title="Expand Test Explorer"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
              <span className="w-5 h-px bg-border-subtle" />
              <div className="flex-1 overflow-y-auto w-full flex flex-col items-center gap-1 px-1">
                {(data?.testFiles || []).map((fileObj) => {
                  const isActive = selectedFile === fileObj.file;
                  const isFileDirtyState = isFileDirty(fileObj.file);
                  return (
                    <button
                      key={fileObj.file}
                      onClick={() => handleRequestFileSwitch(fileObj.file)}
                      className={`w-7 h-7 rounded-md flex items-center justify-center transition border cursor-pointer relative ${
                        isActive
                          ? 'bg-accent text-white border-accent shadow-sm'
                          : 'text-text-muted hover:text-text-primary hover:bg-surface-2 border-transparent'
                      }`}
                      title={`tests/${fileObj.file} (${fileObj.testCount} tests)${
                        fileObj.suites.length > 0 ? ` • [${fileObj.suites.join(', ')}]` : ''
                      }${isFileDirtyState ? ' (Unsaved changes)' : ''}`}
                    >
                      <FileCode2 className="w-3.5 h-3.5" />
                      {isFileDirtyState && (
                        <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400 animate-pulse pointer-events-none" />
                      )}
                    </button>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Draggable Resizer Handle (Active when sidebar is expanded) */}
          {sidebarOpen && (
            <div
              onMouseDown={handleMouseDownResize}
              className={`w-1.5 hover:w-2 -ml-1 hover:-ml-1.5 z-20 cursor-col-resize select-none relative group transition-all shrink-0 flex items-center justify-center ${
                isResizing
                  ? 'w-2 -ml-1.5 bg-accent ring-2 ring-accent/30'
                  : 'hover:bg-accent/40 bg-transparent'
              }`}
              title="Drag to resize Explorer (Max 50% of screen)"
            >
              <div
                className={`w-0.5 h-8 rounded-full transition-colors ${
                  isResizing ? 'bg-white' : 'bg-border-subtle group-hover:bg-accent'
                }`}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* RIGHT SPACE: INTERACTIVE MONACO CODE EDITOR & DIFF STUDIO                 */}
          {/* ========================================================================= */}
          <div
            className="flex-1 min-w-0 flex flex-col bg-canvas overflow-hidden"
            style={{ minWidth: '50%' }}
          >
            <div className="flex-1 relative">
              {editorLoading ? (
                <div className="h-full flex flex-col items-center justify-center text-text-muted gap-2 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-accent" />
                  <span>Loading test spec in Monaco Editor...</span>
                </div>
              ) : editorMode === 'diff' ? (
                <DiffEditor
                  height="100%"
                  language="javascript"
                  original={savedContent}
                  modified={content}
                  theme={getMonacoTheme(resolvedMonacoTheme)}
                  beforeMount={defineMonacoThemes}
                  options={{
                    fontSize: 13,
                    lineHeight: 22,
                    fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
                    automaticLayout: true,
                    scrollBeyondLastLine: false,
                    renderSideBySide: true,
                    readOnly: false,
                  }}
                />
              ) : (
                <Editor
                  height="100%"
                  language="javascript"
                  value={content}
                  onChange={(val) => {
                    const newVal = val || '';
                    setFileBuffers((prev) => {
                      const cur = prev[selectedFile] || { content: '', savedContent: '', expectedHash: '' };
                      return {
                        ...prev,
                        [selectedFile]: {
                          ...cur,
                          content: newVal,
                        },
                      };
                    });
                  }}
                  onMount={handleEditorDidMount}
                  theme={getMonacoTheme(resolvedMonacoTheme)}
                  beforeMount={defineMonacoThemes}
                  options={{
                    fontSize: 13,
                    lineHeight: 22,
                    fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
                    fontLigatures: true,
                    tabSize: 2,
                    automaticLayout: true,
                    scrollBeyondLastLine: false,
                    cursorBlinking: 'smooth',
                    smoothScrolling: true,
                    minimap: { enabled: true, maxColumn: 80 },
                  }}
                />
              )}
            </div>

            {/* Monaco Editor Bottom Status Bar */}
            <div className="h-7 px-3.5 border-t border-border-subtle bg-surface-1 flex items-center justify-between text-[11px] font-mono text-text-muted select-none shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="truncate">tests/{selectedFile}</span>
                <span>•</span>
                <span>{content.split(/\r?\n/).length} lines</span>
                <span>•</span>
                <span>{(new Blob([content]).size / 1024).toFixed(1)} KB</span>
                {selectedTestTitle && (
                  <>
                    <span>•</span>
                    <span className="text-accent truncate max-w-[200px]" title={selectedTestTitle}>
                      Active: &quot;{selectedTestTitle}&quot;
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span>
                  Ln {cursorPos.line}, Col {cursorPos.col}
                </span>
                <span>•</span>
                <span>UTF-8</span>
                <span>•</span>
                <span className="text-text-secondary">JavaScript</span>
                <MonacoThemeToggle variant="compact" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Save Confirmation Modal */}
      <SaveConfirmModal
        isOpen={showSaveConfirm}
        onClose={() => setShowSaveConfirm(false)}
        onConfirm={executeSave}
        fileName={`tests/${selectedFile}`}
        category="test"
        lineCount={content.split(/\r?\n/).length}
        saving={editorSaving}
      />

      {/* Create New Test Modal */}
      <CreateTestModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreated={(newFile, openTarget) => {
          loadTests(false);
          loadFileContent(newFile);
        }}
      />

      {/* CodeGen Flow Recorder Modal */}
      <CodeGenRecorderModal
        isOpen={codeGenModalOpen}
        onClose={() => setCodeGenModalOpen(false)}
        onSpecCreated={(newFile) => {
          loadTests(false);
          loadFileContent(newFile);
        }}
      />

      {/* Ad-Hoc Test Runner Modal */}
      {adHocTarget && (
        <AdHocExecutionModal
          isOpen={adHocModalOpen}
          onClose={() => setAdHocModalOpen(false)}
          specFile={adHocTarget.specFile}
          testTitle={adHocTarget.testTitle}
          onOpenInEditor={(file, line) => {
            setAdHocModalOpen(false);
            handleRequestFileSwitch(file, null, line);
          }}
        />
      )}

      {/* Unsaved Changes Navigation Guard Modal */}
      {pendingNavigation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent animate-in fade-in duration-150"
          onClick={() => setPendingNavigation(null)}
        >
          <div
            className="bg-canvas border border-border-strong rounded-xl shadow-2xl shadow-black/90 p-6 space-y-4 max-w-lg w-full animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-text-primary">
                  Unsaved Changes in tests/{selectedFile}
                </h3>
                <p className="text-xs text-text-muted mt-1 leading-relaxed">
                  You have modified <code className="text-text-primary font-mono">{selectedFile}</code>. What would you like to do before switching to{' '}
                  <strong className="text-accent font-mono">
                    tests/{pendingNavigation.targetFile}
                  </strong>?
                </p>
              </div>
            </div>

            <div className="p-3 bg-surface-2 rounded-lg border border-border-subtle text-xs text-text-secondary space-y-1.5 font-mono">
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Target Destination:</span>
                <span className="font-semibold text-text-primary">
                  tests/{pendingNavigation.targetFile}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Current File Status:</span>
                <span className="text-amber-500 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  Unsaved Edits in Buffer
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2 border-t border-border-subtle">
              <button
                onClick={handleDiscardAndNavigate}
                className="px-3 py-1.5 rounded-md text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 text-xs font-medium transition cursor-pointer flex items-center justify-center gap-1.5"
                title="Discard edits in current file and switch"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Discard Changes</span>
              </button>

              <div className="flex items-center gap-2 justify-end">
                <button
                  onClick={() => setPendingNavigation(null)}
                  className="px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-xs font-medium transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleKeepDraftAndNavigate}
                  className="px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-accent hover:text-accent-hover border border-accent/30 text-xs font-medium transition cursor-pointer flex items-center gap-1.5"
                  title="Keep changes in memory and continue"
                >
                  <span>Keep as Draft</span>
                </button>
                <button
                  onClick={handleSaveAndNavigate}
                  disabled={editorSaving}
                  className="px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  {editorSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Save & Switch</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
