/**
 * The single owner of persisted state. All reads and writes of "liftlog.v1", "liftlog.sess",
 * "liftlog.rest", "liftlog.clip" and the cloud docs go through here, with the same semantics
 * (field order, when things are written, what is skipped) as legacy.
 */
import { DEFAULT_ROUTINES } from '../domain/routines';
import type { Session } from '../domain/session';
import { STALE_SESSION_MS } from '../domain/session';
import type { AppState, DayLog, LoggedSet, Profile, Routine } from '../domain/types';
import { runtime } from '../platform/runtime';
import { createCloudWriter, parseSnapshot, userPath, type CloudWriter } from './persistence/claudeDb';
import { createLocal, KEYS, type StorageLike } from './persistence/local';
import { featureOn } from './features';
import { migrate } from './schema';

export interface RestTimer {
  end: number;
  total: number;
  label: string;
}
export interface Clipboard {
  from: string;
  rt: string;
  sets: Omit<LoggedSet, 'id' | 't'>[];
}
export const NO_REST: RestTimer = { end: 0, total: 0, label: '' };

export interface CloudHooks {
  /** first successful sync: the cloud now mirrors this device */
  onSynced(): void;
  /** remote features replaced local ones */
  onFeatures(): void;
  /** remote data was applied */
  onRemote(): void;
}

export function createStore(storage?: StorageLike | null, now: () => number = Date.now) {
  const local = createLocal(storage === undefined ? undefined : storage);
  const state: AppState = migrate(local.read(KEYS.state));
  let cloud: CloudWriter | null = null;

  let session: Session | null = local.read<Session>(KEYS.session);
  const saveSession = () => local.write(KEYS.session, session);
  if (session && now() - session.start > STALE_SESSION_MS) ((session = null), saveSession()); // stale session from another day

  let rest: RestTimer = NO_REST;
  {
    const v = local.read<RestTimer>(KEYS.rest);
    if (v && v.end > now()) rest = v;
  }
  let clip: Clipboard | null = local.read<Clipboard>(KEYS.clipboard);

  const persist = () => local.write(KEYS.state, state);

  const store = {
    get state() {
      return state;
    },
    persist,
    routines: (): Routine[] => state.routines || DEFAULT_ROUTINES,
    feature: (key: string) => featureOn(state.feat, key),

    // ---------- days ----------
    /** Persist and queue the cloud write for one date. */
    pushDay(d: string) {
      persist();
      if (cloud) cloud.day(d, () => state.days[d]);
    },
    /** Replace a day's sets; empty deletes the day. Keeps rt (unless given), note and dur. */
    setDay(d: string, sets: LoggedSet[], rt?: string) {
      const o: Partial<DayLog> = state.days[d] || {};
      if (sets.length) state.days[d] = Object.assign({ sets, rt: rt || o.rt || '' }, o.note ? { note: o.note } : {}, o.dur ? { dur: o.dur } : {});
      else delete state.days[d];
      store.pushDay(d);
    },
    /** Replace all days (restore / clear / demo); every old and new date is synced. */
    replaceDays(days: AppState['days']) {
      const old = Object.keys(state.days);
      state.days = days;
      for (const d of new Set([...old, ...Object.keys(days)])) store.pushDay(d);
      persist();
    },

    /** Tag a day with a routine name ('' = none). */
    setDayTag(d: string, rt: string) {
      state.days[d].rt = rt;
      store.pushDay(d);
    },
    setDayDuration(d: string, minutes: number) {
      state.days[d].dur = minutes;
      store.pushDay(d);
    },
    /** Empty note removes the field. */
    setDayNote(d: string, note: string) {
      if (note) state.days[d].note = note;
      else delete state.days[d].note;
      store.pushDay(d);
    },

    // ---------- preferences (local only, as legacy) ----------
    setUnits(units: AppState['units']) {
      state.units = units;
      persist();
    },
    setPrevMode(mode: 'same' | 'any') {
      state.prevMode = mode;
      persist();
    },
    setBar(bar: number) {
      state.pbar = bar;
      persist();
    },
    toggleRankMachines() {
      state.rkM = state.rkM === false;
      persist();
    },
    toggleRankHeight() {
      state.rkH = state.rkH === false;
      persist();
    },
    /** Replace the dated status list and sync it. */
    setStatusList(list: NonNullable<AppState['status']>) {
      state.status = list;
      persist();
      store.saveStatus();
    },
    setUnitsFromBackup(units: AppState['units']) {
      state.units = units;
    },
    setFeatures(features: Record<string, boolean>) {
      state.feat = features;
      store.saveFeatures();
    },
    setStatusFromBackup(status: NonNullable<AppState['status']>) {
      state.status = status;
      store.saveStatus();
    },

    // ---------- singleton docs ----------
    saveRoutines(rs: Routine[]) {
      state.routines = rs;
      persist();
      if (cloud) cloud.routines(rs);
    },
    saveProfile(p: Profile) {
      state.profile = p;
      persist();
      if (cloud) cloud.profile(p);
    },
    saveStatus() {
      if (cloud) cloud.status(state.status || []);
    },
    saveFeatures() {
      if (cloud) cloud.features(state.feat || {});
    },
    toggleFeature(key: string) {
      state.feat = Object.assign({}, state.feat, { [key]: !store.feature(key) });
      persist();
      store.saveFeatures();
    },

    // ---------- session / rest / clipboard ----------
    get session() {
      return session;
    },
    setSession(s: Session | null) {
      session = s;
      saveSession();
    },
    get rest() {
      return rest;
    },
    /** Update the in-memory timer; `save` writes it, `clear` removes the stored key. */
    setRest(r: RestTimer, mode: 'save' | 'clear' | 'memory') {
      rest = r;
      if (mode === 'save') local.write(KEYS.rest, r);
      else if (mode === 'clear') local.remove(KEYS.rest);
    },
    get clip() {
      return clip;
    },
    setClip(c: Clipboard) {
      clip = c;
      local.write(KEYS.clipboard, c);
    },

    // ---------- cloud ----------
    /** Subscribe to the user's collection. Silently does nothing outside claude.ai. */
    async connectCloud(hooks: CloudHooks) {
      try {
        const rt = runtime();
        const db = await rt.use('db'),
          user = await rt.use('user');
        if (!db || !user) return;
        const id = await user.id();
        if (!id) return;
        const path = userPath(id);
        let first = true;
        db.collection(path).onSnapshot(
          snap => {
            const cached = !!(snap.metadata && snap.metadata.fromCache);
            if (cached && !snap.docs.length) return;
            const r = parseSnapshot(snap);
            if (first && !cached) {
              first = false;
              cloud = createCloudWriter(db, path);
              for (const d of Object.keys(state.days)) if (!r.days[d]) store.pushDay(d); // upload anything only on this device
              if (!r.routines && state.routines) store.saveRoutines(state.routines);
              if (!r.profile && state.profile) store.saveProfile(state.profile);
              if (!r.features && state.feat) store.saveFeatures();
              if (!r.status && state.status) store.saveStatus();
              hooks.onSynced();
            }
            for (const d in r.days) state.days[d] = r.days[d];
            if (r.routines) state.routines = r.routines;
            if (r.profile) state.profile = r.profile;
            if (r.features) {
              state.feat = r.features;
              hooks.onFeatures();
            }
            if (r.status) state.status = r.status;
            persist();
            hooks.onRemote();
          },
          () => {},
        );
      } catch {
        /* runtime absent or failed: stay local */
      }
    },
  };
  return store;
}
export type Store = ReturnType<typeof createStore>;
