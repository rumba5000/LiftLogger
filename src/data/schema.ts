/**
 * Persisted data contract: types, schema version and add-only migrations.
 * The shapes are the legacy format; field names are part of the stored contract and must never change.
 */
import type { AppState } from '../domain/types';

export type {
  AppState,
  DayLog,
  Days,
  LoggedSet,
  Profile,
  ProfileLogEntry,
  Routine,
  RoutineItem,
  StatusEntry,
  Units,
} from '../domain/types';

/**
 * Legacy data has no version field (treated as 0).
 * Rule: migrations may only ADD data. They never delete, rename or reshape existing fields, so a migrated
 * state minus `schemaVersion` is deep-equal to what was stored.
 */
export const SCHEMA_VERSION = 1;

type Migration = (s: AppState) => void;
/** MIGRATIONS[n] upgrades version n to n + 1. */
const MIGRATIONS: Migration[] = [
  // 0 -> 1: the legacy format is the v1 format; only the version stamp is added.
  () => {},
];

export const defaultState = (): AppState => ({ units: 'lb', days: {} });

/** Accept anything read from storage; invalid input falls back to the default like legacy (`if (v && v.days)`). */
export function migrate(raw: unknown): AppState {
  if (!raw || typeof raw !== 'object' || !(raw as AppState).days) return defaultState();
  const s = raw as AppState;
  const from = typeof s.schemaVersion === 'number' ? s.schemaVersion : 0;
  for (let v = from; v < SCHEMA_VERSION; v++) MIGRATIONS[v](s);
  if (from < SCHEMA_VERSION) s.schemaVersion = SCHEMA_VERSION;
  return s;
}
