import type { Category, Task } from '@tasking/shared';
import {
  collection,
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
 * Input: uid - Authenticated user ID, onUpdate - Callback receiving ordered categories.
 * Output: Unsubscribe function.
 * Goal: Stream real-time user categories scoped to the active account.
 */
export function subscribeToCategories(
  uid: string,
  onUpdate: (categories: Category[]) => void
): () => void {
  if (firebaseServices.isConfigured && firebaseServices.db) {
    const ref = collection(firebaseServices.db, 'users', uid, 'categories');
    return onSnapshot(ref, (snapshot) => {
      const items = snapshot.docs
        .map((item) => ({ ...(item.data() as Category), id: item.id }))
        .sort((a, b) => a.order - b.order);
      onUpdate(items);
    });
  }
  return subscribeLocalCollection<Category>(uid, 'categories', (items) =>
    onUpdate([...items].sort((a, b) => a.order - b.order))
  );
}

/**
 * Input: uid - User ID, category - Category object to create or update.
 * Output: Persisted Category object.
 * Goal: Save a category cleanly to Firestore or local storage.
 */
export async function saveCategory(uid: string, category: Category): Promise<Category> {
  const updated: Category = { ...category, updatedAt: new Date().toISOString() };
  if (firebaseServices.isConfigured && firebaseServices.db) {
    await setDoc(doc(firebaseServices.db, 'users', uid, 'categories', updated.id), updated);
    return updated;
  }
  const existing = readLocalCollection<Category>(uid, 'categories');
  const exists = existing.some((item) => item.id === updated.id);
  const next = exists
    ? existing.map((item) => (item.id === updated.id ? updated : item))
    : [...existing, updated];
  writeLocalCollection(uid, 'categories', next);
  return updated;
}

/**
 * Input: uid - User ID, categoryId - Category to delete, affectedTasks - Tasks currently in this category, deleteTasks - True to delete tasks, false to detach them.
 * Output: Promise resolved when deletion completes.
 * Goal: Safely delete a category while either detaching or deleting its tasks atomically.
 */
export async function removeCategory(
  uid: string,
  categoryId: string,
  affectedTasks: readonly Task[],
  deleteTasks: boolean = false
): Promise<void> {
  const nowIso = new Date().toISOString();
  if (firebaseServices.isConfigured && firebaseServices.db) {
    const batch = writeBatch(firebaseServices.db);
    for (const task of affectedTasks) {
      const taskRef = doc(firebaseServices.db, 'users', uid, 'tasks', task.id);
      if (deleteTasks) {
        batch.delete(taskRef);
      } else {
        batch.update(taskRef, { categoryId: null, updatedAt: nowIso });
      }
    }
    batch.delete(doc(firebaseServices.db, 'users', uid, 'categories', categoryId));
    await batch.commit();
    return;
  }

  const remainingCategories = readLocalCollection<Category>(uid, 'categories').filter(
    (item) => item.id !== categoryId
  );
  writeLocalCollection(uid, 'categories', remainingCategories);

  const allTasks = readLocalCollection<Task>(uid, 'tasks');
  const nextTasks = deleteTasks
    ? allTasks.filter((task) => task.categoryId !== categoryId)
    : allTasks.map((task) =>
        task.categoryId === categoryId ? { ...task, categoryId: null, updatedAt: nowIso } : task
      );
  writeLocalCollection(uid, 'tasks', nextTasks);
}
