// AutoForge API Types — matches the existing backend Prisma models exactly

export type WorkspaceTier = 'FREE' | 'PRO' | 'ENTERPRISE';
export type MemberRole = 'OWNER' | 'ADMIN' | 'MEMBER';
export type ExecutionStatus = 'PENDING' | 'QUEUED' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'CANCELLED';
export type StepStatus = 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'SKIPPED';
export type CredentialProvider = 'GMAIL' | 'WHATSAPP' | 'DISCORD' | 'OPENAI' | 'ANTHROPIC' | 'PAYONEER' | 'CUSTOM_WEBHOOK';
export type ConnectorType = 'webhook_trigger' | 'gmail' | 'whatsapp' | 'discord' | 'llm' | string;

export interface NodePosition { x: number; y: number; }

export interface StepNode {
  id: string;
  type: ConnectorType;
  name: string;
  credentialId?: string;
  dependsOn: string[];
  position?: NodePosition;
  config: Record<string, unknown>;
}

export interface WorkflowDSL {
  version: number;
  nodes: StepNode[];
}

export interface Workflow {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  dsl: WorkflowDSL;
  isActive: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowListItem {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExecutionStep {
  id: string;
  executionId: string;
  stepId: string;
  nodeType: string;
  idempotencyKey: string;
  status: StepStatus;
  inputPayload: Record<string, unknown> | null;
  outputPayload: Record<string, unknown> | null;
  error: string | null;
  stackTrace: string | null;
  durationMs: number | null;
  retryCount: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Execution {
  id: string;
  workspaceId: string;
  workflowId: string;
  status: ExecutionStatus;
  triggerPayload: Record<string, unknown>;
  priority: number;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  steps?: ExecutionStep[];
}

export interface Credential {
  id: string;
  name: string;
  provider: CredentialProvider;
  expiresAt: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  tier: WorkspaceTier;
  priorityWeight: number;
  concurrencyLimit: number;
}

export interface PaymentTransaction {
  id: string;
  workspaceId: string;
  provider: string;
  paymentIntentId: string;
  amount: string;
  currency: string;
  status: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface BillingHistory {
  workspace: Workspace | null;
  transactions: PaymentTransaction[];
}

export interface CheckoutSession {
  paymentIntentId: string;
  checkoutUrl: string;
  amount: number;
  currency: string;
  status: string;
}

export interface HealthStatus {
  status: string;
  service: string;
  uptime: number;
  timestamp: string;
}

// Mutation types matching the backend
export type MutationAction =
  | { type: 'ADD_NODE'; node: StepNode }
  | { type: 'DELETE_NODE'; nodeId: string }
  | { type: 'UPDATE_NODE_CONFIG'; nodeId: string; config: Record<string, unknown> }
  | { type: 'UPDATE_NODE_POSITION'; nodeId: string; position: { x: number; y: number } }
  | { type: 'UPDATE_DEPENDENCIES'; nodeId: string; dependsOn: string[] };
