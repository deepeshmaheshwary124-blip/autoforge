export type ConnectorType =
  | 'webhook_trigger'
  | 'gmail'
  | 'whatsapp'
  | 'discord'
  | 'llm'
  | string;

export interface NodePosition {
  x: number;
  y: number;
}

export interface StepNode {
  id: string;
  type: ConnectorType;
  name: string;
  credentialId?: string;
  dependsOn: string[]; // Multi-parent convergence DAG link tracker
  position?: NodePosition; // Visual canvas coordinate tracker
  config: Record<string, unknown>; // Configuration parameters with templating support
}

export interface WorkflowDSL {
  version: number;
  nodes: StepNode[];
}

export interface ConnectorExecutionInput {
  stepId: string;
  nodeType: string;
  config: Record<string, unknown>;
  resolvedInputs: Record<string, unknown>;
  credentials?: Record<string, unknown>;
  context: {
    workspaceId: string;
    workflowId: string;
    executionId: string;
    triggerPayload: Record<string, unknown>;
    stepOutputs: Record<string, unknown>;
  };
}

export interface ConnectorExecutionOutput {
  success: boolean;
  statusCode?: number;
  output: Record<string, unknown>;
  error?: string;
  stackTrace?: string;
  durationMs: number;
}

export interface ExecutionContext {
  executionId: string;
  workspaceId: string;
  workflowId: string;
  triggerPayload: Record<string, unknown>;
  stepOutputs: Record<string, Record<string, unknown>>;
  startTime: number;
}

export interface StepLogRecord {
  stepId: string;
  nodeType: string;
  idempotencyKey: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'SKIPPED';
  inputPayload?: Record<string, unknown>;
  outputPayload?: Record<string, unknown>;
  error?: string;
  stackTrace?: string;
  durationMs?: number;
  retryCount?: number;
}
