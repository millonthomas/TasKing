import type {
  ApiKeyMetadata,
  ApiKeyScope,
  CalendarConnectionStatus,
  CalendarSyncSummary,
  CreatedApiKeyResult
} from '@tasking/shared';
import { firebaseServices } from '../config/firebase';
import { readLocalCollection, writeLocalCollection } from './localStoreAdapter';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1';

/**
 * Input: None.
 * Output: Current Firebase ID Token string or null if running in local demo mode.
 * Goal: Attach verified Bearer credentials to all privileged REST API requests.
 */
async function getBearerToken(): Promise<string | null> {
  if (!firebaseServices.auth?.currentUser) {
    return null;
  }
  return firebaseServices.auth.currentUser.getIdToken();
}

/**
 * Input: path - API endpoint relative path, options - Fetch RequestInit.
 * Output: Parsed JSON response.
 * Goal: Execute authenticated HTTPS API requests with consistent error handling.
 */
async function authorizedFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getBearerToken();
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(errorBody.message ?? `Erreur API (${response.status})`);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/**
 * Input: uid - Active user ID.
 * Output: Array of non-sensitive ApiKeyMetadata.
 * Goal: Fetch the user's personal API keys (via REST API in cloud mode, or local simulation in offline demo mode).
 */
export async function fetchPersonalApiKeys(uid: string): Promise<ApiKeyMetadata[]> {
  if (firebaseServices.isConfigured) {
    const data = await authorizedFetch<{ apiKeys: ApiKeyMetadata[] }>('/api-keys');
    return data.apiKeys;
  }
  return readLocalCollection<ApiKeyMetadata>(uid, 'apiKeys');
}

/**
 * Input: uid - Active user ID, name - Key label, scopes - Granted scopes, expiresInDays - Optional validity.
 * Output: CreatedApiKeyResult containing one-time plaintext key and metadata.
 * Goal: Mint a new scoped personal API key for AI assistants and external automations.
 */
export async function mintPersonalApiKey(
  uid: string,
  name: string,
  scopes: ApiKeyScope[],
  expiresInDays: number | null
): Promise<CreatedApiKeyResult> {
  if (firebaseServices.isConfigured) {
    const data = await authorizedFetch<{ apiKey: ApiKeyMetadata; plaintextKey: string }>(
      '/api-keys',
      {
        method: 'POST',
        body: JSON.stringify({ name, scopes, expiresInDays })
      }
    );
    return { metadata: data.apiKey, plaintextKey: data.plaintextKey };
  }

  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const hex = [...randomBytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const plaintextKey = `tk_live_${hex}`;
  const now = new Date();
  const metadata: ApiKeyMetadata = {
    id: crypto.randomUUID(),
    name,
    prefix: `${plaintextKey.slice(0, 14)}...`,
    scopes,
    createdAt: now.toISOString(),
    lastUsedAt: null,
    expiresAt: expiresInDays
      ? new Date(now.getTime() + expiresInDays * 86400000).toISOString()
      : null,
    revokedAt: null
  };
  const existing = readLocalCollection<ApiKeyMetadata>(uid, 'apiKeys');
  writeLocalCollection(uid, 'apiKeys', [metadata, ...existing]);
  return { metadata, plaintextKey };
}

/**
 * Input: uid - User ID, keyId - API key document ID.
 * Output: Promise resolved on revocation.
 * Goal: Immediately revoke an active personal API key.
 */
export async function revokeApiKeyById(uid: string, keyId: string): Promise<void> {
  if (firebaseServices.isConfigured) {
    await authorizedFetch<void>(`/api-keys/${keyId}`, { method: 'DELETE' });
    return;
  }
  const existing = readLocalCollection<ApiKeyMetadata>(uid, 'apiKeys');
  const next = existing.map((key) =>
    key.id === keyId ? { ...key, revokedAt: new Date().toISOString() } : key
  );
  writeLocalCollection(uid, 'apiKeys', next);
}

/**
 * Input: None.
 * Output: Current Google Calendar connection status.
 * Goal: Query whether Google Calendar sync is active and which calendar is targeted.
 */
export async function fetchCalendarStatus(): Promise<CalendarConnectionStatus> {
  if (firebaseServices.isConfigured) {
    const data = await authorizedFetch<{ calendar: CalendarConnectionStatus }>('/calendar/status');
    return data.calendar;
  }
  return {
    connected: false,
    calendarId: null,
    calendarSummary: 'TasKing (mode local)',
    useDedicatedCalendar: true,
    bidirectionalSyncEnabled: true,
    lastSyncedAt: null
  };
}

/**
 * Input: None.
 * Output: CalendarSyncSummary of pushed and pulled items.
 * Goal: Trigger an immediate bidirectional synchronization with Google Calendar.
 */
export async function triggerCalendarSync(): Promise<CalendarSyncSummary> {
  if (firebaseServices.isConfigured) {
    const data = await authorizedFetch<{ summary: CalendarSyncSummary }>('/calendar/sync', {
      method: 'POST'
    });
    return data.summary;
  }
  return {
    pushedToCalendar: 0,
    pulledFromCalendar: 0,
    deletedFromCalendar: 0,
    errors: 0,
    syncedAt: new Date().toISOString()
  };
}
