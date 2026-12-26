import React, { useEffect, useState } from 'react';
import {
  FolderKanban,
  Plus,
  Trash2,
  Edit2,
  FileCode2,
  RefreshCw,
  Check,
  Layers,
  Terminal,
} from 'lucide-react';
import { api } from '../api/client';
import type { Suite, DiscoveredFile } from '../types';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';

export const TestSuitesPage: React.FC = () => {
  const { toast } = useToast();
  const [suites, setSuites] = useState<Suite[]>([]);
  const [discoveredFiles, setDiscoveredFiles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Edit / Create Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [suiteId, setSuiteId] = useState('');
  const [suiteName, setSuiteName] = useState('');
  const [workers, setWorkers] = useState<string>('');
  const [retries, setRetries] = useState<string>('');
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [teamsProject, setTeamsProject] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Delete confirmation
  const [deleteCandidate, setDeleteCandidate] = useState<Suite | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [suitesData, testsData] = await Promise.all([
        api.getSuites(),
        api.getTests().catch(() => ({ testFiles: [] })),
      ]);
      setSuites(suitesData.suites);
      setDiscoveredFiles(testsData.testFiles.map((f: DiscoveredFile) => f.file));
    } catch (err: any) {
      toast(`Failed to load suites: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreateModal = () => {
    setIsEditing(false);
    setSuiteId('');
    setSuiteName('');
    setWorkers('');
    setRetries('1');
    setSelectedFiles([]);
    setTeamsProject('');
    setIsModalOpen(true);
  };

  const openEditModal = (suite: Suite) => {
    setIsEditing(true);
    setSuiteId(suite.id);
    setSuiteName(suite.name || suite.id);
    setWorkers(suite.workers ? String(suite.workers) : '');
    setRetries(suite.retries !== null && suite.retries !== undefined ? String(suite.retries) : '1');
    setSelectedFiles([...suite.files]);
    setTeamsProject(suite.teamsProject || '');
    setIsModalOpen(true);
  };

  const toggleFile = (file: string) => {
    setSelectedFiles((prev) =>
      prev.includes(file) ? prev.filter((f) => f !== file) : [...prev, file]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suiteId.trim()) {
      toast('Suite ID is required', 'error');
      return;
    }
    if (selectedFiles.length === 0) {
      toast('Select at least one test file for the suite', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload: Partial<Suite> = {
        name: suiteName.trim() || suiteId.trim(),
        files: selectedFiles,
        tests: [],
      };
      if (workers.trim()) payload.workers = parseInt(workers, 10);
      if (retries.trim()) payload.retries = parseInt(retries, 10);
      if (teamsProject.trim()) payload.teamsProject = teamsProject.trim();

      if (isEditing) {
        await api.updateSuite(suiteId, payload);
        toast(`Suite "${suiteId}" updated directly and logged to audit trail`, 'success');
      } else {
        await api.createSuite(suiteId, payload);
        toast(`Suite "${suiteId}" created successfully and logged to audit trail`, 'success');
      }

      setIsModalOpen(false);
      loadData();
    } catch (err: any) {
      toast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteCandidate) return;
    try {
      await api.deleteSuite(deleteCandidate.id);
      toast(`Suite "${deleteCandidate.id}" deleted and logged to audit trail`, 'success');
      setDeleteCandidate(null);
      loadData();
    } catch (err: any) {
      toast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-border-subtle">
        <div>
          <h1 className="text-lg font-semibold text-text-primary tracking-tight">Test Suites</h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Test plan suites managed in <code>test-plans/suites/</code> with per-suite concurrency policies.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border-hover transition text-xs font-medium"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
          <button
            onClick={openCreateModal}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white transition text-xs font-medium shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Suite</span>
          </button>
        </div>
      </div>

      {/* Suite Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
        {suites.map((suite) => (
          <div
            key={suite.id}
            className="panel p-4 flex flex-col justify-between space-y-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-md bg-surface-2 border border-border-subtle flex items-center justify-center text-text-muted shrink-0">
                    <FolderKanban className="w-4 h-4 text-accent" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xs font-semibold text-text-primary truncate">
                      {suite.name}
                    </h2>
                    <span className="text-[10px] font-mono text-text-muted truncate block">
                      test-plans/suites/{suite.id}.json
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => openEditModal(suite)}
                    className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-2 transition"
                    title="Edit Suite"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setDeleteCandidate(suite)}
                    className="p-1 rounded text-text-muted hover:text-danger hover:bg-surface-2 transition"
                    title="Delete Suite"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Settings Grid */}
              <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-border-subtle text-xs">
                <div>
                  <span className="text-[11px] text-text-muted">Workers:</span>
                  <span className="text-text-primary font-mono ml-1.5 text-[11px]">
                    {suite.workers ?? 'Auto'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-text-muted">Retries:</span>
                  <span className="text-text-primary font-mono ml-1.5 text-[11px]">
                    {suite.retries ?? 0}
                  </span>
                </div>
                {suite.teamsProject && (
                  <div className="col-span-2">
                    <span className="text-[11px] text-text-muted">Teams Channel:</span>
                    <span className="text-accent-hover font-mono text-[10px] ml-1.5">
                      {suite.teamsProject}
                    </span>
                  </div>
                )}
              </div>

              {/* Files Included */}
              <div className="mt-3 space-y-1.5">
                <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider block">
                  Included Files ({suite.files.length})
                </span>
                <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                  {suite.files.map((f) => (
                    <div
                      key={f}
                      className="flex items-center gap-1.5 px-2 py-1 rounded bg-surface-2 text-[11px] text-text-secondary font-mono border border-border-subtle"
                    >
                      <FileCode2 className="w-3 h-3 text-text-muted shrink-0" />
                      <span className="truncate">{f}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2.5 border-t border-border-subtle flex items-center justify-between text-[11px] text-text-muted font-mono">
              <span>suite.bat {suite.id}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Suite Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={isEditing ? `Edit Suite: ${suiteId}` : 'Create Test Suite'}
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label className="block text-text-secondary font-medium mb-1">
              Suite ID (File Name without .json)
            </label>
            <input
              type="text"
              disabled={isEditing}
              value={suiteId}
              onChange={(e) => setSuiteId(e.target.value)}
              placeholder="e.g. sanity or regression-core"
              className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-accent disabled:opacity-40 font-mono text-xs"
            />
            <p className="text-[11px] text-text-muted mt-1">
              Must contain only letters, numbers, hyphens, and underscores.
            </p>
          </div>

          <div>
            <label className="block text-text-secondary font-medium mb-1">
              Display Name
            </label>
            <input
              type="text"
              value={suiteName}
              onChange={(e) => setSuiteName(e.target.value)}
              placeholder="e.g. Core Sanity Suite"
              className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-accent text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-text-secondary font-medium mb-1">
                Workers (Parallel tests)
              </label>
              <input
                type="number"
                min="1"
                max="16"
                value={workers}
                onChange={(e) => setWorkers(e.target.value)}
                placeholder="Auto (blank)"
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-accent text-xs"
              />
            </div>
            <div>
              <label className="block text-text-secondary font-medium mb-1">
                Retries on Failure
              </label>
              <input
                type="number"
                min="0"
                max="5"
                value={retries}
                onChange={(e) => setRetries(e.target.value)}
                placeholder="0"
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-accent text-xs"
              />
            </div>
          </div>

          {/* Test Files Selector */}
          <div>
            <label className="block text-text-secondary font-medium mb-1.5">
              Included Test Files ({selectedFiles.length} selected)
            </label>
            <div className="max-h-44 overflow-y-auto space-y-1 border border-border-subtle rounded-md p-2 bg-surface-2">
              {discoveredFiles.map((file) => {
                const isSelected = selectedFiles.includes(file);
                return (
                  <div
                    key={file}
                    onClick={() => toggleFile(file)}
                    className={`flex items-center justify-between p-2 rounded cursor-pointer transition select-none ${
                      isSelected
                        ? 'bg-accent-subtle border border-accent-border text-text-primary'
                        : 'bg-surface-1 hover:bg-surface-3 text-text-secondary border border-transparent'
                    }`}
                  >
                    <span className="font-mono text-[11px] truncate">{file}</span>
                    <div
                      className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border ${
                        isSelected
                          ? 'bg-accent border-accent text-white'
                          : 'border-border-subtle'
                      }`}
                    >
                      {isSelected && <Check className="w-2.5 h-2.5" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary border border-border-subtle transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-3.5 py-1.5 rounded-md bg-accent hover:bg-accent-hover disabled:opacity-40 text-white font-medium transition shadow-sm"
            >
              {submitting ? 'Saving...' : 'Save Suite'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={deleteCandidate !== null}
        onClose={() => setDeleteCandidate(null)}
        title="Confirm Suite Deletion"
        maxWidth="max-w-md"
      >
        <div className="space-y-3.5 text-xs">
          <p className="text-text-secondary">
            Are you sure you want to delete suite <strong className="text-text-primary">{deleteCandidate?.id}</strong>?
          </p>
          <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle text-text-muted">
            <p className="font-medium text-text-primary">Audit Log Notice:</p>
            <p className="mt-0.5 text-[11px]">
              This action directly deletes the suite file. An immutable entry will be recorded in the system audit log.
            </p>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              onClick={() => setDeleteCandidate(null)}
              className="px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary border border-border-subtle transition"
            >
              Cancel
            </button>
            <button
              onClick={handleDelete}
              className="px-3.5 py-1.5 rounded-md bg-danger hover:bg-danger/90 text-white font-medium transition shadow-sm"
            >
              Delete Suite
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
