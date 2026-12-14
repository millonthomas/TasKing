import type { WidgetConfig } from '@tasking/shared';
import { collection, deleteDoc, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { firebaseServices } from '../config/firebase';
import {
  readLocalCollection,
  subscribeLocalCollection,
  writeLocalCollection
} from './localStoreAdapter';

/**
 * Input: uid - Authenticated user ID, onUpdate - Callback receiving saved widget configurations.
 * Output: Unsubscribe function.
 * Goal: Stream user widget configurations synchronized between Web and Android home-screen widgets.
 */
export function subscribeToWidgets(
  uid: string,
  onUpdate: (widgets: WidgetConfig[]) => void
): () => void {
  if (firebaseServices.isConfigured && firebaseServices.db) {
    const ref = collection(firebaseServices.db, 'users', uid, 'widgetConfigs');
    return onSnapshot(ref, (snapshot) => {
      const items = snapshot.docs.map((item) => ({ ...(item.data() as WidgetConfig), id: item.id }));
      onUpdate(items);
    });
  }
  return subscribeLocalCollection<WidgetConfig>(uid, 'widgetConfigs', onUpdate);
}

/**
 * Input: uid - User ID, widget - Widget configuration to create or update.
 * Output: Saved WidgetConfig.
 * Goal: Persist a customizable widget's selected categories, pinned tasks, exclusions, and grouping mode.
 */
export async function saveWidgetConfig(uid: string, widget: WidgetConfig): Promise<WidgetConfig> {
  const updated: WidgetConfig = { ...widget, updatedAt: new Date().toISOString() };
  if (firebaseServices.isConfigured && firebaseServices.db) {
    await setDoc(doc(firebaseServices.db, 'users', uid, 'widgetConfigs', updated.id), updated);
    return updated;
  }
  const existing = readLocalCollection<WidgetConfig>(uid, 'widgetConfigs');
  const exists = existing.some((item) => item.id === updated.id);
  const next = exists
    ? existing.map((item) => (item.id === updated.id ? updated : item))
    : [...existing, updated];
  writeLocalCollection(uid, 'widgetConfigs', next);
  return updated;
}

/**
 * Input: uid - User ID, widgetId - Widget identifier to delete.
 * Output: Promise resolved when removed.
 * Goal: Delete a widget configuration cleanly.
 */
export async function removeWidgetConfig(uid: string, widgetId: string): Promise<void> {
  if (firebaseServices.isConfigured && firebaseServices.db) {
    await deleteDoc(doc(firebaseServices.db, 'users', uid, 'widgetConfigs', widgetId));
    return;
  }
  const remaining = readLocalCollection<WidgetConfig>(uid, 'widgetConfigs').filter(
    (item) => item.id !== widgetId
  );
  writeLocalCollection(uid, 'widgetConfigs', remaining);
}
