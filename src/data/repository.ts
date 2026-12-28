/**
 * The Repository is the ONLY module that reads or writes persisted data. The UI reads `repo.state`
 * (a synchronous snapshot) and changes data only through the entity methods below.
 *
 * Local storage is the primary copy: every change is written there first, synchronously (as legacy).
 * A connected remote adapter (today the claude.ai artifact db; later Supabase) mirrors it. Rules
 * (unchanged from legacy, see README "Sync conflict rule"):
 *  - first remote snapshot: upload dates and singleton docs that only this device has;
 *  - every snapshot: remote days replace local days per date, remote singletons replace local values;
 *  - local dates the remote lacks are kept (deletions do not propagate).
 */
import { DEFAULT_ROUTINES } from '../domain/routines';
import type { Session } from '../domain/session';
import { STALE_SESSION_MS } from '../domain/session';
import { featureOn } from '../domain/features';
import type { AppState, DayLog, Days, LoggedSet, Profile, Routine, StatusEntry } from './schema';
import { LocalAdapter, type StorageLike } from './adapters/localAdapter';
import { ClaudeDbAdapter } from './adapters/claudeDbAdapter';

/** Entity-based storage backend. Implemented by the local and claude.ai db adapters; a Supabase adapter would implement it too. */
export interface StorageAdapter {
  getDays(): Promise<Days>;
  upsertDay(date: string, day: DayLog): Promise<void>;
  deleteDay(date: string): Promise<void>;
  getRoutines(): Promise<Routine[] | null>;
  saveRoutines(routines: Routine[]): Promise<void>;
  getProfile(): Promise<Profile | null>;
  saveProfile(profile: Profile): Promise<void>;
  getFeatures(): Promise<Record<string, boolean> | null>;
  saveFeatures(features: Record<string, boolean>): Promise<void>;
  getStatus(): Promise<StatusEntry[] | null>;
  saveStatus(status: StatusEntry[]): Promise<void>;
  /** Device preferences (units, previous-column mode, plate bar, rank toggles). */
  savePreferences(p: Partial<Preferences>): Promise<void>;
  /** Remote adapters push snapshots; the local adapter has none. */
  subscribe?(onData: (remote: RemoteData, fromCache: boolean) => void): () => void;
}

export type Preferences = Pick<AppState, 'units' | 'prevMode' | 'pbar' | 'rkM' | 'rkH'>;
export interface RemoteData {
  days: Days;
  routines: Routine[] | null;
  profile: Profile | null;
  features: Record<string, boolean> | null;
  status: StatusEntry[] | null;
}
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
export type ChangeSource = 'local' | 'remote';

const done = Promise.resolve();

export class Repository {
  readonly local: LocalAdapter;
  private remote: StorageAdapter | null = null;
  private listeners = new Set<(source: ChangeSource) => void>();
  private session: Session | null;
  private rest: RestTimer = NO_REST;
  private clip: Clipboard | null;

  constructor(
    storage?: StorageLike | null,
    private now: () => number = Date.now,
  ) {
    this.local = new LocalAdapter(storage === undefined ? undefined : storage);
    this.session = this.local.readSession();
    if (this.session && now() - this.session.start > STALE_SESSION_MS) {
      // stale session from another day
      this.session = null;
      this.local.writeSession(null);
    }
    const r = this.local.readRest();
    if (r && r.end > now()) this.rest = r;
    this.clip = this.local.readClipboard();
  }

  /** Synchronous read-only snapshot for rendering. */
  get state(): Readonly<AppState> {
    return this.local.state;
  }
  private get s() {
    return this.local.state;
  }

  /** Listen for data changes (local writes and remote snapshots). */
  subscribe(listener: (source: ChangeSource) => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }
  private emit(source: ChangeSource) {
    for (const l of this.listeners) l(source);
  }

  // ---------- reads ----------
  getDays() {
    return this.local.getDays();
  }
  getRoutines() {
    return this.local.getRoutines();
  }
  getProfile() {
    return this.local.getProfile();
  }
  getFeatures() {
    return this.local.getFeatures();
  }
  getStatus() {
    return this.local.getStatus();
  }
  /** Saved routines, or the built-in defaults until the user saves their own. */
  routines = (): Routine[] => this.s.routines || DEFAULT_ROUTINES;
  feature = (key: string) => featureOn(this.s.feat, key);

