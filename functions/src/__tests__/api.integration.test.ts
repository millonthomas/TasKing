import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTasKingApiApp } from '../app.js';
import type { SecurityRuntimeConfig } from '../config/securityConfig.js';
import { verifyPersonalApiKeyInDb } from '../services/apiKeyService.js';
import type { GoogleCalendarGateway } from '../services/googleCalendarClient.js';
import { createInMemoryFirestore } from './inMemoryFirestore.js';

const ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');

function setupTestServer() {
  const { db, store } = createInMemoryFirestore();
  const syncedEvents = new Map<string, { summary: string; etag: string; taskId: string }>();

  const fakeGateway: GoogleCalendarGateway = {
    async exchangeAuthCodeForRefreshToken(authCode) {
      if (authCode === 'valid-oauth-code-12345') {
        return 'refresh_token_secret_abc';
      }
      throw new Error('Invalid code');
    },
    async ensureDedicatedCalendar(_refreshToken, calendarName) {
      return `cal_${calendarName.toLowerCase()}`;
    },
    async upsertEvent(_refreshToken, _calendarId, existingEventId, payload) {
      const eventId = existingEventId ?? `evt_${syncedEvents.size + 1}`;
      const etag = `"etag_${Date.now()}"`;
      syncedEvents.set(eventId, {
        summary: payload.summary,
        etag,
        taskId: payload.extendedProperties.private.taskingTaskId
      });
      return { eventId, etag };
    },
    async deleteEvent(_refreshToken, _calendarId, eventId) {
      syncedEvents.delete(eventId);
    },
    async listIncrementalEvents() {
      const items = [...syncedEvents.entries()].map(([id, evt]) => ({
        id,
        etag: '"etag_modified_in_gcal"',
        summary: '[Deadline] Rapport modifié depuis Google Calendar',
        start: { dateTime: '2026-12-22T14:00:00.000Z' },
        end: { dateTime: '2026-12-22T16:00:00.000Z' },
        extendedProperties: { private: { taskingTaskId: evt.taskId } }
      }));
      return { events: items, nextSyncToken: 'sync_token_v2' };
    }
  };

  const securityConfig: SecurityRuntimeConfig = {
    tokenEncryptionKeyHex: ENCRYPTION_KEY,
    googleOAuthClientId: 'test-client',
    googleOAuthClientSecret: 'test-secret',
    googleOAuthRedirectUri: 'postmessage',
    allowedOrigins: ['http://localhost:5173'],
    rateLimitMaxRequests: 100,
    rateLimitWindowMs: 60000
  };

  const app = createTasKingApiApp({
    db,
    securityConfig,
    authVerifiers: {
      verifyFirebaseIdToken: async (token) => {
        if (token === 'jwt-alice') return { uid: 'user-alice', email: 'alice@example.com' };
        if (token === 'jwt-bob') return { uid: 'user-bob', email: 'bob@example.com' };
        throw new Error('Invalid JWT');
      },
      verifyPersonalApiKey: (key) => verifyPersonalApiKeyInDb(db, key)
    },
    calendarGateway: fakeGateway
  });

  return { app, store, syncedEvents };
}

