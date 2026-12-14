export type ApiKeyScope =
  | 'tasks:read'
  | 'tasks:write'
  | 'categories:read'
  | 'categories:write'
  | 'widgets:read'
  | 'widgets:write';

export interface ApiKeyMetadata {
  id: string;
  name: string;
  prefix: string;
  scopes: ApiKeyScope[];
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
}

export interface CreatedApiKeyResult {
  metadata: ApiKeyMetadata;
  plaintextKey: string;
}
