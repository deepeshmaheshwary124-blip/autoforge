import { ExecutionStatus, Prisma, StepStatus } from '@prisma/client';
import crypto from 'node:crypto';
import { prisma } from '../config/prisma';
import { ConnectorRegistry } from '../connectors/registry';
import { CredentialStore } from '../security/credentialStore';
import { buildInterpolationContext, interpolateTemplate } from './interpolator';
import { topologicalSort, validateWorkflowIntegrity } from './toposort';
import { ExecutionContext, WorkflowDSL } from './types';

export interface WorkflowRunResult {
  executionId: string;
  workflowId: string;
  workspaceId: string;
  status: ExecutionStatus;
  startedAt: Date;
  completedAt: Date;
  durationMs: number;
  stepOutputs: Record<string, unknown>;
  error?: string;
}

export class WorkflowRunner {
  /**
   * Generates a deterministic idempotency key for an execution step
   */
  public static generateIdempotencyKey(executionId: string, stepId: string): string {
    const raw = `${executionId}:${stepId}`;
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  /**
   * Executes a workflow with strict topological dependency resolution,
   * variable interpolation, idempotency protection, and atomic audit logging.
   */
  public static async executeWorkflow(params: {
    executionId: string;
    workspaceId: string;
    workflowId: string;
    dsl: WorkflowDSL;
    triggerPayload: Record<string, unknown>;
  }): Promise<WorkflowRunResult> {
    const { executionId, workspaceId, workflowId, dsl, triggerPayload } = params;
    const startTime = Date.now();
    const startDate = new Date(startTime);

    // 1. Validate DSL Integrity & Topological Sort
    const validation = validateWorkflowIntegrity(dsl);
    if (!validation.isValid || !validation.sortedOrder) {
      const errorMsg = `Workflow DSL integrity check failed: ${validation.errors.join('; ')}`;
      await prisma.execution.update({
        where: { id: executionId },
        data: {
          status: ExecutionStatus.FAILED,
          startedAt: startDate,
          completedAt: new Date(),
          durationMs: Date.now() - startTime,
          error: errorMsg,
        },
      });
      return {
        executionId,
        workflowId,
        workspaceId,
        status: ExecutionStatus.FAILED,
        startedAt: startDate,
        completedAt: new Date(),
        durationMs: Date.now() - startTime,
        stepOutputs: {},
        error: errorMsg,
      };
    }

    const sortedNodes = validation.sortedOrder;

    // 2. Mark Execution as RUNNING
    await prisma.execution.update({
      where: { id: executionId },
      data: {
        status: ExecutionStatus.RUNNING,
        startedAt: startDate,
      },
    });

    const executionContext: ExecutionContext = {
      executionId,
      workspaceId,
      workflowId,
      triggerPayload,
      stepOutputs: {},
      startTime,
    };

    let workflowFailed = false;
    let failureReason: string | undefined;

    // 3. Execute nodes in topological order
    for (const node of sortedNodes) {
      const stepStartTime = Date.now();
      const idempotencyKey = this.generateIdempotencyKey(executionId, node.id);

      // ATOMIC ISOLATION & IDEMPOTENCY CHECK:
      // Verify if this step was already executed (e.g. during worker retry)
      const existingStep = await prisma.executionStep.findUnique({
        where: { idempotencyKey },
      });

      if (existingStep && existingStep.status === StepStatus.SUCCESS) {
        // Step already succeeded previously; restore output and continue safely
        executionContext.stepOutputs[node.id] =
          (existingStep.outputPayload as Record<string, unknown>) || {};
        continue;
      }

      // Check if any upstream parent step failed; if so, skip this node
      if (workflowFailed) {
        await prisma.executionStep.upsert({
          where: { idempotencyKey },
          update: { status: StepStatus.SKIPPED },
          create: {
            executionId,
            stepId: node.id,
            nodeType: node.type,
            idempotencyKey,
            status: StepStatus.SKIPPED,
          },
        });
        continue;
      }

      // Create or update step record to RUNNING
      await prisma.executionStep.upsert({
        where: { idempotencyKey },
        update: {
          status: StepStatus.RUNNING,
          startedAt: new Date(stepStartTime),
        },
        create: {
          executionId,
          stepId: node.id,
          nodeType: node.type,
          idempotencyKey,
          status: StepStatus.RUNNING,
          startedAt: new Date(stepStartTime),
        },
      });

      // Variable Interpolation:
      // Map tokens `{{ trigger.field }}` or `{{ step_1.output.id }}` into node config
      const interpolationContext = buildInterpolationContext(
        executionContext.triggerPayload,
        executionContext.stepOutputs
      );

      let resolvedInputs: Record<string, unknown>;
      try {
        resolvedInputs = interpolateTemplate(node.config || {}, interpolationContext);
      } catch (interpErr) {
        const errString = `Variable interpolation failed: ${(interpErr as Error).message}`;
        await prisma.executionStep.update({
          where: { idempotencyKey },
          data: {
            status: StepStatus.FAILED,
            error: errString,
            stackTrace: (interpErr as Error).stack,
            durationMs: Date.now() - stepStartTime,
            completedAt: new Date(),
          },
        });
        workflowFailed = true;
        failureReason = errString;
        break;
      }

      // Load & Refresh Credentials if specified
      let credentialsPayload: Record<string, unknown> | undefined;
      if (node.credentialId) {
        try {
          const cred = await CredentialStore.getDecryptedCredential(
            workspaceId,
            node.credentialId
          );
          credentialsPayload = cred.data;
        } catch (credErr) {
          const errString = `Credential resolution failed: ${(credErr as Error).message}`;
          await prisma.executionStep.update({
            where: { idempotencyKey },
            data: {
              status: StepStatus.FAILED,
              inputPayload: resolvedInputs as unknown as Prisma.InputJsonValue,
              error: errString,
              stackTrace: (credErr as Error).stack,
              durationMs: Date.now() - stepStartTime,
              completedAt: new Date(),
            },
          });
          workflowFailed = true;
          failureReason = errString;
          break;
        }
      }

      // Execute Connector Node
      try {
        const connector = ConnectorRegistry.get(node.type);
        const result = await connector.execute({
          stepId: node.id,
          nodeType: node.type,
          config: node.config || {},
          resolvedInputs,
          credentials: credentialsPayload,
          context: {
            workspaceId,
            workflowId,
            executionId,
            triggerPayload: executionContext.triggerPayload,
            stepOutputs: executionContext.stepOutputs,
          },
        });

        const stepDuration = Date.now() - stepStartTime;

        if (result.success) {
          // Log success audit record
          await prisma.executionStep.update({
            where: { idempotencyKey },
            data: {
              status: StepStatus.SUCCESS,
              inputPayload: resolvedInputs as unknown as Prisma.InputJsonValue,
              outputPayload: result.output as unknown as Prisma.InputJsonValue,
              durationMs: stepDuration,
              completedAt: new Date(),
            },
          });

          executionContext.stepOutputs[node.id] = result.output;
        } else {
          // NEVER FAKE SUCCESS: Log exact error and stack trace
          await prisma.executionStep.update({
            where: { idempotencyKey },
            data: {
              status: StepStatus.FAILED,
              inputPayload: resolvedInputs as unknown as Prisma.InputJsonValue,
              outputPayload: result.output as unknown as Prisma.InputJsonValue,
              error: result.error || 'Connector execution failed',
              stackTrace: result.stackTrace,
              durationMs: stepDuration,
              completedAt: new Date(),
            },
          });

          workflowFailed = true;
          failureReason = `Step "${node.name}" (${node.id}) failed: ${result.error}`;
          break;
        }
      } catch (execErr: unknown) {
        const err = execErr instanceof Error ? execErr : new Error(String(execErr));
        const stepDuration = Date.now() - stepStartTime;

        await prisma.executionStep.update({
          where: { idempotencyKey },
          data: {
            status: StepStatus.FAILED,
            inputPayload: resolvedInputs as unknown as Prisma.InputJsonValue,
            error: err.message,
            stackTrace: err.stack,
            durationMs: stepDuration,
            completedAt: new Date(),
          },
        });

        workflowFailed = true;
        failureReason = `Unexpected error in step "${node.name}": ${err.message}`;
        break;
      }
    }

    const completionDate = new Date();
    const totalDuration = Date.now() - startTime;
    const finalStatus = workflowFailed ? ExecutionStatus.FAILED : ExecutionStatus.SUCCESS;

    await prisma.execution.update({
      where: { id: executionId },
      data: {
        status: finalStatus,
        completedAt: completionDate,
        durationMs: totalDuration,
        error: failureReason || null,
      },
    });

    return {
      executionId,
      workflowId,
      workspaceId,
      status: finalStatus,
      startedAt: startDate,
      completedAt: completionDate,
      durationMs: totalDuration,
      stepOutputs: executionContext.stepOutputs,
      error: failureReason,
    };
  }
}
