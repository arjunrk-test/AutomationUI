import React, { useState, useEffect, useMemo } from 'react';
import {
  Video,
  Play,
  Square,
  Sparkles,
  ExternalLink,
  Plus,
  CheckCircle2,
  FileCode2,
  Code2,
  Crosshair,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
import { Modal } from './Modal';
import { api } from '../api/client';
import { useToast } from './Toast';
import type { CodeGenStatusResponse } from '../types';

interface CodeGenRecorderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLocatorsAdded?: () => void;
  onSpecCreated?: (fileName: string) => void;
}

interface ExtractedLocator {
  raw: string;
  name: string;
  expression: string;
  category: string;
  added: boolean;
}

export const CodeGenRecorderModal: React.FC<CodeGenRecorderModalProps> = ({
  isOpen,
  onClose,
  onLocatorsAdded,
  onSpecCreated,
}) => {
  const { toast } = useToast();

  const [url, setUrl] = useState('');
  const [browser, setBrowser] = useState<'chrome' | 'edge'>('chrome');
  const [status, setStatus] = useState<CodeGenStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [pastedCode, setPastedCode] = useState('');
  const [extractedLocators, setExtractedLocators] = useState<ExtractedLocator[]>([]);
  const [newSpecName, setNewSpecName] = useState('');

  // Fetch current codegen process status on open
  const checkStatus = async () => {
    try {
      const res = await api.getCodeGenStatus();
      setStatus(res);
      if (res.url && !url) setUrl(res.url);
    } catch {}
  };

  useEffect(() => {
    if (!isOpen) return;
    checkStatus();
    setPastedCode('');
    setExtractedLocators([]);
    setNewSpecName('');

    // Pre-fill URL from settings if available
    api
      .getSettings()
      .then((res) => {
        if (res.project?.applicationUrl && !url) {
          setUrl(res.project.applicationUrl);
        }
      })
      .catch(() => {});
  }, [isOpen]);

  const handleLaunch = async () => {
    setLoading(true);
    try {
      const res = await api.launchCodeGen({
        url: url.trim() || undefined,
        browser,
      });
      setStatus(res);
      toast('Playwright CodeGen launched in native window', 'success');
    } catch (err: any) {
      toast(err.message || 'Failed to launch Playwright CodeGen', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async () => {
    setLoading(true);
    try {
      await api.stopCodeGen();
      setStatus({ running: false, pid: null, url: null, browser: null, startTime: null });
      toast('CodeGen process stopped', 'info');
    } catch (err: any) {
      toast(err.message || 'Failed to stop CodeGen process', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Automatically parse pasted code to extract Playwright locators
  useEffect(() => {
    if (!pastedCode.trim()) {
      setExtractedLocators([]);
      return;
    }

    const lines = pastedCode.split(/\r?\n/);
    const results: ExtractedLocator[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      // Match patterns like: await page.getByRole('button', { name: 'Save' }).click();
      // or page.locator('.submit-btn')
      const match = line.match(/(page\.(?:getByRole|getByLabel|getByText|getByPlaceholder|getByTestId|locator)\([^)]*\))/);
      if (match) {
        const expression = match[1];
        if (!seen.has(expression)) {
          seen.add(expression);

          // Infer clean name from selector
          let inferred = 'customElement';
          const roleMatch = expression.match(/getByRole\(['"]([^'"]+)['"],\s*\{\s*name:\s*['"]([^'"]+)['"]/);
          if (roleMatch) {
            const role = roleMatch[1];
            const name = roleMatch[2].replace(/[^a-zA-Z0-9]/g, '');
            inferred = `${name.charAt(0).toLowerCase() + name.slice(1)}${role.charAt(0).toUpperCase() + role.slice(1)}`;
          } else {
            const labelMatch = expression.match(/getBy(?:Label|Text|Placeholder)\(['"]([^'"]+)['"]/);
            if (labelMatch) {
              const name = labelMatch[1].replace(/[^a-zA-Z0-9]/g, '');
              inferred = `${name.charAt(0).toLowerCase() + name.slice(1)}Field`;
            }
          }

          results.push({
            raw: line,
            name: inferred,
            expression,
            category: 'Recorded Locators',
            added: false,
          });
        }
      }
    }

    setExtractedLocators(results);
  }, [pastedCode]);

  const handleAddLocator = async (index: number) => {
    const item = extractedLocators[index];
    if (!item) return;

    try {
      await api.addUtilityItem({
        itemType: 'locator',
        name: item.name,
        category: item.category,
        expression: item.expression,
      });

      setExtractedLocators((prev) =>
        prev.map((loc, idx) => (idx === index ? { ...loc, added: true } : loc))
      );
      toast(`Added locator "${item.name}" into globalElements.js`, 'success');
      if (onLocatorsAdded) onLocatorsAdded();
    } catch (err: any) {
      toast(err.message || 'Failed to add locator', 'error');
    }
  };

  const handleSaveAsSpec = async () => {
    const raw = newSpecName.trim();
    if (!raw) {
      toast('Please enter a spec file name (e.g. recordedFlow.spec.js)', 'error');
      return;
    }
    const fileName = raw.endsWith('.spec.js') ? raw : `${raw}.spec.js`;

    const specContent = `import { test, expect } from '@playwright/test';
import { ELEMENTS } from '../utilities/globalElements';
import { CONSTANTS } from '../utilities/globalConstants';

test('${fileName.replace('.spec.js', '')} recorded journey', async ({ page }) => {
${pastedCode
  .split(/\r?\n/)
  .map((l) => `  ${l}`)
  .join('\n')}
});
`;

    try {
      await api.saveTestFile(fileName, specContent);
      toast(`Saved new spec file tests/${fileName}`, 'success');
      if (onSpecCreated) onSpecCreated(fileName);
      onClose();
    } catch (err: any) {
      toast(err.message || 'Failed to create spec file', 'error');
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Playwright Visual Flow Recorder & CodeGen" maxWidth="max-w-3xl">
      <div className="space-y-4">
        {/* Launcher Strip */}
        <div className="p-4 rounded-lg border border-border-subtle bg-surface-2/40 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-primary flex items-center gap-2">
              <Video className="w-4 h-4 text-accent" />
              <span>Native Inspector & Element Recorder</span>
            </span>
            <div className="flex items-center gap-2">
              {status?.running ? (
                <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-[11px] font-mono">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Recording Active (PID: {status.pid})</span>
                </span>
              ) : (
                <span className="text-[11px] text-text-muted font-mono">Status: Idle</span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-text-secondary mb-1">
                Target Application URL
              </label>
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="e.g. http://localhost:3000/login or https://qa.example.com"
                className="w-full bg-surface-1 border border-border-subtle rounded-md px-3 py-1.5 text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-text-secondary mb-1">
                Browser Engine
              </label>
              <select
                value={browser}
                onChange={(e) => setBrowser(e.target.value as any)}
                className="w-full bg-surface-1 border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
              >
                <option value="chrome">Google Chrome</option>
                <option value="edge">Microsoft Edge</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1 border-t border-border-subtle/50">
            {status?.running ? (
              <button
                type="button"
                onClick={handleStop}
                disabled={loading}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-status-failed text-white text-xs font-semibold hover:bg-status-failed/90 transition shadow-sm"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop Recorder</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLaunch}
                disabled={loading}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition shadow-sm disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{loading ? 'Launching...' : 'Launch Playwright Inspector'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Step Import & Extraction Wizard */}
        <div className="p-4 rounded-lg border border-border-subtle bg-surface-1 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-primary flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              <span>Import Recorded Steps & Extract Locators</span>
            </span>
            <span className="text-[11px] text-text-muted">
              Paste generated code from the Playwright Inspector window below
            </span>
          </div>

          <textarea
            value={pastedCode}
            onChange={(e) => setPastedCode(e.target.value)}
            rows={5}
            placeholder={`// Paste recorded steps here, e.g.:
await page.goto('http://localhost:3000/login');
await page.getByRole('textbox', { name: 'Email' }).fill('admin@example.com');
await page.getByRole('button', { name: 'Sign In' }).click();`}
            className="w-full bg-surface-2 border border-border-subtle rounded-md p-3 text-xs font-mono text-text-primary leading-relaxed focus:outline-none focus:border-accent"
          />

          {/* Extracted Locators Table */}
          {extractedLocators.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-border-subtle">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
                  <Crosshair className="w-3.5 h-3.5 text-accent" />
                  <span>Detected Framework Locators ({extractedLocators.length})</span>
                </span>
                <span className="text-[11px] text-text-muted">1-Click save to globalElements.js</span>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {extractedLocators.map((loc, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-md border border-border-subtle bg-surface-2/60 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={loc.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setExtractedLocators((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                            );
                          }}
                          className="px-2 py-0.5 rounded bg-surface-1 border border-border-subtle text-xs font-mono text-text-primary focus:border-accent"
                        />
                        <span className="text-[10px] text-text-muted font-mono truncate">
                          {loc.expression}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddLocator(idx)}
                      disabled={loc.added}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition shrink-0 ${
                        loc.added
                          ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                          : 'bg-accent text-white hover:bg-accent-hover shadow-sm'
                      }`}
                    >
                      {loc.added ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Added</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          <span>Add to ELEMENTS</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Save as Spec Option */}
          {pastedCode.trim().length > 0 && (
            <div className="p-3 rounded-lg border border-border-subtle bg-surface-2/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2">
              <div className="flex-1 min-w-0">
                <label className="block text-[11px] font-medium text-text-secondary mb-1">
                  Save Journey as New Spec File
                </label>
                <input
                  type="text"
                  value={newSpecName}
                  onChange={(e) => setNewSpecName(e.target.value)}
                  placeholder="e.g. loginJourney.spec.js"
                  className="w-full bg-surface-1 border border-border-subtle rounded-md px-3 py-1.5 text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveAsSpec}
                className="self-end sm:self-auto flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition shadow-sm shrink-0"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>Create Spec File</span>
              </button>
            </div>
          )}
        </div>

        {/* Modal Close */}
        <div className="flex items-center justify-end pt-2 border-t border-border-subtle">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-2 transition"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};
