import React, { useEffect, useState, useRef } from 'react';
import {
  FileBarChart2,
  ExternalLink,
  FileCode,
  FileText,
  Mail,
  RefreshCw,
  Folder,
  Layers,
  Eye,
  Maximize2,
  Minimize2,
  RotateCw,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { ThemeToggle } from '../components/ThemeToggle';
import type { ReportItem } from '../types';

export const ReportsPage: React.FC = () => {
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewReport, setPreviewReport] = useState<{ url: string; title: string; suite: string } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await api.getReports();
      setReports(res.reports);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  // Handle Escape key to close in-studio report preview
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && previewReport) {
        setPreviewReport(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewReport]);

  const handleReloadPreview = () => {
    if (iframeRef.current && previewReport) {
      iframeRef.current.src = previewReport.url;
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

  return (
    <div className="space-y-5 font-sans">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <h1 className="text-base font-semibold text-text-primary tracking-tight flex items-center gap-2">
            <span>Test Report Artifacts</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-secondary data-number">
              {reports.length} Artifact Sets
            </span>
          </h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Sandboxed access to Playwright HTML reports, interactive dashboards, and JUnit XML outputs.
          </p>
        </div>
        <button
          onClick={loadReports}
          disabled={loading}
          className="self-start sm:self-auto flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border-hover transition text-xs font-medium cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-accent' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Reports Grid */}
      {reports.length === 0 ? (
        <div className="panel p-16 text-center text-xs text-text-muted italic bg-surface-1">
          No reports found in <code>reports/</code>. Run a test suite to generate report artifacts.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
          {reports.map((report) => (
            <div
              key={report.id}
              className="panel panel-interactive p-5 flex flex-col justify-between space-y-4 bg-surface-1 border border-border-subtle hover:border-border-hover transition shadow-xs"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-md bg-surface-2 border border-border-subtle flex items-center justify-center text-text-muted shrink-0">
                    {report.id === 'all-suites' ? (
                      <Layers className="w-4 h-4 text-accent" />
                    ) : (
                      <Folder className="w-4 h-4 text-accent" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xs font-semibold text-text-primary truncate">
                      {report.name}
                    </h2>
                    <p className="text-[10px] text-text-muted font-mono truncate">
                      reports/{report.suiteName}
                    </p>
                  </div>
                </div>

                {report.modifiedTime && (
                  <p className="text-[11px] text-text-muted mt-2 font-mono">
                    Last Generated: {new Date(report.modifiedTime).toLocaleString()}
                  </p>
                )}

                {/* Report Formats */}
                <div className="mt-3.5 space-y-1.5">
                  <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider font-mono block">
                    Available Artifacts
                  </span>

                  <div className="space-y-1.5 text-xs pt-1">
                    {/* Interactive Dashboard */}
                    {report.hasDashboard && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            setPreviewReport({
                              url: `/api/reports/view/${report.suiteName}/dashboard.html`,
                              title: `Smart Dashboard — ${report.name}`,
                              suite: report.suiteName,
                            })
                          }
                          className="flex-1 flex items-center justify-between p-2 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-primary transition group text-left cursor-pointer"
                          title="Preview Smart Dashboard in Automation Studio"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileBarChart2 className="w-3.5 h-3.5 text-accent shrink-0" />
                            <span className="font-medium text-[11px] truncate">Interactive Smart Dashboard</span>
                          </div>
                          <Eye className="w-3 h-3 text-text-muted group-hover:text-accent transition shrink-0" />
                        </button>
                        <a
                          href={`/api/reports/view/${report.suiteName}/dashboard.html`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-muted hover:text-text-primary transition cursor-pointer"
                          title="Open Smart Dashboard in new browser tab"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}

                    {/* Playwright HTML Report */}
                    {report.hasHtmlReport && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            setPreviewReport({
                              url:
                                report.id === 'playwright-report'
                                  ? '/api/reports/view/index.html'
                                  : `/api/reports/view/${report.suiteName}/html/index.html`,
                              title: `Playwright Report — ${report.name}`,
                              suite: report.suiteName,
                            })
                          }
                          className="flex-1 flex items-center justify-between p-2 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-secondary hover:text-text-primary transition group text-left cursor-pointer"
                          title="Preview Playwright HTML Report in Automation Studio"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileCode className="w-3.5 h-3.5 text-text-muted shrink-0" />
                            <span className="text-[11px] truncate">Playwright HTML Report</span>
                          </div>
                          <Eye className="w-3 h-3 text-text-muted group-hover:text-text-primary transition shrink-0" />
                        </button>
                        <a
                          href={
                            report.id === 'playwright-report'
                              ? '/api/reports/view/index.html'
                              : `/api/reports/view/${report.suiteName}/html/index.html`
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-muted hover:text-text-primary transition cursor-pointer"
                          title="Open Playwright Report in new browser tab"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}

                    {/* JUnit XML */}
                    {report.hasResultsXml && (
                      <a
                        href={`/api/reports/view/${report.suiteName}/results.xml`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between p-1.5 rounded bg-surface-2/40 hover:bg-surface-2 text-text-muted hover:text-text-primary transition text-[11px] group border border-border-subtle"
                      >
                        <div className="flex items-center gap-2">
                          <FileText className="w-3 h-3 text-text-muted" />
                          <span className="font-mono">results.xml</span>
                        </div>
                        <ExternalLink className="w-2.5 h-2.5 text-text-muted group-hover:text-text-primary transition" />
                      </a>
                    )}

                    {/* JSON Results */}
                    {report.hasResultsJson && (
                      <a
                        href={`/api/reports/view/${report.suiteName}/results.json`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between p-1.5 rounded bg-surface-2/40 hover:bg-surface-2 text-text-muted hover:text-text-primary transition text-[11px] group border border-border-subtle"
                      >
                        <div className="flex items-center gap-2">
                          <FileCode className="w-3 h-3 text-text-muted" />
                          <span className="font-mono">results.json</span>
                        </div>
                        <ExternalLink className="w-2.5 h-2.5 text-text-muted group-hover:text-text-primary transition" />
                      </a>
                    )}

                    {/* Email HTML Preview */}
                    {report.hasEmailHtml && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            setPreviewReport({
                              url: `/api/reports/view/${report.suiteName}/email.html`,
                              title: `Email Notification Preview — ${report.name}`,
                              suite: report.suiteName,
                            })
                          }
                          className="flex-1 flex items-center justify-between p-1.5 rounded bg-surface-2/40 hover:bg-surface-2 text-text-muted hover:text-text-primary transition text-[11px] group border border-border-subtle text-left cursor-pointer"
                          title="Preview Email HTML in Automation Studio"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Mail className="w-3 h-3 text-text-muted shrink-0" />
                            <span className="font-mono truncate">email.html</span>
                          </div>
                          <Eye className="w-2.5 h-2.5 text-text-muted group-hover:text-text-primary transition shrink-0" />
                        </button>
                        <a
                          href={`/api/reports/view/${report.suiteName}/email.html`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded bg-surface-2/40 hover:bg-surface-2 border border-border-subtle text-text-muted hover:text-text-primary transition cursor-pointer"
                          title="Open Email HTML in new browser tab"
                        >
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-border-subtle flex items-center justify-between text-[11px] text-text-muted font-mono">
                <span>Verified artifact sandbox</span>
                <span className="text-success font-medium flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-success" />
                  Ready
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Embedded Studio Report Viewer Overlay */}
      {previewReport && (
        <div className="fixed inset-0 z-50 flex flex-col bg-canvas text-text-primary font-sans select-none overflow-hidden animate-fade-in">
          {/* Studio Themed Top Bar */}
          <header className="h-10 px-3.5 bg-header border-b border-border-subtle flex items-center justify-between shrink-0 text-xs shadow-xs">
            {/* Left: Branding & Report Info */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center gap-2 font-medium">
                <div className="w-5 h-5 rounded-md bg-accent-subtle border border-accent-border flex items-center justify-center shrink-0">
                  <FileBarChart2 className="w-3.5 h-3.5 text-accent" />
                </div>
                <span className="font-semibold text-text-primary tracking-tight truncate">
                  {previewReport.title}
                </span>
              </div>

              {/* Suite Pill */}
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-surface-2 border border-border-subtle text-[11px] font-mono text-text-secondary truncate">
                <Folder className="w-3 h-3 text-accent shrink-0" />
                <span>reports/{previewReport.suite}</span>
              </div>
            </div>

            {/* Right: Controls & Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Studio Theme Toggle */}
              <ThemeToggle variant="compact" />

              <div className="h-4 w-px bg-border-subtle mx-1" />

              {/* Reload Iframe */}
              <button
                onClick={handleReloadPreview}
                className="p-1.5 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-muted hover:text-text-primary transition cursor-pointer"
                title="Reload report"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>

              {/* Open in new browser tab */}
              <a
                href={previewReport.url}
                target="_blank"
                rel="noreferrer"
                className="p-1.5 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-muted hover:text-text-primary transition cursor-pointer flex items-center gap-1 text-[11px]"
                title="Open in new browser tab"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Open in Tab</span>
              </a>

              {/* Fullscreen Toggle */}
              <button
                onClick={handleToggleFullscreen}
                className="p-1.5 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-muted hover:text-text-primary transition cursor-pointer"
                title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>

              <div className="h-4 w-px bg-border-subtle mx-1" />

              {/* Close Button */}
              <button
                onClick={() => setPreviewReport(null)}
                className="p-1.5 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-muted hover:text-text-primary transition cursor-pointer"
                title="Close report viewer (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Report Content Iframe */}
          <div className="flex-1 w-full h-[calc(100vh-40px)] relative bg-canvas overflow-hidden">
            <iframe
              ref={iframeRef}
              src={previewReport.url}
              title={previewReport.title}
              className="w-full h-full border-0 block bg-canvas"
            />
          </div>
        </div>
      )}
    </div>
  );
};
