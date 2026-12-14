import type { Task } from '@tasking/shared';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getAdminFirestore } from '../config/firebaseAdmin.js';
import { loadSecurityConfig } from '../config/securityConfig.js';
import {
  deleteCalendarEventForTask,
  syncSingleTaskToCalendar
} from '../services/calendarSyncService.js';
import { createGoogleCalendarGateway } from '../services/googleCalendarClient.js';

/**
 * Input: Firestore v2 document write event on `/users/{uid}/tasks/{taskId}`.
 * Output: Promise resolved once Google Calendar has been updated or cleaned up.
 * Goal: Automatically mirror task creations, edits, and deletions from Web or Android (including offline resync) to Google Calendar.
 */
export const syncTaskToCalendar = onDocumentWritten(
  {
    document: 'users/{uid}/tasks/{taskId}',
    region: 'europe-west1',
    maxInstances: 10
  },
  async (event) => {
    const uid = event.params.uid;
    const taskId = event.params.taskId;
    const config = loadSecurityConfig();

    if (!config.tokenEncryptionKeyHex) {
      return;
    }

    const db = getAdminFirestore();
    const gateway = createGoogleCalendarGateway(config);

    const beforeData = event.data?.before?.data() as Task | undefined;
    const afterData = event.data?.after?.data() as Task | undefined;

    if (!afterData && beforeData) {
      await deleteCalendarEventForTask(
        db,
        uid,
        { ...beforeData, id: taskId },
        config.tokenEncryptionKeyHex,
        gateway
      );
      return;
    }

    if (afterData) {
      await syncSingleTaskToCalendar(
        db,
        uid,
        { ...afterData, id: taskId },
        config.tokenEncryptionKeyHex,
        gateway
      );
    }
  }
);
