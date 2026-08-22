import { useState } from 'react';
import { api } from '../api';
import { useToast } from '../components/ToastContext';
import { CONNECTOR_META } from '../components/ui';

export function SettingsPage() {
  const { showToast } = useToast();
  const [apiUrl, setApiUrl] = useState(api.getBaseUrl());
  const [wsId, setWsId] = useState(api.getWorkspaceId());

  const saveApi = () => {
    if (!apiUrl.trim()) { showToast('API URL required', 'warning'); return; }
    api.setBaseUrl(apiUrl.trim());
    showToast('API URL saved', 'success');
  };

  const saveWs = () => {
    if (!wsId.trim()) { showToast('Workspace ID required', 'warning'); return; }
    api.setWorkspaceId(wsId.trim());
    showToast('Workspace saved', 'success');
  };

  const seed = async () => {
    try {
      const res = await api.seed();
      api.setWorkspaceId(res.workspaceId);
      setWsId(res.workspaceId);
      showToast(res.alreadyExisted ? 'Using existing workspace' : 'Workspace created!', 'success');
    } catch (err: any) { showToast(`Failed: ${err.message}`, 'error'); }
  };

  const routes = [
    'GET    /health', 'POST   /api/v1/seed',
    'GET    /api/v1/workflows', 'POST   /api/v1/workflows',
    'GET    /api/v1/workflows/:id', 'POST   /api/v1/workflows/:id/mutate',
    'POST   /api/v1/workflows/:id/execute', 'GET    /api/v1/workflows/:id/executions',
    'POST   /api/v1/webhooks/:workflowId',
    'GET    /api/v1/executions/:id', 'GET    /api/v1/executions/:id/stream (SSE)',
    'GET    /api/v1/credentials', 'POST   /api/v1/credentials', 'DELETE /api/v1/credentials/:id',
    'POST   /api/v1/payments/checkout-session', 'GET    /api/v1/payments/history',
    'POST   /api/v1/payments/payoneer-webhook',
  ];

  const archInfo = [
    { label: 'Framework', value: 'Fastify v4' },
    { label: 'Database', value: 'PostgreSQL (Prisma)' },
    { label: 'Queue', value: 'BullMQ (Redis)' },
    { label: 'Realtime', value: 'Supabase SSE' },
    { label: 'Auth', value: 'Multi-tenant (x-workspace-id)' },
    { label: 'Payments', value: 'Payoneer' },
    { label: 'Encryption', value: 'AES-256-GCM' },
    { label: 'Validation', value: 'Zod' },
  ];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-forge-textMuted text-sm mt-1">Configure your API connection</p>
      </div>

      <div className="max-w-2xl space-y-6">
        <div className="forge-card p-6">
          <h2 className="font-semibold text-lg mb-4">API Connection</h2>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-forge-textMuted">Backend API URL</label>
              <input value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} className="forge-input mt-1" placeholder="http://localhost:3000" />
              <p className="text-xs text-forge-muted mt-1">Where your AutoForge backend is running.</p>
            </div>
            <button onClick={saveApi} className="btn-primary">Save API URL</button>
          </div>
        </div>

        <div className="forge-card p-6">
          <h2 className="font-semibold text-lg mb-4">Workspace</h2>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-forge-textMuted">Workspace ID</label>
              <input value={wsId} onChange={(e) => setWsId(e.target.value)} className="forge-input mt-1" placeholder="workspace-uuid" />
            </div>
            <div className="flex gap-2">
              <button onClick={saveWs} className="btn-primary">Save Workspace</button>
              <button onClick={seed} className="btn-secondary">Create Default Workspace</button>
            </div>
          </div>
        </div>

        <div className="forge-card p-6">
          <h2 className="font-semibold text-lg mb-4">Backend Architecture</h2>
          <div className="grid grid-cols-2 gap-4 text-sm">
            {archInfo.map((a) => (
              <div key={a.label}>
                <span className="text-forge-muted">{a.label}:</span> {a.value}
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-forge-border">
            <p className="text-xs text-forge-muted mb-2">API Routes:</p>
            <pre className="bg-[#0d0e14] border border-forge-border rounded-lg p-4 font-mono text-xs text-forge-textMuted overflow-x-auto">{routes.join('\n')}</pre>
          </div>
        </div>

        <div className="forge-card p-6">
          <h2 className="font-semibold text-lg mb-4">Available Connectors</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Object.entries(CONNECTOR_META).map(([type, meta]) => (
              <div key={type} className="flex items-center gap-3 p-3 rounded-lg bg-forge-bg border border-forge-border">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${meta.color}`}>{meta.icon}</div>
                <div>
                  <div className="text-sm font-medium">{meta.label}</div>
                  <div className="text-xs text-forge-muted font-mono">{type}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
