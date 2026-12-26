import React, { useEffect, useState } from 'react';
import {
  Settings,
  Save,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Lock,
  Sun,
  Moon,
  Monitor,
  Palette,
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Copy,
  Check,
  Search,
  RefreshCw,
  Key,
  Layers,
  History,
  FileText,
} from 'lucide-react';
import { api } from '../api/client';
import type { ProjectSettings, SecretsStatus, EnvVariableItem } from '../types';
import { useToast } from '../components/Toast';
import { useTheme } from '../context/ThemeContext';
import { SaveConfirmModal } from '../components/SaveConfirmModal';
import { Modal } from '../components/Modal';

export const ProjectSettingsPage: React.FC = () => {
  const { toast } = useToast();
  const { theme, resolvedTheme, setTheme } = useTheme();

  // Project Settings form state
  const [saving, setSaving] = useState(false);
  const [showSaveConfirm, setShowSaveConfirm] = useState(false);
  const [project, setProject] = useState<ProjectSettings>({});
  const [secretsStatus, setSecretsStatus] = useState<SecretsStatus>({
    exists: false,
    variables: {},
  });

  // Form fields
  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [team, setTeam] = useState('');
  const [environment, setEnvironment] = useState('');
  const [applicationUrl, setApplicationUrl] = useState('');
  const [emailTo, setEmailTo] = useState('');

  // Environment Variables state
  const [envVariables, setEnvVariables] = useState<EnvVariableItem[]>([]);
  const [envLoading, setEnvLoading] = useState(false);
  const [envSearch, setEnvSearch] = useState('');
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Modal: Add or Edit Env Variable
  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingVar, setEditingVar] = useState<{
    key: string;
    value: string;
    originalKey?: string;
  }>({ key: '', value: '' });
  const [showSecretInModal, setShowSecretInModal] = useState(false);
  const [envModalSaving, setEnvModalSaving] = useState(false);

  // Modal: Delete Env Variable
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [deletingLoading, setDeletingLoading] = useState(false);

  const loadSettings = async () => {
    try {
      const data = await api.getSettings();
      setProject(data.project || {});
      setSecretsStatus(data.secretsStatus || { exists: false, variables: {} });

      setProjectName(data.project.projectName || '');
      setDescription(data.project.description || '');
      setTeam(data.project.team || '');
      setEnvironment(data.project.environment || '');
      setApplicationUrl(data.project.applicationUrl || '');
      setEmailTo((data.project.email?.to || []).join(', '));
    } catch (err: any) {
      toast(`Failed to load project settings: ${err.message}`, 'error');
    }
  };

  const loadEnvVariables = async () => {
    setEnvLoading(true);
    try {
      const data = await api.getEnvVariables();
      setEnvVariables(data.variables || []);
    } catch (err: any) {
      toast(`Failed to load environment variables: ${err.message}`, 'error');
    } finally {
      setEnvLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
    loadEnvVariables();
  }, []);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSaveConfirm(true);
  };

  const executeSave = async () => {
    setShowSaveConfirm(false);
    setSaving(true);
    try {
      const updates: Partial<ProjectSettings> = {
        projectName: projectName.trim(),
        description: description.trim(),
        team: team.trim(),
        environment: environment.trim(),
        applicationUrl: applicationUrl.trim(),
        email: {
          ...project.email,
          enabled: project.email?.enabled ?? true,
          sendOn: project.email?.sendOn ?? 'always',
          from: project.email?.from ?? '',
          to: emailTo
            .split(',')
            .map((e) => e.trim())
            .filter(Boolean),
          cc: project.email?.cc ?? [],
          bcc: project.email?.bcc ?? [],
          subjectPrefix: project.email?.subjectPrefix ?? '[My Project QA]',
          charts: project.email?.charts ?? true,
          attachReports: project.email?.attachReports ?? true,
        },
      };

      await api.updateSettings(updates);
      toast('Project settings saved successfully to original file and logged to audit trail', 'success');
      await loadSettings();
    } catch (err: any) {
      toast(`Failed to save settings: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  // Env Variables Helpers
  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2000);
    toast('Copied to clipboard', 'info');
  };

  const toggleReveal = (key: string) => {
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleOpenAddModal = () => {
    setEditingVar({ key: '', value: '' });
    setShowSecretInModal(true);
    setModalMode('add');
  };

  const handleOpenEditModal = (item: EnvVariableItem) => {
    setEditingVar({
      key: item.key,
      value: item.value,
      originalKey: item.key,
    });
    setShowSecretInModal(false);
    setModalMode('edit');
  };

  const handleSaveEnvVariable = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = editingVar.key.trim().toUpperCase();
    if (!key) {
      toast('Variable name cannot be empty', 'error');
      return;
    }
    const keyRegex = /^[A-Za-z_][A-Za-z0-9_]*$/;
    if (!keyRegex.test(key)) {
      toast('Variable name must contain only letters, numbers, and underscores (e.g. API_KEY)', 'error');
      return;
    }

    setEnvModalSaving(true);
    try {
      await api.saveEnvVariable({
        key,
        value: editingVar.value,
        originalKey: editingVar.originalKey,
      });

      toast(
        editingVar.originalKey
          ? `Environment variable "${key}" updated in .env.local and logged to audit trail`
          : `Environment variable "${key}" added to .env.local and logged to audit trail`,
        'success'
      );
      setModalMode(null);
      await loadEnvVariables();
      await loadSettings();
    } catch (err: any) {
      toast(`Failed to save variable: ${err.message}`, 'error');
    } finally {
      setEnvModalSaving(false);
    }
  };

  const handleDeleteEnvVariable = async () => {
    if (!deletingKey) return;
    setDeletingLoading(true);
    try {
      await api.deleteEnvVariable(deletingKey);
      toast(`Variable "${deletingKey}" removed from .env.local and logged to audit trail`, 'success');
      setDeletingKey(null);
      await loadEnvVariables();
      await loadSettings();
    } catch (err: any) {
      toast(`Failed to delete variable: ${err.message}`, 'error');
    } finally {
      setDeletingLoading(false);
    }
  };

  const filteredEnvVariables = envVariables.filter((item) => {
    if (!envSearch.trim()) return true;
    const query = envSearch.toLowerCase();
    return (
      item.key.toLowerCase().includes(query) ||
      (item.comment && item.comment.toLowerCase().includes(query)) ||
      (revealedKeys.has(item.key) && item.value.toLowerCase().includes(query))
    );
  });

  const areAllRevealed =
    filteredEnvVariables.length > 0 &&
    filteredEnvVariables.every((v) => revealedKeys.has(v.key));

  const toggleRevealAll = () => {
    if (areAllRevealed) {
      setRevealedKeys(new Set());
    } else {
      const allKeys = new Set(filteredEnvVariables.map((v) => v.key));
      setRevealedKeys(allKeys);
    }
  };

  const configuredCount = envVariables.filter((v) => v.isConfigured).length;
  const envTargetPresets = ['Sandbox', 'QA', 'Staging', 'UAT', 'Production'];

  return (
    <div className="space-y-5 font-sans">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <h1 className="text-base font-semibold text-text-primary tracking-tight flex items-center gap-2">
            <span>Project Settings & Environment</span>
            <span className="kbd text-[10px]">project.json</span>
            <span className="kbd text-[10px] bg-accent/10 text-accent border-accent/20">.env.local (Editable)</span>
          </h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Configure application parameters in <code>project.json</code> and live environment secrets in <code>.env.local</code> with automated audit trail logging.
          </p>
        </div>
      </div>

      {/* Row 1: Appearance & Quick Environment Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Appearance & Color Theme */}
        <div className="panel p-5 lg:col-span-2 space-y-3.5 bg-surface-1 border border-border-subtle">
          <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-accent" />
              <h2 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                Interface Appearance
              </h2>
            </div>
            <span className="kbd text-[10px] capitalize">
              Active: {theme} {theme === 'system' ? `(${resolvedTheme})` : ''}
            </span>
          </div>

          <p className="text-xs text-text-secondary">
            Select your preferred color theme. Choose between Dark mode, Light mode, or automatically synchronize with your operating system.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            {/* Light Mode Card */}
            <div
              onClick={() => setTheme('light')}
              className={`p-3.5 rounded-lg border cursor-pointer transition select-none flex flex-col justify-between space-y-3 ${
                theme === 'light'
                  ? 'bg-accent-subtle border-accent-border shadow-sm'
                  : 'bg-surface-2 border-border-subtle hover:border-border-hover'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="w-7 h-7 rounded-md bg-white text-amber-500 border border-slate-200 flex items-center justify-center shadow-sm">
                  <Sun className="w-4 h-4" />
                </div>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    theme === 'light'
                      ? 'border-accent bg-accent text-white'
                      : 'border-border-subtle'
                  }`}
                >
                  {theme === 'light' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
              </div>
              <div>
                <span className="text-xs font-semibold text-text-primary block">Light Mode</span>
                <span className="text-[11px] text-text-muted mt-0.5 block">
                  Crisp off-white surfaces with high-contrast text.
                </span>
              </div>
            </div>

            {/* Dark Mode Card */}
            <div
              onClick={() => setTheme('dark')}
              className={`p-3.5 rounded-lg border cursor-pointer transition select-none flex flex-col justify-between space-y-3 ${
                theme === 'dark'
                  ? 'bg-accent-subtle border-accent-border shadow-sm'
                  : 'bg-surface-2 border-border-subtle hover:border-border-hover'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="w-7 h-7 rounded-md bg-surface-2 text-accent border border-border-subtle flex items-center justify-center shadow-sm">
                  <Moon className="w-4 h-4" />
                </div>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    theme === 'dark'
                      ? 'border-accent bg-accent text-white'
                      : 'border-border-subtle'
                  }`}
                >
                  {theme === 'dark' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
              </div>
              <div>
                <span className="text-xs font-semibold text-text-primary block">Dark Mode</span>
                <span className="text-[11px] text-text-muted mt-0.5 block">
                  Near-black obsidian surfaces with subtle borders.
                </span>
              </div>
            </div>

            {/* System Mode Card */}
            <div
              onClick={() => setTheme('system')}
              className={`p-3.5 rounded-lg border cursor-pointer transition select-none flex flex-col justify-between space-y-3 ${
                theme === 'system'
                  ? 'bg-accent-subtle border-accent-border shadow-sm'
                  : 'bg-surface-2 border-border-subtle hover:border-border-hover'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="w-7 h-7 rounded-md bg-surface-3 text-text-primary border border-border-subtle flex items-center justify-center shadow-sm">
                  <Monitor className="w-4 h-4" />
                </div>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    theme === 'system'
                      ? 'border-accent bg-accent text-white'
                      : 'border-border-subtle'
                  }`}
                >
                  {theme === 'system' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
              </div>
              <div>
                <span className="text-xs font-semibold text-text-primary block">System Preference</span>
                <span className="text-[11px] text-text-muted mt-0.5 block">
                  Automatically syncs with Windows OS color theme.
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Environment Status Summary Card */}
        <div className="panel p-5 space-y-3.5 bg-surface-1 border border-border-subtle flex flex-col justify-between">
          <div className="space-y-3">
            <div className="pb-3 border-b border-border-subtle flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <h2 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                  Environment & Audit
                </h2>
              </div>
              <span className="kbd text-[10px] text-emerald-400 border-emerald-400/20 bg-emerald-400/10">Active</span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-lg bg-surface-2 border border-border-subtle flex items-center justify-between">
                <span className="text-text-muted text-[11px]">Target Environment</span>
                <span className="font-mono text-xs font-semibold text-accent px-2 py-0.5 rounded bg-accent/10 border border-accent/20">
                  {environment || 'Not Specified'}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-surface-2 border border-border-subtle flex items-center justify-between">
                <span className="text-text-muted text-[11px]">Secrets Configured</span>
                <span className="font-mono text-xs font-semibold text-text-primary">
                  {configuredCount} / {envVariables.length} configured
                </span>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-surface-2/60 border border-border-subtle text-[11px] text-text-muted flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
            <span>
              Every change to parameters and environment secrets creates a timestamped diff in <code className="font-mono text-accent">audit-log.json</code>.
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Main Configuration Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left (1 Col): Project Parameters Form */}
        <div className="panel p-5 space-y-4 bg-surface-1 border border-border-subtle lg:col-span-1">
          <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
            <div className="flex items-center gap-2">
              <Settings className="w-4 h-4 text-accent" />
              <h2 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono">
                Project Parameters
              </h2>
            </div>
            <span className="kbd text-[10px]">project.json</span>
          </div>

          <form onSubmit={handleFormSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block text-text-secondary font-medium mb-1 text-[11px] uppercase font-mono">
                Project Name
              </label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-text-primary focus:outline-none focus:border-accent text-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-text-secondary font-medium text-[11px] uppercase font-mono">
                  Environment Target
                </label>
                <span className="text-[10px] text-text-muted">Type or select below</span>
              </div>
              <input
                type="text"
                value={environment}
                onChange={(e) => setEnvironment(e.target.value)}
                placeholder="e.g. Sandbox, QA, Staging, Production"
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-text-primary focus:outline-none focus:border-accent text-xs font-mono"
              />
              {/* Quick Preset Badges */}
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <span className="text-[10px] text-text-muted font-mono uppercase mr-0.5">Presets:</span>
                {envTargetPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setEnvironment(preset)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono transition border ${
                      environment.toLowerCase() === preset.toLowerCase()
                        ? 'bg-accent/15 border-accent text-accent font-semibold'
                        : 'bg-surface-2 border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-hover'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-text-secondary font-medium mb-1 text-[11px] uppercase font-mono">
                Project Description
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-text-primary focus:outline-none focus:border-accent text-xs"
              />
            </div>

            <div>
              <label className="block text-text-secondary font-medium mb-1 text-[11px] uppercase font-mono">
                Assigned Team
              </label>
              <input
                type="text"
                value={team}
                onChange={(e) => setTeam(e.target.value)}
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-text-primary focus:outline-none focus:border-accent text-xs"
              />
            </div>

            <div>
              <label className="block text-text-secondary font-medium mb-1 text-[11px] uppercase font-mono">
                Application Base URL
              </label>
              <input
                type="text"
                value={applicationUrl}
                onChange={(e) => setApplicationUrl(e.target.value)}
                placeholder="https://..."
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-text-primary focus:outline-none focus:border-accent font-mono text-[11px]"
              />
            </div>

            <div>
              <label className="block text-text-secondary font-medium mb-1 text-[11px] uppercase font-mono">
                Email Report Recipients
              </label>
              <input
                type="text"
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                placeholder="user1@example.com, user2@example.com"
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-accent font-mono text-[11px]"
              />
            </div>

            <div className="pt-3 border-t border-border-subtle flex items-center justify-end">
              <button
                type="submit"
                disabled={saving}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-accent hover:bg-accent-hover disabled:opacity-40 text-white font-medium text-xs transition shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Parameters & Log Audit'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right (2 Cols): Editable Environment Variables & Secrets (.env.local) */}
        <div className="panel p-5 space-y-4 bg-surface-1 border border-border-subtle lg:col-span-2 flex flex-col justify-between">
          <div className="space-y-3.5">
            {/* Header & Action Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-accent" />
                <div>
                  <h2 className="text-xs font-semibold text-text-primary uppercase tracking-wider font-mono flex items-center gap-2">
                    <span>Environment Variables & Secrets</span>
                    <span className="kbd text-[10px]">.env.local</span>
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadEnvVariables}
                  disabled={envLoading}
                  title="Reload .env.local"
                  className="p-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${envLoading ? 'animate-spin text-accent' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white font-medium text-xs transition shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Variable</span>
                </button>
              </div>
            </div>

            {/* Filter, Search, and Reveal Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={envSearch}
                  onChange={(e) => setEnvSearch(e.target.value)}
                  placeholder="Filter variables by name or comment..."
                  className="w-full bg-surface-2 border border-border-subtle rounded-md pl-8 pr-3 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-accent text-xs font-mono"
                />
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[11px] text-text-muted font-mono">
                  {filteredEnvVariables.length} of {envVariables.length} variables
                </span>
                <button
                  type="button"
                  onClick={toggleRevealAll}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition text-[11px] font-mono"
                >
                  {areAllRevealed ? (
                    <>
                      <EyeOff className="w-3 h-3 text-accent" />
                      <span>Mask All</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3 h-3 text-accent" />
                      <span>Reveal All</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Variables List / Table */}
            <div className="space-y-2 pt-1 max-h-[520px] overflow-y-auto pr-1">
              {envLoading ? (
                <div className="p-8 text-center text-text-muted text-xs font-mono animate-pulse">
                  Loading environment variables from .env.local...
                </div>
              ) : filteredEnvVariables.length === 0 ? (
                <div className="p-8 text-center rounded-lg bg-surface-2 border border-border-subtle space-y-2">
                  <Key className="w-6 h-6 text-text-muted mx-auto opacity-50" />
                  <p className="text-xs font-medium text-text-primary">
                    {envSearch ? 'No matching variables found' : 'No variables defined in .env.local'}
                  </p>
                  <p className="text-[11px] text-text-muted">
                    {envSearch
                      ? `Clear search query to see all ${envVariables.length} variables.`
                      : 'Click "+ Add Variable" above to add your first environment secret.'}
                  </p>
                </div>
              ) : (
                filteredEnvVariables.map((item) => {
                  const isRevealed = revealedKeys.has(item.key);
                  const isCopied = copiedKey === item.key;

                  return (
                    <div
                      key={item.key}
                      className="group p-3 rounded-lg bg-surface-2 border border-border-subtle hover:border-border-hover transition space-y-2"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-xs font-bold text-text-primary tracking-tight truncate">
                            {item.key}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(item.key, `key-${item.key}`)}
                            title="Copy Variable Key"
                            className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-3 transition"
                          >
                            {copiedKey === `key-${item.key}` ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded ${
                              item.isConfigured
                                ? 'bg-emerald-400/10 text-emerald-400 border border-emerald-400/20 font-medium'
                                : 'bg-surface-3 text-text-muted border border-border-subtle'
                            }`}
                          >
                            {item.isConfigured ? (
                              <>
                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" /> Configured
                              </>
                            ) : (
                              <>
                                <XCircle className="w-2.5 h-2.5 text-amber-400" /> Empty
                              </>
                            )}
                          </span>

                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(item)}
                            className="flex items-center gap-1 px-2 py-1 rounded bg-surface-3 hover:bg-accent/15 hover:text-accent hover:border-accent/30 text-text-secondary border border-border-subtle transition text-[11px]"
                            title="Edit this variable"
                          >
                            <Pencil className="w-3 h-3" />
                            <span className="hidden sm:inline">Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeletingKey(item.key)}
                            className="p-1 rounded bg-surface-3 hover:bg-rose-500/15 hover:text-rose-400 hover:border-rose-500/30 text-text-muted border border-border-subtle transition"
                            title="Delete this variable"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {/* Comment description if present in .env */}
                      {item.comment && (
                        <p className="text-[11px] text-text-muted italic truncate">
                          # {item.comment}
                        </p>
                      )}

                      {/* Value row with mask/reveal toggle */}
                      <div className="flex items-center justify-between gap-2 p-2 rounded bg-surface-1 border border-border-subtle/80 font-mono text-[11px]">
                        <div className="truncate flex-1 text-text-secondary">
                          {isRevealed ? (
                            item.value ? (
                              <span className="text-text-primary select-all break-all">{item.value}</span>
                            ) : (
                              <span className="text-text-muted italic">(not set)</span>
                            )
                          ) : item.value ? (
                            <span className="tracking-widest text-text-muted select-none">••••••••••••</span>
                          ) : (
                            <span className="text-text-muted italic">(not set)</span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleReveal(item.key)}
                            title={isRevealed ? 'Mask secret' : 'Reveal secret'}
                            className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-2 transition"
                          >
                            {isRevealed ? <EyeOff className="w-3 h-3 text-accent" /> : <Eye className="w-3 h-3" />}
                          </button>
                          {item.value && (
                            <button
                              type="button"
                              onClick={() => copyToClipboard(item.value, item.key)}
                              title="Copy Secret Value"
                              className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-2 transition"
                            >
                              {isCopied ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Footer note: Audit guarantee */}
          <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle text-[11px] text-text-muted flex items-start gap-2.5 mt-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <span className="font-semibold text-text-primary block">Automatic Audit Trail Logging</span>
              When you add, edit, or remove any environment variable, changes are saved directly to <code className="font-mono text-accent">.env.local</code> and an immutable audit entry with diff tracking is created in <code className="font-mono text-accent">audit-log.json</code>.
            </div>
          </div>
        </div>
      </div>

      {/* MODAL: ADD / EDIT ENVIRONMENT VARIABLE */}
      <Modal
        isOpen={modalMode !== null}
        onClose={() => setModalMode(null)}
        title={modalMode === 'add' ? 'Add Environment Variable' : 'Edit Environment Variable'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveEnvVariable} className="space-y-4 text-xs font-sans">
          <div>
            <label className="block text-text-secondary font-medium mb-1.5 text-[11px] uppercase font-mono">
              Variable Key Name
            </label>
            <input
              type="text"
              required
              value={editingVar.key}
              onChange={(e) => setEditingVar({ ...editingVar, key: e.target.value })}
              placeholder="e.g. SMTP_PASS, API_KEY, TEAMS_WEBHOOK"
              className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-text-primary placeholder-text-muted focus:outline-none focus:border-accent font-mono text-xs uppercase"
            />
            {modalMode === 'edit' && editingVar.originalKey && editingVar.originalKey !== editingVar.key && (
              <p className="text-[10px] text-amber-400 mt-1 font-mono">
                Renaming from &quot;{editingVar.originalKey}&quot; to &quot;{editingVar.key}&quot;.
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-text-secondary font-medium text-[11px] uppercase font-mono">
                Variable Value
              </label>
              <button
                type="button"
                onClick={() => setShowSecretInModal(!showSecretInModal)}
                className="text-[11px] text-text-muted hover:text-accent font-mono flex items-center gap-1 transition"
              >
                {showSecretInModal ? (
                  <>
                    <EyeOff className="w-3 h-3" /> Hide Plaintext
                  </>
                ) : (
                  <>
                    <Eye className="w-3 h-3" /> Show Plaintext
                  </>
                )}
              </button>
            </div>
            <input
              type={showSecretInModal ? 'text' : 'password'}
              value={editingVar.value}
              onChange={(e) => setEditingVar({ ...editingVar, value: e.target.value })}
              placeholder="Enter secret or configuration value..."
              className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-text-primary placeholder-text-muted focus:outline-none focus:border-accent font-mono text-xs"
            />
          </div>

          {/* Audit Notice in Modal */}
          <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle text-[11px] text-text-muted flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <span>
              Saving will overwrite <code className="font-mono text-accent">.env.local</code> and record an event with diff metrics in <code className="font-mono text-accent">audit-log.json</code>.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
            <button
              type="button"
              onClick={() => setModalMode(null)}
              disabled={envModalSaving}
              className="px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition font-medium text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={envModalSaving}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-accent hover:bg-accent-hover disabled:opacity-40 text-white font-medium text-xs transition shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{envModalSaving ? 'Saving...' : modalMode === 'add' ? 'Add & Record Audit' : 'Save & Record Audit'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: DELETE ENVIRONMENT VARIABLE CONFIRMATION */}
      <Modal
        isOpen={deletingKey !== null}
        onClose={() => setDeletingKey(null)}
        title="Delete Environment Variable"
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs font-sans">
          <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-text-primary space-y-1.5">
            <p className="font-semibold text-rose-400">Confirm Variable Deletion</p>
            <p className="text-text-secondary leading-relaxed text-[11px]">
              Are you sure you want to delete <code className="font-mono font-bold text-rose-400">{deletingKey}</code> from <code className="font-mono text-accent">.env.local</code>?
            </p>
          </div>

          <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle text-[11px] text-text-muted flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <span>
              This deletion will be permanently logged with diff metrics in <code className="font-mono text-accent">audit-log.json</code>.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
            <button
              type="button"
              onClick={() => setDeletingKey(null)}
              disabled={deletingLoading}
              className="px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition font-medium text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDeleteEnvVariable}
              disabled={deletingLoading}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-medium text-xs transition shadow-sm"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{deletingLoading ? 'Deleting...' : 'Delete Variable'}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Save Confirmation Modal for Project Parameters */}
      <SaveConfirmModal
        isOpen={showSaveConfirm}
        onClose={() => setShowSaveConfirm(false)}
        onConfirm={executeSave}
        fileName="project.json"
        category="settings"
        saving={saving}
      />
    </div>
  );
};
