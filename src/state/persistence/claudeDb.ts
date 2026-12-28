/**
 * Cloud sync over the claude.ai artifact runtime db (the same calls legacy makes).
 * Collection: data/users/<id>. One doc per date {date, sets, rt, note?, dur?} plus the singleton docs
 * routines / profile / features / status. Payloads never contain undefined fields.
 *
 * Conflict rule (unchanged from legacy):
 *  - On the first non-cached snapshot, days that exist only on this device are uploaded, and so are
 *    the singleton docs the cloud is missing.
 *  - On every snapshot, each remote date replaces the local day for that date, and each present remote
 *    singleton replaces the local value. Local-only dates are kept (deletions do not propagate).
 *  - Writes are queued per doc, so they apply in order. Errors are swallowed; the local copy stays the source.
 */
import type { DayLog, Days, Profile, Routine, StatusEntry } from '../../domain/types';
import type { RuntimeDb, RuntimeSnapshot } from '../../platform/runtime';

export const userPath = (id: string) => 'data/users/' + id;

/** The doc payload for a day; note and dur only when set. */
export const dayDoc = (date: string, day: DayLog) =>
  Object.assign({ date, sets: day.sets, rt: day.rt || '' }, day.note ? { note: day.note } : {}, day.dur ? { dur: day.dur } : {});

/** Remote snapshot parsed into the local shapes. */
export interface RemoteData {
  days: Days;
  routines: Routine[] | null;
  profile: Profile | null;
  features: Record<string, boolean> | null;
  status: StatusEntry[] | null;
}
export function parseSnapshot(snap: RuntimeSnapshot): RemoteData {
  const out: RemoteData = { days: {}, routines: null, profile: null, features: null, status: null };
  for (const doc of snap.docs) {
    const v = doc.data() as any;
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

/** Ordered writer for one user's collection. */
export function createCloudWriter(db: RuntimeDb, path: string) {
  const queues: Record<string, Promise<unknown>> = {};
  const enqueue = (key: string, run: () => Promise<unknown>) => {
    queues[key] = (queues[key] || Promise.resolve()).then(run);
  };
  return {
    /** Upload or delete the day; reads the day when the write runs, not when it is queued. */
    day(date: string, current: () => DayLog | undefined) {
      enqueue(date, () => {
        const day = current();
        const ref = db.doc(path + '/' + date);
        return (day && day.sets.length ? ref.set(dayDoc(date, day)) : ref.delete()).catch(() => {});
      });
    },
    routines: (routines: Routine[]) =>
      enqueue('routines', () =>
        db
          .doc(path + '/routines')
          .set({ routines })
          .catch(() => {}),
      ),
    profile: (profile: Profile) =>
      enqueue('profile', () =>
        db
          .doc(path + '/profile')
          .set({ profile })
          .catch(() => {}),
      ),
    status: (status: StatusEntry[]) =>
      enqueue('status', () =>
        db
          .doc(path + '/status')
          .set({ status })
          .catch(() => {}),
      ),
    features: (features: Record<string, boolean>) =>
      enqueue('feat', () =>
        db
          .doc(path + '/features')
          .set({ features })
          .catch(() => {}),
      ),
  };
}
export type CloudWriter = ReturnType<typeof createCloudWriter>;
