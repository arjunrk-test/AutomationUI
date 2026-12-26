import React, { useState, useEffect, useRef } from 'react';
import Editor, { DiffEditor, Monaco } from '@monaco-editor/react';
import {
  X,
  Save,
  RotateCcw,
  FileCode2,
  ExternalLink,
  PlayCircle,
  GitBranch,
  Split,
  Code2,
  AlertTriangle,
  Check,
  ChevronDown,
  Loader2,
  Sparkles,
  PanelRight,
  Square,
  Maximize2,
} from 'lucide-react';
import { api } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { useToast } from './Toast';
import { SaveConfirmModal } from './SaveConfirmModal';
import { MonacoThemeToggle } from './MonacoThemeToggle';
import { defineMonacoThemes, getMonacoTheme } from '../utils/monacoTheme';
import type { TestFileContent, EditorInfo, GitStatusItem } from '../types';

interface MonacoEditorWorkspaceProps {
  filePath: string;
  initialLine?: number;
  initialColumn?: number;
  testTitle?: string;
  onClose: () => void;
  onRunTestGrep?: (testTitle: string) => void;
  onRunFile?: (filePath: string) => void;
}

export const MonacoEditorWorkspace: React.FC<MonacoEditorWorkspaceProps> = ({
  filePath,
  initialLine,
  initialColumn,
  testTitle,
  onClose,
  onRunTestGrep,
  onRunFile,
}) => {
  const { resolvedTheme, resolvedMonacoTheme } = useTheme();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fileData, setFileData] = useState<TestFileContent | null>(null);
  const [content, setContent] = useState('');
  const [savedContent, setSavedContent] = useState('');
  const [expectedHash, setExpectedHash] = useState('');
  const [viewMode, setViewMode] = useState<'editor' | 'diff'>('editor');
  const [cursorPos, setCursorPos] = useState({ line: initialLine || 1, col: initialColumn || 1 });

  // Workspace layout mode: 'windowed' (default centered IDE), 'side' (docked drawer), or 'fullscreen'
  const [layoutMode, setLayoutModeState] = useState<'windowed' | 'side' | 'fullscreen'>(() => {
    const saved = localStorage.getItem('studio_editor_layout') as 'windowed' | 'side' | 'fullscreen' | null;
    if (saved === 'windowed' || saved === 'side' || saved === 'fullscreen') {
      return saved;
    }
    return 'windowed';
  });

  const setLayoutMode = (mode: 'windowed' | 'side' | 'fullscreen') => {
    setLayoutModeState(mode);
    localStorage.setItem('studio_editor_layout', mode);
  };

  const [editors, setEditors] = useState<EditorInfo[]>([]);
  const [defaultEditorId, setDefaultEditorId] = useState<string | null>(null);
  const [showEditorMenu, setShowEditorMenu] = useState(false);
  const [gitStatus, setGitStatus] = useState<GitStatusItem | null>(null);

  // Concurrency Conflict Modal
  const [conflictData, setConflictData] = useState<{
    currentContent: string;
    currentHash: string;
    message: string;
    } | null>(null);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [showSaveConfirm, setShowSaveConfirm] = useState(false);

  const editorRef = useRef<any>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const editorMenuRef = useRef<HTMLDivElement>(null);

  const isDirty = content !== savedContent;

  // Re-layout editor on layoutMode change
  useEffect(() => {
    const timer = setTimeout(() => {
      editorRef.current?.layout();
    }, 80);
    return () => clearTimeout(timer);
  }, [layoutMode, viewMode]);

  // Close editor on Escape key press (safely confirming if dirty)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showCloseConfirm || showSaveConfirm || conflictData) return;
        handleRequestClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showCloseConfirm, showSaveConfirm, conflictData, isDirty]);

  // Load test file content
  const loadFile = async () => {
    setLoading(true);
    try {
      const data = await api.readTestFile(filePath);
      setFileData(data);
      setContent(data.content);
      setSavedContent(data.content);
      setExpectedHash(data.hash);
    } catch (err: any) {
      toast(err.message || 'Failed to load test file', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Load editor list and git status
  useEffect(() => {
    loadFile();

    api
      .getEditors()
      .then((res) => {
        setEditors(res.editors || []);
        setDefaultEditorId(res.defaultEditor || null);
      })
      .catch(() => {});

    api
      .getGitStatus()
      .then((res) => {
        if (res.files) {
          const match = res.files.find((f) => f.path.includes(filePath));
          setGitStatus(match || null);
        }
      })
      .catch(() => {});
  }, [filePath]);

  // Click outside to close editor menu
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (editorMenuRef.current && !editorMenuRef.current.contains(e.target as Node)) {
        setShowEditorMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Save changes trigger
  const handleRequestSave = (forceOverwrite = false) => {
    if (saving || !isDirty) return;
    if (forceOverwrite) {
      executeSave(true);
    } else {
      setShowSaveConfirm(true);
    }
  };

  // Execute save changes directly to original file
  const executeSave = async (forceOverwrite = false) => {
    if (saving) return;
    setShowSaveConfirm(false);
    setSaving(true);
    try {
      const res = await api.saveTestFile(
        filePath,
        content,
        forceOverwrite ? undefined : expectedHash
      );

      setSavedContent(content);
      setExpectedHash(res.hash);
      setConflictData(null);
      toast(`Saved tests/${filePath}`, 'success');

      // Refresh git status
      api.getGitStatus().then((s) => {
        const match = s.files?.find((f) => f.path.includes(filePath));
        setGitStatus(match || null);
      });
    } catch (err: any) {
      if (err.conflict || err.status === 409) {
        setConflictData({
          currentContent: err.currentContent || '',
          currentHash: err.currentHash || '',
          message: err.message || 'File has been modified on disk by another process.',
        });
      } else {
        toast(err.message || 'Failed to save test file', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  // Discard changes
  const handleDiscard = () => {
    setContent(savedContent);
    toast('Changes discarded', 'info');
  };

  // Safe Close
  const handleRequestClose = () => {
    if (isDirty) {
      setShowCloseConfirm(true);
    } else {
      onClose();
    }
  };

  // Launch in external editor
  const handleLaunchEditor = async (editorId: string) => {
    setShowEditorMenu(false);
    try {
      await api.launchEditor(editorId, filePath, cursorPos.line, cursorPos.col);
      toast(`Launched ${editorId} at line ${cursorPos.line}`, 'info');
    } catch (err: any) {
      toast(err.message || 'Failed to launch external editor', 'error');
    }
  };

  const handleSetDefaultEditor = async (editorId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.setDefaultEditor(editorId);
      setDefaultEditorId(editorId);
      setEditors((prev) =>
        prev.map((ed) => ({ ...ed, isDefault: ed.id === editorId }))
      );
      toast(`Set as default editor`, 'success');
    } catch (err: any) {
      toast(err.message || 'Failed to update default editor', 'error');
    }
  };

  // Monaco Editor Mounting
  const handleEditorDidMount = (editor: any, monaco: Monaco) => {
    defineMonacoThemes(monaco);
    editorRef.current = editor;
    monacoRef.current = monaco;

    // Register Ctrl+S / Cmd+S shortcut
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      handleRequestSave(false);
    });

    // Track cursor position
    editor.onDidChangeCursorPosition((e: any) => {
      setCursorPos({
        line: e.position.lineNumber,
        col: e.position.column,
      });
    });

    // Jump to initial line
    if (initialLine && initialLine > 0) {
      setTimeout(() => {
        editor.revealLineInCenter(initialLine);
        editor.setPosition({ lineNumber: initialLine, column: initialColumn || 1 });
        editor.focus();
      }, 150);
    }
  };

  const activeEditor = editors.find((e) => e.id === defaultEditorId) || editors.find((e) => e.available);
  const availableEditors = editors.filter((e) => e.available);

  return (
    <div
      className={`fixed inset-0 z-50 flex font-sans transition-all duration-200 ${
        layoutMode === 'fullscreen'
          ? 'bg-canvas'
          : layoutMode === 'side'
          ? 'bg-black/50 backdrop-blur-xs justify-end'
          : 'bg-black/60 backdrop-blur-xs items-center justify-center p-2 sm:p-4 lg:p-6'
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget && layoutMode !== 'fullscreen') {
          handleRequestClose();
        }
      }}
    >
      <div
        className={`flex flex-col bg-canvas overflow-hidden shadow-2xl transition-all duration-200 ${
          layoutMode === 'fullscreen'
            ? 'w-full h-full'
            : layoutMode === 'side'
            ? 'w-full sm:w-[92vw] md:w-[82vw] lg:w-[68vw] xl:w-[60vw] h-full border-l border-border-strong shadow-black/80'
            : 'w-full h-full max-w-7xl max-h-[92vh] rounded-xl border border-border-strong shadow-black/90'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Workspace Header Bar */}
        <div className="h-12 px-4 border-b border-border-subtle bg-surface-1 flex items-center justify-between gap-3 shrink-0 select-none">
          {/* Left: Back/Close & File Info */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={handleRequestClose}
              className="p-1.5 rounded-md text-text-muted hover:text-text-primary hover:bg-surface-2 transition shrink-0 cursor-pointer"
              title="Close Editor (Esc)"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="h-4 w-px bg-border-subtle" />

            <div className="flex items-center gap-2 min-w-0">
            <FileCode2 className="w-4 h-4 text-accent shrink-0" />
            <span className="text-xs font-mono font-semibold text-text-primary truncate">
              tests/{filePath}
            </span>

            {/* Unsaved Changes Indicator */}
            {isDirty && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                Unsaved
              </span>
            )}

            {/* Git Status Badge */}
            {gitStatus && (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-medium border flex items-center gap-1 shrink-0 ${
                  gitStatus.status === 'modified'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-500'
                    : gitStatus.status === 'untracked'
                    ? 'bg-blue-500/10 border-blue-500/30 text-blue-500'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                }`}
              >
                <GitBranch className="w-3 h-3" />
                <span className="capitalize">{gitStatus.status}</span>
              </span>
            )}
          </div>
        </div>

        {/* Center: View Switcher (Editor vs Diff) */}
        <div className="hidden md:flex items-center gap-1 p-0.5 bg-surface-2 border border-border-subtle rounded-lg">
          <button
            onClick={() => setViewMode('editor')}
            className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition ${
              viewMode === 'editor'
                ? 'bg-accent text-white shadow-sm border border-accent'
                : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
            }`}
          >
            <Code2 className={`w-3.5 h-3.5 ${viewMode === 'editor' ? 'text-white' : 'text-accent'}`} />
            <span>Code Editor</span>
          </button>
          <button
            onClick={() => setViewMode('diff')}
            className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition ${
              viewMode === 'diff'
                ? 'bg-accent text-white shadow-sm border border-accent'
                : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
            }`}
          >
            <Split className={`w-3.5 h-3.5 ${viewMode === 'diff' ? 'text-white' : 'text-accent'}`} />
            <span>Review Changes (Diff)</span>
            {isDirty && (
              <span className={`w-1.5 h-1.5 rounded-full ${viewMode === 'diff' ? 'bg-white' : 'bg-accent'}`} />
            )}
          </button>
        </div>

        {/* Monaco Theme Switcher */}
        <div className="hidden lg:block">
          <MonacoThemeToggle variant="segmented" />
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Quick Run Test */}
          {testTitle && onRunTestGrep ? (
            <button
              onClick={() => onRunTestGrep(testTitle)}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border-hover text-xs font-medium transition"
              title={`Run "${testTitle}"`}
            >
              <PlayCircle className="w-3.5 h-3.5 text-accent" />
              <span className="truncate max-w-[120px]">Run Test</span>
            </button>
          ) : onRunFile ? (
            <button
              onClick={() => onRunFile(filePath)}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border-hover text-xs font-medium transition"
              title={`Run ${filePath}`}
            >
              <PlayCircle className="w-3.5 h-3.5 text-accent" />
              <span>Run File</span>
            </button>
          ) : null}

          {/* External IDE Dropdown */}
          <div className="relative" ref={editorMenuRef}>
            <div className="flex items-center rounded-md border border-border-subtle bg-surface-2 overflow-hidden">
              <button
                onClick={() => activeEditor && handleLaunchEditor(activeEditor.id)}
                disabled={!activeEditor}
                className="px-2.5 py-1.5 text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-3 transition flex items-center gap-1.5 disabled:opacity-50"
                title={activeEditor ? `Open in ${activeEditor.name}` : 'No external editor detected'}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {activeEditor ? activeEditor.name : 'No IDE'}
                </span>
              </button>
              <button
                onClick={() => setShowEditorMenu(!showEditorMenu)}
                className="px-1.5 py-1.5 border-l border-border-subtle hover:bg-surface-3 text-text-muted hover:text-text-primary transition"
                title="Select IDE"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Editor Selection Dropdown */}
            {showEditorMenu && (
              <div className="absolute right-0 mt-1 w-64 bg-surface-1 border border-border-subtle rounded-lg shadow-elevated py-1.5 z-50 text-xs">
                <div className="px-3 py-1 text-[10px] font-mono text-text-muted uppercase tracking-wider">
                  Installed Editors
                </div>
                {availableEditors.length === 0 ? (
                  <div className="px-3 py-2 text-text-muted">No editors detected on PATH</div>
                ) : (
                  availableEditors.map((ed) => (
                    <div
                      key={ed.id}
                      onClick={() => handleLaunchEditor(ed.id)}
                      className="px-3 py-2 hover:bg-surface-2 cursor-pointer flex items-center justify-between group transition"
                    >
                      <div className="flex items-center gap-2">
                        <ExternalLink className="w-3.5 h-3.5 text-text-muted group-hover:text-text-primary" />
                        <span className="font-medium text-text-primary">{ed.name}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        {ed.isDefault ? (
                          <span className="px-1.5 py-0.5 rounded bg-accent-subtle text-accent border border-accent-border text-[9px] font-mono">
                            Default
                          </span>
                        ) : (
                          <button
                            onClick={(e) => handleSetDefaultEditor(ed.id, e)}
                            className="opacity-0 group-hover:opacity-100 text-[10px] text-text-muted hover:text-accent underline transition"
                          >
                            Set Default
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Discard Changes */}
          {isDirty && (
            <button
              onClick={handleDiscard}
              className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-2 border border-border-subtle transition cursor-pointer"
              title="Discard Unsaved Changes"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Save Button */}
          <button
            onClick={() => handleRequestSave(false)}
            disabled={saving || !isDirty}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition shadow-sm cursor-pointer ${
              isDirty
                ? 'bg-accent hover:bg-accent-hover text-white'
                : 'bg-surface-2 text-text-muted border border-border-subtle opacity-60 cursor-not-allowed'
            }`}
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>Save</span>
            <span className="hidden sm:inline kbd text-[9px] bg-black/20 text-white/80 border-none ml-1">
              Ctrl+S
            </span>
          </button>

          <div className="h-4 w-px bg-border-subtle hidden sm:block" />

          {/* Layout Mode Segmented Control */}
          <div className="flex items-center p-0.5 rounded-lg bg-surface-2 border border-border-subtle text-xs shrink-0">
            <button
              type="button"
              onClick={() => setLayoutMode('side')}
              className={`p-1.5 rounded-md transition cursor-pointer ${
                layoutMode === 'side'
                  ? 'bg-surface-1 text-text-primary shadow-xs border border-border-subtle font-semibold'
                  : 'text-text-muted hover:text-text-primary border border-transparent'
              }`}
              title="Side Drawer View (docked to right)"
            >
              <PanelRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('windowed')}
              className={`p-1.5 rounded-md transition cursor-pointer ${
                layoutMode === 'windowed'
                  ? 'bg-surface-1 text-text-primary shadow-xs border border-border-subtle font-semibold'
                  : 'text-text-muted hover:text-text-primary border border-transparent'
              }`}
              title="Windowed Studio View (centered modal)"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('fullscreen')}
              className={`p-1.5 rounded-md transition cursor-pointer ${
                layoutMode === 'fullscreen'
                  ? 'bg-surface-1 text-text-primary shadow-xs border border-border-subtle font-semibold'
                  : 'text-text-muted hover:text-text-primary border border-transparent'
              }`}
              title="Fullscreen View (edge to edge)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-4 w-px bg-border-subtle" />

          <button
            onClick={handleRequestClose}
            className="p-1.5 rounded-md text-text-muted hover:text-text-primary hover:bg-surface-2 transition shrink-0 cursor-pointer"
            title="Close Editor (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Monaco Container */}
      <div className="flex-1 relative overflow-hidden bg-canvas">
        {loading ? (
          <div className="h-full flex flex-col items-center justify-center text-text-muted gap-2 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-accent" />
            <span>Loading spec file...</span>
          </div>
        ) : viewMode === 'diff' ? (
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
              minimap: { enabled: false },
            }}
          />
        ) : (
          <Editor
            height="100%"
            language="javascript"
            value={content}
            onChange={(val) => setContent(val || '')}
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
              bracketPairColorization: { enabled: true },
              minimap: { enabled: true, maxColumn: 80 },
              wordWrap: 'off',
            }}
          />
        )}
      </div>

      {/* Bottom Status Bar */}
      <div className="h-7 px-4 border-t border-border-subtle bg-surface-1 flex items-center justify-between text-[11px] font-mono text-text-muted shrink-0 select-none">
        <div className="flex items-center gap-4">
          <span className="data-number">
            Ln {cursorPos.line}, Col {cursorPos.col}
          </span>
          <span className="data-number">
            {content.split(/\r?\n/).length} lines
          </span>
          <span className="data-number">
            {(new Blob([content]).size / 1024).toFixed(1)} KB
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span>UTF-8</span>
          <span className="text-text-secondary hidden sm:inline">JavaScript (Playwright)</span>
          <MonacoThemeToggle variant="compact" />
          <span className="text-[10px] text-text-muted hidden md:inline">
            Press <kbd className="kbd text-[9px]">Ctrl+S</kbd> to save
          </span>
        </div>
      </div>

      {/* 409 Concurrency Conflict Resolution Dialog */}
      {conflictData && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-surface-1 border border-danger-border rounded-xl shadow-elevated p-5 space-y-4 font-sans animate-fade-in">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-full bg-danger-subtle text-danger-text shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  Disk Modification Conflict
                </h3>
                <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                  The file <span className="font-mono font-medium text-text-primary">tests/{filePath}</span> has been modified on disk by an external editor or external process since you opened it.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle text-xs space-y-2">
              <p className="text-text-secondary">
                To prevent unintentional loss of changes, choose how you would like to proceed:
              </p>
              <div className="grid grid-cols-1 gap-2 pt-1">
                <button
                  onClick={() => {
                    setSavedContent(conflictData.currentContent);
                    setViewMode('diff');
                    setConflictData(null);
                  }}
                  className="w-full px-3 py-2 rounded-md bg-surface-1 border border-border-subtle hover:border-accent text-left text-xs text-text-primary transition flex items-center justify-between"
                >
                  <span className="font-medium">1. Review Differences in Diff View</span>
                  <Split className="w-3.5 h-3.5 text-accent" />
                </button>

                <button
                  onClick={() => executeSave(true)}
                  className="w-full px-3 py-2 rounded-md bg-danger-subtle hover:bg-danger-subtle/80 border border-danger-border text-left text-xs text-danger-text transition flex items-center justify-between"
                >
                  <span className="font-medium">2. Overwrite Disk with My Studio Changes</span>
                  <Save className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => {
                    setContent(conflictData.currentContent);
                    setSavedContent(conflictData.currentContent);
                    setExpectedHash(conflictData.currentHash);
                    setConflictData(null);
                    toast('Reloaded disk content', 'info');
                  }}
                  className="w-full px-3 py-2 rounded-md bg-surface-1 border border-border-subtle hover:border-border-hover text-left text-xs text-text-secondary hover:text-text-primary transition flex items-center justify-between"
                >
                  <span className="font-medium">3. Discard My Changes and Reload From Disk</span>
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Close Confirmation */}
      {showCloseConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-surface-1 border border-border-subtle rounded-xl shadow-elevated p-5 space-y-3 font-sans animate-fade-in">
            <h3 className="text-xs font-semibold text-text-primary">
              Discard Unsaved Changes?
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              You have unsaved changes in <span className="font-mono text-text-primary">tests/{filePath}</span>. Closing will discard any edits made in this session.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
              <button
                onClick={() => setShowCloseConfirm(false)}
                className="px-3 py-1.5 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-2 transition cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                onClick={() => {
                  setShowCloseConfirm(false);
                  onClose();
                }}
                className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-danger hover:bg-danger/90 text-white transition cursor-pointer"
              >
                Discard & Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Confirmation Modal */}
      <SaveConfirmModal
        isOpen={showSaveConfirm}
        onClose={() => setShowSaveConfirm(false)}
        onConfirm={() => executeSave(false)}
        fileName={`tests/${filePath}`}
        category="test"
        lineCount={content.split(/\r?\n/).length}
        saving={saving}
      />
      </div>
    </div>
  );
};
