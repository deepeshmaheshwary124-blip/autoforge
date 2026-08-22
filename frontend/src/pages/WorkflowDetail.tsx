import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Play, Edit3, Copy } from 'lucide-react';
import { api } from '../api';
import type { Workflow, Execution } from '../types';
import { Spinner, StatusBadge, formatDate, formatDuration, EmptyState, CONNECTOR_META } from '../components/ui';
import { Modal } from '../components/Modal';
import { useToast } from '../components/ToastContext';

export function WorkflowDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { showToast } = useToast();
  const [wf, setWf] = useState<Workflow | null>(null);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [showExec, setShowExec] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      try {
        const [w, execs] = await Promise.all([
          api.workflows.get(id),
          api.workflows.executions(id),
        ]);
        setWf(w);
        setExecutions(execs);
      } catch (err: any) {
        showToast(`Failed: ${err.message}`, 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  if (loading) return <Spinner label="Loading workflow..." />;
  if (!wf) return <div className="text-red-400">Workflow not found</div>;

  const nodeCount = wf.dsl?.nodes?.length || 0;
  const connectors = [...new Set((wf.dsl?.nodes || []).map((n) => n.type))];
  const webhookUrl = `${api.getBaseUrl()}/api/v1/webhooks/${wf.id}`;

  const copyUrl = () => {
    navigator.clipboard.writeText(webhookUrl);
    showToast('Copied to clipboard', 'success');
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <button onClick={() => nav('/workflows')} className="text-sm text-forge-textMuted hover:text-forge-text mb-1 flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" /> Back to Workflows
          </button>
          <h1 className="text-2xl font-bold">{wf.name}</h1>
          <p className="text-forge-textMuted text-sm mt-1">{wf.description || 'No description'}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => nav(`/workflows/${wf.id}/edit`)} className="btn-secondary"><Edit3 className="w-4 h-4" /> Edit</button>
          <button onClick={() => setShowExec(true)} className="btn-primary"><Play className="w-4 h-4" /> Execute</button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="forge-card p-4"><p className="text-xs text-forge-muted uppercase">Status</p><div className="mt-1">{wf.isActive ? <span className="badge badge-success">Active</span> : <span className="badge badge-muted">Inactive</span>}</div></div>
        <div className="forge-card p-4"><p className="text-xs text-forge-muted uppercase">Nodes</p><p className="mt-1 text-lg font-bold">{nodeCount}</p></div>
        <div className="forge-card p-4"><p className="text-xs text-forge-muted uppercase">Version</p><p className="mt-1 text-lg font-bold">v{wf.version}</p></div>
        <div className="forge-card p-4"><p className="text-xs text-forge-muted uppercase">Connectors</p><div className="mt-1 flex flex-wrap gap-1">{connectors.map((c) => <span key={c} className="badge badge-info">{c}</span>)}</div></div>
      </div>

      <div className="forge-card p-4 mb-6">
        <p className="text-xs text-forge-muted uppercase mb-2">Webhook Trigger URL</p>
        <div className="flex gap-2">
          <code className="flex-1 bg-[#0d0e14] border border-forge-border rounded-lg px-4 py-3 font-mono text-xs text-forge-textMuted overflow-x-auto">{webhookUrl}</code>
          <button onClick={copyUrl} className="btn-secondary"><Copy className="w-4 h-4" /> Copy</button>
        </div>
        <p className="text-xs text-forge-muted mt-2">Send a POST request to this URL to trigger the workflow automatically.</p>
      </div>

      {/* Node Overview */}
      <div className="forge-card p-5 mb-6">
        <h2 className="font-semibold text-lg mb-4">Workflow Nodes</h2>
        <div className="space-y-2">
          {(wf.dsl?.nodes || []).map((node) => {
            const meta = CONNECTOR_META[node.type] || { icon: '⚙️', color: 'bg-gray-500/15 text-gray-400', label: node.type };
            return (
              <div key={node.id} className="flex items-center gap-3 p-3 rounded-lg bg-forge-bg border border-forge-border">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${meta.color}`}>{meta.icon}</div>
                <div className="flex-1">
                  <div className="text-sm font-medium">{node.name}</div>
                  <div className="text-xs text-forge-muted font-mono">{node.id} • {node.type}</div>
                </div>
                <div className="text-xs text-forge-muted">
                  {node.dependsOn.length > 0 ? `depends on: ${node.dependsOn.join(', ')}` : <span className="text-green-400">root trigger</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="forge-card p-5">
        <h2 className="font-semibold text-lg mb-4">Execution History</h2>
        {executions.length === 0 ? (
          <EmptyState icon={<Play className="w-16 h-16" />} title="No executions yet" subtitle="Run this workflow to see execution history" />
        ) : (
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs font-semibold text-forge-textMuted uppercase tracking-wider border-b border-forge-border">
                <th className="pb-3 pr-4">Status</th><th className="pb-3 px-4">Priority</th><th className="pb-3 px-4">Steps</th>
                <th className="pb-3 px-4">Duration</th><th className="pb-3 px-4">Started</th><th className="pb-3"></th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {executions.slice(0, 20).map((e) => (
                <tr key={e.id} className="border-b border-forge-border/50 hover:bg-forge-card/50">
                  <td className="py-3 pr-4"><StatusBadge status={e.status} /></td>
                  <td className="py-3 px-4 text-forge-textMuted">{e.priority || 1}</td>
                  <td className="py-3 px-4 text-forge-textMuted">{e.steps?.length || 0}</td>
                  <td className="py-3 px-4 font-mono text-forge-textMuted">{formatDuration(e.durationMs)}</td>
                  <td className="py-3 px-4 text-forge-textMuted">{formatDate(e.createdAt)}</td>
                  <td className="py-3"><button onClick={() => nav(`/executions/${e.id}`)} className="text-forge-accent hover:underline text-sm">Details →</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showExec && <ExecuteModal wfId={wf.id} wfName={wf.name} onClose={() => setShowExec(false)} onExecuted={(execId) => { setShowExec(false); nav(`/executions/${execId}`); }} />}
    </div>
  );
}

function ExecuteModal({ wfId, wfName, onClose, onExecuted }: { wfId: string; wfName: string; onClose: () => void; onExecuted: (id: string) => void }) {
  const { showToast } = useToast();
  const [payload, setPayload] = useState('{}');
  const [executing, setExecuting] = useState(false);

  const execute = async () => {
    let body = {};
    try { body = JSON.parse(payload); } catch { showToast('Invalid JSON payload', 'error'); return; }
    setExecuting(true);
    try {
      const res = await api.workflows.execute(wfId, body);
      showToast('Workflow queued!', 'success');
      onExecuted(res.executionId);
    } catch (err: any) {
      showToast(`Failed: ${err.message}`, 'error');
    } finally {
      setExecuting(false);
    }
  };

  return (
    <Modal title={`Execute "${wfName}"`} onClose={onClose} footer={
      <>
        <button onClick={onClose} className="btn-secondary">Cancel</button>
        <button onClick={execute} disabled={executing} className="btn-primary">{executing ? 'Executing...' : 'Execute Now'}</button>
      </>
    }>
      <div className="space-y-4">
        <p className="text-sm text-forge-textMuted">Enter trigger payload (JSON):</p>
        <textarea value={payload} onChange={(e) => setPayload(e.target.value)} className="forge-input font-mono" style={{ minHeight: '200px' }} />
      </div>
    </Modal>
  );
}
