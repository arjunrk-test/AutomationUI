import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Code2,
  X,
  RotateCw,
  FolderTree,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  Loader2,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { api } from '../api/client';
import { ThemeToggle } from './ThemeToggle';

interface GodModeViewProps {
  isOpen: boolean;
  onClose: () => void;
  frameworkRoot?: string;
  projectName?: string;
}

export const GodModeView: React.FC<GodModeViewProps> = ({
  isOpen,
  onClose,
  frameworkRoot = '',
  projectName = 'Automation Studio',
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [ideUrl, setIdeUrl] = useState<string>('');
  const [activePort, setActivePort] = useState<number>(4050);
  const [activeRootDir, setActiveRootDir] = useState<string>(frameworkRoot);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const initGodMode = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await api.startGodMode();
      if (res.success || res.alreadyRunning) {
        setIdeUrl(res.url);
        setActivePort(res.port);
        setActiveRootDir(res.rootDir || frameworkRoot);
        setLoading(false);
      } else {
        setError(res.error || 'Failed to start VS Code runtime process.');
        setLoading(false);
      }
    } catch (err: any) {
      setError(err.message || 'Could not communicate with Automation Studio God Mode backend service.');
      setLoading(false);
    }
  }, [frameworkRoot]);

  useEffect(() => {
    if (isOpen) {
      initGodMode();
    }
  }, [isOpen, initGodMode]);

  // Handle escape key to exit God Mode
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // If Escape pressed while not typing in an input
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag !== 'input' && tag !== 'textarea') {
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleReloadIframe = () => {
    if (iframeRef.current && ideUrl) {
      iframeRef.current.src = ideUrl;
    }
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      data-testid="god-mode-viewport"
      className="fixed inset-0 z-50 flex flex-col bg-canvas text-text-primary font-sans select-none overflow-hidden"
    >
      {/* Studio Themed Header Bar */}
      <header className="h-10 px-3.5 bg-header border-b border-border-subtle flex items-center justify-between shrink-0 text-xs shadow-xs">
        {/* Left: Branding & Status */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 font-medium">
            <div className="w-5 h-5 rounded-md bg-accent-subtle border border-accent-border flex items-center justify-center shrink-0">
              <Code2 className="w-3.5 h-3.5 text-accent" />
            </div>
            <span className="font-semibold text-text-primary tracking-tight">God Mode</span>
            <span className="text-border-subtle font-mono text-[11px]">|</span>
            <span className="text-text-secondary font-mono text-[11px] truncate">VS Code Environment</span>
          </div>

          {/* Root Directory Pill */}
          <div
            data-testid="god-mode-root-dir"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-2 border border-border-subtle text-[11px] font-mono text-text-secondary max-w-xs md:max-w-md truncate"
            title={`Project Workspace Root: ${activeRootDir}`}
          >
            <FolderTree className="w-3 h-3 text-accent shrink-0" />
            <span className="truncate">{activeRootDir || projectName}</span>
          </div>

          {/* Localhost Protection Badge */}
          <div className="hidden lg:flex items-center gap-1.5 text-[10px] text-success-text font-mono bg-success-subtle border border-success-border px-2 py-0.5 rounded-md">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>127.0.0.1:{activePort} (Localhost Only)</span>
          </div>
        </div>

        {/* Right: Controls & Exit Button */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Studio Theme Toggle */}
          <ThemeToggle variant="compact" />

          <div className="h-4 w-px bg-border-subtle mx-1" />

          {/* Reload Iframe */}
          <button
            onClick={handleReloadIframe}
            disabled={loading || !!error}
            className="p-1.5 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-muted hover:text-text-primary disabled:opacity-40 transition cursor-pointer"
            title="Reload IDE View"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          {/* Fullscreen Toggle */}
          <button
            onClick={handleToggleFullscreen}
            className="p-1.5 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-muted hover:text-text-primary transition cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <div className="h-4 w-px bg-border-subtle mx-1" />

          {/* Exit God Mode Button */}
          <button
            data-testid="god-mode-exit-button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-danger-subtle hover:bg-danger/20 border border-danger-border text-danger-text hover:text-danger font-medium text-xs transition cursor-pointer shadow-xs"
            title="Exit God Mode and return to Automation Studio (Esc)"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit God Mode</span>
          </button>
        </div>
      </header>

      {/* Main Viewport Content */}
      <div className="flex-1 w-full h-[calc(100vh-40px)] relative bg-canvas overflow-hidden">
        {/* Loading Overlay */}
        {loading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-canvas/95 backdrop-blur-sm p-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-accent-subtle border border-accent-border flex items-center justify-center mb-4 animate-pulse shadow-md">
              <Code2 className="w-8 h-8 text-accent" />
            </div>
            <h3 className="text-base font-semibold text-text-primary tracking-tight mb-1">
              Initializing God Mode
            </h3>
            <p className="text-xs text-text-secondary max-w-sm mb-4">
              Starting local VS Code server on host machine bound to <code className="text-accent font-mono font-medium px-1.5 py-0.5 rounded bg-surface-2 border border-border-subtle">127.0.0.1:{activePort}</code>...
            </p>
            <div className="flex items-center gap-2 text-xs text-text-muted font-mono bg-surface-2/60 border border-border-subtle px-3 py-1.5 rounded-md">
              <Loader2 className="w-4 h-4 animate-spin text-accent" />
              <span>Attaching project root: {activeRootDir || '...'}</span>
            </div>
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-canvas p-6 text-center">
            <div className="w-12 h-12 rounded-xl bg-warning-subtle border border-warning-border flex items-center justify-center mb-4 text-warning">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold text-text-primary tracking-tight mb-2">
              VS Code Engine Unavailable
            </h3>
            <p className="text-xs text-text-secondary max-w-md mb-6 leading-relaxed">
              {error}
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={initGodMode}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-medium transition cursor-pointer shadow-sm"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Retry Launch
              </button>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-secondary hover:text-text-primary text-xs font-medium transition cursor-pointer"
              >
                Return to Studio
              </button>
            </div>
          </div>
        )}

        {/* Embedded VS Code Iframe */}
        {ideUrl && (
          <iframe
            ref={iframeRef}
            data-testid="god-mode-iframe"
            src={ideUrl}
            title="God Mode - VS Code"
            className="w-full h-full border-0 block bg-canvas"
            allow="clipboard-read; clipboard-write; fullscreen; cross-origin-isolated; execution-while-out-of-viewport; accelerometer; ambient-light-sensor; camera; encrypted-media; geolocation; gyroscope; microphone; midi; payment; vr"
          />
        )}
      </div>
    </div>
  );
};
