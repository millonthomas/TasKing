import type { GoogleCalendarEventPayload } from '@tasking/shared';
import { google, type calendar_v3 } from 'googleapis';
import type { SecurityRuntimeConfig } from '../config/securityConfig.js';

export interface CalendarEventResult {
  eventId: string;
  etag: string | null;
}

export interface IncrementalCalendarChanges {
  events: calendar_v3.Schema$Event[];
  nextSyncToken: string | null;
}

export interface GoogleCalendarGateway {
  exchangeAuthCodeForRefreshToken(authCode: string): Promise<string>;
  ensureDedicatedCalendar(refreshToken: string, calendarName: string): Promise<string>;
  upsertEvent(
    refreshToken: string,
    calendarId: string,
    existingEventId: string | null,
    payload: GoogleCalendarEventPayload
  ): Promise<CalendarEventResult>;
  deleteEvent(refreshToken: string, calendarId: string, eventId: string): Promise<void>;
  listIncrementalEvents(
    refreshToken: string,
    calendarId: string,
    syncToken: string | null
  ): Promise<IncrementalCalendarChanges>;
}

/**
 * Input: config - Security runtime configuration with OAuth client credentials.
 * Output: GoogleCalendarGateway implementation backed by official googleapis SDK.
 * Goal: Isolate all Google Calendar API v3 network operations behind a mockable, secure gateway.
 */
export function createGoogleCalendarGateway(config: SecurityRuntimeConfig): GoogleCalendarGateway {
  function createOAuthClient(refreshToken?: string) {
    const client = new google.auth.OAuth2(
      config.googleOAuthClientId,
      config.googleOAuthClientSecret,
      config.googleOAuthRedirectUri
    );
    if (refreshToken) {
      client.setCredentials({ refresh_token: refreshToken });
    }
    return client;
  }

  return {
    async exchangeAuthCodeForRefreshToken(authCode: string): Promise<string> {
      const oauthClient = createOAuthClient();
      const { tokens } = await oauthClient.getToken(authCode);
      if (!tokens.refresh_token) {
        throw new Error('Google OAuth did not return a refresh_token. Prompt consent is required.');
      }
      return tokens.refresh_token;
    },

    async ensureDedicatedCalendar(refreshToken: string, calendarName: string): Promise<string> {
      const auth = createOAuthClient(refreshToken);
      const calendar = google.calendar({ version: 'v3', auth });
      const listResponse = await calendar.calendarList.list();
      const existing = listResponse.data.items?.find((item) => item.summary === calendarName);
      if (existing?.id) {
        return existing.id;
      }

      const created = await calendar.calendars.insert({
        requestBody: {
          summary: calendarName,
          description: 'Calendrier dédié automatiquement synchronisé avec TasKing',
          timeZone: 'Europe/Paris'
        }
      });

      if (!created.data.id) {
        throw new Error('Failed to create dedicated TasKing calendar');
      }
      return created.data.id;
    },

    async upsertEvent(
      refreshToken: string,
      calendarId: string,
      existingEventId: string | null,
      payload: GoogleCalendarEventPayload
    ): Promise<CalendarEventResult> {
      const auth = createOAuthClient(refreshToken);
      const calendar = google.calendar({ version: 'v3', auth });

      if (existingEventId) {
        try {
          const updated = await calendar.events.patch({
            calendarId,
            eventId: existingEventId,
            requestBody: payload
          });
          return { eventId: updated.data.id ?? existingEventId, etag: updated.data.etag ?? null };
        } catch {
          // If the event was deleted externally in Google Calendar, re-create cleanly.
        }
      }

      const created = await calendar.events.insert({
        calendarId,
        requestBody: payload
      });
      if (!created.data.id) {
        throw new Error('Google Calendar event creation returned no ID');
      }
      return { eventId: created.data.id, etag: created.data.etag ?? null };
    },

    async deleteEvent(refreshToken: string, calendarId: string, eventId: string): Promise<void> {
      const auth = createOAuthClient(refreshToken);
      const calendar = google.calendar({ version: 'v3', auth });
      try {
        await calendar.events.delete({ calendarId, eventId });
      } catch {
        // Ignore 404/410 when event was already removed in Google Calendar.
      }
    },

    async listIncrementalEvents(
      refreshToken: string,
      calendarId: string,
      syncToken: string | null
    ): Promise<IncrementalCalendarChanges> {
      const auth = createOAuthClient(refreshToken);
      const calendar = google.calendar({ version: 'v3', auth });

      const response = await calendar.events.list({
        calendarId,
        syncToken: syncToken ?? undefined,
        singleEvents: false,
        showDeleted: true,
        maxResults: 250
      });

      return {
        events: response.data.items ?? [],
        nextSyncToken: response.data.nextSyncToken ?? syncToken
      };
    }
  };
}
