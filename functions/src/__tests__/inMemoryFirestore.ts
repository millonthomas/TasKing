import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';

type DocData = Record<string, unknown>;

/**
 * Input: None.
 * Output: Lightweight in-memory Firestore-compatible store for deterministic API integration tests.
 * Goal: Execute full Express + Services integration tests rapidly without external cloud dependencies.
 */
export function createInMemoryFirestore(): { db: Firestore; store: Map<string, DocData> } {
  const store = new Map<string, DocData>();

  function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }

  function makeDocRef(fullPath: string) {
    const segments = fullPath.split('/');
    const id = segments[segments.length - 1];
    return {
      id,
      path: fullPath,
      collection: (subName: string) => makeCollectionRef(`${fullPath}/${subName}`),
      async get() {
        const data = store.get(fullPath);
        return {
          id,
          exists: data !== undefined,
          data: () => (data ? clone(data) : undefined)
        };
      },
      async set(data: DocData) {
        store.set(fullPath, clone(data));
      },
      async update(patch: DocData) {
        const existing = store.get(fullPath) ?? {};
        store.set(fullPath, clone({ ...existing, ...patch }));
      },
      async delete() {
        store.delete(fullPath);
      }
    };
  }

  function makeCollectionRef(
    collectionPath: string,
    filters: Array<{ field: string; value: unknown }> = [],
    orderField?: { field: string; dir: 'asc' | 'desc' }
  ) {
    return {
      doc: (docId?: string) => {
        const resolvedId = docId ?? crypto.randomUUID().replace(/-/g, '').slice(0, 20);
        return makeDocRef(`${collectionPath}/${resolvedId}`);
      },
      where: (field: string, _op: string, value: unknown) =>
        makeCollectionRef(collectionPath, [...filters, { field, value }], orderField),
      orderBy: (field: string, dir: 'asc' | 'desc' = 'asc') =>
        makeCollectionRef(collectionPath, filters, { field, dir }),
      async get() {
        const prefix = `${collectionPath}/`;
        let entries = [...store.entries()]
          .filter(([key]) => {
            if (!key.startsWith(prefix)) {
              return false;
            }
            const remainder = key.slice(prefix.length);
            return !remainder.includes('/');
          })
          .map(([key, value]) => ({
            id: key.slice(prefix.length),
            ref: makeDocRef(key),
            data: () => clone(value),
            raw: value
          }));

        for (const filter of filters) {
          entries = entries.filter((entry) => entry.raw[filter.field] === filter.value);
        }

        if (orderField) {
          entries.sort((a, b) => {
            const valA = Number(a.raw[orderField.field] ?? 0);
            const valB = Number(b.raw[orderField.field] ?? 0);
            return orderField.dir === 'asc' ? valA - valB : valB - valA;
          });
        }

        return { docs: entries };
      }
    };
  }

  const db = {
    collection: (name: string) => makeCollectionRef(name),
    batch: () => {
      const ops: Array<() => Promise<void>> = [];
      return {
        set: (ref: ReturnType<typeof makeDocRef>, data: DocData) => {
          ops.push(() => ref.set(data));
        },
        update: (ref: ReturnType<typeof makeDocRef>, patch: DocData) => {
          ops.push(() => ref.update(patch));
        },
        delete: (ref: ReturnType<typeof makeDocRef>) => {
          ops.push(() => ref.delete());
        },
        async commit() {
          for (const op of ops) {
            await op();
          }
        }
      };
    }
  } as unknown as Firestore;

  return { db, store };
}
