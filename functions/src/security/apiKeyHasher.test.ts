import { describe, expect, it } from 'vitest';
import {
  API_KEY_PREFIX,
  generatePersonalApiKey,
  hashApiKey,
  timingSafeEqualHex
} from './apiKeyHasher.js';

describe('apiKeyHasher', () => {
  it('generates high-entropy prefixed keys and matching SHA-256 hashes', () => {
    const generated = generatePersonalApiKey();
    expect(generated.plaintextKey.startsWith(API_KEY_PREFIX)).toBe(true);
    expect(generated.plaintextKey.length).toBe(API_KEY_PREFIX.length + 64);
    expect(generated.keyHash).toBe(hashApiKey(generated.plaintextKey));
    expect(generated.displayPrefix.endsWith('...')).toBe(true);
  });

  it('compares hex hashes safely in constant time', () => {
    const hashA = hashApiKey('tk_live_abc');
    const hashB = hashApiKey('tk_live_abc');
    const hashC = hashApiKey('tk_live_xyz');

    expect(timingSafeEqualHex(hashA, hashB)).toBe(true);
    expect(timingSafeEqualHex(hashA, hashC)).toBe(false);
    expect(timingSafeEqualHex(hashA, 'short')).toBe(false);
  });
});
