type Listener = () => void;

const listenersByKey = new Map<string, Set<Listener>>();

/**
 * Input: uid - Authenticated user identifier, collection - Logical collection name.
 * Output: Scoped localStorage key isolating data per account.
 * Goal: Ensure strict per-account data isolation even in local/offline fallback mode.
 */
function buildStorageKey(uid: string, collection: string): string {
  return `tasking_v1:${uid}:${collection}`;
}

/**
 * Input: uid - User ID, collection - Collection name.
 * Output: Parsed array of stored records.
 * Goal: Read an account-scoped collection from browser storage safely.
 */
export function readLocalCollection<T>(uid: string, collection: string): T[] {
  const key = buildStorageKey(uid, collection);
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

/**
 * Input: uid - User ID, collection - Collection name, items - Full updated array.
 * Output: None.
 * Goal: Persist an account-scoped collection and notify active reactive subscribers.
 */
export function writeLocalCollection<T>(uid: string, collection: string, items: T[]): void {
  const key = buildStorageKey(uid, collection);
  window.localStorage.setItem(key, JSON.stringify(items));
  const listeners = listenersByKey.get(key);
  if (listeners) {
    listeners.forEach((listener) => listener());
  }
}

/**
 * Input: uid - User ID, collection - Collection name, onData - Reactive callback receiving updated items.
 * Output: Unsubscribe cleanup function.
 * Goal: Mimic Firestore real-time onSnapshot subscriptions seamlessly in local/E2E mode.
 */
export function subscribeLocalCollection<T>(
  uid: string,
  collection: string,
  onData: (items: T[]) => void
): () => void {
  const key = buildStorageKey(uid, collection);
  const emit = () => onData(readLocalCollection<T>(uid, collection));

  const set = listenersByKey.get(key) ?? new Set<Listener>();
  set.add(emit);
  listenersByKey.set(key, set);

  emit();

  return () => {
    set.delete(emit);
  };
}
