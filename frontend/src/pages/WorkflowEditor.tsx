import { useEffect, useState, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Play, Plus, Trash2, Save } from 'lucide-react';
import { api } from '../api';
import type { Workflow, WorkflowDSL, StepNode } from '../types';
import { Spinner, CONNECTOR_META } from '../components/ui';
import { Modal } from '../components/Modal';
import { useToast } from '../components/ToastContext';

const PALETTE = Object.entries(CONNECTOR_META).map(([type, meta]) => ({ type, ...meta }));

interface ConfigField {
  key: string;
  label: string;
  inputType?: string;
  required?: boolean;
  placeholder?: string;
  options?: string[];
}

function getConfigFields(type: string): ConfigField[] {
  switch (type) {
    case 'webhook_trigger':
      return [
        { key: 'isTrigger', label: 'Is Entry Trigger', inputType: 'checkbox' },
        { key: 'url', label: 'Outbound URL (optional)', placeholder: 'https://...' },
        { key: 'method', label: 'HTTP Method', inputType: 'select', options: ['POST', 'GET', 'PUT', 'PATCH', 'DELETE'] },
        { key: 'body', label: 'Request Body (JSON)', inputType: 'textarea', placeholder: '{}' },
        { key: 'headers', label: 'Headers (JSON)', inputType: 'textarea', placeholder: '{}' },
      ];
    case 'gmail':
      return [
        { key: 'to', label: 'To', required: true, placeholder: 'recipient@email.com' },
        { key: 'subject', label: 'Subject', required: true },
        { key: 'body', label: 'Body (HTML)', inputType: 'textarea', required: true, placeholder: '<p>Hello...</p>' },
        { key: 'cc', label: 'CC (optional)' },
        { key: 'bcc', label: 'BCC (optional)' },
      ];
    case 'whatsapp':
      return [
        { key: 'recipientPhone', label: 'Recipient Phone (E.164)', required: true, placeholder: '+1234567890' },
        { key: 'messageType', label: 'Message Type', inputType: 'select', options: ['text', 'template'] },
        { key: 'text', label: 'Text Message', inputType: 'textarea', placeholder: 'Hello!' },
        { key: 'templateName', label: 'Template Name (optional)' },
        { key: 'templateLanguage', label: 'Template Language', placeholder: 'en_US' },
      ];
    case 'discord':
      return [
        { key: 'webhookUrl', label: 'Discord Webhook URL', required: true, placeholder: 'https://discord.com/api/webhooks/...' },
        { key: 'content', label: 'Message Content', inputType: 'textarea', required: true, placeholder: 'Hello from AutoForge!' },
        { key: 'username', label: 'Bot Username (optional)' },
      ];
    case 'llm':
      return [
        { key: 'provider', label: 'Provider', inputType: 'select', options: ['openai', 'anthropic'] },
        { key: 'model', label: 'Model (optional)', placeholder: 'gpt-4o-mini' },
        { key: 'prompt', label: 'Prompt', inputType: 'textarea', required: true, placeholder: 'Summarize: {{ trigger.body.text }}' },
        { key: 'systemPrompt', label: 'System Prompt (optional)', inputType: 'textarea' },
        { key: 'temperature', label: 'Temperature', inputType: 'number', placeholder: '0.7' },
        { key: 'maxTokens', label: 'Max Tokens', inputType: 'number', placeholder: '1000' },
        { key: 'jsonMode', label: 'JSON Mode', inputType: 'checkbox' },
      ];
    default:
      return [];
  }
}

