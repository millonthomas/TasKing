import type { ApiKeyScope } from '@tasking/shared';
import type { NextFunction, Request, Response } from 'express';
import { API_KEY_PREFIX } from './apiKeyHasher.js';

export interface AuthenticatedPrincipal {
  uid: string;
  authMethod: 'firebase_jwt' | 'api_key';
  scopes: ApiKeyScope[] | ['*'];
  email?: string;
  apiKeyId?: string;
}

export interface AuthVerifierDependencies {
  verifyFirebaseIdToken: (idToken: string) => Promise<{ uid: string; email?: string }>;
  verifyPersonalApiKey: (
    plaintextKey: string
  ) => Promise<{ uid: string; keyId: string; scopes: ApiKeyScope[] } | null>;
}

declare global {
  namespace Express {
    interface Request {
      principal?: AuthenticatedPrincipal;
    }
  }
}

/**
 * Input: deps - Verifier functions for Firebase JWT and Personal API Keys.
 * Output: Express middleware populating req.principal or returning HTTP 401.
 * Goal: Enforce strict dual authentication (Firebase Bearer JWT or X-API-Key) on every protected API endpoint.
 */
export function createAuthMiddleware(deps: AuthVerifierDependencies) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const apiKeyHeader = req.header('x-api-key')?.trim();
      const authHeader = req.header('authorization')?.trim();

      let candidateApiKey: string | null = apiKeyHeader || null;
      let candidateBearerToken: string | null = null;

      if (authHeader?.toLowerCase().startsWith('bearer ')) {
        const tokenValue = authHeader.slice(7).trim();
        if (tokenValue.startsWith(API_KEY_PREFIX)) {
          candidateApiKey = tokenValue;
        } else if (tokenValue.length > 0) {
          candidateBearerToken = tokenValue;
        }
      }

      if (candidateApiKey) {
        const apiKeyRecord = await deps.verifyPersonalApiKey(candidateApiKey);
        if (!apiKeyRecord) {
          res.status(401).json({ error: 'unauthorized', message: 'Invalid or revoked API key.' });
          return;
        }
        req.principal = {
          uid: apiKeyRecord.uid,
          authMethod: 'api_key',
          scopes: apiKeyRecord.scopes,
          apiKeyId: apiKeyRecord.keyId
        };
        next();
        return;
      }

      if (candidateBearerToken) {
        const decoded = await deps.verifyFirebaseIdToken(candidateBearerToken);
        req.principal = {
          uid: decoded.uid,
          authMethod: 'firebase_jwt',
          scopes: ['*'],
          email: decoded.email
        };
        next();
        return;
      }

      res.status(401).json({
        error: 'unauthorized',
        message: 'Authentication required via Bearer Firebase token or X-API-Key.'
      });
    } catch {
      res.status(401).json({
        error: 'unauthorized',
        message: 'Invalid or expired authentication credentials.'
      });
    }
  };
}

/**
 * Input: requiredScope - Granular ApiKeyScope required for the route.
 * Output: Express middleware enforcing least-privilege scope checks for API key callers.
 * Goal: Ensure API keys can only access endpoints explicitly granted in their scopes.
 */
export function requireScope(requiredScope: ApiKeyScope) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const principal = req.principal;
    if (!principal) {
      res.status(401).json({ error: 'unauthorized', message: 'Missing authenticated principal.' });
      return;
    }
    if (principal.authMethod === 'firebase_jwt') {
      next();
      return;
    }
    if (!principal.scopes.includes(requiredScope as never)) {
      res.status(403).json({
        error: 'insufficient_scope',
        message: `This API key lacks required scope: ${requiredScope}`
      });
      return;
    }
    next();
  };
}

/**
 * Input: req, res, next - Express handler parameters.
 * Output: Passes through only when authenticated via Firebase ID Token; otherwise HTTP 403.
 * Goal: Block personal API keys from managing other API keys or OAuth Calendar tokens.
 */
export function requireFirebaseJwtOnly(req: Request, res: Response, next: NextFunction): void {
  if (!req.principal || req.principal.authMethod !== 'firebase_jwt') {
    res.status(403).json({
      error: 'forbidden',
      message: 'This operation requires interactive Firebase Google authentication.'
    });
    return;
  }
  next();
}
