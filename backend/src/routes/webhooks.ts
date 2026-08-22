import { ExecutionStatus, Prisma } from '@prisma/client';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '../config/prisma';
import { WorkflowDSL } from '../engine/types';
import { enqueueWorkflowExecution } from '../queue/workflowQueue';

export async function webhookRoutes(fastify: FastifyInstance): Promise<void> {
  // Public Webhook Trigger Ingestion Route
  fastify.post(
    '/:workflowId',
    async (
      req: FastifyRequest<{
        Params: { workflowId: string };
      }>,
      reply: FastifyReply
    ) => {
      const { workflowId } = req.params;
      const triggerPayload = {
        headers: req.headers,
        query: req.query,
        body: req.body || {},
        receivedAt: new Date().toISOString(),
      };

      // Query workflow and associated workspace
      const workflow = await prisma.workflow.findUnique({
        where: { id: workflowId },
        include: {
          workspace: {
            select: { id: true, tier: true, priorityWeight: true, concurrencyLimit: true },
          },
        },
      });

      if (!workflow) {
        return reply.status(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: `Workflow "${workflowId}" not found`,
        });
      }

      if (!workflow.isActive) {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Workflow Inactive',
          message: `Workflow "${workflowId}" is disabled`,
        });
      }

      const workspace = workflow.workspace;

      // 1. Create execution record with workspace priority
      const execution = await prisma.execution.create({
        data: {
          workspaceId: workspace.id,
          workflowId: workflow.id,
          status: ExecutionStatus.QUEUED,
          triggerPayload: triggerPayload as unknown as Prisma.InputJsonValue,
          priority: workspace.priorityWeight,
        },
      });

      // 2. Enqueue task in BullMQ with Pro/Free tier fair queuing
      await enqueueWorkflowExecution({
        executionId: execution.id,
        workspaceId: workspace.id,
        workflowId: workflow.id,
        dsl: workflow.dsl as unknown as WorkflowDSL,
        triggerPayload: triggerPayload as unknown as Record<string, unknown>,
        priorityWeight: workspace.priorityWeight,
      });

      // 3. Return 202 Accepted immediately for ultra-low latency response
      return reply.status(202).send({
        statusCode: 202,
        executionId: execution.id,
        status: ExecutionStatus.QUEUED,
        tier: workspace.tier,
        priority: workspace.priorityWeight,
        message: 'Webhook received and workflow execution enqueued',
      });
    }
  );
}
