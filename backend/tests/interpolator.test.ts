import assert from 'node:assert';
import {
  buildInterpolationContext,
  interpolateString,
  interpolateTemplate,
} from '../src/engine/interpolator';

export async function runInterpolatorTests(): Promise<void> {
  console.log('\n--- [TEST SUITE: Dynamic Token Interpolation & JSONPath Mapping] ---');

  const triggerPayload = {
    event: 'order.created',
    body: {
      orderId: 'ORD-99281',
      totalAmount: 149.99,
      customer: {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@autoforge.dev',
        phones: ['+15551234567', '+15559876543'],
      },
    },
  };

  const stepOutputs = {
    step_llm: {
      summary: 'High value customer order verified.',
      confidence: 0.98,
      tags: ['vip', 'urgent'],
    },
    step_pricing: {
      discountApplied: true,
      finalPrice: 134.99,
    },
  };

  const context = buildInterpolationContext(triggerPayload, stepOutputs);

  // Test 1: Simple string substitution
  const emailTemplate = 'Hello {{ trigger.body.customer.firstName }}, your order {{ trigger.body.orderId }} is confirmed!';
  const interpolatedEmail = interpolateString(emailTemplate, context);
  assert.strictEqual(
    interpolatedEmail,
    'Hello John, your order ORD-99281 is confirmed!'
  );
  console.log('✔ Test 1: Simple dot-notation string template interpolation passed');

  // Test 2: Array indexing bracket notation
  const phoneTemplate = '{{ trigger.body.customer.phones[0] }}';
  const resolvedPhone = interpolateString(phoneTemplate, context);
  assert.strictEqual(resolvedPhone, '+15551234567');
  console.log('✔ Test 2: Array bracket index token resolution passed');

  // Test 3: Type preservation (number / boolean from single token)
  const numberToken = '{{ trigger.body.totalAmount }}';
  const resolvedNumber = interpolateString(numberToken, context);
  assert.strictEqual(resolvedNumber, 149.99);

  const boolToken = '{{ step_pricing.output.discountApplied }}';
  const resolvedBool = interpolateString(boolToken, context);
  assert.strictEqual(resolvedBool, true);
  console.log('✔ Test 3: Exact single-token type preservation (number, boolean) passed');

  // Test 4: Recursive deep template object interpolation
  const complexConfigTemplate = {
    recipient: '{{ trigger.body.customer.email }}',
    message: 'Summary: {{ step_llm.output.summary }} with confidence {{ step_llm.output.confidence }}',
    details: {
      orderId: '{{ trigger.body.orderId }}',
      discount: '{{ step_pricing.output.discountApplied }}',
    },
    tags: ['static_tag', '{{ step_llm.output.tags[0] }}'],
  };

  const resolvedConfig = interpolateTemplate(complexConfigTemplate, context);

  assert.deepStrictEqual(resolvedConfig, {
    recipient: 'john.doe@autoforge.dev',
    message: 'Summary: High value customer order verified. with confidence 0.98',
    details: {
      orderId: 'ORD-99281',
      discount: true,
    },
    tags: ['static_tag', 'vip'],
  });
  console.log('✔ Test 4: Deep recursive nested object template resolution passed');
}
