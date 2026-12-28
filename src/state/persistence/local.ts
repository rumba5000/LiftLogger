/**
 * localStorage adapter. Keys and value formats are the legacy contract and must not change.
 * Every access is wrapped: storage can be missing, full or blocked, and failures are ignored as in legacy.
 */
export const KEYS = {
  state: 'liftlog.v1',
  session: 'liftlog.sess',
  rest: 'liftlog.rest',
  clipboard: 'liftlog.clip',
} as const;

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const defaultStorage = (): StorageLike | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export function createLocal(storage: StorageLike | null = defaultStorage()) {
  return {
    /** Parsed JSON or null (missing key or bad JSON). */
    read<T = unknown>(key: string): T | null {
      try {
        return JSON.parse(storage!.getItem(key) || 'null');
      } catch {
        return null;
      }
    },
    write(key: string, value: unknown) {
      try {
        storage!.setItem(key, JSON.stringify(value));
      } catch {
        /* quota or blocked storage: keep working in memory */
      }
    },
    remove(key: string) {
      try {
        storage!.removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };
}
export type Local = ReturnType<typeof createLocal>;
