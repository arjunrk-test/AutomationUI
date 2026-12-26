import React from 'react';
import { Save, AlertCircle, Laptop, ShieldCheck, X } from 'lucide-react';
import { Modal } from './Modal';

interface SaveConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  fileName: string;
  category?: 'test' | 'utility' | 'browser-config' | 'settings' | 'suite' | 'api-flow';
  lineCount?: number;
  saving?: boolean;
}

export const SaveConfirmModal: React.FC<SaveConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  fileName,
  category = 'file',
  lineCount,
  saving = false,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Confirm File Save" maxWidth="max-w-lg">
      <div className="space-y-4 font-sans text-xs">
        {/* Warning & Notice Banner */}
        <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-amber-500" />
          <div className="space-y-1 text-text-primary text-xs">
            <p className="font-semibold text-amber-400">Direct File Overwrite</p>
            <p className="text-text-secondary leading-relaxed text-[11px]">
              This will save and overwrite the original file directly on disk without creating a{' '}
              <code className="text-rose-400 font-mono">.bak</code> backup file.
            </p>
          </div>
        </div>

        {/* Target File Card */}
        <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-text-muted font-mono uppercase text-[10px]">Target File:</span>
            <span className="font-mono font-semibold text-accent px-1.5 py-0.5 rounded bg-surface-3 border border-border-subtle">
              {fileName}
            </span>
          </div>

          {lineCount !== undefined && lineCount > 0 && (
            <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-border-subtle">
              <span className="text-text-muted font-mono uppercase text-[10px]">Total Lines:</span>
              <span className="font-mono text-text-primary">{lineCount} lines</span>
            </div>
          )}
        </div>

        {/* Audit Log Guarantee Note */}
        <div className="p-3 rounded-lg bg-surface-1 border border-border-subtle flex items-start gap-2.5 text-[11px] text-text-muted">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            An audit entry with your <strong className="text-text-primary">machine name</strong> and{' '}
            <strong className="text-text-primary">timestamp</strong> will be automatically appended to the centralized{' '}
            <code className="font-mono text-accent">audit-log.json</code>.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition font-medium text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={saving}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white transition font-semibold text-xs shadow-sm disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Original File'}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};
