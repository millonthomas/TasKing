import {
  mapTaskToGoogleCalendarEvent,
  stripCalendarSummaryPrefixes,
  type CalendarConnectionStatus,
  type CalendarSyncSummary,
  type Task
} from '@tasking/shared';
import type { Firestore } from 'firebase-admin/firestore';
import {
  decryptSecretToken,
  encryptSecretToken,
  type EncryptedPayload
} from '../security/tokenCrypto.js';
import type { GoogleCalendarGateway } from './googleCalendarClient.js';
import { listUserTasks, updateUserTask } from './taskService.js';

interface StoredCalendarPrivateDoc {
  encryptedRefreshToken: EncryptedPayload;
  calendarId: string;
  calendarSummary: string;
  useDedicatedCalendar: boolean;
  bidirectionalSyncEnabled: boolean;
  syncToken: string | null;
  lastSyncedAt: string | null;
}

/**
 * Input: db - Firestore Admin instance, uid - User ID.
 * Output: Document reference for `/users/{uid}/private/calendarTokens`.
 * Goal: Access the server-only private token document (strictly denied to clients in firestore.rules).
 */
function privateCalendarDoc(db: Firestore, uid: string) {
  return db.collection('users').doc(uid).collection('private').doc('calendarTokens');
}

/**
 * Input: db, uid, authCode, useDedicatedCalendar, dedicatedCalendarName, bidirectionalSyncEnabled, encryptionKeyHex, gateway.
 * Output: CalendarConnectionStatus after securely exchanging OAuth code and provisioning the calendar.
 * Goal: Connect a user's Google Calendar with AES-256-GCM encrypted refresh token storage.
 */
export async function connectGoogleCalendar(
  db: Firestore,
  uid: string,
  authCode: string,
  useDedicatedCalendar: boolean,
  dedicatedCalendarName: string,
  bidirectionalSyncEnabled: boolean,
  encryptionKeyHex: string,
  gateway: GoogleCalendarGateway
): Promise<CalendarConnectionStatus> {
  const refreshToken = await gateway.exchangeAuthCodeForRefreshToken(authCode);
  const encryptedRefreshToken = encryptSecretToken(refreshToken, encryptionKeyHex);

  const calendarId = useDedicatedCalendar
    ? await gateway.ensureDedicatedCalendar(refreshToken, dedicatedCalendarName)
    : 'primary';
  const calendarSummary = useDedicatedCalendar ? dedicatedCalendarName : 'Calendrier principal';

  const record: StoredCalendarPrivateDoc = {
    encryptedRefreshToken,
    calendarId,
    calendarSummary,
    useDedicatedCalendar,
    bidirectionalSyncEnabled,
    syncToken: null,
    lastSyncedAt: null
  };

  await privateCalendarDoc(db, uid).set(record);

  return {
    connected: true,
    calendarId,
    calendarSummary,
    useDedicatedCalendar,
    bidirectionalSyncEnabled,
    lastSyncedAt: null
  };
}

/**
 * Input: db - Firestore Admin instance, uid - User ID.
 * Output: Non-sensitive CalendarConnectionStatus safe to return to Web/Android UI.
 * Goal: Report whether Google Calendar is connected and which calendar is targeted without exposing secrets.
 */
export async function getCalendarConnectionStatus(
  db: Firestore,
  uid: string
): Promise<CalendarConnectionStatus> {
  const doc = await privateCalendarDoc(db, uid).get();
  if (!doc.exists) {
    return {
      connected: false,
      calendarId: null,
      calendarSummary: null,
      useDedicatedCalendar: true,
      bidirectionalSyncEnabled: true,
      lastSyncedAt: null
    };
  }
  const data = doc.data() as StoredCalendarPrivateDoc;
  return {
    connected: true,
    calendarId: data.calendarId,
    calendarSummary: data.calendarSummary,
    useDedicatedCalendar: data.useDedicatedCalendar,
    bidirectionalSyncEnabled: data.bidirectionalSyncEnabled,
    lastSyncedAt: data.lastSyncedAt
  };
}

/**
 * Input: db - Firestore Admin instance, uid - User ID.
 * Output: None.
 * Goal: Delete stored encrypted Google Calendar credentials when a user disconnects Calendar integration.
 */
export async function disconnectGoogleCalendar(db: Firestore, uid: string): Promise<void> {
  await privateCalendarDoc(db, uid).delete();
}

/**
 * Input: db, uid, task, encryptionKeyHex, gateway.
 * Output: True if synced to Calendar, false if skipped or disconnected.
 * Goal: Push a single task create/update to Google Calendar and persist calendarEventId/etag cleanly.
 */
export async function syncSingleTaskToCalendar(
  db: Firestore,
  uid: string,
  task: Task,
  encryptionKeyHex: string,
  gateway: GoogleCalendarGateway
): Promise<boolean> {
  if (task.lastSyncSource === 'calendar') {
    return false;
  }

  const tokenDoc = await privateCalendarDoc(db, uid).get();
  if (!tokenDoc.exists) {
    return false;
  }

  const config = tokenDoc.data() as StoredCalendarPrivateDoc;
  const refreshToken = decryptSecretToken(config.encryptedRefreshToken, encryptionKeyHex);
  const eventPayload = mapTaskToGoogleCalendarEvent(task);

  const taskRef = db.collection('users').doc(uid).collection('tasks').doc(task.id);

  if (!eventPayload || task.status === 'archived') {
    if (task.calendarEventId) {
      await gateway.deleteEvent(refreshToken, config.calendarId, task.calendarEventId);
      await taskRef.update({
        calendarEventId: null,
        calendarEtag: null,
        calendarSyncStatus: 'not_applicable',
        lastSyncSource: 'calendar'
      });
    }
    return false;
  }

  const result = await gateway.upsertEvent(
    refreshToken,
    config.calendarId,
    task.calendarEventId,
    eventPayload
  );

  await taskRef.update({
    calendarEventId: result.eventId,
    calendarId: config.calendarId,
    calendarEtag: result.etag,
    calendarSyncStatus: 'synced',
    lastSyncSource: 'calendar'
  });

  return true;
}

