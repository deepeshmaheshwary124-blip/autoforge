import assert from 'node:assert';
import { decryptData, decryptJsonObject, encryptData } from '../src/security/crypto';

export async function runCryptoTests(): Promise<void> {
  console.log('\n--- [TEST SUITE: AES-256-GCM Native Cryptography] ---');

  // Test 1: Plaintext string encryption and decryption
  const secretText = 'AutoForge_Master_Secret_Token_#99827';
  const encrypted = encryptData(secretText);

  assert.ok(encrypted.ciphertext, 'Ciphertext must not be empty');
  assert.strictEqual(encrypted.iv.length, 24, 'IV hex must be 24 chars (12 bytes)');
  assert.strictEqual(encrypted.authTag.length, 32, 'Auth tag hex must be 32 chars (16 bytes)');

  const decrypted = decryptData(encrypted);
  assert.strictEqual(decrypted, secretText, 'Decrypted text must match original plaintext');
  console.log('✔ Test 1: Plaintext AES-256-GCM encryption & decryption passed');

  // Test 2: JSON Object encryption and decryption
  const secretObj = {
    apiKey: 'sk-ant-api03-test-token-12345',
    refreshToken: 'rt_google_oauth2_mock_token_99',
    expiresAt: 1724150000,
    scopes: ['gmail.send', 'whatsapp.messages'],
  };

  const encryptedObj = encryptData(secretObj);
  const decryptedObj = decryptJsonObject<typeof secretObj>(encryptedObj);

  assert.deepStrictEqual(decryptedObj, secretObj, 'Decrypted JSON object must deeply match original');
  console.log('✔ Test 2: JSON payload encryption & object decryption passed');

  // Test 3: Tamper detection via GCM Authentication Tag
  let tamperedCaught = false;
  try {
    const tamperedPayload = {
      ...encrypted,
      ciphertext: encrypted.ciphertext.slice(0, -2) + (encrypted.ciphertext.slice(-2) === 'aa' ? 'bb' : 'aa'),
    };
    decryptData(tamperedPayload);
  } catch (err) {
    tamperedCaught = true;
    assert.ok(
      (err as Error).message.includes('Unsupported state or unable to authenticate data') ||
        (err as Error).message.includes('auth'),
      'Should throw authentication/integrity failure error'
    );
  }
  assert.ok(tamperedCaught, 'Tampered ciphertext must be rejected by GCM auth tag');
  console.log('✔ Test 3: Tamper resistance & GCM Authentication Tag verification passed');
}
