import {
  applyTaskCompletion,
  normalizeTaskCompletion,
  sortTasksSmart,
  type Task,
  type TaskHistoryEntry
} from '@tasking/shared';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  writeBatch
} from 'firebase/firestore';
import { firebaseServices } from '../config/firebase';
import {
  readLocalCollection,
  subscribeLocalCollection,
  writeLocalCollection
} from './localStoreAdapter';

/**
 * Input: uid - Authenticated user ID, onUpdate - Callback receiving sorted user tasks.
 * Output: Unsubscribe function.
 * Goal: Stream real-time tasks for the active Google account (Firestore offline-first or local fallback).
 */
export function subscribeToTasks(uid: string, onUpdate: (tasks: Task[]) => void): () => void {
  if (firebaseServices.isConfigured && firebaseServices.db) {
    const ref = collection(firebaseServices.db, 'users', uid, 'tasks');
    return onSnapshot(ref, (snapshot) => {
      const items = snapshot.docs.map((item) => ({ ...(item.data() as Task), id: item.id }));
      onUpdate(sortTasksSmart(items));
    });
  }
  return subscribeLocalCollection<Task>(uid, 'tasks', (items) => onUpdate(sortTasksSmart(items)));
}

/**
 * Input: uid - Authenticated user ID, onUpdate - Callback receiving completion history entries.
 * Output: Unsubscribe function.
 * Goal: Stream task completion history for the Archive & Streaks view.
 */
export function subscribeToTaskHistory(
  uid: string,
  onUpdate: (entries: TaskHistoryEntry[]) => void
): () => void {
  if (firebaseServices.isConfigured && firebaseServices.db) {
    const ref = collection(firebaseServices.db, 'users', uid, 'taskHistory');
    return onSnapshot(ref, (snapshot) => {
      const entries = snapshot.docs
        .map((item) => ({ ...(item.data() as TaskHistoryEntry), id: item.id }))
        .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));
      onUpdate(entries);
    });
  }
  return subscribeLocalCollection<TaskHistoryEntry>(uid, 'taskHistory', (items) =>
    onUpdate([...items].sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt)))
  );
}

/**
 * Input: uid - User ID, task - New or modified task object.
 * Output: Normalized and persisted Task.
 * Goal: Create or update a task consistently with automatic completion normalization and calendar sync flag.
 */
export async function saveTask(uid: string, task: Task): Promise<Task> {
  const nowIso = new Date().toISOString();
  const normalized = normalizeTaskCompletion(task, nowIso);
  const hasCalendarDate =
    (normalized.type === 'scheduled' && Boolean(normalized.startAt && normalized.endAt)) ||
    (normalized.type === 'deadline' && Boolean(normalized.deadlineAt)) ||
    (normalized.type === 'flexible' && Boolean(normalized.personalGoalDate));

  const isFromCalendarSync = task.lastSyncSource === 'calendar';
  const readyTask: Task = {
    ...normalized,
    calendarSyncStatus: isFromCalendarSync
      ? task.calendarSyncStatus
      : hasCalendarDate
        ? 'pending'
        : 'not_applicable',
    lastSyncSource: isFromCalendarSync ? 'calendar' : 'app'
  };

  if (firebaseServices.isConfigured && firebaseServices.db) {
    await setDoc(doc(firebaseServices.db, 'users', uid, 'tasks', readyTask.id), readyTask);
    return readyTask;
  }

  const existing = readLocalCollection<Task>(uid, 'tasks');
  const index = existing.findIndex((item) => item.id === readyTask.id);
  const next = index >= 0 ? existing.map((item) => (item.id === readyTask.id ? readyTask : item)) : [...existing, readyTask];
  writeLocalCollection(uid, 'tasks', next);
  return readyTask;
}

/**
 * Input: uid - User ID, task - Task to mark complete (handles single and recurring streaks).
 * Output: Updated Task after completion or recurrence reset.
 * Goal: Complete a task atomically and log a completion history record.
 */
export async function completeTaskWithHistory(uid: string, task: Task): Promise<Task> {
  const nowIso = new Date().toISOString();
  const historyId = crypto.randomUUID();
  const { updatedTask, historyEntry } = applyTaskCompletion(task, nowIso, historyId);
  updatedTask.lastSyncSource = 'app';

  if (firebaseServices.isConfigured && firebaseServices.db) {
    const batch = writeBatch(firebaseServices.db);
    batch.set(doc(firebaseServices.db, 'users', uid, 'tasks', updatedTask.id), updatedTask);
    batch.set(doc(firebaseServices.db, 'users', uid, 'taskHistory', historyId), historyEntry);
    await batch.commit();
    return updatedTask;
  }

  const tasks = readLocalCollection<Task>(uid, 'tasks').map((item) =>
    item.id === updatedTask.id ? updatedTask : item
  );
  writeLocalCollection(uid, 'tasks', tasks);
  const history = [historyEntry, ...readLocalCollection<TaskHistoryEntry>(uid, 'taskHistory')];
  writeLocalCollection(uid, 'taskHistory', history);
  return updatedTask;
}

/**
 * Input: uid - User ID, taskId - Identifier of task to delete.
 * Output: Promise resolved when task is removed.
 * Goal: Permanently delete a task from the user's account.
 */
export async function removeTask(uid: string, taskId: string): Promise<void> {
  if (firebaseServices.isConfigured && firebaseServices.db) {
    await deleteDoc(doc(firebaseServices.db, 'users', uid, 'tasks', taskId));
    return;
  }
  const remaining = readLocalCollection<Task>(uid, 'tasks').filter((item) => item.id !== taskId);
  writeLocalCollection(uid, 'tasks', remaining);
}
