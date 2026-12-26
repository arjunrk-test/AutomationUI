import React, { useEffect, useState } from 'react';
import {
  Globe,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Check,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import { api } from '../api/client';
import type { BrowserConfig } from '../types';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { SaveConfirmModal } from '../components/SaveConfirmModal';

export const BrowserConfigPage: React.FC = () => {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [showSaveConfirm, setShowSaveConfirm] = useState(false);
  const [originalConfig, setOriginalConfig] = useState<BrowserConfig | null>(null);

  // Form state
  const [defaultBrowsers, setDefaultBrowsers] = useState<string[]>(['chrome']);
  const [testsMap, setTestsMap] = useState<Record<string, string[]>>({});
  const [discoveredTitles, setDiscoveredTitles] = useState<string[]>([]);

  // Add test assignment modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBrowsers, setNewBrowsers] = useState<string[]>(['chrome']);

  const loadData = async () => {
    try {
      const [configData, testsData] = await Promise.all([
        api.getBrowserConfig(),
        api.getTests().catch(() => ({ testFiles: [] })),
      ]);

      setOriginalConfig(configData);
      setDefaultBrowsers(configData.defaultBrowsers);
      setTestsMap(configData.tests || {});

      const titles = (testsData.testFiles || []).flatMap((f: any) =>
        (f.tests || []).map((t: any) => t.title)
      );
      setDiscoveredTitles(Array.from(new Set(titles)));
    } catch (err: any) {
      toast(`Failed to load browser configuration: ${err.message}`, 'error');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const hasUnsavedChanges = () => {
    if (!originalConfig) return false;
    const defChanged =
      JSON.stringify([...defaultBrowsers].sort()) !==
      JSON.stringify([...originalConfig.defaultBrowsers].sort());
    const testsChanged =
      JSON.stringify(testsMap) !== JSON.stringify(originalConfig.tests || {});
    return defChanged || testsChanged;
  };

  const toggleDefaultBrowser = (browser: 'chrome' | 'edge') => {
    setDefaultBrowsers((prev) =>
      prev.includes(browser) ? prev.filter((b) => b !== browser) : [...prev, browser]
    );
  };

  const toggleTestBrowser = (title: string, browser: 'chrome' | 'edge') => {
    setTestsMap((prev) => {
      const current = prev[title] || [];
      const updated = current.includes(browser)
        ? current.filter((b) => b !== browser)
        : [...current, browser];
      if (updated.length === 0) {
        toast(`Test must have at least one assigned browser. Remove the override to use default.`, 'info');
        return prev;
      }
      return { ...prev, [title]: updated };
    });
  };

  const removeTestOverride = (title: string) => {
    setTestsMap((prev) => {
      const copy = { ...prev };
      delete copy[title];
      return copy;
    });
    toast(`Removed override for "${title}". Test will use default browsers.`, 'info');
  };

  const handleAddOverride = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      toast('Please enter or select a test title', 'error');
      return;
    }
    if (newBrowsers.length === 0) {
      toast('Select at least one browser for this test', 'error');
      return;
    }

    setTestsMap((prev) => ({
      ...prev,
      [newTitle.trim()]: newBrowsers,
    }));
    setIsAddModalOpen(false);
    setNewTitle('');
    setNewBrowsers(['chrome']);
    toast(`Added assignment for "${newTitle.trim()}". Save to persist changes.`, 'success');
  };

  const handleRequestSave = () => {
    if (defaultBrowsers.length === 0) {
      toast('At least one default browser must be selected', 'error');
      return;
    }
    setShowSaveConfirm(true);
  };

  const executeSave = async () => {
    setShowSaveConfirm(false);
    setSaving(true);
    try {
      const payload = {
        defaultBrowsers,
        tests: testsMap,
      };
      await api.updateBrowserConfig(payload);
      toast('Browser plan saved successfully to original file and logged to audit trail', 'success');
      setOriginalConfig({
        ...payload,
        supportedBrowsers: ['chrome', 'edge'],
      });
    } catch (err: any) {
      toast(`Failed to save configuration: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!originalConfig) return;
    setDefaultBrowsers(originalConfig.defaultBrowsers);
    setTestsMap(originalConfig.tests || {});
    toast('Changes discarded.', 'info');
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-border-subtle">
        <div>
          <h1 className="text-lg font-semibold text-text-primary tracking-tight">Browser Configuration</h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Default browser selection and per-test browser mappings in <code>test-plans/browsers.json</code>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasUnsavedChanges() && (
            <button
              onClick={handleReset}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border-hover transition text-xs font-medium"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Discard</span>
            </button>
          )}
          <button
            onClick={handleRequestSave}
            disabled={saving || !hasUnsavedChanges()}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-accent hover:bg-accent-hover disabled:opacity-40 text-white transition text-xs font-medium shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Plan'}</span>
          </button>
        </div>
      </div>

      {/* Unsaved changes notice banner */}
      {hasUnsavedChanges() && (
        <div className="p-3 rounded-lg bg-surface-2 border border-accent/40 text-text-primary flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
            <span className="text-text-secondary">You have unsaved changes in browser allocations.</span>
          </div>
          <button
            onClick={handleRequestSave}
            className="text-[11px] font-medium text-accent hover:text-accent-hover underline"
          >
            Save changes now
          </button>
        </div>
      )}

      {/* Section 1: Default Browsers */}
      <div className="panel p-5 space-y-3.5">
        <div>
          <h2 className="text-xs font-semibold text-text-primary uppercase tracking-wider flex items-center gap-2">
            <Globe className="w-4 h-4 text-accent" />
            Default Browsers
          </h2>
          <p className="text-[11px] text-text-muted mt-0.5">
            Tests without title overrides execute in these selected browsers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {/* Chrome Toggle */}
          <div
            onClick={() => toggleDefaultBrowser('chrome')}
            className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition select-none w-56 ${
              defaultBrowsers.includes('chrome')
                ? 'bg-accent-subtle border-accent-border text-text-primary'
                : 'bg-surface-2 border-border-subtle text-text-muted hover:border-border-hover'
            }`}
          >
            <div
              className={`w-4 h-4 rounded flex items-center justify-center border ${
                defaultBrowsers.includes('chrome')
                  ? 'bg-accent border-accent text-white'
                  : 'border-border-subtle'
              }`}
            >
              {defaultBrowsers.includes('chrome') && <Check className="w-3 h-3" />}
            </div>
            <div>
              <span className="text-xs font-semibold block text-text-primary">Google Chrome</span>
              <span className="text-[10px] text-text-muted font-mono">channel: 'chrome'</span>
            </div>
          </div>

          {/* Edge Toggle */}
          <div
            onClick={() => toggleDefaultBrowser('edge')}
            className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition select-none w-56 ${
              defaultBrowsers.includes('edge')
                ? 'bg-accent-subtle border-accent-border text-text-primary'
                : 'bg-surface-2 border-border-subtle text-text-muted hover:border-border-hover'
            }`}
          >
            <div
              className={`w-4 h-4 rounded flex items-center justify-center border ${
                defaultBrowsers.includes('edge')
                  ? 'bg-accent border-accent text-white'
                  : 'border-border-subtle'
              }`}
            >
              {defaultBrowsers.includes('edge') && <Check className="w-3 h-3" />}
            </div>
            <div>
              <span className="text-xs font-semibold block text-text-primary">Microsoft Edge</span>
              <span className="text-[10px] text-text-muted font-mono">channel: 'msedge'</span>
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Specific Test Browser Assignments */}
      <div className="panel p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-semibold text-text-primary uppercase tracking-wider">
              Per-Test Title Overrides ({Object.keys(testsMap).length})
            </h2>
            <p className="text-[11px] text-text-muted mt-0.5">
              Specific browser allocations mapped to exact test titles.
            </p>
          </div>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Override</span>
          </button>
        </div>

        {Object.keys(testsMap).length === 0 ? (
          <div className="p-8 text-center text-xs text-text-muted italic bg-surface-2/40 rounded-lg border border-border-subtle">
            No specific test overrides configured. All tests will use default browsers.
          </div>
        ) : (
          <div className="divide-y divide-border-subtle border border-border-subtle rounded-lg overflow-hidden bg-surface-1">
            {Object.entries(testsMap).map(([title, browsers]) => (
              <div
                key={title}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-text-primary truncate">{title}</p>
                  <p className="text-[10px] text-text-muted font-mono">
                    Matches test titles matching this string
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="flex items-center gap-1">
                    {/* Chrome toggle */}
                    <button
                      onClick={() => toggleTestBrowser(title, 'chrome')}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono border transition ${
                        browsers.includes('chrome')
                          ? 'bg-accent-subtle text-accent-hover border-accent-border font-medium'
                          : 'bg-surface-2 text-text-muted border-border-subtle'
                      }`}
                    >
                      Chrome
                    </button>
                    {/* Edge toggle */}
                    <button
                      onClick={() => toggleTestBrowser(title, 'edge')}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono border transition ${
                        browsers.includes('edge')
                          ? 'bg-accent-subtle text-accent-hover border-accent-border font-medium'
                          : 'bg-surface-2 text-text-muted border-border-subtle'
                      }`}
                    >
                      Edge
                    </button>
                  </div>

                  <button
                    onClick={() => removeTestOverride(title)}
                    className="p-1 rounded text-text-muted hover:text-danger hover:bg-surface-2 transition"
                    title="Remove Override"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Override Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Assign Browsers to Test"
      >
        <form onSubmit={handleAddOverride} className="space-y-4 text-xs">
          <div>
            <label className="block text-text-secondary font-medium mb-1">
              Test Title (select discovered test or type exact title)
            </label>
            <input
              type="text"
              list="discovered-titles"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. user can log in with valid credentials"
              className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-accent text-xs"
            />
            <datalist id="discovered-titles">
              {discoveredTitles.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-text-secondary font-medium mb-1.5">
              Select Browsers
            </label>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer text-text-secondary">
                <input
                  type="checkbox"
                  checked={newBrowsers.includes('chrome')}
                  onChange={(e) => {
                    setNewBrowsers((prev) =>
                      e.target.checked ? [...prev, 'chrome'] : prev.filter((b) => b !== 'chrome')
                    );
                  }}
                  className="rounded border-border-subtle text-accent focus:ring-0 bg-surface-2"
                />
                Chrome
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-text-secondary">
                <input
                  type="checkbox"
                  checked={newBrowsers.includes('edge')}
                  onChange={(e) => {
                    setNewBrowsers((prev) =>
                      e.target.checked ? [...prev, 'edge'] : prev.filter((b) => b !== 'edge')
                    );
                  }}
                  className="rounded border-border-subtle text-accent focus:ring-0 bg-surface-2"
                />
                Edge
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary border border-border-subtle transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white font-medium transition shadow-sm"
            >
              Add Override
            </button>
          </div>
        </form>
      </Modal>

      {/* Save Confirmation Modal */}
      <SaveConfirmModal
        isOpen={showSaveConfirm}
        onClose={() => setShowSaveConfirm(false)}
        onConfirm={executeSave}
        fileName="test-plans/browsers.json"
        category="browser-config"
        saving={saving}
      />
    </div>
  );
};
