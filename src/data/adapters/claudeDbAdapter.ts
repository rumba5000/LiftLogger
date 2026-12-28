/**
 * Cloud adapter over the claude.ai artifact runtime db (the same calls legacy makes).
 * Collection data/users/<id>: one doc per date {date, sets, rt, note?, dur?} plus the singleton docs
 * routines / profile / features / status. Payloads never contain undefined fields.
 * Writes are queued per doc so they apply in order. A queued day/status/features write sends the value
 * current when it runs (as legacy did); errors are swallowed and the local copy stays the source.
 */
import type { RuntimeDb, RuntimeSnapshot } from '../../platform/runtime';
import { runtime } from '../../platform/runtime';
import type { DayLog, Days, Profile, Routine, StatusEntry } from '../schema';
import type { RemoteData, StorageAdapter } from '../repository';

export const userPath = (id: string) => 'data/users/' + id;

/** The doc payload for a day; note and dur only when set. */
export const dayDoc = (date: string, day: DayLog) =>
  Object.assign({ date, sets: day.sets, rt: day.rt || '' }, day.note ? { note: day.note } : {}, day.dur ? { dur: day.dur } : {});

/** A remote snapshot parsed into local shapes (unknown doc fields are dropped, as legacy). */
export function parseSnapshot(snap: RuntimeSnapshot): RemoteData {
  const out: RemoteData = { days: {}, routines: null, profile: null, features: null, status: null };
  for (const doc of snap.docs) {
    const v = doc.data() as Record<string, any>;
    if (v && v.date)
      out.days[v.date] = Object.assign(
        { sets: v.sets.map((s: object) => ({ ...s })), rt: v.rt || '' },
        v.note ? { note: v.note } : {},
        v.dur ? { dur: v.dur } : {},
      );
    else if (v && v.routines) out.routines = structuredClone(v.routines);
    else if (v && v.profile) out.profile = { ...v.profile };
    else if (v && v.features) out.features = { ...v.features };
    else if (v && v.status) out.status = v.status.map((x: object) => ({ ...x }));
  }
  return out;
}

export class ClaudeDbAdapter implements StorageAdapter {
  private queues: Record<string, Promise<unknown>> = {};
  private latestDay: Record<string, DayLog | null> = {};
  private latestStatus: StatusEntry[] = [];
  private latestFeatures: Record<string, boolean> = {};
  private last: RemoteData = { days: {}, routines: null, profile: null, features: null, status: null };

  private db: RuntimeDb;
  private path: string;
  constructor(db: RuntimeDb, path: string) {
    this.db = db;
    this.path = path;
  }

  /** Connect to the runtime for the signed-in user; null outside claude.ai. */
  static async connect(): Promise<ClaudeDbAdapter | null> {
    const rt = runtime();
    const db = await rt.use('db'),
      user = await rt.use('user');
    if (!db || !user) return null;
    const id = await user.id();
    if (!id) return null;
    return new ClaudeDbAdapter(db, userPath(id));
  }

  private enqueue(key: string, run: () => Promise<unknown>) {
    this.queues[key] = (this.queues[key] || Promise.resolve()).then(run);
  }

  // ---------- StorageAdapter ----------
  async getDays(): Promise<Days> {
    return this.last.days;
  }
  async upsertDay(date: string, day: DayLog) {
    this.latestDay[date] = day;
    this.enqueueDay(date);
  }
  async deleteDay(date: string) {
    this.latestDay[date] = null;
    this.enqueueDay(date);
  }
  private enqueueDay(date: string) {
    this.enqueue(date, () => {
      const day = this.latestDay[date];
      const ref = this.db.doc(this.path + '/' + date);
      return (day && day.sets.length ? ref.set(dayDoc(date, day)) : ref.delete()).catch(() => {});
    });
  }
  async getRoutines() {
    return this.last.routines;
  }
  async saveRoutines(routines: Routine[]) {
    this.enqueue('routines', () =>
      this.db
        .doc(this.path + '/routines')
        .set({ routines })
        .catch(() => {}),
    );
  }
  async getProfile() {
    return this.last.profile;
  }
  async saveProfile(profile: Profile) {
    this.enqueue('profile', () =>
      this.db
        .doc(this.path + '/profile')
        .set({ profile })
        .catch(() => {}),
    );
  }
  async getFeatures() {
    return this.last.features;
  }
  async saveFeatures(features: Record<string, boolean>) {
    this.latestFeatures = features;
    this.enqueue('feat', () =>
      this.db
        .doc(this.path + '/features')
        .set({ features: this.latestFeatures })
        .catch(() => {}),
    );
  }
  async getStatus() {
    return this.last.status;
  }
  async saveStatus(status: StatusEntry[]) {
    this.latestStatus = status;
    this.enqueue('status', () =>
      this.db
        .doc(this.path + '/status')
        .set({ status: this.latestStatus })
        .catch(() => {}),
    );
  }
  async savePreferences() {
    /* preferences are device-local, as in legacy */
  }
  /** Remote snapshots (cached-and-empty snapshots are skipped, as legacy). */
  subscribe(onData: (remote: RemoteData, fromCache: boolean) => void) {
    this.db.collection(this.path).onSnapshot(
      snap => {
        const cached = !!(snap.metadata && snap.metadata.fromCache);
        if (cached && !snap.docs.length) return;
        this.last = parseSnapshot(snap);
        onData(this.last, cached);
      },
      () => {},
    );
    return () => {};
  }
}
