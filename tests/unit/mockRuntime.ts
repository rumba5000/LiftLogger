/** In-memory stand-in for the claude.ai artifact runtime (db / user / downloads), recording every write. */
export function mockRuntime(remote: Record<string, unknown> = {}) {
  const docs = new Map<string, unknown>(Object.entries(structuredClone(remote)));
  const log: { op: 'set' | 'delete'; path: string; v?: unknown }[] = [];
  let listener: ((s: unknown) => void) | null = null;
  const snap = (prefix: string) => ({
    metadata: { fromCache: false },
    docs: [...docs].filter(([k]) => k.startsWith(prefix + '/')).map(([, v]) => ({ data: () => structuredClone(v) })),
  });
  const db = {
    doc: (path: string) => ({
      set: async (v: unknown) => {
        log.push({ op: 'set', path, v: structuredClone(v) });
        docs.set(path, structuredClone(v));
      },
      delete: async () => {
        log.push({ op: 'delete', path });
        docs.delete(path);
      },
    }),
    collection: (prefix: string) => ({
      onSnapshot: (cb: (s: unknown) => void) => {
        listener = cb;
        setTimeout(() => cb(snap(prefix)), 0);
        return () => {};
      },
    }),
  };
  return {
    docs,
    log,
    emit: (prefix: string) => listener && listener(snap(prefix)),
    claude: { use: async (n: string) => (n === 'db' ? db : n === 'user' ? { id: async () => 'u1' } : n === 'downloads' ? { save: async () => {} } : null) },
  };
}
export const settle = () => new Promise(r => setTimeout(r, 20));
