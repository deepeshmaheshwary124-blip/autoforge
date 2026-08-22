import crypto from 'node:crypto';
import { env } from '../config/env';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH_BYTES = 12; // Standard 96-bit IV for AES-GCM
const AUTH_TAG_LENGTH_BYTES = 16; // Standard 128-bit authentication tag

export interface EncryptedPayload {
  ciphertext: string; // Hex-encoded ciphertext
  iv: string;         // Hex-encoded IV
  authTag: string;    // Hex-encoded GCM Auth Tag
}

/**
 * Derives a 32-byte Buffer key from master hex string
 */
function getMasterKey(customKeyHex?: string): Buffer {
  const keyHex = customKeyHex || env.ENCRYPTION_MASTER_KEY;
  if (!keyHex || keyHex.length !== 64) {
    throw new Error('Encryption key must be a 64-character hex string (32 bytes)');
  }
  return Buffer.from(keyHex, 'hex');
}

/**
 * Encrypts a plaintext string or object using AES-256-GCM with authenticated tags.
 */
export function encryptData(
  plainTextOrObject: string | Record<string, unknown>,
  customKeyHex?: string
): EncryptedPayload {
  const key = getMasterKey(customKeyHex);
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const plainText =
    typeof plainTextOrObject === 'string'
      ? plainTextOrObject
      : JSON.stringify(plainTextOrObject);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });

  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  return {
    ciphertext: encrypted,
    iv: iv.toString('hex'),
    authTag,
  };
}

/**
 * Decrypts and authenticates AES-256-GCM ciphertext.
 * Throws an error if the authentication tag fails validation (tampering detected).
 */
export function decryptData(
  encrypted: EncryptedPayload,
  customKeyHex?: string
): string {
  const key = getMasterKey(customKeyHex);
  const iv = Buffer.from(encrypted.iv, 'hex');
  const authTag = Buffer.from(encrypted.authTag, 'hex');

  if (iv.length !== IV_LENGTH_BYTES) {
    throw new Error(`Invalid IV length: expected ${IV_LENGTH_BYTES} bytes, got ${iv.length}`);
  }
  if (authTag.length !== AUTH_TAG_LENGTH_BYTES) {
    throw new Error(`Invalid Auth Tag length: expected ${AUTH_TAG_LENGTH_BYTES} bytes, got ${authTag.length}`);
  }

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });

  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encrypted.ciphertext, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

/**
 * Decrypts and parses JSON object.
 */
export function decryptJsonObject<T = Record<string, unknown>>(
  encrypted: EncryptedPayload,
  customKeyHex?: string
): T {
  const decryptedString = decryptData(encrypted, customKeyHex);
  try {
    return JSON.parse(decryptedString) as T;
  } catch (err) {
    throw new Error(`Failed to parse decrypted data as JSON: ${(err as Error).message}`);
  }
}
