import { z } from 'zod';

export const apiKeyScopeSchema = z.enum([
  'tasks:read',
  'tasks:write',
  'categories:read',
  'categories:write',
  'widgets:read',
  'widgets:write'
]);

export const createApiKeySchema = z
  .object({
    name: z.string().trim().min(1, 'API key name is required').max(80),
    scopes: z.array(apiKeyScopeSchema).min(1, 'At least one scope is required').max(6),
    expiresInDays: z.number().int().min(1).max(365).nullable().optional().default(90)
  })
  .strict();
