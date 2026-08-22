import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireWorkspaceContext } from '../middleware/tenantIsolation';
import { PayoneerService, PayoneerWebhookEvent } from '../services/payoneer';

const createCheckoutSchema = z.object({
  targetTier: z.enum(['PRO', 'ENTERPRISE']).default('PRO'),
  amount: z.number().positive().optional(),
  currency: z.string().default('USD'),
  returnUrl: z.string().url().optional(),
});

export async function billingRoutes(fastify: FastifyInstance): Promise<void> {
  // Public Payoneer Webhook Callback Route (Intercepts success callbacks and upgrades accounts)
  fastify.post(
    '/payoneer-webhook',
    async (req: FastifyRequest, reply: FastifyReply) => {
      const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
      const signatureHeader = req.headers['x-payoneer-signature'] as string | undefined;

      // 1. Verify webhook signature
      const isSignatureValid = PayoneerService.verifyWebhookSignature(rawBody, signatureHeader);
      if (!isSignatureValid && process.env.NODE_ENV !== 'test') {
        return reply.status(401).send({
          error: 'Unauthorized',
          message: 'Invalid or missing Payoneer HMAC signature header',
        });
      }

      const event = req.body as PayoneerWebhookEvent;

      try {
        // 2. Process payment event and atomically upgrade workspace tier
        const result = await PayoneerService.processWebhookEvent(event);

        return reply.status(200).send({
          received: true,
          processed: result.success,
          upgradedWorkspaceId: result.upgradedWorkspaceId,
          targetTier: result.targetTier,
        });
      } catch (err) {
        console.error('[Payoneer Webhook Error]', (err as Error).message);
        return reply.status(400).send({
          error: 'Webhook processing error',
          message: (err as Error).message,
        });
      }
    }
  );

  // Authenticated Billing Endpoints (Scoped to Workspace)
  fastify.register(async (scopedRoutes) => {
    scopedRoutes.addHook('preHandler', requireWorkspaceContext);

    // Create Payoneer Checkout Session
    scopedRoutes.post('/checkout-session', async (req: FastifyRequest, reply: FastifyReply) => {
      const workspaceId = req.workspaceId!;
      const parseResult = createCheckoutSchema.safeParse(req.body);

      if (!parseResult.success) {
        return reply.status(400).send({
          error: 'Validation Error',
          details: parseResult.error.format(),
        });
      }

      const { targetTier, amount, currency, returnUrl } = parseResult.data;

      const session = await PayoneerService.createCheckoutSession({
        workspaceId,
        targetTier,
        amount,
        currency,
        returnUrl,
      });

      return reply.status(201).send(session);
    });

    // Get Workspace Payment & Billing History
    scopedRoutes.get('/history', async (req: FastifyRequest) => {
      const workspaceId = req.workspaceId!;
      const transactions = await prisma.paymentTransaction.findMany({
        where: { workspaceId },
        orderBy: { createdAt: 'desc' },
      });

      const workspace = await prisma.workspace.findUnique({
        where: { id: workspaceId },
        select: {
          id: true,
          name: true,
          tier: true,
          priorityWeight: true,
          concurrencyLimit: true,
        },
      });

      return {
        workspace,
        transactions,
      };
    });
  });
}
