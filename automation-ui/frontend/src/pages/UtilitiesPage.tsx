import React, { useState, useEffect, useRef, useMemo } from 'react';
import Editor, { DiffEditor, Monaco } from '@monaco-editor/react';
import {
  Wrench,
  Search,
  Copy,
  Check,
  FileCode2,
  ExternalLink,
  Code2,
  Split,
  Save,
  RotateCcw,
  Sparkles,
  Layers,
  Globe,
  BookOpen,
  MousePointerClick,
  TextCursorInput,
  KeyRound,
  Compass,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Plus,
  PanelLeft,
  FolderTree,
  ChevronDown,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../components/Toast';
import { CreateUtilityModal } from '../components/CreateUtilityModal';
import { SaveConfirmModal } from '../components/SaveConfirmModal';
import { MonacoThemeToggle } from '../components/MonacoThemeToggle';
import { defineMonacoThemes, getMonacoTheme } from '../utils/monacoTheme';
import type { UtilitiesResponse, UtilityFile, UtilityItem, EditorInfo, AddUtilityResult } from '../types';

export const UtilitiesPage: React.FC = () => {
  const { resolvedTheme, resolvedMonacoTheme } = useTheme();
  const { toast } = useToast();

  const [data, setData] = useState<UtilitiesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'snippets' | 'editor'>('snippets');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // Add item modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createInitialType, setCreateInitialType] = useState<'locator' | 'action' | 'constant' | 'url'>('locator');

  // Editor states & multi-file buffer cache
  const [selectedFile, setSelectedFile] = useState<string>('globalElements.js');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [fileFilter, setFileFilter] = useState('');
  const [editorLoading, setEditorLoading] = useState(false);
  const [editorSaving, setEditorSaving] = useState(false);
  const [showSaveConfirm, setShowSaveConfirm] = useState(false);

  // Buffer state: each file has its own content, savedContent and expectedHash
  const [fileBuffers, setFileBuffers] = useState<
    Record<string, { content: string; savedContent: string; expectedHash: string }>
  >({});
  const fileBuffersRef = useRef(fileBuffers);
  fileBuffersRef.current = fileBuffers;

  // Intercepted navigation when unsaved changes exist
  const [pendingNavigation, setPendingNavigation] = useState<
    | { type: 'file'; targetFile: string }
    | { type: 'view'; targetView: 'snippets' }
    | null
  >(null);

  const [editorMode, setEditorMode] = useState<'editor' | 'diff'>('editor');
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

  const activeFileObj = useMemo(() => {
    return (data?.files || []).find((f) => f.file === selectedFile) || null;
  }, [data, selectedFile]);

  const filteredFiles = useMemo(() => {
    const list = data?.files || [];
    if (!fileFilter.trim()) return list;
    const q = fileFilter.toLowerCase().trim();
    return list.filter(
      (f) =>
        f.file.toLowerCase().includes(q) ||
        (f.category && f.category.toLowerCase().includes(q))
    );
  }, [data, fileFilter]);

  // Relayout editor when sidebar expands/collapses
  useEffect(() => {
    if (editorRef.current) {
      const timer = setTimeout(() => {
        editorRef.current?.layout();
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [sidebarOpen]);

  const loadUtilities = async () => {
    setLoading(true);
    try {
      const res = await api.getUtilities();
      setData(res);
      if (res.files.length > 0 && !selectedFile) {
        setSelectedFile(res.files[0].file);
      }
    } catch (err: any) {
      toast(err.message || 'Failed to load utilities', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUtilities();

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
  }, []);

  // Load selected utility file content for the editor view
  const loadFileContent = async (fileName: string) => {
    // If already in fileBuffers, avoid re-fetching and overwriting uncommitted edits
    if (fileBuffersRef.current[fileName]) {
      setSelectedFile(fileName);
      return;
    }
    setEditorLoading(true);
    try {
      const res = await api.readUtilityFile(fileName);
      setFileBuffers((prev) => ({
        ...prev,
        [fileName]: {
          content: res.content,
          savedContent: res.content,
          expectedHash: res.hash,
        },
      }));
      setSelectedFile(fileName);
    } catch (err: any) {
      toast(err.message || `Failed to read ${fileName}`, 'error');
    } finally {
      setEditorLoading(false);
    }
  };

  useEffect(() => {
    if (viewMode === 'editor' && selectedFile) {
      loadFileContent(selectedFile);
    }
  }, [viewMode, selectedFile]);

  // Warn before leaving page if any buffer is dirty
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

  // Close modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingNavigation) setPendingNavigation(null);
        if (showSaveConfirm) setShowSaveConfirm(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingNavigation, showSaveConfirm]);

  const handleCopy = (text: string, id: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast(`Copied ${label}`, 'info');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleLaunchExternal = async (fileName: string, line = 1) => {
    const ed = defaultEditor || editors.find((e) => e.available);
    if (!ed) {
      toast('No supported external editor detected on PATH', 'error');
      return;
    }
    try {
      // Utilities are in utilities/ folder
      await api.launchEditor(ed.id, `../utilities/${fileName}`, line, 1);
      toast(`Launched ${ed.name} at ${fileName}:${line}`, 'info');
    } catch (err: any) {
      toast(err.message || 'Failed to launch external editor', 'error');
    }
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
    toast(`Discarded unsaved changes in utilities/${fileName}`, 'info');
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
      const res = await api.saveUtilityFile(fileToSave, buf.content, buf.expectedHash);
      setFileBuffers((prev) => ({
        ...prev,
        [fileToSave]: {
          content: buf.content,
          savedContent: buf.content,
          expectedHash: res.hash,
        },
      }));
      toast(`Saved utilities/${fileToSave}`, 'success');
      loadUtilities(); // refresh item count
    } catch (err: any) {
      toast(err.message || 'Failed to save utility file', 'error');
      throw err;
    } finally {
      setEditorSaving(false);
    }
  };

  const handleEditorDidMount = (editor: any, monaco: Monaco) => {
    defineMonacoThemes(monaco);
    editorRef.current = editor;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      handleRequestSave();
    });
  };

  const handleRequestFileSwitch = (targetFile: string) => {
    if (targetFile === selectedFile) return;

    if (isDirty) {
      setPendingNavigation({ type: 'file', targetFile });
      return;
    }

    if (fileBuffersRef.current[targetFile]) {
      setSelectedFile(targetFile);
    } else {
      loadFileContent(targetFile);
    }
  };

  const handleRequestViewModeSwitch = (mode: 'snippets' | 'editor') => {
    if (mode === viewMode) return;
    if (mode === 'snippets' && isDirty) {
      setPendingNavigation({ type: 'view', targetView: 'snippets' });
      return;
    }
    setViewMode(mode);
  };

  const handleSaveAndNavigate = async () => {
    if (!pendingNavigation) return;
    try {
      await executeSave(selectedFile);
      const nav = pendingNavigation;
      setPendingNavigation(null);
      if (nav.type === 'file') {
        if (fileBuffersRef.current[nav.targetFile]) {
          setSelectedFile(nav.targetFile);
        } else {
          loadFileContent(nav.targetFile);
        }
      } else if (nav.type === 'view') {
        setViewMode(nav.targetView);
      }
    } catch {
      // executeSave toasted the error
    }
  };

  const handleKeepDraftAndNavigate = () => {
    if (!pendingNavigation) return;
    const nav = pendingNavigation;
    setPendingNavigation(null);
    toast(`Draft preserved for utilities/${selectedFile}`, 'info');
    if (nav.type === 'file') {
      if (fileBuffersRef.current[nav.targetFile]) {
        setSelectedFile(nav.targetFile);
      } else {
        loadFileContent(nav.targetFile);
      }
    } else if (nav.type === 'view') {
      setViewMode(nav.targetView);
    }
  };

  const handleDiscardAndNavigate = () => {
    if (!pendingNavigation) return;
    handleDiscard(selectedFile);
    const nav = pendingNavigation;
    setPendingNavigation(null);
    if (nav.type === 'file') {
      if (fileBuffersRef.current[nav.targetFile]) {
        setSelectedFile(nav.targetFile);
      } else {
        loadFileContent(nav.targetFile);
      }
    } else if (nav.type === 'view') {
      setViewMode(nav.targetView);
    }
  };

  // Jump from Cheat Sheet straight into Editor line
  const handleJumpToEditor = (file: string, line: number) => {
    if (viewMode === 'editor' && isDirty && file !== selectedFile) {
      setPendingNavigation({ type: 'file', targetFile: file });
      return;
    }
    if (!fileBuffersRef.current[file]) {
      loadFileContent(file);
    } else {
      setSelectedFile(file);
    }
    setViewMode('editor');
    setTimeout(() => {
      if (editorRef.current) {
        editorRef.current.revealLineInCenter(line);
        editorRef.current.setPosition({ lineNumber: line, column: 1 });
        editorRef.current.focus();
      }
    }, 300);
  };

  // Existing categories across all loaded files
  const existingCategories = useMemo(() => {
    const cats = new Set<string>();
    (data?.files || []).forEach((f) => {
      f.items.forEach((it) => {
        if (it.category && it.category !== 'General') {
          cats.add(it.category);
        }
      });
    });
    return Array.from(cats);
  }, [data]);

  const handleItemCreated = (result: AddUtilityResult) => {
    loadUtilities();
    if (!isFileDirty(result.file)) {
      setFileBuffers((prev) => {
        const copy = { ...prev };
        delete copy[result.file];
        return copy;
      });
      if (viewMode === 'editor' && selectedFile === result.file) {
        loadFileContent(result.file);
      }
    }
  };

  // Flatten all parsed items across files for the Cheat Sheet search
  const allItems: UtilityItem[] = (data?.files || []).flatMap((f) => f.items);

  const filteredItems = allItems.filter((item) => {
    if (typeFilter !== 'all' && item.type !== typeFilter) return false;
    if (!search.trim()) return true;

    const term = search.toLowerCase();
    const nameMatch = item.name.toLowerCase().includes(term);
    const catMatch = item.category.toLowerCase().includes(term);
    const exprMatch = (item.expression || '').toLowerCase().includes(term);
    const descMatch = (item.description || '').toLowerCase().includes(term);
    return nameMatch || catMatch || exprMatch || descMatch;
  });

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 space-y-3.5 font-sans">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle shrink-0">
        <div>
          <h1 className="text-base font-semibold text-text-primary tracking-tight flex items-center gap-2">
            <span>Framework Utilities & Locators</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-secondary data-number">
              {data ? `${data.totalLocators} Locators` : '—'}
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-accent data-number">
              {data ? `${data.totalActions} Actions` : '—'}
            </span>
          </h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Centralized Playwright locators, shared actions, and constants for automated tests.
          </p>
        </div>

        {/* View Switcher: Cheat Sheet vs Monaco Editor & Add Item */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setCreateInitialType(typeFilter === 'all' ? 'locator' : (typeFilter as any));
              setIsCreateModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white transition text-xs font-semibold shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Item</span>
          </button>

          <div className="flex items-center gap-1 p-0.5 bg-surface-2 border border-border-subtle rounded-lg">
            <button
              onClick={() => handleRequestViewModeSwitch('snippets')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition ${
                viewMode === 'snippets'
                  ? 'bg-accent text-white shadow-sm border border-accent'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
              }`}
            >
              <BookOpen className={`w-3.5 h-3.5 ${viewMode === 'snippets' ? 'text-white' : 'text-accent'}`} />
              <span>Locators & Snippets</span>
            </button>
            <button
              onClick={() => setViewMode('editor')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition ${
                viewMode === 'editor'
                  ? 'bg-accent text-white shadow-sm border border-accent'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
              }`}
            >
              <Code2 className={`w-3.5 h-3.5 ${viewMode === 'editor' ? 'text-white' : 'text-accent'}`} />
              <span>Source & Monaco Studio</span>
            </button>
          </div>

          <button
            onClick={() => handleLaunchExternal(selectedFile, 1)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border-hover transition text-xs font-medium"
            title="Open utilities in VS Code"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{defaultEditor ? defaultEditor.name : 'Open in IDE'}</span>
          </button>
        </div>
      </div>

      {viewMode === 'snippets' ? (
        /* ========================================================================= */
        /* CHEAT SHEET & SNIPPETS VIEW                                               */
        /* ========================================================================= */
        <div className="flex flex-col flex-1 min-h-0 space-y-3">
          {/* Raycast Search & Filter Bar */}
          <div className="panel p-3 bg-surface-1 border border-border-subtle flex flex-col sm:flex-row items-center gap-3 shrink-0">
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search locators (e.g. loginButton, proceedButton), actions, or constants..."
                className="w-full bg-surface-2 border border-border-subtle rounded-md pl-10 pr-12 py-2 text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent font-sans"
              />
              <span className="kbd absolute right-3 top-1/2 -translate-y-1/2 text-[10px]">
                /
              </span>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
              <button
                onClick={() => setTypeFilter('all')}
                className={`tab-pill shrink-0 ${
                  typeFilter === 'all' ? 'tab-pill-active' : 'tab-pill-inactive'
                }`}
              >
                All ({allItems.length})
              </button>
              <button
                onClick={() => setTypeFilter('locator')}
                className={`tab-pill shrink-0 ${
                  typeFilter === 'locator' ? 'tab-pill-active' : 'tab-pill-inactive'
                }`}
              >
                <MousePointerClick className="w-3.5 h-3.5 text-accent" />
                <span>Locators ({data?.totalLocators || 0})</span>
              </button>
              <button
                onClick={() => setTypeFilter('action')}
                className={`tab-pill shrink-0 ${
                  typeFilter === 'action' ? 'tab-pill-active' : 'tab-pill-inactive'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Actions ({data?.totalActions || 0})</span>
              </button>
              <button
                onClick={() => setTypeFilter('constant')}
                className={`tab-pill shrink-0 ${
                  typeFilter === 'constant' ? 'tab-pill-active' : 'tab-pill-inactive'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                <span>Constants ({data?.totalConstants || 0})</span>
              </button>
            </div>
          </div>

          {/* Quick Import Helper Banner */}
          <div className="p-3 rounded-lg bg-surface-1 border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <Compass className="w-4 h-4 text-accent shrink-0" />
              <div>
                <p className="font-semibold text-text-primary">Standard Framework Imports</p>
                <p className="text-text-secondary font-mono text-[11px] truncate">
                  import &#123; ELEMENTS &#125; from '../utilities/globalElements'; import &#123; loginAs &#125; from '../utilities/globalActions';
                </p>
              </div>
            </div>
            <button
              onClick={() =>
                handleCopy(
                  `import { ELEMENTS } from '../utilities/globalElements';\nimport { CONSTANTS } from '../utilities/globalConstants';\nimport { loginAs } from '../utilities/globalActions';`,
                  'import-header',
                  'Imports'
                )
              }
              className="px-2.5 py-1 rounded bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle text-[11px] font-mono flex items-center gap-1.5 shrink-0 transition"
            >
              {copiedId === 'import-header' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>Copy Imports</span>
            </button>
          </div>

          {/* Search Result Count */}
          <div className="flex items-center justify-between text-xs text-text-muted px-1 shrink-0">
            <span>
              Showing <span className="font-mono text-text-primary">{filteredItems.length}</span> utility items
            </span>
            {search && (
              <button
                onClick={() => setSearch('')}
                className="text-[11px] text-accent hover:underline font-mono"
              >
                Clear Search
              </button>
            )}
          </div>

          {/* Grid of Utility Items - Dedicated Scroll Container */}
          <div className="flex-1 overflow-y-auto min-h-0 pr-1 pb-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5">
            {filteredItems.length === 0 ? (
              <div className="col-span-full panel p-12 text-center text-text-muted text-xs space-y-3">
                <p>No locators, actions, or constants match your filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setCreateInitialType(typeFilter === 'all' ? 'locator' : (typeFilter as any));
                    setIsCreateModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-white text-xs font-semibold hover:bg-accent-hover transition shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New {typeFilter === 'all' ? 'Utility Item' : typeFilter}</span>
                </button>
              </div>
            ) : (
              filteredItems.map((item, idx) => {
                const itemId = `${item.file}-${item.name}-${idx}`;
                return (
                  <div
                    key={itemId}
                    className="panel p-3.5 bg-surface-1 border border-border-subtle hover:border-border-hover transition flex flex-col justify-between group space-y-2.5"
                  >
                    <div>
                      {/* Item Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-semibold uppercase ${
                                item.type === 'locator'
                                  ? 'bg-purple-500/10 text-purple-400 border border-purple-500/30'
                                  : item.type === 'action'
                                  ? 'bg-accent-subtle text-accent border border-accent-border'
                                  : item.type === 'constant'
                                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                                  : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                              }`}
                            >
                              {item.type}
                            </span>
                            <span className="text-[10px] text-text-muted font-mono truncate">
                              {item.category}
                            </span>
                          </div>
                          <h4 className="text-xs font-mono font-semibold text-text-primary mt-1 truncate">
                            {item.name}
                          </h4>
                        </div>

                        {/* File Jump Link */}
                        <button
                          onClick={() => handleJumpToEditor(item.file, item.line)}
                          className="text-[10px] font-mono text-text-muted hover:text-accent transition flex items-center gap-1 shrink-0"
                          title="View in Editor"
                        >
                          <span>L{item.line}</span>
                        </button>
                      </div>

                      {/* Expression / Signature preview */}
                      {item.expression && (
                        <p className="text-[11px] font-mono text-text-secondary bg-surface-2/60 px-2 py-1 rounded border border-border-subtle/50 mt-1.5 truncate">
                          {item.expression}
                        </p>
                      )}
                      {item.signature && (
                        <p className="text-[11px] font-mono text-text-secondary bg-surface-2/60 px-2 py-1 rounded border border-border-subtle/50 mt-1.5 truncate">
                          {item.signature}
                        </p>
                      )}
                      {item.description && (
                        <p className="text-[11px] text-text-secondary mt-1 line-clamp-2">
                          {item.description}
                        </p>
                      )}
                      {item.value && (
                        <p className="text-[11px] font-mono text-text-secondary bg-surface-2/60 px-2 py-1 rounded border border-border-subtle/50 mt-1.5 truncate">
                          "{item.value}"
                        </p>
                      )}
                    </div>

                    {/* Copy Snippet Actions */}
                    <div className="pt-2 border-t border-border-subtle flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1">
                        {item.type === 'locator' ? (
                          <>
                            <button
                              onClick={() => handleCopy(item.snippet, `${itemId}-click`, `await ELEMENTS.${item.name}(page).click()`)}
                              className="px-2 py-1 rounded bg-surface-2 hover:bg-surface-3 text-[10px] font-mono text-text-secondary hover:text-text-primary transition flex items-center gap-1"
                              title="Copy Click Snippet"
                            >
                              <MousePointerClick className="w-3 h-3 text-accent" />
                              <span>.click()</span>
                            </button>
                            {item.fillSnippet && (
                              <button
                                onClick={() => handleCopy(item.fillSnippet!, `${itemId}-fill`, `await ELEMENTS.${item.name}(page).fill(...)`)}
                                className="px-2 py-1 rounded bg-surface-2 hover:bg-surface-3 text-[10px] font-mono text-text-secondary hover:text-text-primary transition flex items-center gap-1"
                                title="Copy Fill Snippet"
                              >
                                <TextCursorInput className="w-3 h-3 text-accent" />
                                <span>.fill()</span>
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            onClick={() => handleCopy(item.snippet, `${itemId}-snippet`, item.name)}
                            className="px-2 py-1 rounded bg-surface-2 hover:bg-surface-3 text-[10px] font-mono text-text-secondary hover:text-text-primary transition flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Copy Call</span>
                          </button>
                        )}
                      </div>

                      <button
                        onClick={() => handleCopy(`ELEMENTS.${item.name}`, `${itemId}-ref`, item.name)}
                        className="p-1 rounded text-text-muted hover:text-text-primary transition"
                        title="Copy Reference"
                      >
                        {copiedId?.startsWith(itemId) ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
            </div>
          </div>
        </div>
      ) : (
        /* ========================================================================= */
        /* SOURCE CODE & MONACO EDITOR VIEW                                          */
        /* ========================================================================= */
        <div className="panel border border-border-subtle rounded-lg overflow-hidden flex flex-col bg-surface-1 flex-1 min-h-0">
          {/* Top Control Bar: Active File Breadcrumb, Quick Switcher, & Actions */}
          <div className="px-3.5 py-2 bg-surface-2/40 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            {/* Left: Sidebar Toggle, Active File Breadcrumb & Quick Switcher Dropdown */}
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className={`px-2.5 py-1 rounded-md border text-xs transition flex items-center gap-1.5 cursor-pointer ${
                  sidebarOpen
                    ? 'bg-surface-2 text-text-primary border-border-subtle hover:bg-surface-3'
                    : 'bg-accent/15 text-accent border-accent/40 font-semibold hover:bg-accent/20'
                }`}
                title={sidebarOpen ? 'Collapse File Explorer' : 'Expand File Explorer'}
              >
                <PanelLeft className="w-3.5 h-3.5" />
                <span className="text-[11px] font-mono hidden md:inline">
                  {sidebarOpen ? 'Files' : 'Show Files'}
                </span>
                <span className="text-[10px] font-mono px-1 rounded bg-surface-3 text-text-secondary">
                  {data?.files?.length || 0}
                </span>
              </button>

              <span className="w-px h-4 bg-border-subtle hidden sm:inline" />

              {/* Active File Dropdown Quick Switcher */}
              <div className="relative flex items-center">
                <FileCode2 className="w-3.5 h-3.5 text-accent absolute left-2.5 pointer-events-none" />
                <select
                  value={selectedFile}
                  onChange={(e) => handleRequestFileSwitch(e.target.value)}
                  className="bg-surface-1 hover:bg-surface-2 text-text-primary font-mono text-xs font-semibold rounded-md pl-8 pr-7 py-1 border border-border-subtle hover:border-border-hover focus:outline-none focus:border-accent appearance-none cursor-pointer shadow-xs max-w-[220px] sm:max-w-[280px] truncate"
                  title="Quick switch file"
                >
                  {(data?.files || []).map((f) => (
                    <option key={f.file} value={f.file}>
                      {isFileDirty(f.file) ? '● ' : ''}{f.file} ({f.lines}L) - {f.category}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-text-muted pointer-events-none absolute right-2" />
              </div>

              {activeFileObj && (
                <span className="text-[11px] text-text-muted hidden lg:inline font-mono">
                  {activeFileObj.category}
                </span>
              )}

              {isDirty && (
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-400/15 text-amber-500 border border-amber-400/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                    Unsaved Changes
                  </span>
                  <button
                    onClick={() => handleDiscard(selectedFile)}
                    className="p-1 rounded text-text-muted hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                    title="Discard unsaved changes in this file"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Right: Actions for active utility module */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Diff Toggle */}
              <div className="flex items-center gap-1 p-0.5 bg-surface-2 border border-border-subtle rounded-lg">
                <button
                  onClick={() => setEditorMode('editor')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                    editorMode === 'editor'
                      ? 'bg-accent text-white shadow-sm border border-accent'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
                  }`}
                >
                  Edit
                </button>
                <button
                  onClick={() => setEditorMode('diff')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition ${
                    editorMode === 'diff'
                      ? 'bg-accent text-white shadow-sm border border-accent'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
                  }`}
                >
                  Diff
                </button>
              </div>

              {/* Monaco Theme Toggle (Global / Dark / Light) */}
              <MonacoThemeToggle variant="segmented" />

              {/* Open in IDE */}
              <button
                onClick={() => handleLaunchExternal(selectedFile, 1)}
                className="px-2.5 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle text-xs font-medium transition flex items-center gap-1"
                title={`Open ${selectedFile} in external IDE`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">IDE</span>
              </button>

              {/* Save Button */}
              <button
                onClick={handleRequestSave}
                disabled={editorSaving || !isDirty}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition shadow-sm ${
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
                <span className="kbd text-[9px] bg-black/20 text-white/80 border-none ml-1">
                  Ctrl+S
                </span>
              </button>
            </div>
          </div>

          {/* Main Body: Split Pane with Left File Explorer and Right Editor */}
          <div className="flex flex-1 min-h-[500px] overflow-hidden">
            {sidebarOpen ? (
              /* Expanded File Explorer Sidebar */
              <aside className="w-64 sm:w-72 border-r border-border-subtle bg-surface-1 flex flex-col shrink-0 min-h-0 select-none">
                {/* Explorer Header */}
                <div className="h-9 px-3 border-b border-border-subtle flex items-center justify-between bg-surface-2/30 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <FolderTree className="w-3.5 h-3.5 text-accent shrink-0" />
                    <span className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                      Utility Modules
                    </span>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-surface-2 text-text-secondary border border-border-subtle">
                    {data?.files?.length || 0}
                  </span>
                </div>

                {/* Filter Input */}
                <div className="p-2 border-b border-border-subtle bg-surface-1 shrink-0">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={fileFilter}
                      onChange={(e) => setFileFilter(e.target.value)}
                      placeholder="Filter files..."
                      className="w-full bg-surface-2 border border-border-subtle rounded-md pl-8 pr-7 py-1 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent font-sans"
                    />
                    {fileFilter && (
                      <button
                        onClick={() => setFileFilter('')}
                        className="p-1 rounded text-text-muted hover:text-text-primary absolute right-1.5 top-1/2 -translate-y-1/2"
                        title="Clear filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Scrollable File List */}
                <div className="flex-1 overflow-y-auto p-1.5 space-y-1 min-h-0">
                  {filteredFiles.length === 0 ? (
                    <div className="p-6 text-center text-xs text-text-muted italic">
                      No files matching &ldquo;{fileFilter}&rdquo;
                    </div>
                  ) : (
                    filteredFiles.map((fileObj) => {
                      const isActive = selectedFile === fileObj.file;
                      const isFileDirtyState = isFileDirty(fileObj.file);
                      return (
                        <button
                          key={fileObj.file}
                          onClick={() => handleRequestFileSwitch(fileObj.file)}
                          className={`w-full text-left p-2 rounded-md transition-all flex flex-col gap-1 border select-none cursor-pointer group ${
                            isActive
                              ? 'bg-accent text-white border-accent shadow-sm font-semibold'
                              : 'bg-surface-1 border-transparent hover:border-border-subtle hover:bg-surface-2 text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5 min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-accent'}`} />
                              <span className={`text-xs font-mono truncate ${isActive ? 'text-white font-bold' : 'text-text-primary group-hover:text-text-primary'}`}>
                                {fileObj.file}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {isFileDirtyState && (
                                <span
                                  className={`w-2 h-2 rounded-full ${isActive ? 'bg-amber-300 ring-1 ring-white/50' : 'bg-amber-400'} animate-pulse`}
                                  title="Unsaved changes in editor"
                                />
                              )}
                              <span className={`text-[10px] font-mono px-1 py-0.2 rounded ${isActive ? 'bg-white/20 text-white' : 'bg-surface-2 text-text-muted'}`}>
                                {fileObj.lines}L
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-[10px] pl-5.5">
                            <span className={`truncate ${isActive ? 'text-white/80' : 'text-text-muted'}`}>
                              {fileObj.category}
                            </span>
                            {fileObj.itemsCount > 0 && (
                              <span className={`font-mono text-[9px] shrink-0 ${isActive ? 'text-white/70' : 'text-text-muted'}`}>
                                {fileObj.itemsCount} items
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Sidebar Footer */}
                <div className="h-7 px-3 border-t border-border-subtle text-[10px] text-text-muted font-mono flex items-center justify-between bg-surface-2/20 shrink-0">
                  <span>utilities/</span>
                  <span>{filteredFiles.length} of {data?.files?.length || 0}</span>
                </div>
              </aside>
            ) : (
              /* Collapsed Rail */
              <aside className="w-11 border-r border-border-subtle bg-surface-1 flex flex-col items-center py-2 shrink-0 gap-1.5 select-none">
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="p-1.5 rounded-md text-accent hover:bg-accent/10 transition cursor-pointer"
                  title="Expand File Explorer"
                >
                  <PanelLeft className="w-4 h-4" />
                </button>
                <span className="w-5 h-px bg-border-subtle" />
                <div className="flex-1 overflow-y-auto w-full flex flex-col items-center gap-1 px-1">
                  {(data?.files || []).map((fileObj) => {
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
                        title={`${fileObj.file} • ${fileObj.category} (${fileObj.lines}L)${isFileDirtyState ? ' (Unsaved changes)' : ''}`}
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

            {/* Monaco Editor Container */}
            <div className="flex-1 min-w-0 flex flex-col bg-canvas overflow-hidden">
              <div className="flex-1 relative">
                {editorLoading ? (
                  <div className="h-full flex flex-col items-center justify-center text-text-muted gap-2 text-xs">
                    <Loader2 className="w-6 h-6 animate-spin text-accent" />
                    <span>Loading utility module...</span>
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
                      fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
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

              {/* Editor Status Bar */}
              <div className="h-7 px-4 border-t border-border-subtle bg-surface-1 flex items-center justify-between text-[11px] font-mono text-text-muted select-none shrink-0">
                <div className="flex items-center gap-3">
                  <span>utilities/{selectedFile}</span>
                  <span>•</span>
                  <span>{content.split(/\r?\n/).length} lines</span>
                  <span>•</span>
                  <span>{(new Blob([content]).size / 1024).toFixed(1)} KB</span>
                </div>
                <div className="flex items-center gap-3">
                  <span>UTF-8</span>
                  <span className="text-text-secondary">JavaScript</span>
                  <MonacoThemeToggle variant="compact" />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Utility Modal */}
      <CreateUtilityModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreated={handleItemCreated}
        initialType={createInitialType}
        existingCategories={existingCategories}
      />

      {/* Save Confirmation Modal */}
      <SaveConfirmModal
        isOpen={showSaveConfirm}
        onClose={() => setShowSaveConfirm(false)}
        onConfirm={executeSave}
        fileName={`utilities/${selectedFile}`}
        category="utility"
        lineCount={content.split(/\r?\n/).length}
        saving={editorSaving}
      />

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
                  Unsaved Changes in utilities/{selectedFile}
                </h3>
                <p className="text-xs text-text-muted mt-1 leading-relaxed">
                  You have modified <code className="text-text-primary font-mono">{selectedFile}</code>. What would you like to do before switching to{' '}
                  <strong className="text-accent font-mono">
                    {pendingNavigation.type === 'file' ? pendingNavigation.targetFile : 'Cheat Sheet'}
                  </strong>?
                </p>
              </div>
            </div>

            <div className="p-3 bg-surface-2 rounded-lg border border-border-subtle text-xs text-text-secondary space-y-1.5 font-mono">
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Target Destination:</span>
                <span className="font-semibold text-text-primary">
                  {pendingNavigation.type === 'file' ? `utilities/${pendingNavigation.targetFile}` : 'Cheat Sheet View'}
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