export function WorkflowEditorPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { showToast } = useToast();
  const [wf, setWf] = useState<Workflow | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showExec, setShowExec] = useState(false);
  const [dsl, setDsl] = useState<WorkflowDSL>({ version: 1, nodes: [] });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [draggingNode, setDraggingNode] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      try {
        const w = await api.workflows.get(id);
        setWf(w);
        setDsl(w.dsl || { version: 1, nodes: [] });
      } catch (err: any) {
        showToast(`Failed: ${err.message}`, 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const selectedNode = dsl.nodes.find((n) => n.id === selectedNodeId) || null;

  const save = async () => {
    if (!wf) return;
    setSaving(true);
    try {
      const current = await api.workflows.get(wf.id);
      const oldNodeIds = (current.dsl?.nodes || []).map((n) => n.id);
      const newNodeIds = dsl.nodes.map((n) => n.id);

      for (const oldId of oldNodeIds) {
        if (!newNodeIds.includes(oldId)) {
          await api.workflows.mutate(wf.id, { type: 'DELETE_NODE', nodeId: oldId });
        }
      }

      for (const node of dsl.nodes) {
        if (!oldNodeIds.includes(node.id)) {
          await api.workflows.mutate(wf.id, { type: 'ADD_NODE', node });
        } else {
          await api.workflows.mutate(wf.id, { type: 'UPDATE_NODE_CONFIG', nodeId: node.id, config: node.config });
          await api.workflows.mutate(wf.id, { type: 'UPDATE_NODE_POSITION', nodeId: node.id, position: node.position || { x: 0, y: 0 } });
          await api.workflows.mutate(wf.id, { type: 'UPDATE_DEPENDENCIES', nodeId: node.id, dependsOn: node.dependsOn });
        }
      }

      const updated = await api.workflows.get(wf.id);
      setWf(updated);
      setDsl(updated.dsl);
      showToast('Workflow saved!', 'success');
    } catch (err: any) {
      showToast(`Save failed: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const addNode = (type: string) => {
    const newId = `step_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const count = dsl.nodes.length;
    const node: StepNode = {
      id: newId,
      type,
      name: CONNECTOR_META[type]?.label || type,
      dependsOn: count > 0 && type !== 'webhook_trigger' ? [dsl.nodes[count - 1].id] : [],
      position: { x: 80 + (count % 4) * 220, y: 60 + Math.floor(count / 4) * 140 },
      config: {},
    };
    setDsl((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
    setSelectedNodeId(newId);
  };

  const deleteNode = (nodeId: string) => {
    setDsl((prev) => ({
      ...prev,
      nodes: prev.nodes
        .filter((n) => n.id !== nodeId)
        .map((n) => ({ ...n, dependsOn: n.dependsOn.filter((d) => d !== nodeId) })),
    }));
    setSelectedNodeId(null);
  };

  const updateNodeConfig = (nodeId: string, key: string, value: any) => {
    setDsl((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => n.id === nodeId ? { ...n, config: { ...n.config, [key]: value } } : n),
    }));
  };

  const updateNodeField = (nodeId: string, field: string, value: any) => {
    setDsl((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => n.id === nodeId ? { ...n, [field]: value } : n),
    }));
  };

  const toggleDependency = (nodeId: string, depId: string) => {
    setDsl((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => {
        if (n.id !== nodeId) return n;
        const deps = n.dependsOn.includes(depId)
          ? n.dependsOn.filter((d) => d !== depId)
          : [...n.dependsOn, depId];
        return { ...n, dependsOn: deps };
      }),
    }));
  };

  const onNodeMouseDown = (e: React.MouseEvent, node: StepNode) => {
    e.stopPropagation();
    setSelectedNodeId(node.id);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    setDragOffset({ x: e.clientX - rect.left - (node.position?.x || 0), y: e.clientY - rect.top - (node.position?.y || 0) });
    setDraggingNode(node.id);
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingNode || !canvasRef.current) return;
      const rect = canvasRef.current.getBoundingClientRect();
      const x = Math.max(0, e.clientX - rect.left - dragOffset.x);
      const y = Math.max(0, e.clientY - rect.top - dragOffset.y);
      setDsl((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => n.id === draggingNode ? { ...n, position: { x, y } } : n),
      }));
    };
    const onUp = () => setDraggingNode(null);
    if (draggingNode) {
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
    }
  }, [draggingNode, dragOffset]);

  if (loading) return <Spinner label="Loading editor..." />;
  if (!wf) return <div className="text-red-400">Workflow not found</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <button onClick={() => nav(`/workflows/${wf.id}`)} className="text-sm text-forge-textMuted hover:text-forge-text mb-1 flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
          <h1 className="text-2xl font-bold">{wf.name}</h1>
          <p className="text-forge-textMuted text-sm mt-1">v{wf.version} • {dsl.nodes.length} nodes</p>
        </div>
        <div className="flex gap-2">
          <button onClick={save} disabled={saving} className="btn-primary"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save'}</button>
          <button onClick={() => setShowExec(true)} className="btn-secondary"><Play className="w-4 h-4" /> Execute</button>
        </div>
      </div>

      <div className="flex gap-4" style={{ height: 'calc(100vh - 220px)' }}>
        {/* Node Palette */}
        <div className="w-52 flex-shrink-0 overflow-y-auto">
          <h4 className="text-xs font-semibold text-forge-textMuted uppercase tracking-wider mb-3">Add Node</h4>
          <div className="space-y-2 mb-4">
            {PALETTE.map((p) => (
              <button key={p.type} onClick={() => addNode(p.type)} className="w-full flex items-center gap-3 p-3 rounded-lg bg-forge-card border border-forge-border hover:border-forge-accent transition-colors text-left">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${p.color}`}>{p.icon}</div>
                <div>
                  <div className="text-sm font-medium">{p.label}</div>
                  <div className="text-xs text-forge-muted">{p.type}</div>
                </div>
              </button>
            ))}
          </div>

          {selectedNode && (
            <div className="border-t border-forge-border pt-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-semibold text-forge-textMuted uppercase tracking-wider">Node Config</h4>
                <button onClick={() => deleteNode(selectedNode.id)} className="text-red-400 hover:text-red-300"><Trash2 className="w-4 h-4" /></button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-forge-muted">Name</label>
                  <input value={selectedNode.name} onChange={(e) => updateNodeField(selectedNode.id, 'name', e.target.value)} className="forge-input mt-1" style={{ fontSize: '12px', padding: '6px 10px' }} />
                </div>
                <div>
                  <label className="text-xs text-forge-muted">ID</label>
                  <div className="text-xs font-mono text-forge-textMuted mt-1 break-all">{selectedNode.id}</div>
                </div>
                {getConfigFields(selectedNode.type).map((f) => (
                  <div key={f.key}>
                    <label className="text-xs text-forge-muted">{f.label}{f.required ? ' *' : ''}</label>
                    {f.inputType === 'textarea' ? (
                      <textarea value={String(selectedNode.config[f.key] ?? '')} onChange={(e) => updateNodeConfig(selectedNode.id, f.key, e.target.value)} className="forge-input mt-1 font-mono" style={{ fontSize: '12px', padding: '6px 10px', minHeight: '60px' }} placeholder={f.placeholder} />
                    ) : f.inputType === 'select' ? (
                      <select value={String(selectedNode.config[f.key] ?? '')} onChange={(e) => updateNodeConfig(selectedNode.id, f.key, e.target.value)} className="forge-input mt-1" style={{ fontSize: '12px', padding: '6px 10px' }}>
                        {(f.options || []).map((o: string) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    ) : f.inputType === 'checkbox' ? (
                      <label className="flex items-center gap-2 mt-1 cursor-pointer">
                        <input type="checkbox" checked={!!selectedNode.config[f.key]} onChange={(e) => updateNodeConfig(selectedNode.id, f.key, e.target.checked)} className="rounded" />
                        <span className="text-xs text-forge-textMuted">Enable</span>
                      </label>
                    ) : (
                      <input type={f.inputType || 'text'} value={String(selectedNode.config[f.key] ?? '')} onChange={(e) => updateNodeConfig(selectedNode.id, f.key, f.inputType === 'number' ? Number(e.target.value) : e.target.value)} className="forge-input mt-1" style={{ fontSize: '12px', padding: '6px 10px' }} placeholder={f.placeholder} />
                    )}
                  </div>
                ))}
                <div>
                  <label className="text-xs text-forge-muted">Dependencies</label>
                  <div className="mt-1 space-y-1">
                    {dsl.nodes.filter((n) => n.id !== selectedNode.id).map((n) => (
                      <label key={n.id} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input type="checkbox" checked={selectedNode.dependsOn.includes(n.id)} onChange={() => toggleDependency(selectedNode.id, n.id)} className="rounded" />
                        <span className="text-forge-textMuted">{n.name} <span className="text-forge-muted">({n.type})</span></span>
                      </label>
                    ))}
                    {dsl.nodes.length === 1 && <div className="text-xs text-forge-muted">No other nodes</div>}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Canvas */}
        <div className="flex-1 wf-canvas rounded-xl border border-forge-border overflow-hidden relative" ref={canvasRef} onClick={() => setSelectedNodeId(null)}>
          <svg className="wf-edge-svg">
            <defs>
              <marker id="arrowhead" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
                <polygon points="0 0, 8 3, 0 6" fill="#363850" />
              </marker>
            </defs>
            {dsl.nodes.map((node) => {
              const nodeEl = canvasRef.current?.querySelector(`[data-node-id="${node.id}"]`);
              const w = nodeEl?.getBoundingClientRect().width || 180;
              const h = nodeEl?.getBoundingClientRect().height || 60;
              return node.dependsOn.map((parentId) => {
                const parent = dsl.nodes.find((n) => n.id === parentId);
                if (!parent) return null;
                const px = (parent.position?.x || 0) + w / 2;
                const py = (parent.position?.y || 0) + h;
                const cx = (node.position?.x || 0) + w / 2;
                const cy = node.position?.y || 0;
                const midY = (py + cy) / 2;
                return <path key={`${parentId}-${node.id}`} d={`M ${px} ${py} C ${px} ${midY}, ${cx} ${midY}, ${cx} ${cy}`} className="wf-edge-path" markerEnd="url(#arrowhead)" />;
              });
            })}
          </svg>
          {dsl.nodes.map((node) => {
            const meta = CONNECTOR_META[node.type] || { icon: '⚙️', color: 'bg-gray-500/15 text-gray-400' };
            return (
              <div
                key={node.id}
                data-node-id={node.id}
                className={`wf-node ${selectedNodeId === node.id ? 'selected' : ''}`}
                style={{ left: `${node.position?.x || 100}px`, top: `${node.position?.y || 100}px` }}
                onMouseDown={(e) => onNodeMouseDown(e, node)}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${meta.color}`}>{meta.icon}</div>
                  <div>
                    <div className="text-sm font-semibold text-forge-text">{node.name}</div>
                    <div className="text-xs text-forge-muted font-mono">{node.type}</div>
                  </div>
                </div>
                <div className="mt-1.5 text-xs">
                  {node.dependsOn.length > 0
                    ? <span className="text-forge-muted">depends on: {node.dependsOn.join(', ')}</span>
                    : <span className="text-green-400">root trigger</span>}
                </div>
              </div>
            );
          })}
          {dsl.nodes.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-forge-muted">
              <div className="text-center">
                <Plus className="w-12 h-12 mx-auto opacity-30" />
                <p className="mt-2 text-sm">Click a node type on the left to add it</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {showExec && (
        <ExecuteModal wfId={wf.id} wfName={wf.name} onClose={() => setShowExec(false)} onExecuted={(execId) => { setShowExec(false); nav(`/executions/${execId}`); }} />
      )}
    </div>
  );
}

function ExecuteModal({ wfId, wfName, onClose, onExecuted }: { wfId: string; wfName: string; onClose: () => void; onExecuted: (id: string) => void }) {
  const { showToast } = useToast();
  const [payload, setPayload] = useState('{}');
  const [executing, setExecuting] = useState(false);

  const execute = async () => {
    let body = {};
    try { body = JSON.parse(payload); } catch { showToast('Invalid JSON', 'error'); return; }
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
    <Modal title={`Execute "${wfName}"`} onClose={onClose} footer={<><button onClick={onClose} className="btn-secondary">Cancel</button><button onClick={execute} disabled={executing} className="btn-primary">{executing ? 'Executing...' : 'Execute Now'}</button></>}>
      <p className="text-sm text-forge-textMuted mb-2">Trigger payload (JSON):</p>
      <textarea value={payload} onChange={(e) => setPayload(e.target.value)} className="forge-input font-mono" style={{ minHeight: '200px' }} />
    </Modal>
  );
}
