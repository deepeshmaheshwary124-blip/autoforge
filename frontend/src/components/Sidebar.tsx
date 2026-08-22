import { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Workflow, PlayCircle, KeyRound, CreditCard, Settings, Zap } from 'lucide-react';
import { api } from '../api';

export function Sidebar() {
  const [apiOnline, setApiOnline] = useState(false);
  const [wsId, setWsId] = useState(api.getWorkspaceId());
  const [wsInput, setWsInput] = useState(wsId);

  useEffect(() => {
    const check = async () => {
      try { await api.health(); setApiOnline(true); }
      catch { setApiOnline(false); }
    };
    check();
    const interval = setInterval(check, 30000);
    return () => clearInterval(interval);
  }, []);

  const saveWs = () => {
    api.setWorkspaceId(wsInput.trim());
    setWsId(wsInput.trim());
  };

  const navItems = [
    { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/workflows', icon: Workflow, label: 'Workflows' },
    { to: '/executions', icon: PlayCircle, label: 'Executions' },
    { to: '/credentials', icon: KeyRound, label: 'Credentials' },
    { to: '/billing', icon: CreditCard, label: 'Billing' },
    { to: '/settings', icon: Settings, label: 'Settings' },
  ];

  return (
    <aside className="w-64 bg-forge-surface border-r border-forge-border flex flex-col flex-shrink-0 h-screen">
      <div className="px-6 py-5 border-b border-forge-border">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-forge-accent to-purple-600 flex items-center justify-center">
            <Zap className="w-5 h-5 text-white" fill="white" />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-none">AutoForge</h1>
            <p className="text-xs text-forge-textMuted mt-0.5">Workflow Engine</p>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 border-b border-forge-border">
        <label className="text-xs font-medium text-forge-textMuted uppercase tracking-wider">Workspace</label>
        <div className="mt-1.5 flex gap-2">
          <input
            value={wsInput}
            onChange={(e) => setWsInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && saveWs()}
            type="text"
            placeholder="workspace-uuid"
            className="flex-1 bg-forge-card border border-forge-border rounded-lg px-3 py-2 text-sm text-forge-text placeholder-forge-muted focus:outline-none focus:border-forge-accent"
          />
          <button onClick={saveWs} className="px-3 py-2 bg-forge-accent hover:bg-forge-accentHover rounded-lg text-sm font-medium text-white transition-colors">
            Set
          </button>
        </div>
        <div className={`mt-1.5 text-xs ${wsId ? 'text-green-400' : 'text-forge-muted'}`}>
          {wsId ? `Active: ${wsId.slice(0, 8)}...` : 'No workspace set'}
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <Icon className="w-5 h-5" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="px-4 py-3 border-t border-forge-border">
        <div className="flex items-center gap-2 text-xs">
          <div className={`w-2 h-2 rounded-full ${apiOnline ? 'bg-green-500 pulse-dot' : 'bg-red-500'}`} />
          <span className={apiOnline ? 'text-green-400' : 'text-red-400'}>
            {apiOnline ? 'API Online' : 'API Offline'}
          </span>
        </div>
        <div className="mt-1 text-xs text-forge-muted font-mono truncate">{api.getBaseUrl()}</div>
      </div>
    </aside>
  );
}
