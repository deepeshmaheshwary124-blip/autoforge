import axios, { type AxiosInstance } from 'axios';
import type {
  Workflow, WorkflowListItem, Execution,
  Credential, BillingHistory, CheckoutSession, HealthStatus,
  WorkflowDSL, MutationAction,
} from './types';

const BASE_URL_KEY = 'autoforge_api_url';
const WS_KEY = 'autoforge_workspace_id';

class ApiClient {
  private client: AxiosInstance;
  private baseUrl: string;
  private workspaceId: string;

  constructor() {
    this.baseUrl = localStorage.getItem(BASE_URL_KEY) || 'http://localhost:3000';
    this.workspaceId = localStorage.getItem(WS_KEY) || '';
    this.client = axios.create({ baseURL: this.baseUrl });
    this.client.interceptors.request.use((config) => {
      if (this.workspaceId) config.headers['x-workspace-id'] = this.workspaceId;
      return config;
    });
  }

  getBaseUrl() { return this.baseUrl; }
  getWorkspaceId() { return this.workspaceId; }

  setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/$/, '');
    localStorage.setItem(BASE_URL_KEY, this.baseUrl);
    this.client = axios.create({ baseURL: this.baseUrl });
    this.client.interceptors.request.use((config) => {
      if (this.workspaceId) config.headers['x-workspace-id'] = this.workspaceId;
      return config;
    });
  }

  setWorkspaceId(id: string) {
    this.workspaceId = id;
    localStorage.setItem(WS_KEY, id);
  }

  async health(): Promise<HealthStatus> {
    const { data } = await this.client.get('/health');
    return data;
  }

  async seed(): Promise<{ workspaceId: string; alreadyExisted: boolean }> {
    const { data } = await this.client.post('/api/v1/seed', {});
    return data;
  }

  workflows = {
    list: async (): Promise<WorkflowListItem[]> => {
      const { data } = await this.client.get('/api/v1/workflows');
      return data;
    },
    get: async (id: string): Promise<Workflow> => {
      const { data } = await this.client.get(`/api/v1/workflows/${id}`);
      return data;
    },
    create: async (payload: { name: string; description?: string; dsl: WorkflowDSL }): Promise<Workflow> => {
      const { data } = await this.client.post('/api/v1/workflows', payload);
      return data;
    },
    mutate: async (id: string, mutation: MutationAction): Promise<Workflow> => {
      const { data } = await this.client.post(`/api/v1/workflows/${id}/mutate`, { mutation });
      return data;
    },
    execute: async (id: string, payload: Record<string, unknown> = {}): Promise<{ executionId: string; status: string; message: string }> => {
      const { data } = await this.client.post(`/api/v1/workflows/${id}/execute`, payload);
      return data;
    },
    executions: async (id: string): Promise<Execution[]> => {
      const { data } = await this.client.get(`/api/v1/workflows/${id}/executions`);
      return data;
    },
  };

  executions = {
    get: async (id: string): Promise<Execution> => {
      const { data } = await this.client.get(`/api/v1/executions/${id}`);
      return data;
    },
    stream: (executionId: string, onStep: (data: any) => void, onStatus: (data: any) => void, onDone: (data: any) => void) => {
      const url = `${this.baseUrl}/api/v1/executions/${executionId}/stream`;
      const es = new EventSource(url);
      es.addEventListener('step', (e) => { try { onStep(JSON.parse(e.data)); } catch {} });
      es.addEventListener('status', (e) => { try { onStatus(JSON.parse(e.data)); } catch {} });
      es.addEventListener('done', (e) => {
        try { onDone(JSON.parse(e.data)); } catch {}
        es.close();
      });
      es.onerror = () => es.close();
      return es;
    },
  };

  credentials = {
    list: async (): Promise<Credential[]> => {
      const { data } = await this.client.get('/api/v1/credentials');
      return data;
    },
    create: async (payload: {
      name: string; provider: string; data: Record<string, unknown>;
      refreshToken?: string; expiresInSeconds?: number; metadata?: Record<string, unknown>;
    }): Promise<Credential> => {
      const { data } = await this.client.post('/api/v1/credentials', payload);
      return data;
    },
    delete: async (id: string): Promise<void> => {
      await this.client.delete(`/api/v1/credentials/${id}`);
    },
  };

  billing = {
    checkout: async (payload: { targetTier: 'PRO' | 'ENTERPRISE'; amount?: number; currency?: string; returnUrl?: string }): Promise<CheckoutSession> => {
      const { data } = await this.client.post('/api/v1/payments/checkout-session', payload);
      return data;
    },
    history: async (): Promise<BillingHistory> => {
      const { data } = await this.client.get('/api/v1/payments/history');
      return data;
    },
  };

  webhooks = {
    trigger: async (workflowId: string, payload: Record<string, unknown> = {}): Promise<any> => {
      const { data } = await this.client.post(`/api/v1/webhooks/${workflowId}`, payload);
      return data;
    },
  };
}

export const api = new ApiClient();
