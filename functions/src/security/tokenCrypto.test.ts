import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptSecretToken, encryptSecretToken } from './tokenCrypto.js';

const TEST_KEY_HEX = crypto.randomBytes(32).toString('hex');

describe('tokenCrypto (AES-256-GCM)', () => {
  it('encrypts and decrypts OAuth refresh tokens with unique IVs per encryption', () => {
    const token = '1//0g_example_google_calendar_refresh_token_secret';
    const first = encryptSecretToken(token, TEST_KEY_HEX);
    const second = encryptSecretToken(token, TEST_KEY_HEX);

    expect(first.ciphertextBase64).not.toBe(second.ciphertextBase64);
    expect(first.ivBase64).not.toBe(second.ivBase64);
    expect(decryptSecretToken(first, TEST_KEY_HEX)).toBe(token);
    expect(decryptSecretToken(second, TEST_KEY_HEX)).toBe(token);
  });

  it('rejects tampered ciphertext or invalid key lengths', () => {
    const encrypted = encryptSecretToken('my-secret', TEST_KEY_HEX);
    const tampered = { ...encrypted, authTagBase64: Buffer.alloc(16, 1).toString('base64') };

    expect(() => decryptSecretToken(tampered, TEST_KEY_HEX)).toThrow();
    expect(() => encryptSecretToken('my-secret', 'short-key')).toThrow();
  });
});
