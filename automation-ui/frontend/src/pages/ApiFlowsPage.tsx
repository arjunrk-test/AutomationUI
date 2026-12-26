import React, { useState, useEffect } from 'react';
import {
  Network,
  Play,
  Plus,
  RefreshCw,
  Search,
  Tag,
  ArrowRight,
  Shield,
  Layers,
  Sparkles,
  FileCode2,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  Database,
  Check,
  Copy,
} from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { Modal } from '../components/Modal';
import { AdHocExecutionModal } from '../components/AdHocExecutionModal';
import type { ApiFlow, AvailableStep, ApiFlowStep } from '../types';

export const ApiFlowsPage: React.FC = () => {
  const { toast } = useToast();

  const [flows, setFlows] = useState<ApiFlow[]>([]);
  const [availableSteps, setAvailableSteps] = useState<AvailableStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expandedFlows, setExpandedFlows] = useState<Record<string, boolean>>({});

  // Execution modal states
  const [runModalOpen, setRunModalOpen] = useState(false);
  const [activeRunTarget, setActiveRunTarget] = useState<{ specFile: string; testTitle: string } | null>(null);

  // Create Flow modal states
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [flowName, setFlowName] = useState('');
  const [flowTags, setFlowTags] = useState('@api, @flow');
  const [flowSteps, setFlowSteps] = useState<ApiFlowStep[]>([
    { step: 'GET api health', with: { service: 'portal' }, expect: { status: 'ok' }, auth: false },
  ]);
  const [savingFlow, setSavingFlow] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [flowsRes, stepsRes] = await Promise.all([
        api.getApiFlows().catch(() => ({ flows: [], totalFlows: 0 })),
        api.getApiFlowSteps().catch(() => ({ steps: [] })),
      ]);
      setFlows(flowsRes.flows);
      setAvailableSteps(stepsRes.steps);

      // Expand all by default
      const exp: Record<string, boolean> = {};
      flowsRes.flows.forEach((f) => (exp[f.fileName] = true));
      setExpandedFlows(exp);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleExpand = (fileName: string) => {
    setExpandedFlows((prev) => ({ ...prev, [fileName]: !prev[fileName] }));
  };

  const handleRunFlow = (flow: ApiFlow) => {
    setActiveRunTarget({
      specFile: 'api/flows/flow-runner.spec.js',
      testTitle: flow.name,
    });
    setRunModalOpen(true);
  };

  const handleAddStepToNewFlow = () => {
    setFlowSteps((prev) => [
      ...prev,
      { step: availableSteps[0]?.name || 'GET api health', with: {}, expect: {}, auth: true },
    ]);
  };

  const handleRemoveStepFromNewFlow = (index: number) => {
    setFlowSteps((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveFlow = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = flowName.trim();
    if (!cleanName) {
      toast('Flow scenario name is required', 'error');
      return;
    }

    if (flowSteps.length === 0) {
      toast('At least one step is required', 'error');
      return;
    }

    const fileName = `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.flow.json`;
    const tags = flowTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setSavingFlow(true);
    try {
      await api.saveApiFlow(fileName, {
        name: cleanName,
        tags,
        steps: flowSteps,
      });
      toast(`Created API flow "${cleanName}"`, 'success');
      setCreateModalOpen(false);
      loadData();
    } catch (err: any) {
      toast(err.message || 'Failed to create API flow', 'error');
    } finally {
      setSavingFlow(false);
    }
  };

  const filteredFlows = flows.filter((f) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    const nameMatch = f.name.toLowerCase().includes(term);
    const tagMatch = f.tags.some((t) => t.toLowerCase().includes(term));
    const stepMatch = f.steps.some((s) => s.step.toLowerCase().includes(term));
    return nameMatch || tagMatch || stepMatch;
  });

  return (
    <div className="space-y-5 font-sans">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div>
          <h1 className="text-base font-semibold text-text-primary tracking-tight flex items-center gap-2">
            <Network className="w-5 h-5 text-accent" />
            <span>API Flows Studio</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-secondary data-number">
              {flows.length} Flow Scenarios
            </span>
          </h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Visual multi-step API integration chains passing dynamic state across endpoints.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white transition text-xs font-semibold shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create API Flow</span>
          </button>
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-2 text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border-hover transition text-xs font-medium"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Raycast Search & Filter Bar */}
      <div className="panel p-3 bg-surface-1 border border-border-subtle flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search API flows by scenario name, tags, or step endpoints..."
            className="w-full bg-surface-2 border border-border-subtle rounded-md pl-10 pr-12 py-2 text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent font-sans"
          />
          <span className="kbd absolute right-3 top-1/2 -translate-y-1/2 text-[10px]">
            /
          </span>
        </div>
        {search && (
          <button
            onClick={() => setSearch('')}
            className="text-[11px] text-accent hover:underline font-mono shrink-0 px-2"
          >
            Clear Search
          </button>
        )}
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs text-text-muted px-1">
        <span>
          Showing <span className="font-mono text-text-primary">{filteredFlows.length}</span> of{' '}
          <span className="font-mono text-text-primary">{flows.length}</span> API flows
        </span>
      </div>

      {/* Flows Grid */}
      <div className="space-y-3.5">
        {filteredFlows.length === 0 ? (
          <div className="panel p-12 text-center text-text-muted text-xs space-y-3">
            <p>No API flows match your criteria.</p>
            <button
              onClick={() => setCreateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-white text-xs font-semibold hover:bg-accent-hover transition shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Your First Flow</span>
            </button>
          </div>
        ) : (
          filteredFlows.map((flow) => {
            const isExpanded = !!expandedFlows[flow.fileName];
            return (
              <div
                key={flow.fileName}
                className="panel bg-surface-1 border border-border-subtle hover:border-border-hover transition overflow-hidden"
              >
                {/* Flow Card Header */}
                <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleExpand(flow.fileName)}
                      className="p-1 rounded text-text-muted hover:text-text-primary mt-0.5 transition"
                    >
                      {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-xs font-semibold text-text-primary">{flow.name}</h2>
                        {flow.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.2 rounded-full bg-surface-2 border border-border-subtle text-[10px] font-mono text-accent"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      <p className="text-[11px] text-text-muted font-mono mt-0.5">
                        tests/api/flows/{flow.fileName} • {flow.stepsCount} chained steps
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={() => handleRunFlow(flow)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent text-white hover:bg-accent-hover transition text-xs font-semibold shadow-sm"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Run Flow</span>
                    </button>
                  </div>
                </div>

                {/* Chained Step Graph Visualizer */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-1 border-t border-border-subtle/50 bg-surface-2/20">
                    <div className="space-y-2 mt-2">
                      <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider block">
                        Execution Pipeline
                      </span>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5">
                        {flow.steps.map((step, sIdx) => {
                          const method = step.step.split(' ')[0] || 'STEP';
                          const isGet = method === 'GET';
                          const isPost = method === 'POST';
                          const isDelete = method === 'DELETE';
                          const isPatch = method === 'PATCH' || method === 'PUT';

                          return (
                            <div
                              key={sIdx}
                              className="p-3 rounded-lg border border-border-subtle bg-surface-1 flex flex-col justify-between space-y-2 relative"
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-[10px] font-mono text-text-muted">
                                  Step {sIdx + 1}
                                </span>
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold ${
                                    isGet
                                      ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30'
                                      : isPost
                                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                      : isDelete
                                      ? 'bg-red-500/10 text-red-400 border border-red-500/30'
                                      : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                                  }`}
                                >
                                  {method}
                                </span>
                              </div>

                              <p className="text-xs font-semibold text-text-primary">
                                {step.step}
                              </p>

                              {/* Attributes */}
                              <div className="space-y-1 text-[10px] font-mono text-text-secondary pt-1 border-t border-border-subtle/50">
                                {step.with && Object.keys(step.with).length > 0 && (
                                  <div className="flex items-center gap-1 truncate">
                                    <span className="text-text-muted">with:</span>
                                    <span className="truncate">{JSON.stringify(step.with)}</span>
                                  </div>
                                )}
                                {step.save && Object.keys(step.save).length > 0 && (
                                  <div className="flex items-center gap-1 text-emerald-400 truncate">
                                    <span>saves:</span>
                                    <span className="truncate">{JSON.stringify(step.save)}</span>
                                  </div>
                                )}
                                {step.expect && Object.keys(step.expect).length > 0 && (
                                  <div className="flex items-center gap-1 text-accent truncate">
                                    <span>expects:</span>
                                    <span className="truncate">{JSON.stringify(step.expect)}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Run Modal Component */}
      {activeRunTarget && (
        <AdHocExecutionModal
          isOpen={runModalOpen}
          onClose={() => setRunModalOpen(false)}
          specFile={activeRunTarget.specFile}
          testTitle={activeRunTarget.testTitle}
        />
      )}

      {/* Create Flow Modal */}
      <Modal isOpen={createModalOpen} onClose={() => setCreateModalOpen(false)} title="Create API Flow" maxWidth="max-w-2xl">
        <form onSubmit={handleSaveFlow} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-text-primary mb-1">
                Flow Scenario Name <span className="text-status-failed">*</span>
              </label>
              <input
                type="text"
                value={flowName}
                onChange={(e) => setFlowName(e.target.value)}
                placeholder="e.g. Account Lifecycle Verification"
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-primary mb-1">
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={flowTags}
                onChange={(e) => setFlowTags(e.target.value)}
                placeholder="@api, @smoke, @crud"
                className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          {/* Steps List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-text-primary">
                Chained Flow Steps ({flowSteps.length})
              </label>
              <button
                type="button"
                onClick={handleAddStepToNewFlow}
                className="flex items-center gap-1 text-[11px] text-accent font-medium hover:underline"
              >
                <Plus className="w-3 h-3" />
                <span>Add Step</span>
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {flowSteps.map((s, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg border border-border-subtle bg-surface-2/40 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-text-muted">Step {idx + 1}</span>
                    {flowSteps.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveStepFromNewFlow(idx)}
                        className="text-status-failed text-[10px] hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-text-secondary mb-0.5">Step Name</label>
                      <select
                        value={s.step}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFlowSteps((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, step: val } : item))
                          );
                        }}
                        className="w-full bg-surface-1 border border-border-subtle rounded-md px-2 py-1 text-xs text-text-primary font-mono"
                      >
                        {availableSteps.map((st) => (
                          <option key={st.name} value={st.name}>
                            {st.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] text-text-secondary mb-0.5">Requires Token</label>
                      <select
                        value={s.auth ? 'true' : 'false'}
                        onChange={(e) => {
                          const val = e.target.value === 'true';
                          setFlowSteps((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, auth: val } : item))
                          );
                        }}
                        className="w-full bg-surface-1 border border-border-subtle rounded-md px-2 py-1 text-xs text-text-primary"
                      >
                        <option value="true">Yes (Authenticated API)</option>
                        <option value="false">No (Anonymous / Public)</option>
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="px-3.5 py-1.5 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-2 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingFlow}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-semibold bg-accent hover:bg-accent-hover text-white transition shadow-sm disabled:opacity-60"
            >
              <span>{savingFlow ? 'Saving Flow...' : 'Save API Flow'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
