/**
 * The claude.ai artifact runtime (`claude.use(...)`), the only network API the app uses.
 * Absent outside claude.ai; every call is wrapped so the app works fully offline.
 */
export interface RuntimeDoc {
  set(v: unknown): Promise<unknown>;
  delete(): Promise<unknown>;
}
export interface RuntimeSnapshot {
  metadata?: { fromCache?: boolean };
  docs: { data(): unknown }[];
}
export interface RuntimeDb {
  doc(path: string): RuntimeDoc;
  collection(path: string): { onSnapshot(cb: (s: RuntimeSnapshot) => void, err?: (e: unknown) => void): unknown };
}
export interface RuntimeUser {
  id(): Promise<string | null | undefined>;
}
export interface RuntimeDownloads {
  save(o: { filename: string; data: string }): Promise<unknown>;
}
interface Runtime {
  use(name: 'db'): Promise<RuntimeDb>;
  use(name: 'user'): Promise<RuntimeUser>;
  use(name: 'downloads'): Promise<RuntimeDownloads>;
}

/** Throws (like legacy's bare `claude` reference) when the runtime is absent; callers catch. */
export const runtime = (): Runtime => {
  const r = (globalThis as { claude?: Runtime }).claude;
  if (!r) throw new ReferenceError('claude is not defined');
  return r;
};
