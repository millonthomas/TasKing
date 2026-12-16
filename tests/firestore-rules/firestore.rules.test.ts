import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const RULES_PATH = path.resolve(CURRENT_DIR, '../../firestore.rules');

let testEnv: RulesTestEnvironment;

function validDeadlineTask(overrides: Record<string, unknown> = {}) {
  const now = '2026-12-14T12:00:00.000Z';
  return {
    title: 'Finir projet TasKing',
    description: 'Implémentation complète',
    type: 'deadline',
    categoryId: null,
    priority: 'high',
    status: 'todo',
    subtasks: [],
    autoCompletionFromSubtasks: true,
    deadlineAt: '2026-12-20T18:00:00.000Z',
    hasDeadlineTime: true,
    estimatedDurationMinutes: 120,
    startAt: null,
    endAt: null,
    isAllDay: false,
    completionMode: 'percentage',
    completionPercentage: 25,
    isCompleted: false,
    isRecurring: false,
    recurrenceRule: null,
    personalGoalDate: null,
    streakCount: 0,
    bestStreak: 0,
    reminderConfig: null,
    calendarEventId: null,
    calendarId: null,
    calendarSyncStatus: 'pending',
    calendarEtag: null,
    lastSyncSource: 'app',
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    lastCompletedAt: null,
    ...overrides
  };
}

describe('Firestore Security Rules (Isolation & Schema Validation)', () => {
  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'tasking-rules-test',
      firestore: {
        host: '127.0.0.1',
        port: 8080,
        rules: fs.readFileSync(RULES_PATH, 'utf8')
      }
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  it('denies all unauthenticated reads and writes', async () => {
    const unauthDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(unauthDb, 'users/alice/tasks/t1')));
    await assertFails(setDoc(doc(unauthDb, 'users/alice/tasks/t1'), validDeadlineTask()));
  });

  it('allows owner CRUD on tasks and strictly isolates another Google account', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();
    const bobDb = testEnv.authenticatedContext('bob').firestore();

    await assertSucceeds(setDoc(doc(aliceDb, 'users/alice/tasks/t1'), validDeadlineTask()));
    await assertSucceeds(getDoc(doc(aliceDb, 'users/alice/tasks/t1')));

    // Cross-account read/write/delete MUST fail
    await assertFails(getDoc(doc(bobDb, 'users/alice/tasks/t1')));
    await assertFails(setDoc(doc(bobDb, 'users/alice/tasks/t2'), validDeadlineTask()));
    await assertFails(deleteDoc(doc(bobDb, 'users/alice/tasks/t1')));
  });

  it('rejects malformed task payloads (out-of-bounds percentage, missing deadlineAt, extra fields)', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();

    await assertFails(
      setDoc(doc(aliceDb, 'users/alice/tasks/bad1'), validDeadlineTask({ completionPercentage: 150 }))
    );
    await assertFails(
      setDoc(doc(aliceDb, 'users/alice/tasks/bad2'), validDeadlineTask({ deadlineAt: null }))
    );
    await assertFails(
      setDoc(doc(aliceDb, 'users/alice/tasks/bad3'), validDeadlineTask({ injectedAdmin: true }))
    );
    await assertFails(
      setDoc(doc(aliceDb, 'users/alice/tasks/bad4'), validDeadlineTask({ id: 'wrong-doc-id' }))
    );
    await assertFails(
      setDoc(
        doc(aliceDb, 'users/alice/tasks/bad5'),
        validDeadlineTask({
          reminderConfig: { enabled: true, preferredTimeOfDay: '99:99-oversized-payload' }
        })
      )
    );
    await assertFails(
      setDoc(
        doc(aliceDb, 'users/alice/tasks/bad6'),
        validDeadlineTask({
          recurrenceRule: { frequency: 'weekly', interval: 1, daysOfWeek: [0, 1, 2, 3, 4, 5, 6, 7] }
        })
      )
    );
  });

  it('completely blocks client access to server-only /private and /apiKeysIndex collections', async () => {
    const aliceDb = testEnv.authenticatedContext('alice').firestore();

    await assertFails(getDoc(doc(aliceDb, 'users/alice/private/calendarTokens')));
    await assertFails(
      setDoc(doc(aliceDb, 'users/alice/private/calendarTokens'), { token: 'stolen' })
    );
    await assertFails(getDoc(doc(aliceDb, 'apiKeysIndex/somehash')));
    await assertFails(setDoc(doc(aliceDb, 'apiKeysIndex/somehash'), { uid: 'alice' }));

    // Client cannot forge API keys directly in /apiKeys
    await assertFails(
      setDoc(doc(aliceDb, 'users/alice/apiKeys/k1'), { name: 'forged', prefix: 'tk_live_' })
    );
  });
});
