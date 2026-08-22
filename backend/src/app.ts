import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import fastify, { FastifyInstance } from "fastify";
import { billingRoutes } from "./routes/billing";
import { credentialRoutes } from "./routes/credentials";
import { executionRoutes } from "./routes/executions";
import { webhookRoutes } from "./routes/webhooks";
import { workflowRoutes } from "./routes/workflows";

export function buildApp(): FastifyInstance {
  const app = fastify({
    logger: {
      level: process.env.NODE_ENV === "test" ? "silent" : "info",
    },
    disableRequestLogging: process.env.NODE_ENV === "test",
  });

  // Security headers
  app.register(helmet, { contentSecurityPolicy: false });

  // CORS — allow frontend (file:// or localhost on any port)
  app.register(cors, {
    origin: (origin, cb) => {
      // Allow all origins including file:// and localhost
      cb(null, true);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-workspace-id"],
  });

  // High-volume rate limiting
  app.register(rateLimit, { max: 1000, timeWindow: "1 minute" });

  // Health check
  app.get("/health", async () => ({
    status: "ok",
    service: "Rooter-AI-Engine",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  }));

  // API Routes
  app.register(workflowRoutes,   { prefix: "/api/v1/workflows" });
  app.register(webhookRoutes,    { prefix: "/api/v1/webhooks" });
  app.register(billingRoutes,    { prefix: "/api/v1/payments" });
  app.register(credentialRoutes, { prefix: "/api/v1/credentials" });
  app.register(executionRoutes,  { prefix: "/api/v1/executions" });

  // Seed endpoint: create a default workspace so the frontend works out of the box
  app.post("/api/v1/seed", async (_req, reply) => {
    const { prisma } = await import("./config/prisma");
    const existing = await prisma.workspace.findFirst({ where: { slug: "rooter-default" } });
    if (existing) return reply.send({ workspaceId: existing.id, alreadyExisted: true });
    const ws = await prisma.workspace.create({
      data: {
        name: "Rooter AI Default",
        slug: "rooter-default",
        tier: "FREE",
        priorityWeight: 1,
        concurrencyLimit: 5,
      },
    });
    return reply.status(201).send({ workspaceId: ws.id, alreadyExisted: false });
  });

  // Global error handler
  app.setErrorHandler((error, _request, reply) => {
    const statusCode = error.statusCode || 500;
    app.log.error(error);
    reply.status(statusCode).send({
      statusCode,
      error: error.name || "Internal Server Error",
      message: error.message || "An unexpected internal error occurred",
    });
  });

  return app;
}
