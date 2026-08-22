import { ExecutionStatus, Prisma } from '@prisma/client';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { applyAndValidateMutation, validateWorkflowIntegrity } from '../engine/toposort';
import { WorkflowDSL } from '../engine/types';
import { requireWorkspaceContext } from '../middleware/tenantIsolation';
import { enqueueWorkflowExecution } from '../queue/workflowQueue';

const createWorkflowSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  dsl: z.object({
    version: z.number().default(1),
    nodes: z.array(
      z.object({
        id: z.string().min(1),
        type: z.string().min(1),
        name: z.string().min(1),
        credentialId: z.string().optional(),
        dependsOn: z.array(z.string()).default([]),
        position: z.object({ x: z.number(), y: z.number() }).optional(),
        config: z.record(z.unknown()).default({}),
      })
    ),
  }),
});

const mutateWorkflowSchema = z.object({
  mutation: z.discriminatedUnion('type', [
    z.object({
      type: z.literal('ADD_NODE'),
      node: z.object({
        id: z.string(),
        type: z.string(),
        name: z.string(),
        credentialId: z.string().optional(),
        dependsOn: z.array(z.string()).default([]),
        position: z.object({ x: z.number(), y: z.number() }).optional(),
        config: z.record(z.unknown()).default({}),
      }),
    }),
    z.object({
      type: z.literal('DELETE_NODE'),
      nodeId: z.string(),
    }),
    z.object({
      type: z.literal('UPDATE_NODE_CONFIG'),
      nodeId: z.string(),
      config: z.record(z.unknown()),
    }),
    z.object({
      type: z.literal('UPDATE_NODE_POSITION'),
      nodeId: z.string(),
      position: z.object({ x: z.number(), y: z.number() }),
    }),
    z.object({
      type: z.literal('UPDATE_DEPENDENCIES'),
      nodeId: z.string(),
      dependsOn: z.array(z.string()),
    }),
  ]),
});

export async function workflowRoutes(fastify: FastifyInstance): Promise<void> {
  // Enforce tenant isolation on all workflow routes
  fastify.addHook('preHandler', requireWorkspaceContext);

  // List all workflows in workspace
  fastify.get('/', async (req: FastifyRequest) => {
    const workspaceId = req.workspaceId!;
    return prisma.workflow.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        name: true,
        description: true,
        isActive: true,
        version: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  });

  // Get specific workflow
  fastify.get('/:id', async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
    const workspaceId = req.workspaceId!;
    const { id } = req.params;

    const workflow = await prisma.workflow.findFirst({
      where: { id, workspaceId },
    });

    if (!workflow) {
      return reply.status(404).send({ error: 'Workflow not found' });
    }

    return workflow;
  });

  // Create new workflow with DSL validation
  fastify.post('/', async (req: FastifyRequest, reply: FastifyReply) => {
    const workspaceId = req.workspaceId!;
    const parseResult = createWorkflowSchema.safeParse(req.body);

    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        details: parseResult.error.format(),
      });
    }

    const { name, description, dsl } = parseResult.data;

    // THE AGGRESSIVE INTEGRITY GUARDIAN: Validate DAG integrity
    const validation = validateWorkflowIntegrity(dsl as unknown as WorkflowDSL);
    if (!validation.isValid) {
      return reply.status(422).send({
        error: 'Workflow DSL Integrity Violation',
        reasons: validation.errors,
      });
    }

    const workflow = await prisma.workflow.create({
      data: {
        workspaceId,
        name,
        description,
        dsl: dsl as unknown as Prisma.InputJsonValue,
      },
    });

    return reply.status(201).send(workflow);
  });

  // Mutate workflow (AI agent mutation endpoint with collision and integrity protection)
  fastify.post('/:id/mutate', async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
    const workspaceId = req.workspaceId!;
    const { id } = req.params;

    const parseResult = mutateWorkflowSchema.safeParse(req.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Invalid mutation schema',
        details: parseResult.error.format(),
      });
    }

    const workflow = await prisma.workflow.findFirst({
      where: { id, workspaceId },
    });

    if (!workflow) {
      return reply.status(404).send({ error: 'Workflow not found' });
    }

    const currentDsl = workflow.dsl as unknown as WorkflowDSL;
    const { updatedDsl, validation } = applyAndValidateMutation(currentDsl, parseResult.data.mutation);

    if (!validation.isValid) {
      return reply.status(422).send({
        error: 'AI Mutation Rejected by Integrity Guardian',
        reasons: validation.errors,
      });
    }

    const updatedWorkflow = await prisma.workflow.update({
      where: { id },
      data: {
        dsl: updatedDsl as unknown as Prisma.InputJsonValue,
        version: { increment: 1 },
      },
    });

    return updatedWorkflow;
  });

  // Execute workflow manually
  fastify.post('/:id/execute', async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
    const workspaceId = req.workspaceId!;
    const { id } = req.params;
    const triggerPayload = (req.body as Record<string, unknown>) || {};

    const [workflow, workspace] = await Promise.all([
      prisma.workflow.findFirst({ where: { id, workspaceId } }),
      prisma.workspace.findUnique({ where: { id: workspaceId } }),
    ]);

    if (!workflow) {
      return reply.status(404).send({ error: 'Workflow not found' });
    }
    if (!workspace) {
      return reply.status(404).send({ error: 'Workspace not found' });
    }

    // Create execution record
    const execution = await prisma.execution.create({
      data: {
        workspaceId,
        workflowId: workflow.id,
        status: ExecutionStatus.QUEUED,
        triggerPayload: triggerPayload as unknown as Prisma.InputJsonValue,
        priority: workspace.priorityWeight,
      },
    });

    // Enqueue job in BullMQ
    await enqueueWorkflowExecution({
      executionId: execution.id,
      workspaceId,
      workflowId: workflow.id,
      dsl: workflow.dsl as unknown as WorkflowDSL,
      triggerPayload,
      priorityWeight: workspace.priorityWeight,
    });

    return reply.status(202).send({
      executionId: execution.id,
      status: ExecutionStatus.QUEUED,
      message: 'Workflow execution successfully queued for processing',
    });
  });

  // Get execution history & step audit logs
  fastify.get('/:id/executions', async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
    const workspaceId = req.workspaceId!;
    const { id } = req.params;

    const executions = await prisma.execution.findMany({
      where: { workflowId: id, workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        steps: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return executions;
  });
}
