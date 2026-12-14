import type {
  ApiKeyMetadata,
  ApiKeyScope,
  CalendarConnectionStatus,
  CalendarSyncSummary,
  CreatedApiKeyResult,
  Task
} from '@tasking/shared';
import { firebaseServices } from '../config/firebase';
import { runBidirectionalBrowserCalendarSync } from './googleCalendarBrowserSync';
import { readLocalCollection, writeLocalCollection } from './localStoreAdapter';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1';

let cachedCloudFunctionsStatus: boolean | null = null;

/**
 * Input: None.
 * Output: True when Cloud Functions Gen 2 REST API (`/api/v1/health`) is live, false when running on Spark plan.
 * Goal: Seamlessly route between Cloud Functions backend and direct client-side Google Calendar API without 404 errors.
 */
export async function isCloudFunctionsApiAvailable(): Promise<boolean> {
  if (!firebaseServices.isConfigured) {
    return false;
  }
  if (cachedCloudFunctionsStatus !== null) {
    return cachedCloudFunctionsStatus;
  }
  try {
    const response = await fetch(`${API_BASE_URL}/health`, { method: 'GET' });
    if (!response.ok) {
      cachedCloudFunctionsStatus = false;
      return false;
    }
    const contentType = response.headers.get('content-type') ?? '';
    cachedCloudFunctionsStatus = contentType.includes('application/json');
    return cachedCloudFunctionsStatus;
  } catch {
    cachedCloudFunctionsStatus = false;
    return false;
  }
}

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
 * Goal: Fetch personal API keys from Cloud Functions when deployed, or local store in dev mode.
 */
export async function fetchPersonalApiKeys(uid: string): Promise<ApiKeyMetadata[]> {
  if (await isCloudFunctionsApiAvailable()) {
    const data = await authorizedFetch<{ apiKeys: ApiKeyMetadata[] }>('/api-keys');
    return data.apiKeys;
  }
  return readLocalCollection<ApiKeyMetadata>(uid, 'apiKeys');
}

/**
 * Input: uid - Active user ID, name - Key label, scopes - Granted scopes, expiresInDays - Optional validity.
 * Output: CreatedApiKeyResult containing one-time plaintext key and metadata.
 * Goal: Mint a scoped personal API key via Cloud Functions (or local dev simulation when offline).
 */
export async function mintPersonalApiKey(
  uid: string,
  name: string,
  scopes: ApiKeyScope[],
  expiresInDays: number | null
): Promise<CreatedApiKeyResult> {
  if (await isCloudFunctionsApiAvailable()) {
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
  if (await isCloudFunctionsApiAvailable()) {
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
 * Input: hasGoogleAccessToken - Whether a live Google Calendar OAuth token is active in session.
 * Output: Current Google Calendar connection status.
 * Goal: Display accurate Calendar sync mode (Cloud Functions server sync vs direct OAuth browser sync).
 */
export async function fetchCalendarStatus(
  hasGoogleAccessToken: boolean = false
): Promise<CalendarConnectionStatus> {
  if (await isCloudFunctionsApiAvailable()) {
    const data = await authorizedFetch<{ calendar: CalendarConnectionStatus }>('/calendar/status');
    return data.calendar;
  }
  return {
    connected: hasGoogleAccessToken,
    calendarId: null,
    calendarSummary: 'TasKing (synchronisation Google OAuth directe)',
    useDedicatedCalendar: true,
    bidirectionalSyncEnabled: true,
    lastSyncedAt: null
  };
}

/**
 * Input: uid, tasks, requestGoogleCalendarAccessToken, options.
 * Output: CalendarSyncSummary of pushed, pulled, and deleted events.
 * Goal: Run bidirectional Google Calendar sync cleanly via Cloud Functions if deployed, or directly via Google Calendar API v3 on Spark plan.
 */
export async function triggerCalendarSync(
  uid: string,
  tasks: readonly Task[],
  requestGoogleCalendarAccessToken: () => Promise<string | null>,
  useDedicatedCalendar: boolean = true,
  bidirectionalSyncEnabled: boolean = true
): Promise<{ summary: CalendarSyncSummary; calendarSummary: string }> {
  if (await isCloudFunctionsApiAvailable()) {
    const data = await authorizedFetch<{ summary: CalendarSyncSummary }>('/calendar/sync', {
      method: 'POST'
    });
    return { summary: data.summary, calendarSummary: 'TasKing' };
  }

  if (!firebaseServices.isConfigured) {
    return {
      summary: {
        pushedToCalendar: 0,
        pulledFromCalendar: 0,
        deletedFromCalendar: 0,
        errors: 0,
        syncedAt: new Date().toISOString()
      },
      calendarSummary: 'TasKing (mode démo local)'
    };
  }

  const accessToken = await requestGoogleCalendarAccessToken();
  if (!accessToken) {
    throw new Error(
      "Autorisation Google Calendar requise. Veuillez accepter l'accès à Google Calendar dans la fenêtre Google."
    );
  }

  const result = await runBidirectionalBrowserCalendarSync(uid, tasks, accessToken, {
    useDedicatedCalendar,
    dedicatedCalendarName: 'TasKing',
    bidirectionalSyncEnabled
  });

  return { summary: result.summary, calendarSummary: result.calendarSummary };
}
