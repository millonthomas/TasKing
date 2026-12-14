import {
  applyTaskCompletion,
  normalizeTaskCompletion,
  sortTasksSmart,
  type SyncSource,
  type Task,
  type TaskPriority,
  type TaskStatus,
  type TaskType
} from '@tasking/shared';
import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';

export interface TaskListFilters {
  status?: TaskStatus;
  type?: TaskType;
  categoryId?: string;
  priority?: TaskPriority;
  search?: string;
}

/**
 * Input: db - Firestore Admin instance, uid - Authenticated user ID.
 * Output: Typed collection reference to `/users/{uid}/tasks`.
 * Goal: Scope all task Firestore operations strictly to the authenticated user.
 */
function userTasksCollection(db: Firestore, uid: string) {
  return db.collection('users').doc(uid).collection('tasks');
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, filters - Optional query filters.
 * Output: Smart-sorted array of matching user tasks.
 * Goal: Retrieve and filter tasks for a specific user via REST API or AI automation.
 */
export async function listUserTasks(
  db: Firestore,
  uid: string,
  filters: TaskListFilters = {}
): Promise<Task[]> {
  const snapshot = await userTasksCollection(db, uid).get();
  let tasks = snapshot.docs.map((doc) => ({ ...(doc.data() as Task), id: doc.id }));

  if (filters.status) {
    tasks = tasks.filter((task) => task.status === filters.status);
  }
  if (filters.type) {
    tasks = tasks.filter((task) => task.type === filters.type);
  }
  if (filters.categoryId) {
    tasks = tasks.filter((task) => task.categoryId === filters.categoryId);
  }
  if (filters.priority) {
    tasks = tasks.filter((task) => task.priority === filters.priority);
  }
  if (filters.search) {
    const queryLower = filters.search.trim().toLowerCase();
    tasks = tasks.filter(
      (task) =>
        task.title.toLowerCase().includes(queryLower) ||
        task.description.toLowerCase().includes(queryLower)
    );
  }

  return sortTasksSmart(tasks);
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, taskId - Task identifier.
 * Output: Task object if owned by user, otherwise null.
 * Goal: Fetch a single user task safely.
 */
export async function getUserTaskById(
  db: Firestore,
  uid: string,
  taskId: string
): Promise<Task | null> {
  const doc = await userTasksCollection(db, uid).doc(taskId).get();
  if (!doc.exists) {
    return null;
  }
  return { ...(doc.data() as Task), id: doc.id };
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, input - Validated creation payload, source - Origin of write ('api' | 'app' | 'calendar').
 * Output: Newly created and normalized Task document.
 * Goal: Create a task with validated defaults, normalized completion state, and pending Calendar sync status.
 */
export async function createUserTask(
  db: Firestore,
  uid: string,
  input: Partial<Task> & { title: string; type: TaskType },
  source: SyncSource = 'api'
): Promise<Task> {
  const nowIso = new Date().toISOString();
  const docRef = userTasksCollection(db, uid).doc();

  const defaultCompletionMode =
    input.completionMode ?? (input.type === 'deadline' ? 'percentage' : 'binary');

  const hasCalendarDate =
    (input.type === 'scheduled' && Boolean(input.startAt && input.endAt)) ||
    (input.type === 'deadline' && Boolean(input.deadlineAt)) ||
    (input.type === 'flexible' && Boolean(input.personalGoalDate));

  const draftTask: Task = {
    id: docRef.id,
    title: input.title,
    description: input.description ?? '',
    type: input.type,
    categoryId: input.categoryId ?? null,
    priority: input.priority ?? 'medium',
    status: 'todo',
    subtasks: input.subtasks ?? [],
    autoCompletionFromSubtasks: input.autoCompletionFromSubtasks ?? true,
    deadlineAt: input.deadlineAt ?? null,
    hasDeadlineTime: input.hasDeadlineTime ?? false,
    estimatedDurationMinutes: input.estimatedDurationMinutes ?? null,
    startAt: input.startAt ?? null,
    endAt: input.endAt ?? null,
    isAllDay: input.isAllDay ?? false,
    completionMode: defaultCompletionMode,
    completionPercentage: input.completionPercentage ?? 0,
    isCompleted: input.isCompleted ?? false,
    isRecurring: input.isRecurring ?? false,
    recurrenceRule: input.recurrenceRule ?? null,
    personalGoalDate: input.personalGoalDate ?? null,
    streakCount: 0,
    bestStreak: 0,
    reminderConfig: input.reminderConfig ?? null,
    calendarEventId: null,
    calendarId: null,
    calendarSyncStatus: hasCalendarDate ? 'pending' : 'not_applicable',
    calendarEtag: null,
    lastSyncSource: source,
    createdAt: nowIso,
    updatedAt: nowIso,
    completedAt: null,
    lastCompletedAt: null
  };

  const normalized = normalizeTaskCompletion(draftTask, nowIso);
  await docRef.set(normalized);
  return normalized;
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, taskId - Target task ID, patch - Validated partial updates, source - Origin of write.
 * Output: Updated Task document, or null if not found.
 * Goal: Update task attributes while recalculating completion state and flagging Calendar sync when needed.
 */
export async function updateUserTask(
  db: Firestore,
  uid: string,
  taskId: string,
  patch: Partial<Task>,
  source: SyncSource = 'api'
): Promise<Task | null> {
  const existing = await getUserTaskById(db, uid, taskId);
  if (!existing) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const merged: Task = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    lastSyncSource: source
  };

  const normalized = normalizeTaskCompletion(merged, nowIso);
  const hasCalendarDate =
    (normalized.type === 'scheduled' && Boolean(normalized.startAt && normalized.endAt)) ||
    (normalized.type === 'deadline' && Boolean(normalized.deadlineAt)) ||
    (normalized.type === 'flexible' && Boolean(normalized.personalGoalDate));

  normalized.calendarSyncStatus =
    source === 'calendar' ? 'synced' : hasCalendarDate ? 'pending' : 'not_applicable';

  await userTasksCollection(db, uid).doc(taskId).set(normalized);
  return normalized;
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, taskId - Target task ID.
 * Output: Completed/cycled Task document, or null if not found.
 * Goal: Complete a task atomically, logging a history entry and resetting recurring tasks with incremented streaks.
 */
export async function completeUserTask(
  db: Firestore,
  uid: string,
  taskId: string
): Promise<Task | null> {
  const existing = await getUserTaskById(db, uid, taskId);
  if (!existing) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const historyId = crypto.randomUUID();
  const { updatedTask, historyEntry } = applyTaskCompletion(existing, nowIso, historyId);
  updatedTask.lastSyncSource = 'api';

  const batch = db.batch();
  batch.set(userTasksCollection(db, uid).doc(taskId), updatedTask);
  batch.set(
    db.collection('users').doc(uid).collection('taskHistory').doc(historyId),
    historyEntry
  );
  await batch.commit();

  return updatedTask;
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, taskId - Target task ID.
 * Output: Deleted Task snapshot (useful for Calendar cleanup), or null if not found.
 * Goal: Delete a user's task safely.
 */
export async function deleteUserTask(
  db: Firestore,
  uid: string,
  taskId: string
): Promise<Task | null> {
  const existing = await getUserTaskById(db, uid, taskId);
  if (!existing) {
    return null;
  }
  await userTasksCollection(db, uid).doc(taskId).delete();
  return existing;
}
