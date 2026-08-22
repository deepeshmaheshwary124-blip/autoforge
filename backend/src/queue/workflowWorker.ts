import { Job, Worker } from 'bullmq';
import { redisConnection } from '../config/redis';
import { WorkflowRunner } from '../engine/runner';
import { WORKFLOW_EXECUTION_QUEUE, WorkflowJobPayload } from './workflowQueue';

export function createWorkflowWorker(concurrency = 10): Worker<WorkflowJobPayload> {
  const worker = new Worker<WorkflowJobPayload>(
    WORKFLOW_EXECUTION_QUEUE,
    async (job: Job<WorkflowJobPayload>) => {
      const { executionId, workspaceId, workflowId, dsl, triggerPayload } = job.data;

      console.log(
        `[Worker] Processing execution "${executionId}" for workflow "${workflowId}" (Priority Weight: ${job.data.priorityWeight})`
      );

      const result = await WorkflowRunner.executeWorkflow({
        executionId,
        workspaceId,
        workflowId,
        dsl,
        triggerPayload,
      });

      if (result.status === 'FAILED') {
        throw new Error(result.error || 'Workflow execution failed');
      }

      return result;
    },
    {
      connection: redisConnection,
      concurrency,
      limiter: {
        max: 50,
        duration: 1000, // Maximum 50 executions per second per worker instance
      },
    }
  );

  worker.on('completed', (job) => {
    console.log(`[Worker] Job ${job.id} (Execution: ${job.data.executionId}) completed successfully`);
  });

  worker.on('failed', (job, err) => {
    console.error(
      `[Worker] Job ${job?.id} (Execution: ${job?.data?.executionId}) failed on attempt ${job?.attemptsMade}:`,
      err.message
    );
  });

  worker.on('error', (err) => {
    console.error('[Worker Error]', err.message);
  });

  return worker;
}
