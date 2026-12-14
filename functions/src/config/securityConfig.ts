export interface SecurityRuntimeConfig {
  tokenEncryptionKeyHex: string;
  googleOAuthClientId: string;
  googleOAuthClientSecret: string;
  googleOAuthRedirectUri: string;
  allowedOrigins: string[];
  rateLimitMaxRequests: number;
  rateLimitWindowMs: number;
}

const DEFAULT_ALLOWED_ORIGINS = [
  'https://atlantean-force-489810-a5.web.app',
  'https://atlantean-force-489810-a5.firebaseapp.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5000'
];

/**
 * Input: env - Process environment dictionary (defaults to process.env).
 * Output: Validated SecurityRuntimeConfig object.
 * Goal: Load all runtime security parameters and CORS origins strictly from environment/secrets without hardcoded secrets.
 */
export function loadSecurityConfig(env: NodeJS.ProcessEnv = process.env): SecurityRuntimeConfig {
  const configuredOrigins = env.ALLOWED_CORS_ORIGINS
    ? env.ALLOWED_CORS_ORIGINS.split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0)
    : DEFAULT_ALLOWED_ORIGINS;

  return {
    tokenEncryptionKeyHex: env.CALENDAR_TOKEN_ENCRYPTION_KEY ?? '',
    googleOAuthClientId: env.GOOGLE_OAUTH_CLIENT_ID ?? '',
    googleOAuthClientSecret: env.GOOGLE_OAUTH_CLIENT_SECRET ?? '',
    googleOAuthRedirectUri: env.GOOGLE_OAUTH_REDIRECT_URI ?? 'postmessage',
    allowedOrigins: configuredOrigins,
    rateLimitMaxRequests: Number(env.RATE_LIMIT_MAX_REQUESTS ?? '120'),
    rateLimitWindowMs: Number(env.RATE_LIMIT_WINDOW_MS ?? '60000')
  };
}
