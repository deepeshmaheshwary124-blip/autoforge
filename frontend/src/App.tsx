import { Routes, Route, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { ToastProvider } from './components/ToastProvider';
import { api } from './api';
import { DashboardPage } from './pages/Dashboard';
import { WorkflowsPage } from './pages/Workflows';
import { WorkflowDetailPage } from './pages/WorkflowDetail';
import { WorkflowEditorPage } from './pages/WorkflowEditor';
import { ExecutionsPage, ExecutionDetailPage } from './pages/Executions';
import { CredentialsPage } from './pages/Credentials';
import { BillingPage } from './pages/Billing';
import { SettingsPage } from './pages/Settings';

export default function App() {
  const nav = useNavigate();

  useEffect(() => {
    // If no workspace ID, go to settings to set one up
    if (!api.getWorkspaceId()) {
      nav('/settings');
    }
  }, []);

  return (
    <ToastProvider>
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto">
          <div className="p-8">
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/workflows" element={<WorkflowsPage />} />
              <Route path="/workflows/:id" element={<WorkflowDetailPage />} />
              <Route path="/workflows/:id/edit" element={<WorkflowEditorPage />} />
              <Route path="/executions" element={<ExecutionsPage />} />
              <Route path="/executions/:id" element={<ExecutionDetailPage />} />
              <Route path="/credentials" element={<CredentialsPage />} />
              <Route path="/billing" element={<BillingPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Routes>
          </div>
        </main>
      </div>
    </ToastProvider>
  );
}
