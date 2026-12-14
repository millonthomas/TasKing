import {
  mapTaskToGoogleCalendarEvent,
  stripCalendarSummaryPrefixes,
  type CalendarSyncSummary,
  type GoogleCalendarEventPayload,
  type Task
} from '@tasking/shared';
import { saveTask } from './taskRepository';

const GOOGLE_CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';

interface CalendarListResponse {
  items?: Array<{ id?: string; summary?: string }>;
}

interface CalendarEventResponse {
  id?: string;
  etag?: string;
  status?: string;
  summary?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  extendedProperties?: {
    private?: {
      taskingTaskId?: string;
    };
  };
}

interface CalendarEventsListResponse {
  items?: CalendarEventResponse[];
}

export interface BrowserCalendarSyncOptions {
  useDedicatedCalendar: boolean;
  dedicatedCalendarName: string;
  bidirectionalSyncEnabled: boolean;
  fetchImpl?: typeof fetch;
}

/**
 * Input: accessToken - User OAuth access token, url - Google Calendar v3 endpoint, init - Fetch options, fetchImpl - Injectable fetch.
 * Output: Parsed JSON response (or undefined for 204).
 * Goal: Execute authenticated HTTPS calls to the official Google Calendar REST API v3 with explicit error reporting.
 */
async function googleCalendarFetch<T>(
  accessToken: string,
  url: string,
  init: RequestInit = {},
  fetchImpl: typeof fetch = fetch
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetchImpl(url, { ...init, headers });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
    const message = body.error?.message ?? `Google Calendar API (${response.status})`;
    throw new Error(message);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/**
 * Input: accessToken - OAuth token, calendarName - Dedicated calendar label (default 'TasKing'), fetchImpl - Injectable fetch.
 * Output: Target Google Calendar ID and summary.
 * Goal: Reuse or automatically create the dedicated "TasKing" calendar in the signed-in Google account.
 */
export async function ensureDedicatedCalendarInBrowser(
  accessToken: string,
  calendarName: string = 'TasKing',
  fetchImpl: typeof fetch = fetch
): Promise<{ calendarId: string; calendarSummary: string }> {
  const list = await googleCalendarFetch<CalendarListResponse>(
    accessToken,
    `${GOOGLE_CALENDAR_API_BASE}/users/me/calendarList`,
    { method: 'GET' },
    fetchImpl
  );
  const existing = list.items?.find((item) => item.summary === calendarName && item.id);
  if (existing?.id) {
    return { calendarId: existing.id, calendarSummary: calendarName };
  }

  const created = await googleCalendarFetch<{ id?: string }>(
    accessToken,
    `${GOOGLE_CALENDAR_API_BASE}/calendars`,
    {
      method: 'POST',
      body: JSON.stringify({
        summary: calendarName,
        description: 'Calendrier dédié synchronisé automatiquement avec TasKing',
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris'
      })
    },
    fetchImpl
  );

  if (!created.id) {
    throw new Error('Impossible de créer le sous-calendrier TasKing dans Google Calendar.');
  }
  return { calendarId: created.id, calendarSummary: calendarName };
}

/**
 * Input: accessToken, calendarId, existingEventId, payload, fetchImpl.
 * Output: Created or updated Google Calendar event ID and ETag.
 * Goal: Push a single TasKing task event to Google Calendar, recreating gracefully if removed externally.
 */
export async function upsertCalendarEventInBrowser(
  accessToken: string,
  calendarId: string,
  existingEventId: string | null,
  payload: GoogleCalendarEventPayload,
  fetchImpl: typeof fetch = fetch
): Promise<{ eventId: string; etag: string | null }> {
  const encodedCalendarId = encodeURIComponent(calendarId);

  if (existingEventId) {
    try {
      const updated = await googleCalendarFetch<CalendarEventResponse>(
        accessToken,
        `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodedCalendarId}/events/${encodeURIComponent(existingEventId)}`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        fetchImpl
      );
      return { eventId: updated.id ?? existingEventId, etag: updated.etag ?? null };
    } catch {
      // Fallback to insert if event was deleted in Google Calendar.
    }
  }

  const created = await googleCalendarFetch<CalendarEventResponse>(
    accessToken,
    `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodedCalendarId}/events`,
    { method: 'POST', body: JSON.stringify(payload) },
    fetchImpl
  );
  if (!created.id) {
    throw new Error("La création de l'événement Google Calendar n'a renvoyé aucun identifiant.");
  }
  return { eventId: created.id, etag: created.etag ?? null };
}

/**
 * Input: accessToken, calendarId, eventId, fetchImpl.
 * Output: Promise resolved after deletion attempt.
 * Goal: Delete the mirrored Google Calendar event when a task is deleted or archived.
 */
export async function deleteCalendarEventInBrowser(
  accessToken: string,
  calendarId: string,
  eventId: string,
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  try {
    await googleCalendarFetch<void>(
      accessToken,
      `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { method: 'DELETE' },
      fetchImpl
    );
  } catch {
    // Ignore already-deleted events (404/410).
  }
}

/**
 * Input: uid, task, accessToken, useDedicatedCalendar, dedicatedCalendarName.
 * Output: Updated Task synced with Google Calendar, or original task if undated.
 * Goal: Automatically mirror an individual task write from Web to Google Calendar in real time.
 */
export async function syncSingleTaskInBrowser(
  uid: string,
  task: Task,
  accessToken: string,
  useDedicatedCalendar: boolean = true,
  dedicatedCalendarName: string = 'TasKing'
): Promise<Task> {
  const target = useDedicatedCalendar
    ? await ensureDedicatedCalendarInBrowser(accessToken, dedicatedCalendarName)
    : { calendarId: 'primary', calendarSummary: 'Calendrier principal' };

  const payload = mapTaskToGoogleCalendarEvent(task);
  if (!payload || task.status === 'archived') {
    if (task.calendarEventId) {
      await deleteCalendarEventInBrowser(
        accessToken,
        task.calendarId ?? target.calendarId,
        task.calendarEventId
      );
      return saveTask(uid, {
        ...task,
        calendarEventId: null,
        calendarEtag: null,
        calendarSyncStatus: 'not_applicable'
      });
    }
    return task;
  }

  const result = await upsertCalendarEventInBrowser(
    accessToken,
    target.calendarId,
    task.calendarEventId,
    payload
  );

  return saveTask(uid, {
    ...task,
    calendarEventId: result.eventId,
    calendarId: target.calendarId,
    calendarEtag: result.etag,
    calendarSyncStatus: 'synced',
    lastSyncSource: 'calendar'
  });
}

/**
 * Input: uid, tasks, accessToken, options.
 * Output: CalendarSyncSummary + resolved calendar metadata.
 * Goal: Perform full direct bidirectional sync (TasKing -> Google Calendar & Google Calendar -> TasKing) without requiring Cloud Functions.
 */
export async function runBidirectionalBrowserCalendarSync(
  uid: string,
  tasks: readonly Task[],
  accessToken: string,
  options: BrowserCalendarSyncOptions
): Promise<{ summary: CalendarSyncSummary; calendarId: string; calendarSummary: string }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const target = options.useDedicatedCalendar
    ? await ensureDedicatedCalendarInBrowser(accessToken, options.dedicatedCalendarName, fetchImpl)
    : { calendarId: 'primary', calendarSummary: 'Calendrier principal' };

  const summary: CalendarSyncSummary = {
    pushedToCalendar: 0,
    pulledFromCalendar: 0,
    deletedFromCalendar: 0,
    errors: 0,
    syncedAt: new Date().toISOString()
  };

  const latestTasksById = new Map<string, Task>(tasks.map((task) => [task.id, task]));

  // Phase 1: Push dated TasKing tasks that are pending/unsynced to Google Calendar
  for (const task of tasks) {
    if (task.status === 'archived') continue;
    const payload = mapTaskToGoogleCalendarEvent(task);
    if (!payload) continue;

    const needsPush =
      !task.calendarEventId ||
      task.calendarSyncStatus === 'pending' ||
      task.calendarSyncStatus === 'error';

    if (needsPush) {
      try {
        const result = await upsertCalendarEventInBrowser(
          accessToken,
          target.calendarId,
          task.calendarEventId,
          payload,
          fetchImpl
        );
        const updatedTask: Task = {
          ...task,
          calendarEventId: result.eventId,
          calendarId: target.calendarId,
          calendarEtag: result.etag,
          calendarSyncStatus: 'synced',
          lastSyncSource: 'calendar'
        };
        await saveTask(uid, updatedTask);
        latestTasksById.set(updatedTask.id, updatedTask);
        summary.pushedToCalendar += 1;
      } catch {
        summary.errors += 1;
      }
    }
  }

  // Phase 2: Pull changes made directly in Google Calendar back into TasKing (anti-loop via ETag)
  if (options.bidirectionalSyncEnabled) {
    const eventsResponse = await googleCalendarFetch<CalendarEventsListResponse>(
      accessToken,
      `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(target.calendarId)}/events?showDeleted=true&maxResults=250`,
      { method: 'GET' },
      fetchImpl
    );

    const tasksList = [...latestTasksById.values()];
    const tasksByEventId = new Map(
      tasksList.filter((t) => t.calendarEventId).map((t) => [t.calendarEventId!, t])
    );

    for (const event of eventsResponse.items ?? []) {
      if (!event.id) continue;
      const linkedTaskId = event.extendedProperties?.private?.taskingTaskId;
      const existingTask =
        tasksByEventId.get(event.id) ?? (linkedTaskId ? latestTasksById.get(linkedTaskId) : undefined);

      if (!existingTask) continue;
      if (event.etag && existingTask.calendarEtag === event.etag) continue;

      if (event.status === 'cancelled') {
        await saveTask(uid, {
          ...existingTask,
          calendarEventId: null,
          calendarEtag: null,
          calendarSyncStatus: 'not_applicable',
          lastSyncSource: 'calendar'
        });
        summary.deletedFromCalendar += 1;
        continue;
      }

      const nextTask: Task = {
        ...existingTask,
        calendarEtag: event.etag ?? null,
        calendarSyncStatus: 'synced',
        lastSyncSource: 'calendar'
      };

      if (event.summary) {
        const cleanTitle = stripCalendarSummaryPrefixes(event.summary);
        if (cleanTitle.length > 0) {
          nextTask.title = cleanTitle;
        }
      }

      const startIso =
        event.start?.dateTime ?? (event.start?.date ? `${event.start.date}T00:00:00.000Z` : null);
      const endIso =
        event.end?.dateTime ?? (event.end?.date ? `${event.end.date}T00:00:00.000Z` : null);

      if (nextTask.type === 'scheduled' && startIso && endIso) {
        nextTask.startAt = startIso;
        nextTask.endAt = endIso;
      } else if (nextTask.type === 'deadline' && endIso) {
        nextTask.deadlineAt = endIso;
      } else if (nextTask.type === 'flexible' && startIso) {
        nextTask.personalGoalDate = startIso;
      }

      await saveTask(uid, nextTask);
      summary.pulledFromCalendar += 1;
    }
  }

  return {
    summary,
    calendarId: target.calendarId,
    calendarSummary: target.calendarSummary
  };
}
