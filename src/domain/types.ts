/** Persisted data shapes. These mirror the legacy format exactly; field names are part of the stored contract. */

export type Units = 'lb' | 'kg';
/** n = working, w = warmup, d = drop set, f = failure set */
export type SetKind = 'n' | 'w' | 'd' | 'f';

export interface LoggedSet {
  id: string;
  /** exercise name */
  ex: string;
  /** weight */
  w: number;
  /** reps */
  r: number;
  /** reps in reserve; null or absent = not rated */
  rir?: number | null;
  /** warmup flag */
  wu?: true;
  /** drop / failure set */
  st?: 'd' | 'f';
  /** timestamp (ms) */
  t: number;
}

export interface DayLog {
  sets: LoggedSet[];
  /** routine name the day was tagged with ('' = none) */
  rt: string;
  note?: string;
  /** session duration in minutes */
  dur?: number;
}

export type Days = Record<string, DayLog>;

export interface RoutineItem {
  ex: string;
  sets: number;
  w: number | string;
  r: number | string;
  note: string;
  rest?: number;
  ss?: boolean;
}
export interface Routine {
  name: string;
  items: RoutineItem[];
}

export type Sex = 'm' | 'f';
export interface ProfileLogEntry {
  d: string;
  bw: number;
  bf: number | null;
}
export interface Profile {
  sex: Sex | '';
  bw: number;
  /** height in cm */
  h: number | null;
  /** body fat % */
  bf: number | null;
  log?: ProfileLogEntry[];
}

export type Goal = 'bulk' | 'cut' | 'maint' | 'none';
export interface StatusEntry {
  d: string;
  goal: Goal;
  vac: boolean;
  fast: boolean;
}

/** Main persisted state ("liftlog.v1"). */
export interface AppState {
  units: Units;
  days: Days;
  routines?: Routine[];
  profile?: Profile;
  feat?: Record<string, boolean>;
  status?: StatusEntry[];
  prevMode?: 'same' | 'any';
  /** machine lifts in rank (false = off) */
  rkM?: boolean;
  /** height adjustment in rank (false = off) */
  rkH?: boolean;
  /** plate calculator bar weight */
  pbar?: number;
  /** added by the refactor; absent on legacy data */
  schemaVersion?: number;
}

/** A working set with its date attached (history entries). */
export interface DatedSet extends LoggedSet {
  d: string;
}
