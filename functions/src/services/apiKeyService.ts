import type { ApiKeyMetadata, ApiKeyScope, CreatedApiKeyResult } from '@tasking/shared';
import type { Firestore } from 'firebase-admin/firestore';
import {
  generatePersonalApiKey,
  hashApiKey,
  timingSafeEqualHex
} from '../security/apiKeyHasher.js';

interface ApiKeyIndexRecord {
  uid: string;
  keyId: string;
  keyHash: string;
  scopes: ApiKeyScope[];
  active: boolean;
  expiresAt: string | null;
}

/**
 * Input: db - Firestore Admin instance, uid - Owner UID, name - Human label, scopes - Granted scopes, expiresInDays - Optional lifetime.
 * Output: CreatedApiKeyResult containing safe metadata and the one-time plaintext key.
 * Goal: Mint a cryptographically secure personal API key for AI agents or third-party integrations, storing only its SHA-256 hash.
 */
export async function createPersonalApiKey(
  db: Firestore,
  uid: string,
  name: string,
  scopes: ApiKeyScope[],
  expiresInDays: number | null
): Promise<CreatedApiKeyResult> {
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt =
    expiresInDays !== null
      ? new Date(now.getTime() + expiresInDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  const { plaintextKey, keyHash, displayPrefix } = generatePersonalApiKey();
  const keyDocRef = db.collection('users').doc(uid).collection('apiKeys').doc();

  const metadata: ApiKeyMetadata = {
    id: keyDocRef.id,
    name,
    prefix: displayPrefix,
    scopes,
    createdAt: nowIso,
    lastUsedAt: null,
    expiresAt,
    revokedAt: null
  };

  const indexRecord: ApiKeyIndexRecord = {
    uid,
    keyId: keyDocRef.id,
    keyHash,
    scopes,
    active: true,
    expiresAt
  };

  const batch = db.batch();
  batch.set(keyDocRef, { ...metadata, keyHash });
  batch.set(db.collection('apiKeysIndex').doc(keyHash), indexRecord);
  await batch.commit();

  return { metadata, plaintextKey };
}

/**
 * Input: db - Firestore Admin instance, uid - Owner UID.
 * Output: Array of ApiKeyMetadata without any hash or secret material.
 * Goal: Display the user's existing API keys in settings so they can audit or revoke them.
 */
export async function listPersonalApiKeys(
  db: Firestore,
  uid: string
): Promise<ApiKeyMetadata[]> {
  const snapshot = await db.collection('users').doc(uid).collection('apiKeys').get();
  return snapshot.docs.map((doc) => {
    const data = doc.data() as ApiKeyMetadata & { keyHash?: string };
    return {
      id: doc.id,
      name: data.name,
      prefix: data.prefix,
      scopes: data.scopes,
      createdAt: data.createdAt,
      lastUsedAt: data.lastUsedAt ?? null,
      expiresAt: data.expiresAt ?? null,
      revokedAt: data.revokedAt ?? null
    };
  });
}

/**
 * Input: db - Firestore Admin instance, uid - Owner UID, keyId - Key document ID.
 * Output: True if the key existed and was revoked, false otherwise.
 * Goal: Immediately revoke a personal API key and delete its server-side lookup index entry.
 */
export async function revokePersonalApiKey(
  db: Firestore,
  uid: string,
  keyId: string
): Promise<boolean> {
  const keyDocRef = db.collection('users').doc(uid).collection('apiKeys').doc(keyId);
  const snapshot = await keyDocRef.get();
  if (!snapshot.exists) {
    return false;
  }

  const data = snapshot.data() as { keyHash?: string };
  const nowIso = new Date().toISOString();

  const batch = db.batch();
  batch.update(keyDocRef, { revokedAt: nowIso });
  if (data.keyHash) {
    batch.delete(db.collection('apiKeysIndex').doc(data.keyHash));
  }
  await batch.commit();
  return true;
}

/**
 * Input: db - Firestore Admin instance, plaintextKey - Candidate API key presented in request header.
 * Output: Verified principal identity and scopes, or null if invalid, expired, or revoked.
 * Goal: Authenticate external API/AI requests securely in O(1) using SHA-256 and constant-time hash comparison.
 */
export async function verifyPersonalApiKeyInDb(
  db: Firestore,
  plaintextKey: string
): Promise<{ uid: string; keyId: string; scopes: ApiKeyScope[] } | null> {
  const computedHash = hashApiKey(plaintextKey);
  const indexDoc = await db.collection('apiKeysIndex').doc(computedHash).get();
  if (!indexDoc.exists) {
    return null;
  }

  const record = indexDoc.data() as ApiKeyIndexRecord;
  if (!record.active || !timingSafeEqualHex(record.keyHash, computedHash)) {
    return null;
  }

  if (record.expiresAt && Date.parse(record.expiresAt) < Date.now()) {
    return null;
  }

  await db
    .collection('users')
    .doc(record.uid)
    .collection('apiKeys')
    .doc(record.keyId)
    .update({ lastUsedAt: new Date().toISOString() })
    .catch(() => undefined);

  return {
    uid: record.uid,
    keyId: record.keyId,
    scopes: record.scopes
  };
}
