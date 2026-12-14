import type { Category, CreateCategoryInput, UpdateCategoryInput } from '@tasking/shared';
import type { Firestore } from 'firebase-admin/firestore';

/**
 * Input: db - Firestore Admin instance, uid - Authenticated user ID.
 * Output: Collection reference for `/users/{uid}/categories`.
 * Goal: Scope category reads/writes strictly to the authenticated user.
 */
function userCategoriesCollection(db: Firestore, uid: string) {
  return db.collection('users').doc(uid).collection('categories');
}

/**
 * Input: db - Firestore Admin instance, uid - User ID.
 * Output: Ordered array of user categories.
 * Goal: List all categories belonging to a user sorted by display order.
 */
export async function listUserCategories(db: Firestore, uid: string): Promise<Category[]> {
  const snapshot = await userCategoriesCollection(db, uid).orderBy('order', 'asc').get();
  return snapshot.docs.map((doc) => ({ ...(doc.data() as Category), id: doc.id }));
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, input - Validated category creation payload.
 * Output: Newly created Category object.
 * Goal: Create a new task category with timestamps.
 */
export async function createUserCategory(
  db: Firestore,
  uid: string,
  input: CreateCategoryInput
): Promise<Category> {
  const nowIso = new Date().toISOString();
  const docRef = userCategoriesCollection(db, uid).doc();
  const category: Category = {
    id: docRef.id,
    name: input.name,
    color: input.color,
    icon: input.icon ?? 'folder',
    order: input.order ?? 0,
    createdAt: nowIso,
    updatedAt: nowIso
  };
  await docRef.set(category);
  return category;
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, categoryId - Target category ID, patch - Fields to update.
 * Output: Updated Category object, or null if not found.
 * Goal: Update a user-owned category safely.
 */
export async function updateUserCategory(
  db: Firestore,
  uid: string,
  categoryId: string,
  patch: UpdateCategoryInput
): Promise<Category | null> {
  const docRef = userCategoriesCollection(db, uid).doc(categoryId);
  const existing = await docRef.get();
  if (!existing.exists) {
    return null;
  }

  const updated: Category = {
    ...(existing.data() as Category),
    ...patch,
    id: categoryId,
    updatedAt: new Date().toISOString()
  };
  await docRef.set(updated);
  return updated;
}

/**
 * Input: db - Firestore Admin instance, uid - User ID, categoryId - Target category ID, deleteTasks - If true deletes tasks inside category, else detaches them.
 * Output: True if category existed and was deleted, false otherwise.
 * Goal: Safely delete a category while cleanly handling orphaned tasks.
 */
export async function deleteUserCategory(
  db: Firestore,
  uid: string,
  categoryId: string,
  deleteTasks: boolean = false
): Promise<boolean> {
  const docRef = userCategoriesCollection(db, uid).doc(categoryId);
  const existing = await docRef.get();
  if (!existing.exists) {
    return false;
  }

  const tasksSnap = await db
    .collection('users')
    .doc(uid)
    .collection('tasks')
    .where('categoryId', '==', categoryId)
    .get();

  const batch = db.batch();
  for (const taskDoc of tasksSnap.docs) {
    if (deleteTasks) {
      batch.delete(taskDoc.ref);
    } else {
      batch.update(taskDoc.ref, { categoryId: null, updatedAt: new Date().toISOString() });
    }
  }
  batch.delete(docRef);
  await batch.commit();

  return true;
}