/**
 * Input: db, uid, deletedTask, encryptionKeyHex, gateway.
 * Output: None.
 * Goal: Remove the associated Google Calendar event when a task is deleted in TasKing.
 */
export async function deleteCalendarEventForTask(
  db: Firestore,
  uid: string,
  deletedTask: Task,
  encryptionKeyHex: string,
  gateway: GoogleCalendarGateway
): Promise<void> {
  if (!deletedTask.calendarEventId) {
    return;
  }
  const tokenDoc = await privateCalendarDoc(db, uid).get();
  if (!tokenDoc.exists) {
    return;
  }
  const config = tokenDoc.data() as StoredCalendarPrivateDoc;
  const refreshToken = decryptSecretToken(config.encryptedRefreshToken, encryptionKeyHex);
  await gateway.deleteEvent(
    refreshToken,
    deletedTask.calendarId ?? config.calendarId,
    deletedTask.calendarEventId
  );
}

/**
 * Input: db, uid, encryptionKeyHex, gateway.
 * Output: CalendarSyncSummary detailing pushed, pulled, deleted, and errored items.
 * Goal: Run full bidirectional synchronization (TasKing -> Calendar for pending tasks, and Calendar -> TasKing via syncToken).
 */
export async function runBidirectionalCalendarSync(
  db: Firestore,
  uid: string,
  encryptionKeyHex: string,
  gateway: GoogleCalendarGateway
): Promise<CalendarSyncSummary> {
  const tokenDoc = await privateCalendarDoc(db, uid).get();
  if (!tokenDoc.exists) {
    throw new Error('Google Calendar is not connected for this user.');
  }

  const config = tokenDoc.data() as StoredCalendarPrivateDoc;
  const refreshToken = decryptSecretToken(config.encryptedRefreshToken, encryptionKeyHex);
  const summary: CalendarSyncSummary = {
    pushedToCalendar: 0,
    pulledFromCalendar: 0,
    deletedFromCalendar: 0,
    errors: 0,
    syncedAt: new Date().toISOString()
  };

  // Phase 1: Push pending or unsynced TasKing tasks to Google Calendar
  const tasks = await listUserTasks(db, uid);
  for (const task of tasks) {
    if (task.calendarSyncStatus === 'pending' || task.calendarSyncStatus === 'error') {
      try {
        const synced = await syncSingleTaskToCalendar(db, uid, task, encryptionKeyHex, gateway);
        if (synced) {
          summary.pushedToCalendar += 1;
        }
      } catch {
        summary.errors += 1;
      }
    }
  }

  // Phase 2: Pull incremental changes from Google Calendar back into TasKing (anti-loop via ETag)
  if (config.bidirectionalSyncEnabled) {
    const changes = await gateway.listIncrementalEvents(
      refreshToken,
      config.calendarId,
      config.syncToken
    );

    const tasksByEventId = new Map(
      tasks.filter((task) => task.calendarEventId).map((task) => [task.calendarEventId!, task])
    );

    for (const event of changes.events) {
      if (!event.id) {
        continue;
      }
      const linkedTaskId = event.extendedProperties?.private?.taskingTaskId;
      const existingTask =
        tasksByEventId.get(event.id) ??
        (linkedTaskId ? tasks.find((task) => task.id === linkedTaskId) : undefined);

      if (!existingTask) {
        continue;
      }

      if (event.etag && existingTask.calendarEtag === event.etag) {
        continue;
      }

      if (event.status === 'cancelled') {
        await updateUserTask(
          db,
          uid,
          existingTask.id,
          { calendarEventId: null, calendarEtag: null, calendarSyncStatus: 'not_applicable' },
          'calendar'
        );
        summary.deletedFromCalendar += 1;
        continue;
      }

      const patch: Partial<Task> = {
        calendarEtag: event.etag ?? null
      };

      if (event.summary) {
        const cleanTitle = stripCalendarSummaryPrefixes(event.summary);
        if (cleanTitle.length > 0) {
          patch.title = cleanTitle;
        }
      }

      const eventStartIso = event.start?.dateTime ?? (event.start?.date ? `${event.start.date}T00:00:00.000Z` : null);
      const eventEndIso = event.end?.dateTime ?? (event.end?.date ? `${event.end.date}T00:00:00.000Z` : null);

      if (existingTask.type === 'scheduled' && eventStartIso && eventEndIso) {
        patch.startAt = eventStartIso;
        patch.endAt = eventEndIso;
      } else if (existingTask.type === 'deadline' && eventEndIso) {
        patch.deadlineAt = eventEndIso;
      } else if (existingTask.type === 'flexible' && eventStartIso) {
        patch.personalGoalDate = eventStartIso;
      }

      await updateUserTask(db, uid, existingTask.id, patch, 'calendar');
      summary.pulledFromCalendar += 1;
    }

    await privateCalendarDoc(db, uid).update({
      syncToken: changes.nextSyncToken,
      lastSyncedAt: summary.syncedAt
    });
  } else {
    await privateCalendarDoc(db, uid).update({ lastSyncedAt: summary.syncedAt });
  }

  return summary;
}
