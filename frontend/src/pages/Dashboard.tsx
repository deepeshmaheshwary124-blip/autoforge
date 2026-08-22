import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import type { WorkflowListItem, Execution, Credential, BillingHistory } from '../types';
import { Spinner, StatusBadge, formatDate, formatDuration, EmptyState } from '../components/ui';

export function DashboardPage() {
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [workflows, setWorkflows] = useState<WorkflowListItem[]>([]);
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [executions, setExecutions] = useState<(Execution & { workflowName: string })[]>([]);
  const [billing, setBilling] = useState<BillingHistory | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!api.getWorkspaceId()) { nav('/settings'); return; }
    (async () => {
      setLoading(true);
      try {
        const [wfs, creds, bill] = await Promise.all([
          api.workflows.list().catch(() => []),
          api.credentials.list().catch(() => []),
          api.billing.history().catch(() => ({ workspace: null, transactions: [] })),
        ]);
        setWorkflows(wfs as WorkflowListItem[]);
        setCredentials(creds as Credential[]);
        setBilling(bill as BillingHistory);

        const recentExecs: (Execution & { workflowName: string })[] = [];
        for (const wf of (wfs as WorkflowListItem[]).slice(0, 5)) {
          try {
            const execs = await api.workflows.executions(wf.id);
            execs.forEach((e) => recentExecs.push({ ...e, workflowName: wf.name }));
          } catch {}
        }
        recentExecs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setExecutions(recentExecs);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner label="Loading dashboard..." />;
  if (error) return <div className="text-red-400 p-4">Failed to load: {error}</div>;

  const activeWorkflows = workflows.filter((w) => w.isActive).length;
  const totalExecs = executions.length;
  const successExecs = executions.filter((e) => e.status === 'SUCCESS').length;
  const successRate = totalExecs > 0 ? Math.round((successExecs / totalExecs) * 100) : 0;
  const tier = billing?.workspace?.tier || 'FREE';

  const stats = [
    { label: 'Workflows', value: workflows.length, sub: `${activeWorkflows} active`, icon: '🔗' },
    { label: 'Executions', value: totalExecs, sub: `${successRate}% success rate`, icon: '▶️' },
    { label: 'Credentials', value: credentials.length, sub: `${credentials.filter((c) => c.expiresAt).length} expiring`, icon: '🔐' },
    { label: 'Plan', value: tier, sub: `${billing?.workspace?.concurrencyLimit || 2} concurrent`, icon: '💳' },
  ];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-forge-textMuted text-sm mt-1">Overview of your automation workspace</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {stats.map((s) => (
          <div key={s.label} className="forge-card p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-forge-textMuted uppercase tracking-wider">{s.label}</p>
                <p className="text-3xl font-bold mt-1">{s.value}</p>
                <p className="text-xs text-forge-muted mt-1">{s.sub}</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-forge-accent/10 flex items-center justify-center text-2xl">{s.icon}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="forge-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-lg">Recent Executions</h2>
          <button onClick={() => nav('/executions')} className="text-sm text-forge-accent hover:underline">View all →</button>
        </div>
        {executions.length === 0 ? (
          <EmptyState
            icon={<svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>}
            title="No executions yet"
            subtitle="Execute a workflow to see results here"
          />
        ) : (
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs font-semibold text-forge-textMuted uppercase tracking-wider border-b border-forge-border">
                <th className="pb-3 pr-4">Workflow</th>
                <th className="pb-3 px-4">Status</th>
                <th className="pb-3 px-4">Steps</th>
                <th className="pb-3 px-4">Duration</th>
                <th className="pb-3 px-4">Time</th>
                <th className="pb-3"></th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {executions.slice(0, 10).map((e) => (
                <tr key={e.id} className="border-b border-forge-border/50 hover:bg-forge-card/50">
                  <td className="py-3 pr-4 font-medium">{e.workflowName}</td>
                  <td className="py-3 px-4"><StatusBadge status={e.status} /></td>
                  <td className="py-3 px-4 text-forge-textMuted">{e.steps?.length || 0}</td>
                  <td className="py-3 px-4 text-forge-textMuted font-mono">{formatDuration(e.durationMs)}</td>
                  <td className="py-3 px-4 text-forge-textMuted">{formatDate(e.createdAt)}</td>
                  <td className="py-3"><button onClick={() => nav(`/executions/${e.id}`)} className="text-forge-accent hover:underline text-sm">Details →</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
