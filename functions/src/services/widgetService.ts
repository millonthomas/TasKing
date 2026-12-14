import {
  groupWidgetTasks,
  resolveWidgetTasks,
  type CreateWidgetConfigInput,
  type UpdateWidgetConfigInput,
  type WidgetConfig,
  type WidgetTaskGroup
} from '@tasking/shared';
import type { Firestore } from 'firebase-admin/firestore';
import { listUserCategories } from './categoryService.js';
import { listUserTasks } from './taskService.js';

/**
 * Input: db - Firestore Admin instance, uid - User ID.
 * Output: Collection reference for `/users/{uid}/widgetConfigs`.
 * Goal: Scope widget configurations strictly to the authenticated user.
 */
function userWidgetsCollection(db: Firestore, uid: string) {
  return db.collection('users').doc(uid).collection('widgetConfigs');
}

/**
 * Input: db - Firestore Admin instance, uid - User ID.
 * Output: Array of all saved WidgetConfig objects for the user.
 * Goal: List all configured Web and Android widgets for the current account.
 */
export async function listUserWidgets(db: Firestore, uid: string): Promise<WidgetConfig[]> {
  const snapshot = await userWidgetsCollection(db, uid).get();
  return snapshot.docs.map((doc) => ({ ...(doc.data() as WidgetConfig), id: doc.id }));
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, input - Validated widget config payload.
 * Output: Created WidgetConfig object.
 * Goal: Persist a new widget filter and grouping configuration.
 */
export async function createUserWidget(
  db: Firestore,
  uid: string,
  input: CreateWidgetConfigInput
): Promise<WidgetConfig> {
  const nowIso = new Date().toISOString();
  const docRef = userWidgetsCollection(db, uid).doc();
  const config: WidgetConfig = {
    id: docRef.id,
    name: input.name,
    selectedCategoryIds: input.selectedCategoryIds ?? [],
    selectedTaskIds: input.selectedTaskIds ?? [],
    excludedTaskIds: input.excludedTaskIds ?? [],
    includeCompleted: input.includeCompleted ?? false,
    groupBy: input.groupBy ?? 'urgency',
    androidAppWidgetId: input.androidAppWidgetId ?? null,
    createdAt: nowIso,
    updatedAt: nowIso
  };
  await docRef.set(config);
  return config;
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, widgetId - Widget ID, patch - Fields to update.
 * Output: Updated WidgetConfig or null if not found.
 * Goal: Modify categories, pinned tasks, exclusions, or grouping of an existing widget.
 */
export async function updateUserWidget(
  db: Firestore,
  uid: string,
  widgetId: string,
  patch: UpdateWidgetConfigInput
): Promise<WidgetConfig | null> {
  const docRef = userWidgetsCollection(db, uid).doc(widgetId);
  const existing = await docRef.get();
  if (!existing.exists) {
    return null;
  }

  const updated: WidgetConfig = {
    ...(existing.data() as WidgetConfig),
    ...patch,
    id: widgetId,
    updatedAt: new Date().toISOString()
  };
  await docRef.set(updated);
  return updated;
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, widgetId - Widget ID.
 * Output: True if deleted, false if not found.
 * Goal: Remove a saved widget configuration.
 */
export async function deleteUserWidget(
  db: Firestore,
  uid: string,
  widgetId: string
): Promise<boolean> {
  const docRef = userWidgetsCollection(db, uid).doc(widgetId);
  const existing = await docRef.get();
  if (!existing.exists) {
    return false;
  }
  await docRef.delete();
  return true;
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, widgetId - Widget ID.
 * Output: Resolved WidgetConfig with organized WidgetTaskGroups, or null if widget does not exist.
 * Goal: Compute the exact organized task list ready to display in Android Glance widgets, Web dashboard, or AI summaries.
 */
export async function getResolvedWidgetView(
  db: Firestore,
  uid: string,
  widgetId: string
): Promise<{ widget: WidgetConfig; groups: WidgetTaskGroup[]; totalCount: number } | null> {
  const widgetDoc = await userWidgetsCollection(db, uid).doc(widgetId).get();
  if (!widgetDoc.exists) {
    return null;
  }
  const widget = { ...(widgetDoc.data() as WidgetConfig), id: widgetDoc.id };
  const [tasks, categories] = await Promise.all([
    listUserTasks(db, uid),
    listUserCategories(db, uid)
  ]);

  const resolved = resolveWidgetTasks(tasks, widget);
  const groups = groupWidgetTasks(resolved, categories, widget);
  return { widget, groups, totalCount: resolved.length };
}
