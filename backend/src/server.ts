import { buildApp } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { redisConnection } from './config/redis';
import { createWorkflowWorker } from './queue/workflowWorker';

async function startServer() {
  const app = buildApp();
  const port = env.PORT;
  const host = env.HOST;

  // Initialize distributed BullMQ background worker
  let worker: ReturnType<typeof createWorkflowWorker> | undefined;
  if (process.env.NODE_ENV !== 'test') {
    worker = createWorkflowWorker(10);
    console.log('[AutoForge Engine] BullMQ Workflow Worker initialized (Concurrency: 10)');
  }

  // Graceful shutdown handling
  const shutdown = async (signal: string) => {
    console.log(`[AutoForge Engine] Received ${signal}. Starting graceful shutdown...`);
    try {
      if (worker) {
        await worker.close();
        console.log('[Worker] Worker closed');
      }
      await app.close();
      console.log('[Fastify] HTTP Server closed');
      await prisma.$disconnect();
      console.log('[Prisma] Database disconnected');
      await redisConnection.quit();
      console.log('[Redis] Connection closed');
      process.exit(0);
    } catch (err) {
      console.error('[AutoForge Engine] Error during shutdown:', err);
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  try {
    await app.listen({ port, host });
    console.log(`=======================================================`);
    console.log(`🚀 AutoForge Engine running at http://${host}:${port}`);
    console.log(`⚡ Environment: ${env.NODE_ENV}`);
    console.log(`=======================================================`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}