describe('TasKing REST API integration & security', () => {
  it('serves health and OpenAPI 3.1 contract publicly and blocks unauthenticated requests', async () => {
    const { app } = setupTestServer();

    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const openapi = await request(app).get('/api/v1/openapi.json');
    expect(openapi.status).toBe(200);
    expect(openapi.body.openapi).toBe('3.1.0');

    const unauth = await request(app).get('/api/v1/tasks');
    expect(unauth.status).toBe(401);
  });

  it('enforces strict user isolation across accounts and full CRUD for categories, tasks, and widgets', async () => {
    const { app } = setupTestServer();

    const catRes = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', 'Bearer jwt-alice')
      .send({ name: 'Travail', color: '#4F46E5', icon: 'work', order: 0 });
    expect(catRes.status).toBe(201);
    const categoryId = catRes.body.category.id;

    const taskRes = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', 'Bearer jwt-alice')
      .send({
        title: 'Préparer soutenance',
        type: 'deadline',
        categoryId,
        priority: 'high',
        deadlineAt: '2026-12-20T18:00:00.000Z',
        hasDeadlineTime: true,
        estimatedDurationMinutes: 120,
        subtasks: [
          { id: 's1', title: 'Slides', isCompleted: true, order: 0 },
          { id: 's2', title: 'Démo', isCompleted: false, order: 1 }
        ]
      });
    expect(taskRes.status).toBe(201);
    expect(taskRes.body.task.completionPercentage).toBe(50);
    expect(taskRes.body.task.status).toBe('in_progress');
    const taskId = taskRes.body.task.id;

    // Bob must NOT see Alice's task
    const bobList = await request(app)
      .get('/api/v1/tasks')
      .set('Authorization', 'Bearer jwt-bob');
    expect(bobList.status).toBe(200);
    expect(bobList.body.tasks).toHaveLength(0);

    const bobGet = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', 'Bearer jwt-bob');
    expect(bobGet.status).toBe(404);

    // Widget configuration and resolved tasks
    const widgetRes = await request(app)
      .post('/api/v1/widgets')
      .set('Authorization', 'Bearer jwt-alice')
      .send({
        name: 'Mon Widget Travail',
        selectedCategoryIds: [categoryId],
        groupBy: 'category'
      });
    expect(widgetRes.status).toBe(201);
    const widgetId = widgetRes.body.widget.id;

    const resolvedRes = await request(app)
      .get(`/api/v1/widgets/${widgetId}/resolved-tasks`)
      .set('Authorization', 'Bearer jwt-alice');
    expect(resolvedRes.status).toBe(200);
    expect(resolvedRes.body.totalCount).toBe(1);
    expect(resolvedRes.body.groups[0].groupLabel).toBe('Travail');
  });

  it('supports scoped Personal API Keys for AI agents, enforces scope checks, and revokes immediately', async () => {
    const { app } = setupTestServer();

    const keyCreate = await request(app)
      .post('/api/v1/api-keys')
      .set('Authorization', 'Bearer jwt-alice')
      .send({ name: 'Gemini Agent', scopes: ['tasks:read', 'tasks:write'], expiresInDays: 30 });
    expect(keyCreate.status).toBe(201);
    const apiKey = keyCreate.body.plaintextKey as string;
    const keyId = keyCreate.body.apiKey.id as string;
    expect(apiKey.startsWith('tk_live_')).toBe(true);

    // AI agent creates a recurring task using X-API-Key
    const aiCreate = await request(app)
      .post('/api/v1/tasks')
      .set('X-API-Key', apiKey)
      .send({
        title: 'Réviser vocabulaire',
        type: 'flexible',
        isRecurring: true,
        recurrenceRule: { frequency: 'daily', interval: 1 },
        personalGoalDate: '2026-12-15T08:00:00.000Z'
      });
    expect(aiCreate.status).toBe(201);
    const recTaskId = aiCreate.body.task.id as string;

    // Completing recurring task bumps streak and keeps it active
    const completeRes = await request(app)
      .post(`/api/v1/tasks/${recTaskId}/complete`)
      .set('X-API-Key', apiKey);
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.task.streakCount).toBe(1);
    expect(completeRes.body.task.isCompleted).toBe(false);

    // API key without categories:write scope is forbidden
    const forbiddenCat = await request(app)
      .post('/api/v1/categories')
      .set('X-API-Key', apiKey)
      .send({ name: 'Forbidden', color: '#000000' });
    expect(forbiddenCat.status).toBe(403);

    // API key cannot manage API keys or calendar tokens
    const forbiddenKeys = await request(app)
      .get('/api/v1/api-keys')
      .set('X-API-Key', apiKey);
    expect(forbiddenKeys.status).toBe(403);

    // Revoke key and verify immediate 401 rejection
    const revokeRes = await request(app)
      .delete(`/api/v1/api-keys/${keyId}`)
      .set('Authorization', 'Bearer jwt-alice');
    expect(revokeRes.status).toBe(204);

    const afterRevoke = await request(app).get('/api/v1/tasks').set('X-API-Key', apiKey);
    expect(afterRevoke.status).toBe(401);
  });

  it('encrypts Google Calendar tokens at rest and executes bidirectional sync cleanly', async () => {
    const { app, store, syncedEvents } = setupTestServer();

    const connectRes = await request(app)
      .post('/api/v1/calendar/connect')
      .set('Authorization', 'Bearer jwt-alice')
      .send({
        authCode: 'valid-oauth-code-12345',
        useDedicatedCalendar: true,
        dedicatedCalendarName: 'TasKing',
        bidirectionalSyncEnabled: true
      });
    expect(connectRes.status).toBe(200);
    expect(connectRes.body.calendar.calendarId).toBe('cal_tasking');

    // Verify refresh token is NOT stored in plaintext
    const storedPrivate = JSON.stringify(store.get('users/user-alice/private/calendarTokens'));
    expect(storedPrivate).not.toContain('refresh_token_secret_abc');

    // Creating a deadline task automatically pushes to Google Calendar
    const taskRes = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', 'Bearer jwt-alice')
      .send({
        title: 'Rapport initial',
        type: 'deadline',
        deadlineAt: '2026-12-20T18:00:00.000Z'
      });
    expect(taskRes.status).toBe(201);
    expect(syncedEvents.size).toBe(1);

    // Bidirectional sync pulls modified title & date from Google Calendar
    const syncRes = await request(app)
      .post('/api/v1/calendar/sync')
      .set('Authorization', 'Bearer jwt-alice');
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.summary.pulledFromCalendar).toBe(1);

    const refreshed = await request(app)
      .get(`/api/v1/tasks/${taskRes.body.task.id}`)
      .set('Authorization', 'Bearer jwt-alice');
    expect(refreshed.body.task.title).toBe('Rapport modifié depuis Google Calendar');
  });
});
