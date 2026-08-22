import axios from 'axios';
import { ConnectorExecutionInput, ConnectorExecutionOutput } from '../engine/types';
import { BaseConnector } from './base';

export class WebhookConnector extends BaseConnector {
  public readonly type = 'webhook_trigger';
  public readonly name = 'Webhook Trigger & HTTP Request';

  protected async handleExecution(
    input: ConnectorExecutionInput
  ): Promise<ConnectorExecutionOutput> {
    const config = input.resolvedInputs;

    // If this node is acting as the entry trigger, return the trigger payload directly
    if (input.config.isTrigger || !config.url) {
      return {
        success: true,
        statusCode: 200,
        output: input.context.triggerPayload || {},
        durationMs: 0,
      };
    }

    // Otherwise, dispatch an outbound HTTP request
    const url = String(config.url);
    const method = String(config.method || 'POST').toUpperCase();
    const headers = (config.headers as Record<string, string>) || {};
    const body = config.body || {};

    const response = await axios({
      url,
      method,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'AutoForge-Automation-Engine/1.0',
        ...headers,
      },
      data: method !== 'GET' && method !== 'HEAD' ? body : undefined,
      params: method === 'GET' ? body : undefined,
      validateStatus: () => true, // Don't throw so we can inspect status code accurately
      timeout: 25000,
    });

    const isSuccess = response.status >= 200 && response.status < 300;

    return {
      success: isSuccess,
      statusCode: response.status,
      output: {
        status: response.status,
        headers: response.headers,
        data: response.data,
      },
      error: !isSuccess
        ? `Destination webhook returned HTTP ${response.status}: ${JSON.stringify(response.data)}`
        : undefined,
      durationMs: 0,
    };
  }
}