  // ---------- days ----------
  /** Write a day locally and to the remote (an empty or missing day deletes it). */
  upsertDay(date: string, day: DayLog): Promise<void> {
    void this.local.upsertDay(date, day);
    void this.remote?.upsertDay(date, day);
    this.emit('local');
    return done;
  }
  deleteDay(date: string): Promise<void> {
    void this.local.deleteDay(date);
    void this.remote?.deleteDay(date);
    this.emit('local');
    return done;
  }
  /** Re-sync a day after an in-place change (rt / dur / note). */
  private touchDay(date: string) {
    const day = this.s.days[date];
    return day ? this.upsertDay(date, day) : this.deleteDay(date);
  }
  /** Replace a day's sets; empty deletes the day. Keeps rt (unless given), note and dur. */
  setDaySets(date: string, sets: LoggedSet[], rt?: string): Promise<void> {
    const o: Partial<DayLog> = this.s.days[date] || {};
    if (!sets.length) return this.deleteDay(date);
    return this.upsertDay(date, Object.assign({ sets, rt: rt || o.rt || '' }, o.note ? { note: o.note } : {}, o.dur ? { dur: o.dur } : {}));
  }
  setDayTag(date: string, rt: string) {
    this.s.days[date].rt = rt;
    return this.touchDay(date);
  }
  setDayDuration(date: string, minutes: number) {
    this.s.days[date].dur = minutes;
    return this.touchDay(date);
  }
  /** Empty note removes the field. */
  setDayNote(date: string, note: string) {
    if (note) this.s.days[date].note = note;
    else delete this.s.days[date].note;
    return this.touchDay(date);
  }
  /** Replace all days (restore / clear / demo); every old and new date is synced. */
  replaceDays(days: Days): Promise<void> {
    const old = Object.keys(this.s.days);
    this.s.days = days;
    for (const d of new Set([...old, ...Object.keys(days)])) void this.touchDay(d);
    this.local.persist();
    return done;
  }

  // ---------- singleton docs ----------
  saveRoutines(routines: Routine[]): Promise<void> {
    void this.local.saveRoutines(routines);
    void this.remote?.saveRoutines(routines);
    this.emit('local');
    return done;
  }
  saveProfile(profile: Profile): Promise<void> {
    void this.local.saveProfile(profile);
    void this.remote?.saveProfile(profile);
    this.emit('local');
    return done;
  }
  saveFeatures(features: Record<string, boolean>): Promise<void> {
    void this.local.saveFeatures(features);
    void this.remote?.saveFeatures(features);
    this.emit('local');
    return done;
  }
  toggleFeature(key: string) {
    return this.saveFeatures(Object.assign({}, this.s.feat, { [key]: !this.feature(key) }));
  }
  saveStatus(status: StatusEntry[]): Promise<void> {
    void this.local.saveStatus(status);
    void this.remote?.saveStatus(status);
    this.emit('local');
    return done;
  }
  savePreferences(p: Partial<Preferences>): Promise<void> {
    void this.local.savePreferences(p);
    this.emit('local');
    return done;
  }
  /** Restore-from-backup steps that legacy applied without an immediate local write. */
  setUnitsUnsaved(units: AppState['units']) {
    this.s.units = units;
  }
  setFeaturesUnsaved(features: Record<string, boolean>) {
    this.s.feat = features;
    void this.remote?.saveFeatures(features);
  }
  setStatusUnsaved(status: StatusEntry[]) {
    this.s.status = status;
    void this.remote?.saveStatus(status);
  }

  /** Apply a whole dataset (import). `replace` swaps everything; `merge` is computed by exportImport. */
  applyDataset(next: AppState) {
    const { days, routines, profile, feat, status, ...rest } = next;
    if (routines) void this.saveRoutines(routines);
    if (profile) void this.saveProfile(profile);
    if (feat) void this.saveFeatures(feat);
    if (status) void this.saveStatus(status);
    // preferences, schemaVersion and any unknown future fields are kept as-is (never dropped)
    void this.savePreferences(rest as Partial<Preferences>);
    void this.replaceDays(days);
    this.emit('local');
  }

  // ---------- device-only state ----------
  getSession() {
    return this.session;
  }
  setSession(s: Session | null) {
    this.session = s;
    this.local.writeSession(s);
  }
  getRest() {
    return this.rest;
  }
  /** `save` writes it, `clear` removes the stored key, `memory` changes only the in-memory timer. */
  setRest(r: RestTimer, mode: 'save' | 'clear' | 'memory') {
    this.rest = r;
    if (mode === 'save') this.local.writeRest(r);
    else if (mode === 'clear') this.local.clearRest();
  }
  getClipboard() {
    return this.clip;
  }
  setClipboard(c: Clipboard) {
    this.clip = c;
    this.local.writeClipboard(c);
  }

  // ---------- remote ----------
  /** Attach a remote adapter and follow its snapshots. `connect` defaults to the claude.ai db (null elsewhere). */
  async connectRemote(hooks: { onSynced(): void; onFeatures(): void }, connect: () => Promise<StorageAdapter | null> = ClaudeDbAdapter.connect) {
    try {
      const remote = await connect();
      if (!remote || !remote.subscribe) return;
      let first = true;
      remote.subscribe((r, cached) => {
        const s = this.s;
        if (first && !cached) {
          first = false;
          this.remote = remote;
          for (const d of Object.keys(s.days)) if (!r.days[d]) void this.touchDay(d); // upload anything only on this device
          if (!r.routines && s.routines) void this.saveRoutines(s.routines);
          if (!r.profile && s.profile) void this.saveProfile(s.profile);
          if (!r.features && s.feat) void remote.saveFeatures(s.feat);
          if (!r.status && s.status) void remote.saveStatus(s.status);
          hooks.onSynced();
        }
        for (const d in r.days) s.days[d] = r.days[d];
        if (r.routines) s.routines = r.routines;
        if (r.profile) s.profile = r.profile;
        if (r.features) {
          s.feat = r.features;
          hooks.onFeatures();
        }
        if (r.status) s.status = r.status;
        this.local.persist();
        this.emit('remote');
      });
    } catch {
      /* runtime absent or failed: stay local */
    }
  }
}
