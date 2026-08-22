import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import { Spinner, formatDate, EmptyState, CRED_ICONS, CRED_PROVIDERS } from '../components/ui';
import { Modal } from '../components/Modal';
import { useToast } from '../components/ToastContext';
import type { Credential } from '../types';

export function CredentialsPage() {
  const { showToast } = useToast();
  const [creds, setCreds] = useState<Credential[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const load = async () => {
    setLoading(true);
    try { setCreds(await api.credentials.list()); }
    catch (err: any) { showToast(`Failed: ${err.message}`, 'error'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const del = async (id: string, name: string) => {
    if (!confirm(`Delete credential "${name}"?`)) return;
    try { await api.credentials.delete(id); showToast('Deleted', 'success'); load(); }
    catch (err: any) { showToast(`Failed: ${err.message}`, 'error'); }
  };

  if (loading) return <Spinner label="Loading credentials..." />;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Credentials</h1>
          <p className="text-forge-textMuted text-sm mt-1">Manage encrypted API keys and OAuth tokens</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary"><Plus className="w-4 h-4" /> Add Credential</button>
      </div>

      {creds.length === 0 ? (
        <EmptyState
          icon={<svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" /></svg>}
          title="No credentials"
          subtitle="Add your first API credential"
          action={<button onClick={() => setShowAdd(true)} className="btn-primary">Add Credential</button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {creds.map((c) => (
            <div key={c.id} className="forge-card p-5">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-forge-accent/10 flex items-center justify-center text-lg">{CRED_ICONS[c.provider] || '🔐'}</div>
                  <div>
                    <h3 className="font-semibold">{c.name}</h3>
                    <span className="badge badge-info">{c.provider}</span>
                  </div>
                </div>
              </div>
              {c.expiresAt && (
                <div className={`text-xs ${new Date(c.expiresAt) < new Date() ? 'text-red-400' : 'text-yellow-400'} mb-2`}>
                  Expires: {formatDate(c.expiresAt)}
                </div>
              )}
              {c.metadata && (
                <details className="mb-2">
                  <summary className="text-xs text-forge-muted cursor-pointer">Metadata</summary>
                  <pre className="bg-[#0d0e14] border border-forge-border rounded-lg p-2 mt-1 text-xs font-mono overflow-x-auto">{JSON.stringify(c.metadata, null, 2)}</pre>
                </details>
              )}
              <div className="flex items-center justify-between text-xs text-forge-muted mt-2 pt-2 border-t border-forge-border">
                <span>Created {formatDate(c.createdAt)}</span>
                <button onClick={() => del(c.id, c.name)} className="text-red-400 hover:underline flex items-center gap-1"><Trash2 className="w-3 h-3" /> Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && <AddCredentialModal onClose={() => setShowAdd(false)} onAdded={() => { setShowAdd(false); load(); }} />}
    </div>
  );
}

function AddCredentialModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('GMAIL');
  const [data, setData] = useState('');
  const [refreshToken, setRefreshToken] = useState('');
  const [expiresIn, setExpiresIn] = useState('');
  const [metadata, setMetadata] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim()) { showToast('Name required', 'warning'); return; }
    if (!data.trim()) { showToast('Credential data required', 'warning'); return; }
    let parsedData, parsedMeta;
    try { parsedData = JSON.parse(data); } catch { showToast('Invalid JSON data', 'error'); return; }
    if (metadata) { try { parsedMeta = JSON.parse(metadata); } catch { showToast('Invalid JSON metadata', 'error'); return; } }
    setSaving(true);
    try {
      await api.credentials.create({
        name: name.trim(), provider, data: parsedData,
        refreshToken: refreshToken || undefined,
        expiresInSeconds: expiresIn ? parseInt(expiresIn) : undefined,
        metadata: parsedMeta,
      });
      showToast('Credential saved!', 'success');
      onAdded();
    } catch (err: any) { showToast(`Failed: ${err.message}`, 'error'); }
    finally { setSaving(false); }
  };

  return (
    <Modal title="Add Credential" onClose={onClose} footer={<><button onClick={onClose} className="btn-secondary">Cancel</button><button onClick={save} disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Save'}</button></>}>
      <div className="space-y-4">
        <div>
          <label className="text-sm font-medium text-forge-textMuted">Name *</label>
          <input value={name} onChange={(e) => setName(e.target.value)} className="forge-input mt-1" placeholder="My Gmail Token" />
        </div>
        <div>
          <label className="text-sm font-medium text-forge-textMuted">Provider *</label>
          <select value={provider} onChange={(e) => setProvider(e.target.value)} className="forge-input mt-1">
            {CRED_PROVIDERS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-forge-textMuted">Credential Data (JSON) *</label>
          <textarea value={data} onChange={(e) => setData(e.target.value)} className="forge-input font-mono mt-1" style={{ minHeight: '120px' }} placeholder='{"apiKey": "sk-..."}' />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium text-forge-textMuted">Refresh Token (optional)</label>
            <input value={refreshToken} onChange={(e) => setRefreshToken(e.target.value)} className="forge-input mt-1" />
          </div>
          <div>
            <label className="text-sm font-medium text-forge-textMuted">Expires In (seconds)</label>
            <input value={expiresIn} onChange={(e) => setExpiresIn(e.target.value)} type="number" className="forge-input mt-1" placeholder="3600" />
          </div>
        </div>
        <div>
          <label className="text-sm font-medium text-forge-textMuted">Metadata (JSON, optional)</label>
          <input value={metadata} onChange={(e) => setMetadata(e.target.value)} className="forge-input font-mono mt-1" placeholder='{"scopes":[]}' />
        </div>
      </div>
    </Modal>
  );
}
