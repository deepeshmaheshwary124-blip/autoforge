import assert from 'node:assert';
import { BaseConnector } from '../src/connectors/base';
import { ConnectorRegistry } from '../src/connectors/registry';
import { WebhookConnector } from '../src/connectors/webhook';
import { ConnectorExecutionInput, ConnectorExecutionOutput } from '../src/engine/types';

class MockFlakyConnector extends BaseConnector {
  public readonly type = 'mock_flaky';
  public readonly name = 'Mock Flaky Connector';
  public attemptCount = 0;

  protected async handleExecution(
    _input: ConnectorExecutionInput
  ): Promise<ConnectorExecutionOutput> {
    this.attemptCount++;
    if (this.attemptCount < 2) {
      throw new Error('Simulated transient 503 upstream network hiccup');
    }
    return {
      success: true,
      statusCode: 200,
      output: { message: 'Recovered on retry', attempt: this.attemptCount },
      durationMs: 0,
    };
  }
}

class MockFailingNon2xxConnector extends BaseConnector {
  public readonly type = 'mock_404';
  public readonly name = 'Mock 404 Connector';

  protected async handleExecution(
    _input: ConnectorExecutionInput
  ): Promise<ConnectorExecutionOutput> {
    return {
      success: false,
      statusCode: 404,
      output: { error: 'Resource Not Found' },
      durationMs: 0,
    };
  }
}

export async function runConnectorsTests(): Promise<void> {
  console.log('\n--- [TEST SUITE: Connector Reliability & "Never Fake Success" Protocol] ---');

  // Test 1: Registry strictness
  const registeredTypes = ConnectorRegistry.getRegisteredTypes();
  assert.ok(registeredTypes.includes('webhook_trigger'));
  assert.ok(registeredTypes.includes('gmail'));
  assert.ok(registeredTypes.includes('whatsapp'));
  assert.ok(registeredTypes.includes('discord'));
  assert.ok(registeredTypes.includes('llm'));
  assert.strictEqual(registeredTypes.length, 5, 'Must contain strictly the 5 launch channels');
  console.log('✔ Test 1: ConnectorRegistry contains strictly the 5 core launch channels');

  // Test 2: Webhook Trigger Connector
  const webhookConnector = new WebhookConnector();
  const webhookResult = await webhookConnector.execute({
    stepId: 'step_hook',
    nodeType: 'webhook_trigger',
    config: { isTrigger: true },
    resolvedInputs: {},
    context: {
      workspaceId: 'ws_1',
      workflowId: 'wf_1',
      executionId: 'exec_1',
      triggerPayload: { event: 'user_signup', userId: 'usr_100' },
      stepOutputs: {},
    },
  });

  assert.strictEqual(webhookResult.success, true);
  assert.strictEqual(webhookResult.statusCode, 200);
  assert.deepStrictEqual(webhookResult.output, { event: 'user_signup', userId: 'usr_100' });
  console.log('✔ Test 2: Webhook trigger successfully returned trigger payload');

  // Test 3: Retry & Linear Backoff Recovery
  const flaky = new MockFlakyConnector();
  const flakyResult = await flaky.execute({
    stepId: 'step_flaky',
    nodeType: 'mock_flaky',
    config: {},
    resolvedInputs: {},
    context: {
      workspaceId: 'ws_1',
      workflowId: 'wf_1',
      executionId: 'exec_1',
      triggerPayload: {},
      stepOutputs: {},
    },
  });

  assert.strictEqual(flakyResult.success, true);
  assert.strictEqual(flaky.attemptCount, 2, 'Connector should recover on 2nd retry attempt');
  console.log('✔ Test 3: Linear backoff retry successfully recovered transient network failure');

  // Test 4: NEVER FAKE SUCCESS Policy (intercept non-2xx and fail task atomically)
  const non2xx = new MockFailingNon2xxConnector();
  const non2xxResult = await non2xx.execute({
    stepId: 'step_404',
    nodeType: 'mock_404',
    config: {},
    resolvedInputs: {},
    context: {
      workspaceId: 'ws_1',
      workflowId: 'wf_1',
      executionId: 'exec_1',
      triggerPayload: {},
      stepOutputs: {},
    },
  });

  assert.strictEqual(non2xxResult.success, false);
  assert.ok(non2xxResult.error?.includes('non-2xx status code: 404'));
  assert.ok(non2xxResult.stackTrace, 'Must capture exact stack trace on failure');
  console.log('✔ Test 4: "Never Fake Success" policy intercepted non-2xx and recorded stack trace');
}
