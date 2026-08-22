import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "../config/prisma";
import { supabase } from "../config/supabase";

/**
 * Execution SSE streaming route.
 * GET /api/v1/executions/:id/stream
 * Streams real-time ExecutionStep log lines via Server-Sent Events
 * using Supabase Realtime channel subscriptions.
 */
export async function executionRoutes(fastify: FastifyInstance): Promise<void> {
  // Get a single execution with all steps (REST snapshot)
  fastify.get(
    "/:id",
    async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const { id } = req.params;
      const execution = await prisma.execution.findUnique({
        where: { id },
        include: { steps: { orderBy: { createdAt: "asc" } } },
      });
      if (!execution) return reply.status(404).send({ error: "Execution not found" });
      return execution;
    }
  );

  // SSE stream for real-time execution step log lines
  fastify.get(
    "/:id/stream",
    async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const { id: executionId } = req.params;

      // Validate execution exists
      const execution = await prisma.execution.findUnique({ where: { id: executionId } });
      if (!execution) return reply.status(404).send({ error: "Execution not found" });

      // Set SSE headers
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type, x-workspace-id",
      });

      // Helper: send an SSE event
      const sendEvent = (event: string, data: unknown) => {
        try {
          reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        } catch {
          // Client disconnected
        }
      };

      // Send initial snapshot of already-completed steps
      const existingSteps = await prisma.executionStep.findMany({
        where: { executionId },
        orderBy: { createdAt: "asc" },
      });
      for (const step of existingSteps) {
        sendEvent("step", {
          stepId: step.id,
          nodeId: step.stepId,
          status: step.status,
          createdAt: step.createdAt,
          output: step.outputPayload,
          error: step.error,
        });
      }

      // Supabase Realtime — subscribe to new ExecutionStep inserts for this execution
      const channel = supabase
        .channel(`execution-steps-${executionId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "ExecutionStep",
            filter: `executionId=eq.${executionId}`,
          },
          (payload) => {
            const row = payload.new as Record<string, unknown>;
            sendEvent("step", {
              stepId: row.id,
              nodeId: (row.stepId as string),
              status: row.status,
              createdAt: row.createdAt,
              output: row.outputPayload,
              error: (row.error as string | null),
            });
          }
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "Execution",
            filter: `id=eq.${executionId}`,
          },
          (payload) => {
            const row = payload.new as Record<string, unknown>;
            sendEvent("status", { status: row.status, finishedAt: row.finishedAt });
            // If terminal state, close the stream
            if (["COMPLETED", "FAILED", "CANCELLED"].includes(row.status as string)) {
              sendEvent("done", { executionId, status: row.status });
              supabase.removeChannel(channel);
              try {
                reply.raw.end();
              } catch {
                // already closed
              }
            }
          }
        )
        .subscribe();

      // Keep-alive ping every 15s so the connection doesn't time out
      const keepAlive = setInterval(() => {
        try {
          reply.raw.write(": keep-alive\n\n");
        } catch {
          clearInterval(keepAlive);
        }
      }, 15000);

      // Cleanup when client disconnects
      req.socket.on("close", () => {
        clearInterval(keepAlive);
        supabase.removeChannel(channel);
      });

      // Hold the handler open — reply will be kept alive by the SSE stream
      await new Promise<void>((resolve) => {
        req.socket.on("close", resolve);
      });
    }
  );
}
