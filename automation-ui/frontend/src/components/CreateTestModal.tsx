import React, { useState, useEffect } from 'react';
import {
  FileCode2,
  FolderTree,
  ExternalLink,
  Code2,
  Sparkles,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { Modal } from './Modal';
import { api } from '../api/client';
import type { TestTemplate, EditorInfo } from '../types';
import { useToast } from './Toast';

interface CreateTestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (newFile: string, openTarget: 'monaco' | 'external', editorId?: string) => void;
}

export const CreateTestModal: React.FC<CreateTestModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const { toast } = useToast();
  const [fileName, setFileName] = useState('');
  const [destinationSubdir, setDestinationSubdir] = useState('');
  const [templateId, setTemplateId] = useState('ui-standard');
  const [templates, setTemplates] = useState<TestTemplate[]>([]);
  const [editors, setEditors] = useState<EditorInfo[]>([]);
  const [selectedEditorId, setSelectedEditorId] = useState<string>('');
  const [openTarget, setOpenTarget] = useState<'monaco' | 'external'>('monaco');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setError(null);
    setFileName('');
    setDestinationSubdir('');
    setTemplateId('ui-standard');
    setOpenTarget('monaco');

    // Fetch starter templates
    api
      .getTestTemplates()
      .then((res) => {
        if (res.templates) setTemplates(res.templates);
      })
      .catch(() => {});

    // Fetch editors
    api
      .getEditors()
      .then((res) => {
        if (res.editors) {
          setEditors(res.editors);
          const def = res.editors.find((e) => e.isDefault) || res.editors.find((e) => e.available);
          if (def) setSelectedEditorId(def.id);
        }
      })
      .catch(() => {});
  }, [isOpen]);

  const cleanFileName = (raw: string): string => {
    let name = raw.trim();
    if (!name) return '';
    if (!name.endsWith('.spec.js') && !name.endsWith('.test.js')) {
      name = `${name}.spec.js`;
    }
    return name;
  };

  const previewPath = (): string => {
    const name = cleanFileName(fileName) || 'yourTestName.spec.js';
    const sub = destinationSubdir.trim().replace(/^[/\\]+/, '').replace(/[/\\]+$/, '');
    return `tests/${sub ? `${sub}/` : ''}${name}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const name = cleanFileName(fileName);
    if (!name) {
      setError('Please enter a test file name');
      return;
    }

    if (!/^[a-zA-Z0-9_\-.]+$/.test(name)) {
      setError('Invalid file name. Use letters, numbers, hyphens, and underscores only.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.createTestFile(name, destinationSubdir, templateId);
      toast(`Created ${res.file}`, 'success');

      if (openTarget === 'external' && selectedEditorId) {
        try {
          await api.launchEditor(selectedEditorId, res.file, 1, 1);
          toast(`Opened in external editor`, 'info');
        } catch (launchErr: any) {
          toast(launchErr.message || 'Could not launch external editor', 'error');
        }
      }

      onCreated(res.file, openTarget, selectedEditorId);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create test file');
    } finally {
      setLoading(false);
    }
  };

  const availableEditors = editors.filter((e) => e.available);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create New Test Spec" maxWidth="max-w-2xl">
      <form onSubmit={handleSubmit} className="space-y-5 font-sans">
        {error && (
          <div className="p-3 rounded-lg bg-danger-subtle border border-danger-border text-danger-text flex items-center gap-2 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* File Name & Path */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-text-primary mb-1">
              Test File Name <span className="text-danger">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="e.g. userProfile"
                autoFocus
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-2 text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-text-muted select-none">
                .spec.js
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">
                Subdirectory <span className="text-[10px] text-text-muted font-normal">(Optional within tests/)</span>
              </label>
              <div className="relative">
                <FolderTree className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={destinationSubdir}
                  onChange={(e) => setDestinationSubdir(e.target.value)}
                  placeholder="e.g. users or smoke (optional)"
                  className="w-full bg-surface-2 border border-border-subtle rounded-md pl-8 pr-3 py-1.5 text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">
                Resolved Destination Path
              </label>
              <div className="px-3 py-1.5 rounded-md bg-surface-2 border border-border-subtle text-xs font-mono text-text-primary truncate select-all">
                {previewPath()}
              </div>
            </div>
          </div>
        </div>

        {/* Starter Templates Selection */}
        <div>
          <label className="block text-xs font-medium text-text-primary mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              <span>Choose Starter Template</span>
            </span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {templates.length === 0 ? (
              <div className="col-span-3 p-4 text-center text-xs text-text-muted bg-surface-2 rounded-md">
                Loading templates...
              </div>
            ) : (
              templates.map((tmpl) => {
                const isSelected = templateId === tmpl.id;
                return (
                  <div
                    key={tmpl.id}
                    onClick={() => setTemplateId(tmpl.id)}
                    className={`p-3 rounded-lg border cursor-pointer select-none transition flex flex-col justify-between ${
                      isSelected
                        ? 'border-accent bg-accent-subtle/40 ring-1 ring-accent'
                        : 'border-border-subtle bg-surface-2/40 hover:bg-surface-2 hover:border-border-hover'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-xs font-semibold text-text-primary">{tmpl.name}</span>
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-accent shrink-0" />}
                      </div>
                      <p className="text-[11px] text-text-secondary leading-relaxed">
                        {tmpl.description}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono text-text-muted mt-2 pt-1 border-t border-border-subtle/50">
                      ID: {tmpl.id}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Authoring Target */}
        <div className="p-3.5 rounded-lg border border-border-subtle bg-surface-2/40 space-y-2.5">
          <label className="block text-xs font-medium text-text-primary">
            Target Editor After Creation
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label
              className={`p-2.5 rounded-md border cursor-pointer select-none transition flex items-center gap-2.5 ${
                openTarget === 'monaco'
                  ? 'border-accent bg-accent/10 ring-1 ring-accent shadow-sm'
                  : 'border-border-subtle bg-surface-1 hover:border-border-hover'
              }`}
            >
              <input
                type="radio"
                name="openTarget"
                checked={openTarget === 'monaco'}
                onChange={() => setOpenTarget('monaco')}
                className="accent-accent"
              />
              <Code2 className="w-4 h-4 text-accent shrink-0" />
              <div>
                <p className="text-xs font-semibold text-text-primary">In-Studio Editor</p>
                <p className="text-[10px] text-text-secondary">Monaco Editor with review & diff</p>
              </div>
            </label>

            <label
              className={`p-2.5 rounded-md border cursor-pointer select-none transition flex items-center gap-2.5 ${
                openTarget === 'external'
                  ? 'border-accent bg-accent/10 ring-1 ring-accent shadow-sm'
                  : 'border-border-subtle bg-surface-1 hover:border-border-hover'
              }`}
            >
              <input
                type="radio"
                name="openTarget"
                checked={openTarget === 'external'}
                onChange={() => setOpenTarget('external')}
                className="accent-accent"
              />
              <ExternalLink className="w-4 h-4 text-text-secondary shrink-0" />
              <div>
                <p className="text-xs font-semibold text-text-primary">External Desktop IDE</p>
                <p className="text-[10px] text-text-secondary">VS Code, Cursor, Antigravity</p>
              </div>
            </label>
          </div>

          {openTarget === 'external' && (
            <div className="pt-2 border-t border-border-subtle">
              <label className="block text-xs font-medium text-text-secondary mb-1">
                Select Installed Editor
              </label>
              <select
                value={selectedEditorId}
                onChange={(e) => setSelectedEditorId(e.target.value)}
                className="w-full bg-surface-1 border border-border-subtle rounded-md px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
              >
                {availableEditors.length === 0 ? (
                  <option value="">No supported external editors found on PATH</option>
                ) : (
                  availableEditors.map((ed) => (
                    <option key={ed.id} value={ed.id}>
                      {ed.name} {ed.isDefault ? '(Default)' : ''}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-2 transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-semibold bg-accent hover:bg-accent-hover text-white transition shadow-sm disabled:opacity-60"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            <span>{loading ? 'Creating...' : 'Create Spec File'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
