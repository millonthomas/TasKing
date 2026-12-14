import { createApiKeySchema } from '@tasking/shared';
import { Router } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { requireFirebaseJwtOnly } from '../security/authMiddleware.js';
import {
  createPersonalApiKey,
  listPersonalApiKeys,
  revokePersonalApiKey
} from '../services/apiKeyService.js';

/**
 * Input: db - Firestore Admin instance.
 * Output: Express Router serving `/api/v1/api-keys` (strictly restricted to Firebase JWT callers).
 * Goal: Allow authenticated users to mint, audit, and revoke personal API keys for AI agents and external apps.
 */
export function createApiKeysRouter(db: Firestore): Router {
  const router = Router();
  router.use(requireFirebaseJwtOnly);

  router.get('/', async (req, res, next) => {
    try {
      const keys = await listPersonalApiKeys(db, req.principal!.uid);
      res.status(200).json({ apiKeys: keys });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const parsed = createApiKeySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'validation_error',
          message: 'Invalid API key creation payload.',
          details: parsed.error.flatten()
        });
        return;
      }

      const result = await createPersonalApiKey(
        db,
        req.principal!.uid,
        parsed.data.name,
        parsed.data.scopes,
        parsed.data.expiresInDays ?? 90
      );

      res.status(201).json({
        apiKey: result.metadata,
        plaintextKey: result.plaintextKey,
        warning: 'Store this key securely now. It will never be shown again.'
      });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:keyId', async (req, res, next) => {
    try {
      const revoked = await revokePersonalApiKey(db, req.principal!.uid, String(req.params.keyId));
      if (!revoked) {
        res.status(404).json({ error: 'not_found', message: 'API key not found.' });
        return;
      }
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
