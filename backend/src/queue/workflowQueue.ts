import { Queue } from 'bullmq';
import { redisConnection } from '../config/redis';
import { WorkflowDSL } from '../engine/types';

export const WORKFLOW_EXECUTION_QUEUE = 'autoforge-workflow-executions';

export interface WorkflowJobPayload {
  executionId: string;
  workspaceId: string;
  workflowId: string;
  dsl: WorkflowDSL;
  triggerPayload: Record<string, unknown>;
  priorityWeight: number; // e.g. 1 for FREE, 10 for PRO, 50 for ENTERPRISE
}

/**
 * BullMQ workflow execution queue instance backed strictly by Redis.
 */
export const workflowQueue = new Queue<WorkflowJobPayload>(WORKFLOW_EXECUTION_QUEUE, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: {
      age: 86400, // Keep completed jobs for 24 hours
      count: 5000,
    },
    removeOnFail: {
      age: 604800, // Keep failed jobs for 7 days
      count: 10000,
    },
  },
});

/**
 * Enqueues a workflow execution job with fair queuing priority.
 * Higher priorityWeight results in a higher processing priority in BullMQ.
 */
export async function enqueueWorkflowExecution(payload: WorkflowJobPayload): Promise<string> {
  // In BullMQ, lower integer priority = higher priority (1 is processed before 10).
  // Calculate priority score: Enterprise (50) -> score 10; Pro (10) -> score 50; Free (1) -> score 99
  const calculatedPriority = Math.max(1, 100 - payload.priorityWeight);

  const job = await workflowQueue.add(
    `exec_${payload.executionId}`,
    payload,
    {
      priority: calculatedPriority,
      jobId: payload.executionId,
    }
  );

  return job.id || payload.executionId;
}
