/**
 * localStorage adapter (the primary copy). Keys and value formats are the legacy contract:
 *   liftlog.v1   whole AppState, rewritten on every change (like legacy persist())
 *   liftlog.sess running workout, liftlog.rest running rest timer, liftlog.clip copied day
 * Every access is wrapped; storage can be missing, full or blocked, and failures are ignored as in legacy.
 */
import type { Session } from '../../domain/session';
import type { AppState, DayLog, Profile, Routine, StatusEntry } from '../schema';
import { migrate } from '../schema';
import type { Clipboard, Preferences, RestTimer, StorageAdapter } from '../repository';

export const KEYS = { state: 'liftlog.v1', session: 'liftlog.sess', rest: 'liftlog.rest', clipboard: 'liftlog.clip' } as const;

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

export class LocalAdapter implements StorageAdapter {
  /** The state object. The repository renders from this same object, so key order is kept as legacy. */
  readonly state: AppState;
  private storage: StorageLike | null;

  constructor(storage: StorageLike | null = defaultStorage()) {
    this.storage = storage;
    this.state = migrate(this.read(KEYS.state));
  }

  read<T = unknown>(key: string): T | null {
    try {
      return JSON.parse(this.storage!.getItem(key) || 'null');
    } catch {
      return null;
    }
  }
  write(key: string, value: unknown) {
    try {
      this.storage!.setItem(key, JSON.stringify(value));
    } catch {
      /* quota or blocked storage: keep working in memory */
    }
  }
  remove(key: string) {
    try {
      this.storage!.removeItem(key);
    } catch {
      /* ignore */
    }
  }
  /** Write the whole state (legacy persist()). */
  persist() {
    this.write(KEYS.state, this.state);
  }

  // ---------- StorageAdapter ----------
  async getDays() {
    return this.state.days;
  }
  async upsertDay(date: string, day: DayLog) {
    this.state.days[date] = day;
    this.persist();
  }
  async deleteDay(date: string) {
    delete this.state.days[date];
    this.persist();
  }
  async getRoutines() {
    return this.state.routines ?? null;
  }
  async saveRoutines(routines: Routine[]) {
    this.state.routines = routines;
    this.persist();
  }
  async getProfile() {
    return this.state.profile ?? null;
  }
  async saveProfile(profile: Profile) {
    this.state.profile = profile;
    this.persist();
  }
  async getFeatures() {
    return this.state.feat ?? null;
  }
  async saveFeatures(features: Record<string, boolean>) {
    this.state.feat = features;
    this.persist();
  }
  async getStatus() {
    return this.state.status ?? null;
  }
  async saveStatus(status: StatusEntry[]) {
    this.state.status = status;
    this.persist();
  }
  async savePreferences(p: Partial<Preferences>) {
    Object.assign(this.state, p);
    this.persist();
  }

  // ---------- device-only keys ----------
  readSession = () => this.read<Session>(KEYS.session);
  writeSession = (s: Session | null) => this.write(KEYS.session, s);
  readRest = () => this.read<RestTimer>(KEYS.rest);
  writeRest = (r: RestTimer) => this.write(KEYS.rest, r);
  clearRest = () => this.remove(KEYS.rest);
  readClipboard = () => this.read<Clipboard>(KEYS.clipboard);
  writeClipboard = (c: Clipboard) => this.write(KEYS.clipboard, c);
}
