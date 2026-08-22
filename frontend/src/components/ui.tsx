export function statusBadge(status: string): { className: string; label: string } {
  const map: Record<string, string> = {
    SUCCESS: 'badge-success', COMPLETED: 'badge-success',
    RUNNING: 'badge-warning', QUEUED: 'badge-info',
    PENDING: 'badge-muted', FAILED: 'badge-danger',
    CANCELLED: 'badge-muted', SKIPPED: 'badge-muted',
    CHARGED: 'badge-success', REFUNDED: 'badge-danger',
  };
  return { className: map[status] || 'badge-muted', label: status };
}

export function StatusBadge({ status }: { status: string }) {
  const { className, label } = statusBadge(status);
  return <span className={`badge ${className}`}>{label}</span>;
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' +
           d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  } catch { return dateStr; }
}

export function formatDuration(ms: number | null | undefined): string {
  if (!ms && ms !== 0) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center h-64 gap-3 text-forge-textMuted">
      <div className="spinner" />
      {label && <span>{label}</span>}
    </div>
  );
}

export function EmptyState({ icon, title, subtitle, action }: { icon: React.ReactNode; title: string; subtitle: string; action?: React.ReactNode }) {
  return (
    <div className="text-center py-12 text-forge-muted">
      <div className="w-16 h-16 mx-auto opacity-40">{icon}</div>
      <h3 className="text-lg font-semibold text-forge-text mt-4">{title}</h3>
      <p className="text-sm mt-1">{subtitle}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const CONNECTOR_META: Record<string, { label: string; icon: string; color: string }> = {
  webhook_trigger: { label: 'Webhook Trigger', icon: '🔗', color: 'bg-indigo-500/15 text-indigo-400' },
  gmail:           { label: 'Gmail',           icon: '✉️', color: 'bg-red-500/15 text-red-400' },
  whatsapp:        { label: 'WhatsApp',        icon: '💬', color: 'bg-green-500/15 text-green-400' },
  discord:         { label: 'Discord',         icon: '🎮', color: 'bg-[#5865f2]/15 text-[#5865f2]' },
  llm:             { label: 'LLM (AI)',        icon: '🤖', color: 'bg-yellow-500/15 text-yellow-400' },
};

export const CRED_ICONS: Record<string, string> = {
  GMAIL: '✉️', WHATSAPP: '💬', DISCORD: '🎮',
  OPENAI: '🤖', ANTHROPIC: '🧠', PAYONEER: '💳', CUSTOM_WEBHOOK: '🔗',
};

export const CRED_PROVIDERS = ['GMAIL', 'WHATSAPP', 'DISCORD', 'OPENAI', 'ANTHROPIC', 'PAYONEER', 'CUSTOM_WEBHOOK'];
