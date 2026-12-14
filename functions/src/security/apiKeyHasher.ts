import crypto from 'node:crypto';

export const API_KEY_PREFIX = 'tk_live_';

export interface GeneratedApiKeyMaterial {
  plaintextKey: string;
  keyHash: string;
  displayPrefix: string;
}

/**
 * Input: None.
 * Output: GeneratedApiKeyMaterial with cryptographically strong plaintext key, SHA-256 hash, and non-sensitive display prefix.
 * Goal: Generate high-entropy personal API keys so only the irreversible SHA-256 hash is persisted in Firestore.
 */
export function generatePersonalApiKey(): GeneratedApiKeyMaterial {
  const randomSecretHex = crypto.randomBytes(32).toString('hex');
  const plaintextKey = `${API_KEY_PREFIX}${randomSecretHex}`;
  const keyHash = hashApiKey(plaintextKey);
  const displayPrefix = `${plaintextKey.slice(0, 14)}...`;

  return { plaintextKey, keyHash, displayPrefix };
}

/**
 * Input: plaintextKey - Raw personal API key string.
 * Output: 64-character lowercase hexadecimal SHA-256 digest.
 * Goal: Hash personal API keys deterministically for O(1) lookup without storing secrets in plaintext.
 */
export function hashApiKey(plaintextKey: string): string {
  return crypto.createHash('sha256').update(plaintextKey, 'utf8').digest('hex');
}

/**
 * Input: hashA - First hex digest, hashB - Second hex digest.
 * Output: True if both hashes match using constant-time comparison.
 * Goal: Mitigate timing side-channel attacks during API key verification.
 */
export function timingSafeEqualHex(hashA: string, hashB: string): boolean {
  const bufferA = Buffer.from(hashA, 'utf8');
  const bufferB = Buffer.from(hashB, 'utf8');
  if (bufferA.length !== bufferB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufferA, bufferB);
}
