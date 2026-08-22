import { useEffect, useState } from 'react';
import { api } from '../api';
import type { BillingHistory } from '../types';
import { Spinner, StatusBadge, formatDate, EmptyState } from '../components/ui';
import { Modal } from '../components/Modal';
import { useToast } from '../components/ToastContext';

const TIERS = [
  { name: 'FREE', price: '$0', features: ['2 concurrent executions', '1x priority weight', 'Basic connectors'] },
  { name: 'PRO', price: '$49/mo', features: ['10 concurrent executions', '10x priority weight', 'All connectors', 'Email support'] },
  { name: 'ENTERPRISE', price: '$199/mo', features: ['25 concurrent executions', '50x priority weight', 'All connectors', 'Priority support', 'Custom SLAs'] },
];

export function BillingPage() {
  const { showToast } = useToast();
  const [billing, setBilling] = useState<BillingHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkout, setCheckout] = useState<{ url: string; tier: string } | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try { setBilling(await api.billing.history()); }
      catch (err: any) { showToast(`Failed: ${err.message}`, 'error'); }
      finally { setLoading(false); }
    })();
  }, []);

  const upgrade = async (tier: 'PRO' | 'ENTERPRISE') => {
    try {
      const session = await api.billing.checkout({ targetTier: tier });
      setCheckout({ url: session.checkoutUrl, tier });
    } catch (err: any) {
      showToast(`Failed: ${err.message}`, 'error');
    }
  };

  if (loading) return <Spinner label="Loading billing..." />;

  const ws = billing?.workspace;
  const transactions = billing?.transactions || [];
  const currentTier = ws?.tier || 'FREE';

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Billing & Plans</h1>
        <p className="text-forge-textMuted text-sm mt-1">Manage your workspace subscription</p>
      </div>

      <div className="forge-card p-5 mb-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-forge-muted uppercase tracking-wider">Current Plan</p>
            <p className="text-3xl font-bold mt-1">{currentTier}</p>
            <p className="text-sm text-forge-textMuted mt-1">{ws?.concurrencyLimit || 2} concurrent executions • {ws?.priorityWeight || 1}x priority</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-forge-muted uppercase tracking-wider">Workspace</p>
            <p className="text-sm font-medium mt-1">{ws?.name || '—'}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {TIERS.map((t) => (
          <div key={t.name} className={`forge-card p-6 ${t.name === currentTier ? 'border-forge-accent border-2' : ''}`}>
            {t.name === currentTier && <div className="badge badge-info mb-3">Current Plan</div>}
            <h3 className="text-xl font-bold">{t.name}</h3>
            <p className="text-2xl font-bold mt-2">{t.price}</p>
            <ul className="mt-4 space-y-2">
              {t.features.map((f) => <li key={f} className="flex items-center gap-2 text-sm text-forge-textMuted"><span className="text-green-400">✓</span> {f}</li>)}
            </ul>
            {t.name === currentTier ? (
              <button className="btn-secondary w-full mt-4 justify-center" disabled>Current Plan</button>
            ) : t.name !== 'FREE' ? (
              <button onClick={() => upgrade(t.name as 'PRO' | 'ENTERPRISE')} className="btn-primary w-full mt-4 justify-center">Upgrade to {t.name}</button>
            ) : null}
          </div>
        ))}
      </div>

      <div className="forge-card p-5">
        <h2 className="font-semibold text-lg mb-4">Transaction History</h2>
        {transactions.length === 0 ? (
          <EmptyState icon={<svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>} title="No transactions" subtitle="Your payment history will appear here" />
        ) : (
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs font-semibold text-forge-textMuted uppercase tracking-wider border-b border-forge-border">
                <th className="pb-3 pr-4">Payment ID</th><th className="pb-3 px-4">Amount</th><th className="pb-3 px-4">Currency</th>
                <th className="pb-3 px-4">Status</th><th className="pb-3 px-4">Provider</th><th className="pb-3 px-4">Date</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {transactions.map((t) => (
                <tr key={t.id} className="border-b border-forge-border/50 hover:bg-forge-card/50">
                  <td className="py-3 pr-4 font-mono text-xs">{t.paymentIntentId}</td>
                  <td className="py-3 px-4 font-semibold">{t.amount}</td>
                  <td className="py-3 px-4">{t.currency}</td>
                  <td className="py-3 px-4"><StatusBadge status={t.status} /></td>
                  <td className="py-3 px-4">{t.provider}</td>
                  <td className="py-3 px-4 text-forge-textMuted">{formatDate(t.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {checkout && (
        <Modal title={`Upgrade to ${checkout.tier}`} onClose={() => setCheckout(null)} footer={<><button onClick={() => setCheckout(null)} className="btn-secondary">Cancel</button><a href={checkout.url} target="_blank" rel="noopener" className="btn-primary">Proceed to Checkout</a></>}>
          <div className="text-center py-4">
            <p className="text-forge-textMuted mb-4">Click below to proceed to Payoneer checkout.</p>
            <div className="forge-card p-4">
              <p className="text-xs text-forge-muted">Checkout URL</p>
              <p className="font-mono text-sm mt-1 break-all">{checkout.url}</p>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
