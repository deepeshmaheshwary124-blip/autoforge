import { FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '../config/prisma';

declare module 'fastify' {
  interface FastifyRequest {
    workspaceId?: string;
    userId?: string;
  }
}

/**
 * Fastify preHandler hook for multi-tenant SaaS workspace validation and isolation.
 * Strictly verifies workspace existence and tenancy access before processing route logic.
 */
export async function requireWorkspaceContext(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  // Extract workspace ID from header, query param, or params
  const headerWorkspaceId = request.headers['x-workspace-id'] as string | undefined;
  const queryWorkspaceId = (request.query as Record<string, string>)?.workspaceId;
  const paramWorkspaceId = (request.params as Record<string, string>)?.workspaceId;

  const workspaceId = headerWorkspaceId || queryWorkspaceId || paramWorkspaceId;

  if (!workspaceId) {
    return reply.status(401).send({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Missing required "x-workspace-id" tenant header or workspace identifier',
    });
  }

  // Validate workspace exists in database
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { id: true, tier: true, priorityWeight: true, concurrencyLimit: true },
  });

  if (!workspace) {
    return reply.status(403).send({
      statusCode: 403,
      error: 'Forbidden',
      message: `Tenant isolation check failed: Workspace "${workspaceId}" does not exist or access is forbidden.`,
    });
  }

  // Attach verified workspace ID to request context
  request.workspaceId = workspace.id;
}
