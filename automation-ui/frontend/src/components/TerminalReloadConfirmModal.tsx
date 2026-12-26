import React from 'react';
import { Terminal, RefreshCw, AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';

interface TerminalReloadConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const TerminalReloadConfirmModal: React.FC<TerminalReloadConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Terminal Session Active" maxWidth="max-w-md">
      <div className="space-y-4 font-sans text-xs">
        {/* Warning Banner with the exact requested message */}
        <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-500" />
          <div className="space-y-1 text-text-primary text-xs">
            <p className="font-semibold text-amber-400">Terminal is currently open</p>
            <p className="text-text-secondary leading-relaxed text-[12px]">
              Your terminal is opened and on reload if any process is running it will be persisted. After reload wait for few seconds.
            </p>
          </div>
        </div>

        {/* Informational Card */}
        <div className="p-3 rounded-lg bg-surface-2 border border-border-subtle space-y-1.5">
          <div className="flex items-center gap-2 text-text-primary font-medium text-[11px]">
            <Terminal className="w-3.5 h-3.5 text-accent" />
            <span>Process Persistence</span>
          </div>
          <p className="text-text-muted text-[11px] leading-relaxed">
            Running tasks and prompts continue in the background on the server. The terminal output buffer will automatically re-attach once the page finishes reloading.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle transition font-medium text-xs cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white transition font-semibold text-xs shadow-sm cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload Page</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};

