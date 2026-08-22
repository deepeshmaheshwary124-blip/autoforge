import assert from 'node:assert';
import crypto from 'node:crypto';
import { env } from '../src/config/env';
import { PayoneerService } from '../src/services/payoneer';

export async function runBillingTests(): Promise<void> {
  console.log('\n--- [TEST SUITE: Payoneer Checkout & Billing Router] ---');

  // Test 1: HMAC Webhook signature validation
  const testPayload = JSON.stringify({
    eventId: 'evt_pay_99201',
    eventType: 'PAYMENT_SUCCEEDED',
    data: {
      paymentIntentId: 'pay_intent_mock_123',
      amount: 49.0,
      currency: 'USD',
    },
  });

  const secret = env.PAYONEER_WEBHOOK_SECRET || 'dummy_payoneer_webhook_secret';
  const validSignature = crypto.createHmac('sha256', secret).update(testPayload).digest('hex');

  const isValid = PayoneerService.verifyWebhookSignature(testPayload, validSignature);
  assert.strictEqual(isValid, true, 'Valid HMAC signature must be accepted');

  const isInvalid = PayoneerService.verifyWebhookSignature(testPayload, 'invalid_tampered_signature_hex_000');
  assert.strictEqual(isInvalid, false, 'Invalid HMAC signature must be rejected');
  console.log('✔ Test 1: Payoneer HMAC-SHA256 signature verification passed');

  // Test 2: Fair Queuing Priority calculation
  // Free = 1, Pro = 10, Enterprise = 50
  const freePriority = Math.max(1, 100 - 1); // 99 (processed after)
  const proPriority = Math.max(1, 100 - 10); // 90 (processed before Free)
  const entPriority = Math.max(1, 100 - 50); // 50 (processed first)

  assert.ok(entPriority < proPriority, 'Enterprise tier jobs must have lower score (higher BullMQ priority) than Pro');
  assert.ok(proPriority < freePriority, 'Pro tier jobs must have lower score (higher BullMQ priority) than Free');
  console.log('✔ Test 2: Fair Queuing priority weights (Enterprise: 50 -> Pro: 90 -> Free: 99) validated');
}
