import { CredentialProvider } from '@prisma/client';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireWorkspaceContext } from '../middleware/tenantIsolation';
import { CredentialStore } from '../security/credentialStore';

const saveCredentialSchema = z.object({
  name: z.string().min(1),
  provider: z.nativeEnum(CredentialProvider),
  data: z.record(z.unknown()),
  refreshToken: z.string().optional(),
  expiresInSeconds: z.number().int().positive().optional(),
  metadata: z.record(z.unknown()).optional(),
});

export async function credentialRoutes(fastify: FastifyInstance): Promise<void> {
  // Enforce tenant isolation
  fastify.addHook('preHandler', requireWorkspaceContext);

  // List all credentials for current workspace (sanitized, ciphertext excluded)
  fastify.get('/', async (req: FastifyRequest) => {
    const workspaceId = req.workspaceId!;
    const credentials = await prisma.credential.findMany({
      where: { workspaceId },
      select: {
        id: true,
        name: true,
        provider: true,
        expiresAt: true,
        metadata: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return credentials;
  });

  // Store new or updated encrypted credential
  fastify.post('/', async (req: FastifyRequest, reply: FastifyReply) => {
    const workspaceId = req.workspaceId!;
    const parseResult = saveCredentialSchema.safeParse(req.body);

    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        details: parseResult.error.format(),
      });
    }

    const { name, provider, data, refreshToken, expiresInSeconds, metadata } = parseResult.data;

    const saved = await CredentialStore.saveCredential({
      workspaceId,
      name,
      provider,
      data,
      refreshToken,
      expiresInSeconds,
      metadata,
    });

    return reply.status(201).send({
      id: saved.id,
      name: saved.name,
      provider: saved.provider,
      expiresAt: saved.expiresAt,
      metadata: saved.metadata,
      createdAt: saved.createdAt,
    });
  });

  // Delete a credential
  fastify.delete('/:id', async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
    const workspaceId = req.workspaceId!;
    const { id } = req.params;

    const credential = await prisma.credential.findFirst({
      where: { id, workspaceId },
    });

    if (!credential) {
      return reply.status(404).send({ error: 'Credential not found' });
    }

    await prisma.credential.delete({
      where: { id },
    });

    return reply.status(200).send({
      success: true,
      message: `Credential "${credential.name}" deleted successfully`,
    });
  });
}
