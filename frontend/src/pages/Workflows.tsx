import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Workflow as WorkflowIcon, Play, Edit3 } from 'lucide-react';
import { api } from '../api';
import type { WorkflowListItem } from '../types';
import { Spinner, formatDate, EmptyState } from '../components/ui';
import { Modal } from '../components/Modal';
import { useToast } from '../components/ToastContext';

export function WorkflowsPage() {
  const nav = useNavigate();
  const { showToast } = useToast();
  const [workflows, setWorkflows] = useState<WorkflowListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.workflows.list();
      setWorkflows(data);
    } catch (err: any) {
      showToast(`Failed to load: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <Spinner label="Loading workflows..." />;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Workflows</h1>
          <p className="text-forge-textMuted text-sm mt-1">Build and manage your automation pipelines</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <Plus className="w-4 h-4" /> New Workflow
        </button>
      </div>

      {workflows.length === 0 ? (
        <EmptyState
          icon={<WorkflowIcon className="w-16 h-16" />}
          title="No workflows yet"
          subtitle="Create your first automation workflow"
          action={<button onClick={() => setShowCreate(true)} className="btn-primary">Create Workflow</button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {workflows.map((w) => (
            <div key={w.id} className="forge-card p-5 cursor-pointer" onClick={() => nav(`/workflows/${w.id}`)}>
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 rounded-lg bg-forge-accent/10 flex items-center justify-center">
                    <WorkflowIcon className="w-5 h-5 text-forge-accent" />
                  </div>
                  <div>
                    <h3 className="font-semibold">{w.name}</h3>
                    {w.isActive ? <span className="badge badge-success">Active</span> : <span className="badge badge-muted">Inactive</span>}
                  </div>
                </div>
                <span className="text-xs text-forge-muted">v{w.version}</span>
              </div>
              <p className="text-sm text-forge-textMuted mb-3 line-clamp-2">{w.description || 'No description'}</p>
              <div className="flex items-center justify-between text-xs text-forge-muted">
                <span>Updated {formatDate(w.updatedAt)}</span>
                <div className="flex gap-3">
                  <button onClick={(e) => { e.stopPropagation(); nav(`/workflows/${w.id}/edit`); }} className="text-forge-accent hover:underline flex items-center gap-1">
                    <Edit3 className="w-3 h-3" /> Edit
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); nav(`/workflows/${w.id}`); }} className="text-green-400 hover:underline flex items-center gap-1">
                    <Play className="w-3 h-3" /> View
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && <CreateWorkflowModal onClose={() => setShowCreate(false)} onCreated={(id) => { setShowCreate(false); nav(`/workflows/${id}/edit`); }} />}
    </div>
  );
}

function CreateWorkflowModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [creating, setCreating] = useState(false);

  const create = async () => {
    if (!name.trim()) { showToast('Name is required', 'warning'); return; }
    setCreating(true);
    try {
      const dsl = { version: 1, nodes: [{ id: `trigger_${Date.now()}`, type: 'webhook_trigger', name: 'Webhook Trigger', dependsOn: [], position: { x: 100, y: 100 }, config: { isTrigger: true } }] };
      const wf = await api.workflows.create({ name: name.trim(), description: desc.trim(), dsl });
      showToast('Workflow created!', 'success');
      onCreated(wf.id);
    } catch (err: any) {
      showToast(`Failed: ${err.message}`, 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal title="Create New Workflow" onClose={onClose} footer={
      <>
        <button onClick={onClose} className="btn-secondary">Cancel</button>
        <button onClick={create} disabled={creating} className="btn-primary">{creating ? 'Creating...' : 'Create'}</button>
      </>
    }>
      <div className="space-y-4">
        <div>
          <label className="text-sm font-medium text-forge-textMuted">Workflow Name *</label>
          <input value={name} onChange={(e) => setName(e.target.value)} type="text" className="forge-input mt-1" placeholder="My Automation" />
        </div>
        <div>
          <label className="text-sm font-medium text-forge-textMuted">Description</label>
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} className="forge-input mt-1" placeholder="What does this workflow do?" />
        </div>
      </div>
    </Modal>
  );
}
