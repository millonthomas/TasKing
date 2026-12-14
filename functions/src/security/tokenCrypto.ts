import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTE_LENGTH = 12;
const KEY_BYTE_LENGTH = 32;

export interface EncryptedPayload {
  ciphertextBase64: string;
  ivBase64: string;
  authTagBase64: string;
}

/**
 * Input: keyHex - 64-character hex string representing a 256-bit symmetric key.
 * Output: 32-byte Buffer key.
 * Goal: Validate and parse the AES-256 encryption key before cryptographic operations.
 */
function parseEncryptionKey(keyHex: string): Buffer {
  const keyBuffer = Buffer.from(keyHex, 'hex');
  if (keyBuffer.length !== KEY_BYTE_LENGTH) {
    throw new Error('Invalid AES-256 encryption key length: expected 32 bytes (64 hex chars)');
  }
  return keyBuffer;
}

/**
 * Input: plaintext - Sensitive string (e.g. Google OAuth refresh token), keyHex - 256-bit hex encryption key.
 * Output: EncryptedPayload containing base64 ciphertext, random 96-bit IV, and 128-bit GCM authentication tag.
 * Goal: Encrypt sensitive OAuth tokens at rest using authenticated AES-256-GCM encryption.
 */
export function encryptSecretToken(plaintext: string, keyHex: string): EncryptedPayload {
  const keyBuffer = parseEncryptionKey(keyHex);
  const ivBuffer = crypto.randomBytes(IV_BYTE_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, keyBuffer, ivBuffer);

  const encryptedBuffer = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTagBuffer = cipher.getAuthTag();

  return {
    ciphertextBase64: encryptedBuffer.toString('base64'),
    ivBase64: ivBuffer.toString('base64'),
    authTagBase64: authTagBuffer.toString('base64')
  };
}

/**
 * Input: payload - EncryptedPayload retrieved from server-only Firestore storage, keyHex - 256-bit hex encryption key.
 * Output: Decrypted plaintext secret string.
 * Goal: Authenticate and decrypt stored OAuth tokens exclusively inside server-side Cloud Functions.
 */
export function decryptSecretToken(payload: EncryptedPayload, keyHex: string): string {
  const keyBuffer = parseEncryptionKey(keyHex);
  const ivBuffer = Buffer.from(payload.ivBase64, 'base64');
  const ciphertextBuffer = Buffer.from(payload.ciphertextBase64, 'base64');
  const authTagBuffer = Buffer.from(payload.authTagBase64, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, keyBuffer, ivBuffer);
  decipher.setAuthTag(authTagBuffer);

  const decryptedBuffer = Buffer.concat([decipher.update(ciphertextBuffer), decipher.final()]);
  return decryptedBuffer.toString('utf8');
}
