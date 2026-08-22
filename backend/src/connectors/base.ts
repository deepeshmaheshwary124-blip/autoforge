import {
  ConnectorExecutionInput,
  ConnectorExecutionOutput,
} from '../engine/types';

export abstract class BaseConnector {
  abstract readonly type: string;
  abstract readonly name: string;

  public readonly maxRetries: number = 3;
  public readonly timeoutMs: number = 30000; // Hard 30-second execution limit

  /**
   * Executes the connector with automated timeout and linear backoff retries.
   * Enforces the 'Never Fake Success' policy by capturing raw network exceptions and stack traces.
   */
  public async execute(input: ConnectorExecutionInput): Promise<ConnectorExecutionOutput> {
    const startTime = Date.now();
    let lastError: Error | null = null;
    let lastStackTrace: string | undefined = undefined;

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const executionPromise = this.handleExecution(input);

        // Enforce 30-second hard execution timeout
        const result = await Promise.race([
          executionPromise,
          new Promise<never>((_, reject) =>
            setTimeout(
              () =>
                reject(
                  new Error(
                    `Connector "${this.name}" timed out after ${this.timeoutMs}ms (Attempt ${attempt}/${this.maxRetries})`
                  )
                ),
              this.timeoutMs
            )
          ),
        ]);

        // NEVER FAKE SUCCESS: Validate explicit 2xx status code if provided
        if (result.statusCode !== undefined && (result.statusCode < 200 || result.statusCode >= 300)) {
          throw new Error(
            `Destination server responded with non-2xx status code: ${result.statusCode}. Response: ${JSON.stringify(
              result.output
            )}`
          );
        }

        return {
          ...result,
          durationMs: Date.now() - startTime,
        };
      } catch (err: unknown) {
        lastError = err instanceof Error ? err : new Error(String(err));
        lastStackTrace = (err as Error).stack || undefined;

        console.warn(
          `[Connector:${this.type}] Attempt ${attempt}/${this.maxRetries} failed: ${lastError.message}`
        );

        if (attempt < this.maxRetries) {
          // Linear backoff delay: 1s, 2s, 3s
          const backoffDelay = attempt * 1000;
          await new Promise((resolve) => setTimeout(resolve, backoffDelay));
        }
      }
    }

    return {
      success: false,
      output: {},
      error: lastError ? lastError.message : 'Unknown connector execution error',
      stackTrace: lastStackTrace,
      durationMs: Date.now() - startTime,
    };
  }

  /**
   * Channel-specific execution implementation.
   */
  protected abstract handleExecution(
    input: ConnectorExecutionInput
  ): Promise<ConnectorExecutionOutput>;
}
