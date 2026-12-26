import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Editor from '@monaco-editor/react';
import {
  FolderArchive,
  UploadCloud,
  Download,
  Trash2,
  ExternalLink,
  Copy,
  Check,
  Search,
  FileText,
  FileSpreadsheet,
  Table,
  Image as ImageIcon,
  Code2,
  FileCode,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ZoomIn,
  ZoomOut,
  File as FileIcon,
  GitCompare,
  PanelLeft,
  X,
  Monitor,
} from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { useRouter } from '../context/RouterContext';
import { useTheme } from '../context/ThemeContext';
import { defineMonacoThemes, getMonacoTheme } from '../utils/monacoTheme';
import type { UploadedFileItem, FileCategory, FilePreviewResponse } from '../types';

export const FileUploadsPage: React.FC = () => {
  const { toast } = useToast();
  const { navigate } = useRouter();
  const { resolvedTheme, resolvedMonacoTheme } = useTheme();

  const [files, setFiles] = useState<UploadedFileItem[]>([]);
  const [loadingFiles, setLoadingFiles] = useState<boolean>(true);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);

  const [previewData, setPreviewData] = useState<FilePreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FileCategory>('all');
  const [sidebarWidth, setSidebarWidth] = useState<number>(340);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);

  // Viewer controls
  const [activeExcelSheetIndex, setActiveExcelSheetIndex] = useState<number>(0);
  const [excelTableSearch, setExcelTableSearch] = useState<string>('');
  const [csvViewMode, setCsvViewMode] = useState<'table' | 'raw'>('table');
  const [imageZoom, setImageZoom] = useState<number>(100);
  const [imageFit, setImageFit] = useState<boolean>(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openingDesktop, setOpeningDesktop] = useState<boolean>(false);

  // Drag and Drop & Deletion states
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Resizing state
  const isResizingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Fetch files list
  const loadFiles = useCallback(async (selectName?: string) => {
    try {
      setLoadingFiles(true);
      const res = await api.getUploadedFiles();
      setFiles(res.files || []);

      if (selectName) {
        setSelectedFileName(selectName);
      } else if (res.files && res.files.length > 0 && !selectedFileName) {
        // Select first file by default
        setSelectedFileName(res.files[0].name);
      }
    } catch (err: any) {
      toast(err.message || 'Could not fetch File Uploads list', 'error');
    } finally {
      setLoadingFiles(false);
    }
  }, [selectedFileName, toast]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  // Load preview when selected file changes
  useEffect(() => {
    if (!selectedFileName) {
      setPreviewData(null);
      return;
    }

    let isCancelled = false;
    const fetchPreview = async () => {
      try {
        setLoadingPreview(true);
        setPreviewError(null);
        setActiveExcelSheetIndex(0);
        setExcelTableSearch('');
        setImageZoom(100);
        setImageFit(true);

        const data = await api.getFilePreview(selectedFileName);
        if (!isCancelled) {
          setPreviewData(data);
        }
      } catch (err: any) {
        if (!isCancelled) {
          setPreviewError(err.message || 'Failed to load preview');
        }
      } finally {
        if (!isCancelled) {
          setLoadingPreview(false);
        }
      }
    };

    fetchPreview();

    return () => {
      isCancelled = true;
    };
  }, [selectedFileName]);

  // Copy helper
  const handleCopy = (text: string, id: string, label: string = 'Copied to clipboard') => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast(label, 'info');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Upload handler
  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const filesArray = Array.from(fileList);

    try {
      toast(`Uploading ${filesArray.length} file(s) to File Uploads...`, 'info');
      const res = await api.uploadFiles(filesArray);
      toast(`${res.count} file(s) uploaded successfully!`, 'success');
      if (filesArray.length > 0) {
        await loadFiles(filesArray[0].name);
      } else {
        await loadFiles();
      }
    } catch (err: any) {
      toast(err.message || 'Could not upload files', 'error');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Delete handler
  const handleDeleteFile = async (fileName: string) => {
    try {
      await api.deleteUploadedFile(fileName);
      toast(`${fileName} deleted from File Uploads`, 'success');
      setDeleteConfirmTarget(null);
      if (selectedFileName === fileName) {
        setSelectedFileName(null);
        setPreviewData(null);
      }
      await loadFiles();
    } catch (err: any) {
      toast(err.message || 'Could not delete file', 'error');
    }
  };

  // Open with desktop application handler (displays native Open with popup)
  const handleOpenDesktop = async (fileName?: string | null) => {
    const target = fileName || selectedFileName;
    if (!target) return;
    try {
      setOpeningDesktop(true);
      const res = await api.openFileInDesktop(target);
      toast(res.message || `Please choose an application in the "Open with" popup for "${target}"`, 'info');
    } catch (err: any) {
      toast(err.message || `Failed to open "${target}" in desktop app`, 'error');
    } finally {
      setOpeningDesktop(false);
    }
  };

  // Drag and Drop listeners
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await handleUploadFiles(e.dataTransfer.files);
    }
  };

  // Sidebar resizer
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isResizingRef.current || !containerRef.current) return;
    const containerRect = containerRef.current.getBoundingClientRect();
    const newWidth = e.clientX - containerRect.left;
    const maxWidth = containerRect.width * 0.5; // Max 50%
    if (newWidth >= 260 && newWidth <= maxWidth) {
      setSidebarWidth(newWidth);
    }
  }, []);

  const handleMouseUp = useCallback(() => {
    isResizingRef.current = false;
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
  }, [handleMouseMove]);

  // Filtered files
  const filteredFiles = useMemo(() => {
    return files.filter((f) => {
      const matchesSearch = f.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = categoryFilter === 'all' || f.category === categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [files, searchQuery, categoryFilter]);

  // Total summary statistics
  const totalStats = useMemo(() => {
    const totalBytes = files.reduce((sum, f) => sum + (f.sizeBytes || 0), 0);
    const categoryCounts: Record<string, number> = {};
    files.forEach((f) => {
      categoryCounts[f.category] = (categoryCounts[f.category] || 0) + 1;
    });
    return {
      count: files.length,
      totalBytes,
      formattedTotal: formatBytes(totalBytes),
      categories: categoryCounts,
    };
  }, [files]);

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 space-y-3.5 font-sans">
      {/* Hidden File Input */}
      <input
        type="file"
        multiple
        ref={fileInputRef}
        onChange={(e) => handleUploadFiles(e.target.files)}
        className="hidden"
      />

      {/* Top Header / Control Toolbar matching standard Automation Studio header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle shrink-0">
        <div>
          <h1 className="text-base font-semibold text-text-primary tracking-tight flex items-center gap-2">
            <span>File Uploads & Assets Vault</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-secondary data-number">
              {totalStats.count} files
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-accent data-number">
              {totalStats.formattedTotal}
            </span>
          </h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Browse, inspect, and preview PDF documents, Excel spreadsheets, CSV data, JSON templates, and images.
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white transition text-xs font-semibold shadow-sm cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Upload File(s)</span>
          </button>
          <button
            onClick={() => loadFiles(selectedFileName || undefined)}
            disabled={loadingFiles}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border-hover transition text-xs font-medium cursor-pointer"
            title="Refresh File Vault"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border-hover transition"
            title={sidebarCollapsed ? 'Expand File Explorer' : 'Collapse File Explorer'}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Workspace: Split View Container */}
      <div
        ref={containerRef}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="flex-1 flex min-h-0 bg-surface-1 border border-border-subtle rounded-lg overflow-hidden relative shadow-sm"
      >
        {/* Drag & Drop Overlay */}
        {isDraggingOver && (
          <div className="absolute inset-0 z-50 bg-accent/15 backdrop-blur-md border-2 border-dashed border-accent flex flex-col items-center justify-center pointer-events-none transition-all">
            <UploadCloud className="w-14 h-14 text-accent animate-bounce mb-3" />
            <h3 className="text-base font-bold text-text-primary tracking-wide">Drop Files to Upload</h3>
            <p className="text-xs text-text-secondary mt-1">Files will be placed into the File Uploads vault</p>
          </div>
        )}

        {/* Left File Explorer Sidebar */}
        {!sidebarCollapsed && (
          <div
            style={{ width: `${sidebarWidth}px` }}
            className="flex flex-col border-r border-border-subtle bg-surface-2/60 shrink-0 select-none min-h-0"
          >
            {/* Search & Filter Bar */}
            <div className="p-3 border-b border-border-subtle flex flex-col gap-2.5 shrink-0 bg-surface-1">
              {/* Search Input */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-text-muted" />
                <input
                  type="text"
                  placeholder="Filter files by name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-surface-2 border border-border-subtle rounded-md pl-8 pr-7 py-1.5 text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent font-sans transition-colors"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-2 text-text-muted hover:text-text-primary"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Category Filter Pills using standard Automation Studio tab pills */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none text-[11px]">
                <button
                  onClick={() => setCategoryFilter('all')}
                  className={`tab-pill px-2 py-1 text-[11px] shrink-0 ${
                    categoryFilter === 'all' ? 'tab-pill-active' : 'tab-pill-inactive'
                  }`}
                >
                  All ({files.length})
                </button>
                <button
                  onClick={() => setCategoryFilter('pdf')}
                  className={`tab-pill px-2 py-1 text-[11px] shrink-0 ${
                    categoryFilter === 'pdf' ? 'tab-pill-active' : 'tab-pill-inactive'
                  }`}
                >
                  PDF ({totalStats.categories.pdf || 0})
                </button>
                <button
                  onClick={() => setCategoryFilter('excel')}
                  className={`tab-pill px-2 py-1 text-[11px] shrink-0 ${
                    categoryFilter === 'excel' ? 'tab-pill-active' : 'tab-pill-inactive'
                  }`}
                >
                  Excel ({totalStats.categories.excel || 0})
                </button>
                <button
                  onClick={() => setCategoryFilter('csv')}
                  className={`tab-pill px-2 py-1 text-[11px] shrink-0 ${
                    categoryFilter === 'csv' ? 'tab-pill-active' : 'tab-pill-inactive'
                  }`}
                >
                  CSV ({totalStats.categories.csv || 0})
                </button>
                <button
                  onClick={() => setCategoryFilter('json')}
                  className={`tab-pill px-2 py-1 text-[11px] shrink-0 ${
                    categoryFilter === 'json' ? 'tab-pill-active' : 'tab-pill-inactive'
                  }`}
                >
                  JSON ({totalStats.categories.json || 0})
                </button>
                <button
                  onClick={() => setCategoryFilter('image')}
                  className={`tab-pill px-2 py-1 text-[11px] shrink-0 ${
                    categoryFilter === 'image' ? 'tab-pill-active' : 'tab-pill-inactive'
                  }`}
                >
                  Image ({totalStats.categories.image || 0})
                </button>
              </div>
            </div>

            {/* File List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5 min-h-0">
              {filteredFiles.length === 0 ? (
                <div className="py-12 px-4 text-center text-text-muted text-xs">
                  <FolderArchive className="w-8 h-8 mx-auto mb-2 opacity-40 text-text-muted" />
                  <p className="text-text-secondary font-medium">No matching files found.</p>
                  <p className="text-[11px] text-text-muted mt-1">Upload files or adjust search filter.</p>
                </div>
              ) : (
                filteredFiles.map((file) => {
                  const isSelected = selectedFileName === file.name;
                  return (
                    <div
                      key={file.name}
                      onClick={() => setSelectedFileName(file.name)}
                      className={`group relative flex items-center justify-between p-2.5 rounded-md cursor-pointer transition-all border ${
                        isSelected
                          ? 'bg-accent-subtle/50 border-accent/40 text-text-primary shadow-xs'
                          : 'bg-surface-1 border-border-subtle hover:bg-surface-2 hover:border-border-hover text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        {/* Type Icon Badge */}
                        <div className={`p-1.5 rounded-md shrink-0 border ${getCategoryStyle(file.category)}`}>
                          {getCategoryIcon(file.category)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate text-text-primary" title={file.name}>
                            {file.name}
                          </p>
                          <div className="flex items-center gap-2 text-[10px] text-text-muted font-mono mt-0.5">
                            <span className="data-number">{file.formattedSize}</span>
                            <span>•</span>
                            <span>{formatRelativeDate(file.mtime)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Right Actions (Visible on hover or selected) */}
                      <div className="flex items-center gap-1 opacity-75 group-hover:opacity-100 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDesktop(file.name);
                          }}
                          title="Open with... (choose application on desktop)"
                          className="p-1 rounded text-text-muted hover:text-accent hover:bg-surface-3 transition-colors"
                        >
                          <Monitor className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={`/api/files/download/${encodeURIComponent(file.name)}`}
                          download={file.name}
                          onClick={(e) => e.stopPropagation()}
                          title="Download file"
                          className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-3 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopy(`File Uploads/${file.name}`, `path-${file.name}`, 'Copied path');
                          }}
                          title="Copy relative path"
                          className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-3 transition-colors"
                        >
                          {copiedId === `path-${file.name}` ? (
                            <Check className="w-3.5 h-3.5 text-success-text" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteConfirmTarget(file.name);
                          }}
                          title="Delete file"
                          className="p-1 rounded text-text-muted hover:text-danger hover:bg-danger-subtle transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Bottom Vault Hint */}
            <div className="px-3 py-2 border-t border-border-subtle text-[11px] text-text-muted flex items-center justify-between shrink-0 bg-surface-1">
              <span>Vault Directory:</span>
              <code className="text-[10px] text-text-secondary font-mono bg-surface-2 border border-border-subtle px-1.5 py-0.5 rounded">
                File Uploads/
              </code>
            </div>
          </div>
        )}

        {/* Resizable Divider Handle */}
        {!sidebarCollapsed && (
          <div
            onMouseDown={handleMouseDown}
            className="w-1 hover:w-1.5 bg-border-subtle hover:bg-accent cursor-col-resize transition-all shrink-0 z-10"
            title="Drag to resize explorer"
          />
        )}

        {/* Right Preview Workspace */}
        <div className="flex-1 flex flex-col min-w-0 bg-canvas/30 min-h-0 overflow-hidden">
          {!selectedFileName ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-text-muted">
              <FolderArchive className="w-16 h-16 text-text-muted/50 mb-4 stroke-[1.2]" />
              <h2 className="text-sm font-semibold text-text-primary">No File Selected</h2>
              <p className="text-xs text-text-secondary max-w-md mt-1 mb-4">
                Select any file from the explorer on the left or drop new files here to preview PDF documents,
                inspect spreadsheets, or review JSON structures.
              </p>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                <span>Upload New Files</span>
              </button>
            </div>
          ) : loadingPreview ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 text-text-secondary">
              <RefreshCw className="w-6 h-6 animate-spin text-accent" />
              <p className="text-xs">Loading and parsing file preview...</p>
            </div>
          ) : previewError ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-danger-text">
              <AlertCircle className="w-12 h-12 mb-3 stroke-[1.5] text-danger" />
              <h3 className="text-sm font-semibold text-text-primary">Unable to preview file</h3>
              <p className="text-xs text-text-secondary mt-1 max-w-md">{previewError}</p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* Preview Header Bar */}
              <div className="px-4 py-2.5 border-b border-border-subtle bg-surface-1 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`p-1.5 rounded-md border ${getCategoryStyle(previewData?.category || 'other')}`}>
                    {getCategoryIcon(previewData?.category || 'other')}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-xs font-semibold text-text-primary truncate" title={previewData?.name}>
                        {previewData?.name}
                      </h2>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded font-semibold uppercase ${getCategoryBadgeStyle(previewData?.category || 'other')}`}>
                        {previewData?.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-text-muted font-mono mt-0.5">
                      <span className="data-number">{previewData?.formattedSize}</span>
                      <span>•</span>
                      <span>Modified: {previewData?.mtime ? new Date(previewData.mtime).toLocaleString() : 'N/A'}</span>
                    </div>
                  </div>
                </div>

                {/* Format-Specific Action Controls */}
                <div className="flex items-center gap-2">
                  {/* JSON specific action */}
                  {previewData?.category === 'json' && (
                    <button
                      onClick={() => navigate('comparison-tools')}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-accent-subtle hover:bg-accent/20 text-accent border border-accent-border text-xs font-medium transition-colors"
                      title="Open in Comparison Studio to diff this template against live API responses"
                    >
                      <GitCompare className="w-3.5 h-3.5" />
                      <span>Compare in Studio</span>
                    </button>
                  )}

                  {/* CSV specific view mode toggle */}
                  {previewData?.category === 'csv' && (
                    <div className="flex items-center rounded-md bg-surface-2 p-0.5 border border-border-subtle text-xs">
                      <button
                        onClick={() => setCsvViewMode('table')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors ${
                          csvViewMode === 'table' ? 'bg-accent text-white shadow-xs' : 'text-text-secondary hover:text-text-primary'
                        }`}
                      >
                        <Table className="w-3.5 h-3.5" />
                        <span>Data Grid</span>
                      </button>
                      <button
                        onClick={() => setCsvViewMode('raw')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors ${
                          csvViewMode === 'raw' ? 'bg-accent text-white shadow-xs' : 'text-text-secondary hover:text-text-primary'
                        }`}
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        <span>Raw Text</span>
                      </button>
                    </div>
                  )}

                  {/* Image specific zoom controls */}
                  {previewData?.category === 'image' && (
                    <div className="flex items-center gap-1 bg-surface-2 px-2 py-1 rounded-md border border-border-subtle text-xs">
                      <button
                        onClick={() => {
                          setImageFit(false);
                          setImageZoom((prev) => Math.max(25, prev - 25));
                        }}
                        className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-3"
                        title="Zoom out"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono text-[11px] text-text-primary px-1 data-number">
                        {imageFit ? 'Fit' : `${imageZoom}%`}
                      </span>
                      <button
                        onClick={() => {
                          setImageFit(false);
                          setImageZoom((prev) => Math.min(300, prev + 25));
                        }}
                        className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-surface-3"
                        title="Zoom in"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setImageFit(!imageFit);
                          if (!imageFit) setImageZoom(100);
                        }}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                          imageFit ? 'bg-accent/20 border-accent-border text-accent font-semibold' : 'bg-surface-3 border-border-subtle text-text-secondary'
                        }`}
                      >
                        Fit
                      </button>
                    </div>
                  )}

                  {/* Generic actions: Open in new tab & Download */}
                  <a
                    href={`/api/files/raw/${encodeURIComponent(previewData?.name || '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-xs font-medium transition-colors"
                    title="Open raw file in a new browser tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in Tab</span>
                  </a>

                  <button
                    onClick={() => handleOpenDesktop(previewData?.name)}
                    disabled={openingDesktop}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-xs font-medium transition-colors cursor-pointer"
                    title="Open with... (choose desktop application)"
                  >
                    <Monitor className={`w-3.5 h-3.5 text-accent ${openingDesktop ? 'animate-spin' : ''}`} />
                    <span>Open in Desktop</span>
                  </button>

                  <a
                    href={`/api/files/download/${encodeURIComponent(previewData?.name || '')}`}
                    download={previewData?.name}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-xs font-medium transition-colors"
                    title="Download file to computer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                </div>
              </div>

              {/* Format-Specific Viewers Container */}
              <div className="flex-1 min-h-0 relative overflow-hidden flex flex-col bg-surface-1">
                {/* 1. PDF Viewer */}
                {previewData?.category === 'pdf' && (
                  <div className="flex-1 flex flex-col min-h-0 relative bg-surface-2">
                    <iframe
                      src={`/api/files/raw/${encodeURIComponent(previewData.name)}#toolbar=1`}
                      className="w-full h-full border-0 rounded-b-lg bg-surface-2"
                      title={previewData.name}
                    />
                    <div className="px-4 py-2 border-t border-border-subtle bg-surface-1 text-xs text-text-secondary flex items-center justify-between shrink-0 font-mono">
                      <span>Native PDF viewer with search, zoom, and print navigation enabled.</span>
                      <a
                        href={`/api/files/raw/${encodeURIComponent(previewData.name)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-accent hover:underline text-xs font-medium"
                      >
                        Open in Full Window
                      </a>
                    </div>
                  </div>
                )}

                {/* 2. Excel Spreadsheet Viewer */}
                {previewData?.category === 'excel' && (
                  <div className="flex-1 flex flex-col min-h-0">
                    {/* Sheet Selection Tabs & Table Search */}
                    <div className="px-4 py-2 border-b border-border-subtle bg-surface-2/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
                        {(previewData.sheets || []).map((sheet, idx) => (
                          <button
                            key={sheet.name}
                            onClick={() => setActiveExcelSheetIndex(idx)}
                            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                              activeExcelSheetIndex === idx
                                ? 'bg-accent text-white shadow-xs font-semibold'
                                : 'bg-surface-1 text-text-secondary hover:text-text-primary hover:bg-surface-3 border border-border-subtle'
                            }`}
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            <span>{sheet.name}</span>
                            <span className="text-[10px] opacity-75 font-mono data-number">({sheet.totalRows})</span>
                          </button>
                        ))}
                      </div>

                      {/* Filter Search inside Excel */}
                      <div className="relative min-w-[200px]">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-text-muted" />
                        <input
                          type="text"
                          placeholder="Search rows in sheet..."
                          value={excelTableSearch}
                          onChange={(e) => setExcelTableSearch(e.target.value)}
                          className="w-full bg-surface-1 border border-border-subtle rounded-md pl-8 pr-6 py-1 text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent font-sans"
                        />
                        {excelTableSearch && (
                          <button
                            onClick={() => setExcelTableSearch('')}
                            className="absolute right-2 top-1.5 text-text-muted hover:text-text-primary"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Excel Table Render */}
                    <div className="flex-1 min-h-0 overflow-auto p-3 bg-canvas/20">
                      {(() => {
                        const currentSheet = (previewData.sheets || [])[activeExcelSheetIndex];
                        if (!currentSheet || !currentSheet.rows) {
                          return (
                            <div className="p-8 text-center text-text-muted text-xs">
                              No rows found in this sheet.
                            </div>
                          );
                        }

                        // Filter rows by table search
                        const filteredRows = currentSheet.rows.filter((row) => {
                          if (!excelTableSearch) return true;
                          return row.some((cell) =>
                            String(cell ?? '').toLowerCase().includes(excelTableSearch.toLowerCase())
                          );
                        });

                        return (
                          <div className="border border-border-subtle rounded-lg overflow-hidden bg-surface-1 shadow-xs">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-surface-2 text-text-secondary font-semibold border-b border-border-subtle sticky top-0 z-10 shadow-xs">
                                  <th className="px-3 py-2 border-r border-border-subtle w-12 text-center text-text-muted font-mono text-[11px]">
                                    #
                                  </th>
                                  {currentSheet.headers.map((hdr, hIdx) => (
                                    <th
                                      key={hIdx}
                                      className="px-3 py-2 border-r border-border-subtle font-semibold text-text-primary whitespace-nowrap"
                                    >
                                      {hdr}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border-subtle">
                                {filteredRows.length === 0 ? (
                                  <tr>
                                    <td
                                      colSpan={currentSheet.headers.length + 1}
                                      className="px-4 py-8 text-center text-text-muted"
                                    >
                                      No rows match the search query "{excelTableSearch}".
                                    </td>
                                  </tr>
                                ) : (
                                  filteredRows.map((row, rIdx) => (
                                    <tr
                                      key={rIdx}
                                      className="hover:bg-surface-2/60 transition-colors group text-text-primary"
                                    >
                                      <td className="px-3 py-1.5 border-r border-border-subtle text-center font-mono text-[10px] text-text-muted bg-surface-2/40">
                                        {rIdx + 1}
                                      </td>
                                      {currentSheet.headers.map((_, cIdx) => {
                                        const cellVal = row[cIdx];
                                        const displayVal = cellVal !== undefined && cellVal !== null ? String(cellVal) : '';
                                        return (
                                          <td
                                            key={cIdx}
                                            onClick={() => handleCopy(displayVal, `cell-${rIdx}-${cIdx}`, 'Cell copied')}
                                            className="px-3 py-1.5 border-r border-border-subtle truncate max-w-xs cursor-pointer hover:bg-surface-3/50"
                                            title="Click to copy value"
                                          >
                                            <span className={typeof cellVal === 'number' ? 'font-mono text-accent font-medium data-number' : ''}>
                                              {displayVal}
                                            </span>
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Excel Footer Info */}
                    <div className="px-4 py-2 border-t border-border-subtle bg-surface-1 text-xs text-text-muted flex items-center justify-between shrink-0 font-mono">
                      <span>
                        Showing sheet: {(previewData.sheets || [])[activeExcelSheetIndex]?.name || 'Sheet'} (
                        {(previewData.sheets || [])[activeExcelSheetIndex]?.totalRows || 0} rows,{' '}
                        {(previewData.sheets || [])[activeExcelSheetIndex]?.totalCols || 0} columns)
                      </span>
                      <span>Click any cell to copy value</span>
                    </div>
                  </div>
                )}

                {/* 3. CSV Viewer */}
                {previewData?.category === 'csv' && (
                  <div className="flex-1 flex flex-col min-h-0">
                    {csvViewMode === 'table' ? (
                      <div className="flex-1 min-h-0 overflow-auto p-3 bg-canvas/20">
                        <div className="border border-border-subtle rounded-lg overflow-hidden bg-surface-1 shadow-xs">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-surface-2 text-text-secondary font-semibold border-b border-border-subtle sticky top-0 z-10 shadow-xs">
                                <th className="px-3 py-2 border-r border-border-subtle w-12 text-center text-text-muted font-mono text-[11px]">
                                  #
                                </th>
                                {(previewData.headers || []).map((hdr, hIdx) => (
                                  <th
                                    key={hIdx}
                                    className="px-3 py-2 border-r border-border-subtle font-semibold text-text-primary whitespace-nowrap"
                                  >
                                    {hdr}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border-subtle">
                              {(previewData.rows || []).map((row, rIdx) => (
                                <tr
                                  key={rIdx}
                                  className="hover:bg-surface-2/60 transition-colors group text-text-primary"
                                >
                                  <td className="px-3 py-1.5 border-r border-border-subtle text-center font-mono text-[10px] text-text-muted bg-surface-2/40">
                                    {rIdx + 1}
                                  </td>
                                  {(previewData.headers || []).map((_, cIdx) => (
                                    <td
                                      key={cIdx}
                                      onClick={() => handleCopy(String(row[cIdx] ?? ''), `csv-${rIdx}-${cIdx}`, 'Cell copied')}
                                      className="px-3 py-1.5 border-r border-border-subtle truncate max-w-xs cursor-pointer hover:bg-surface-3/50"
                                      title="Click to copy value"
                                    >
                                      {String(row[cIdx] ?? '')}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 min-h-0">
                        <Editor
                          height="100%"
                          language="plaintext"
                          beforeMount={defineMonacoThemes}
                          theme={getMonacoTheme(resolvedMonacoTheme || resolvedTheme)}
                          value={previewData.rawText || ''}
                          options={{
                            readOnly: true,
                            minimap: { enabled: false },
                            fontSize: 12,
                            wordWrap: 'on',
                            lineNumbers: 'on',
                            scrollBeyondLastLine: false,
                          }}
                        />
                      </div>
                    )}
                    <div className="px-4 py-2 border-t border-border-subtle bg-surface-1 text-xs text-text-muted flex items-center justify-between shrink-0 font-mono">
                      <span>Total rows: {previewData.totalRows || 0}</span>
                      <span>Category: Delimited Data</span>
                    </div>
                  </div>
                )}

                {/* 4. Image Viewer */}
                {previewData?.category === 'image' && (
                  <div className="flex-1 flex flex-col min-h-0">
                    <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-6 bg-canvas/40">
                      <img
                        src={`/api/files/raw/${encodeURIComponent(previewData.name)}`}
                        alt={previewData.name}
                        style={{
                          transform: imageFit ? 'none' : `scale(${imageZoom / 100})`,
                          maxWidth: imageFit ? '100%' : 'none',
                          maxHeight: imageFit ? '100%' : 'none',
                        }}
                        className="rounded-lg shadow-elevated border border-border-subtle transition-transform origin-center object-contain bg-surface-1"
                      />
                    </div>
                    <div className="px-4 py-2 border-t border-border-subtle bg-surface-1 text-xs text-text-muted flex items-center justify-between shrink-0 font-mono">
                      <span>Format: {previewData.ext?.toUpperCase() || 'IMAGE'}</span>
                      <span>Zoom: {imageFit ? 'Fit to Screen' : `${imageZoom}%`}</span>
                    </div>
                  </div>
                )}

                {/* 5. JSON Viewer */}
                {previewData?.category === 'json' && (
                  <div className="flex-1 flex flex-col min-h-0">
                    {/* JSON Status Banner */}
                    <div className="px-4 py-2 border-b border-border-subtle bg-surface-1 flex items-center justify-between shrink-0 text-xs">
                      <div className="flex items-center gap-2">
                        {previewData.isValidJson ? (
                          <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-success-subtle text-success-text border border-success-border font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Valid JSON Structure
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-danger-subtle text-danger-text border border-danger-border font-medium">
                            <AlertCircle className="w-3.5 h-3.5" />
                            Syntax Error
                          </span>
                        )}
                        <span className="text-text-muted font-mono data-number">
                          {previewData.keyCount !== undefined ? `${previewData.keyCount} root keys/elements` : ''}
                        </span>
                      </div>
                      <button
                        onClick={() => handleCopy(previewData.rawText || '', 'json-raw', 'JSON payload copied')}
                        className="flex items-center gap-1 text-text-secondary hover:text-text-primary text-xs font-mono"
                      >
                        {copiedId === 'json-raw' ? <Check className="w-3.5 h-3.5 text-success-text" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>Copy JSON</span>
                      </button>
                    </div>

                    {/* Monaco Editor for JSON */}
                    <div className="flex-1 min-h-0">
                      <Editor
                        height="100%"
                        language="json"
                        beforeMount={defineMonacoThemes}
                        theme={getMonacoTheme(resolvedMonacoTheme || resolvedTheme)}
                        value={
                          previewData.parsedJson
                            ? JSON.stringify(previewData.parsedJson, null, 2)
                            : previewData.rawText || ''
                        }
                        options={{
                          readOnly: true,
                          minimap: { enabled: true },
                          fontSize: 12,
                          wordWrap: 'on',
                          lineNumbers: 'on',
                          scrollBeyondLastLine: false,
                          formatOnPaste: false,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* 6. Text / Log Viewer */}
                {previewData?.category === 'text' && (
                  <div className="flex-1 flex flex-col min-h-0">
                    <div className="px-4 py-2 border-b border-border-subtle bg-surface-1 flex items-center justify-between shrink-0 text-xs text-text-muted font-mono">
                      <span>Lines: {previewData.lineCount || 0}</span>
                      <button
                        onClick={() => handleCopy(previewData.rawText || '', 'text-raw', 'Content copied')}
                        className="flex items-center gap-1 text-text-secondary hover:text-text-primary"
                      >
                        {copiedId === 'text-raw' ? <Check className="w-3.5 h-3.5 text-success-text" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>Copy Text</span>
                      </button>
                    </div>
                    <div className="flex-1 min-h-0">
                      <Editor
                        height="100%"
                        language={getTextEditorLanguage(previewData.ext || '')}
                        beforeMount={defineMonacoThemes}
                        theme={getMonacoTheme(resolvedMonacoTheme || resolvedTheme)}
                        value={previewData.rawText || ''}
                        options={{
                          readOnly: true,
                          minimap: { enabled: false },
                          fontSize: 12,
                          wordWrap: 'on',
                          lineNumbers: 'on',
                          scrollBeyondLastLine: false,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* 7. Other / Unsupported Binary Viewer */}
                {previewData?.category === 'other' && (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-text-secondary">
                    <FileIcon className="w-16 h-16 text-text-muted/60 mb-4 stroke-[1.2]" />
                    <h3 className="text-base font-semibold text-text-primary">Binary or Custom Document</h3>
                    <p className="text-xs text-text-secondary max-w-sm mt-1 mb-4">
                      Direct in-browser inspection is not available for this binary format ({previewData.ext}).
                      You can download the file directly to inspect it on your local system.
                    </p>
                    <a
                      href={`/api/files/download/${encodeURIComponent(previewData.name)}`}
                      download={previewData.name}
                      className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold shadow-sm transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download {previewData.name}</span>
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface-1 border border-border-subtle rounded-xl max-w-md w-full p-5 shadow-dropdown animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 rounded-md bg-danger-subtle border border-danger-border text-danger">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-text-primary">Delete File from Vault?</h3>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed mb-4">
              Are you sure you want to permanently delete <strong className="text-text-primary font-semibold">{deleteConfirmTarget}</strong> from the File Uploads directory? Any automation test or comparison using this template may be impacted.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setDeleteConfirmTarget(null)}
                className="px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary text-xs font-medium border border-border-subtle transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteFile(deleteConfirmTarget)}
                className="px-3.5 py-1.5 rounded-md bg-danger hover:bg-danger/90 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                Delete File
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Category style & icon helpers using theme tokens
function getCategoryIcon(category: string) {
  switch (category) {
    case 'pdf':
      return <FileText className="w-4 h-4 text-danger-text" />;
    case 'excel':
      return <FileSpreadsheet className="w-4 h-4 text-success-text" />;
    case 'csv':
      return <Table className="w-4 h-4 text-info-text" />;
    case 'image':
      return <ImageIcon className="w-4 h-4 text-accent" />;
    case 'json':
      return <Code2 className="w-4 h-4 text-warning-text" />;
    case 'text':
      return <FileCode className="w-4 h-4 text-text-secondary" />;
    default:
      return <FileIcon className="w-4 h-4 text-text-muted" />;
  }
}

function getCategoryStyle(category: string) {
  switch (category) {
    case 'pdf':
      return 'bg-danger-subtle border-danger-border text-danger-text';
    case 'excel':
      return 'bg-success-subtle border-success-border text-success-text';
    case 'csv':
      return 'bg-info-subtle border-info-border text-info-text';
    case 'image':
      return 'bg-accent-subtle border-accent-border text-accent';
    case 'json':
      return 'bg-warning-subtle border-warning-border text-warning-text';
    case 'text':
      return 'bg-surface-2 border-border-subtle text-text-secondary';
    default:
      return 'bg-surface-2 border-border-subtle text-text-muted';
  }
}

function getCategoryBadgeStyle(category: string) {
  switch (category) {
    case 'pdf':
      return 'bg-danger-subtle text-danger-text border border-danger-border';
    case 'excel':
      return 'bg-success-subtle text-success-text border border-success-border';
    case 'csv':
      return 'bg-info-subtle text-info-text border border-info-border';
    case 'image':
      return 'bg-accent-subtle text-accent border border-accent-border';
    case 'json':
      return 'bg-warning-subtle text-warning-text border border-warning-border';
    case 'text':
      return 'bg-surface-2 text-text-secondary border border-border-subtle';
    default:
      return 'bg-surface-2 text-text-muted border border-border-subtle';
  }
}

function getTextEditorLanguage(ext: string): string {
  const clean = ext.replace(/^\./, '').toLowerCase();
  switch (clean) {
    case 'md':
      return 'markdown';
    case 'xml':
    case 'html':
      return 'html';
    case 'yaml':
    case 'yml':
      return 'yaml';
    case 'js':
      return 'javascript';
    case 'ts':
      return 'typescript';
    default:
      return 'plaintext';
  }
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function formatRelativeDate(isoDate: string): string {
  try {
    const date = new Date(isoDate);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMin / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMin < 2) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return 'Recently';
  }
}
