import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api } from '../api';
import type { Execution } from '../types';
import { Spinner, StatusBadge, formatDate, formatDuration, EmptyState } from '../components/ui';

export function ExecutionsPage() {
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [executions, setExecutions] = useState<(Execution & { workflowName: string })[]>([]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const wfs = await api.workflows.list();
        const all: (Execution & { workflowName: string })[] = [];
        for (const wf of wfs) {
          try {
            const execs = await api.workflows.executions(wf.id);
            execs.forEach((e) => all.push({ ...e, workflowName: wf.name }));
          } catch {}
        }
        all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setExecutions(all);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner label="Loading executions..." />;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Executions</h1>
        <p className="text-forge-textMuted text-sm mt-1">Monitor all workflow executions</p>
      </div>

      {executions.length === 0 ? (
        <EmptyState
          icon={<svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
          title="No executions yet"
          subtitle="Execute a workflow to see results here"
        />
      ) : (
        <div className="forge-card p-5">
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs font-semibold text-forge-textMuted uppercase tracking-wider border-b border-forge-border">
                <th className="pb-3 pr-4">Workflow</th><th className="pb-3 px-4">Status</th><th className="pb-3 px-4">Steps</th>
                <th className="pb-3 px-4">Duration</th><th className="pb-3 px-4">Priority</th><th className="pb-3 px-4">Time</th><th className="pb-3"></th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {executions.slice(0, 50).map((e) => (
                <tr key={e.id} className="border-b border-forge-border/50 hover:bg-forge-card/50 cursor-pointer" onClick={() => nav(`/executions/${e.id}`)}>
                  <td className="py-3 pr-4 font-medium">{e.workflowName}</td>
                  <td className="py-3 px-4"><StatusBadge status={e.status} /></td>
                  <td className="py-3 px-4 text-forge-textMuted">{e.steps?.length || 0}</td>
                  <td className="py-3 px-4 font-mono text-forge-textMuted">{formatDuration(e.durationMs)}</td>
                  <td className="py-3 px-4 text-forge-textMuted">{e.priority || 1}</td>
                  <td className="py-3 px-4 text-forge-textMuted">{formatDate(e.createdAt)}</td>
                  <td className="py-3"><span className="text-forge-accent text-sm">Details →</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function ExecutionDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const [exec, setExec] = useState<Execution | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      try {
        const data = await api.executions.get(id);
        setExec(data);

        if (['PENDING', 'QUEUED', 'RUNNING'].includes(data.status)) {
          api.executions.stream(
            id,
            (stepData) => {
              setExec((prev) => {
                if (!prev) return prev;
                const existingIdx = (prev.steps || []).findIndex((s) => s.id === stepData.stepId);
                const newStep = {
                  ...(prev.steps || [])[existingIdx] || {},
                  id: stepData.stepId,
                  stepId: stepData.nodeId,
                  status: stepData.status,
                  outputPayload: stepData.output,
                  error: stepData.error,
                };
                const steps = [...(prev.steps || [])];
                if (existingIdx >= 0) steps[existingIdx] = newStep as any;
                else steps.push(newStep as any);
                return { ...prev, steps };
              });
            },
            (statusData) => {
              setExec((prev) => prev ? { ...prev, status: statusData.status as any } : prev);
            },
            (doneData) => {
              setExec((prev) => prev ? { ...prev, status: doneData.status as any } : prev);
            },
          );
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  if (loading) return <Spinner label="Loading execution..." />;
  if (!exec) return <div className="text-red-400">Execution not found</div>;

  const steps = exec.steps || [];
  const stepIcons: Record<string, string> = { SUCCESS: '✓', FAILED: '✗', RUNNING: '⟳', PENDING: '○', SKIPPED: '—' };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <button onClick={() => nav('/executions')} className="text-sm text-forge-textMuted hover:text-forge-text mb-1 flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
          <h1 className="text-2xl font-bold">Execution Details</h1>
          <p className="text-forge-textMuted text-sm mt-1 font-mono">{exec.id}</p>
        </div>
        <StatusBadge status={exec.status} />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="forge-card p-4"><p className="text-xs text-forge-muted uppercase">Status</p><div className="mt-1"><StatusBadge status={exec.status} /></div></div>
        <div className="forge-card p-4"><p className="text-xs text-forge-muted uppercase">Priority</p><p className="mt-1 text-lg font-bold">{exec.priority || 1}</p></div>
        <div className="forge-card p-4"><p className="text-xs text-forge-muted uppercase">Duration</p><p className="mt-1 text-lg font-bold font-mono">{formatDuration(exec.durationMs)}</p></div>
        <div className="forge-card p-4"><p className="text-xs text-forge-muted uppercase">Started</p><p className="mt-1 text-sm">{formatDate(exec.startedAt)}</p></div>
      </div>

      {exec.error && (
        <div className="forge-card p-4 mb-6 border-l-4 border-red-500">
          <p className="text-xs text-forge-muted uppercase mb-1">Error</p>
          <p className="text-sm text-red-400">{exec.error}</p>
        </div>
      )}

      <div className="forge-card p-5 mb-4">
        <h2 className="font-semibold text-lg mb-4">Step Execution Log</h2>
        <div className="space-y-1">
          {steps.length === 0 ? (
            <div className="text-forge-muted text-sm py-4 text-center">No steps recorded</div>
          ) : steps.map((s) => (
            <div key={s.id} className={`pl-3 py-2 border-l-2 ${
              s.status === 'SUCCESS' ? 'border-green-500' :
              s.status === 'FAILED' ? 'border-red-500' :
              s.status === 'RUNNING' ? 'border-yellow-500' : 'border-gray-500'
            }`}>
              <div className="flex items-center gap-3">
                <span className="text-lg">{stepIcons[s.status] || '○'}</span>
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-sm">{s.stepId}</span>
                    <span className="text-forge-muted text-xs">{s.nodeType}</span>
                    <StatusBadge status={s.status} />
                    {s.durationMs !== null && s.durationMs !== undefined && (
                      <span className="text-forge-muted text-xs font-mono">{formatDuration(s.durationMs)}</span>
                    )}
                  </div>
                  {s.error && <div className="text-red-400 text-xs mt-1">{s.error}</div>}
                  {s.outputPayload && (
                    <details className="mt-1">
                      <summary className="text-forge-muted text-xs cursor-pointer hover:text-forge-text">Output</summary>
                      <pre className="bg-[#0d0e14] border border-forge-border rounded-lg p-3 mt-1 text-xs font-mono text-forge-textMuted overflow-x-auto max-h-60 overflow-y-auto">{JSON.stringify(s.outputPayload, null, 2)}</pre>
                    </details>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="forge-card p-5">
        <h2 className="font-semibold text-lg mb-4">Trigger Payload</h2>
        <pre className="bg-[#0d0e14] border border-forge-border rounded-lg p-4 font-mono text-xs text-forge-textMuted overflow-x-auto">{JSON.stringify(exec.triggerPayload, null, 2)}</pre>
      </div>
    </div>
  );
}
