/**
 * JSON export and import of the full dataset.
 *  - Export: `{app: 'liftlog', format: 'liftlog-export', version: 1, schemaVersion, exportedAt, data}`.
 *  - Import accepts that format or a legacy backup (`{app: 'liftlog', v: 3, units, days, ...}` from "Copy backup").
 *  - Every import is validated, and a count preview is available before anything is written.
 *  - Merge: days are united by date, and sets by id ("last write wins per set id": the incoming copy
 *    replaces a set with the same id). The incoming routines/profile/status replace the current ones
 *    when present, with status entries and profile log entries merged by date. Features are merged
 *    key by key. Device preferences stay as they are.
 *  - Replace: every part the file contains replaces the current one, preferences included. Parts the file
 *    lacks (for example routines in an old backup) are kept, as legacy restore did, so nothing is deleted.
 */
import type { AppState, DayLog, LoggedSet, Profile, Routine, StatusEntry } from './schema';
import { migrate, SCHEMA_VERSION } from './schema';

export const EXPORT_FORMAT = 'liftlog-export';
export const EXPORT_VERSION = 1;

export interface ExportFile {
  app: 'liftlog';
  format: typeof EXPORT_FORMAT;
  version: number;
  schemaVersion: number;
  exportedAt: string;
  data: AppState;
}

export function exportDataset(state: AppState, now: Date = new Date()): ExportFile {
  return {
    app: 'liftlog',
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    data: structuredClone(state),
  };
}
export const exportJson = (state: AppState, now?: Date) => JSON.stringify(exportDataset(state, now));
export const exportFilename = (date: string) => `liftlog-export-${date}.json`;

// ---------- validation ----------
type Check = { ok: true; data: AppState; source: 'export' | 'backup' } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function checkSet(s: unknown, where: string): string | null {
  if (!isObj(s)) return `${where}: set is not an object`;
  if (typeof s.id !== 'string' || !s.id) return `${where}: set id missing`;
  if (typeof s.ex !== 'string' || !s.ex) return `${where}: exercise name missing`;
  if (!isNum(s.w) || !isNum(s.r)) return `${where}: weight and reps must be numbers`;
  if (!isNum(s.t)) return `${where}: timestamp must be a number`;
  if (s.rir != null && !isNum(s.rir)) return `${where}: RIR must be a number`;
  if (s.wu !== undefined && s.wu !== true) return `${where}: warmup flag must be true`;
  if (s.st !== undefined && s.st !== 'd' && s.st !== 'f') return `${where}: set type must be d or f`;
  return null;
}
function checkDays(days: unknown): string | null {
  if (!isObj(days)) return 'days must be an object';
  for (const [d, day] of Object.entries(days)) {
    if (!DATE.test(d)) return `bad date key "${d}"`;
    if (!isObj(day) || !Array.isArray(day.sets)) return `${d}: sets missing`;
    if (day.rt != null && typeof day.rt !== 'string') return `${d}: routine tag must be text`;
    if (day.note != null && typeof day.note !== 'string') return `${d}: note must be text`;
    if (day.dur != null && !isNum(day.dur)) return `${d}: duration must be a number`;
    for (const s of day.sets) {
      const e = checkSet(s, d);
      if (e) return e;
    }
  }
  return null;
}
function checkRest(o: Record<string, unknown>): string | null {
  if (o.units !== undefined && o.units !== 'lb' && o.units !== 'kg') return 'units must be lb or kg';
  if (o.routines != null && (!Array.isArray(o.routines) || o.routines.some(r => !isObj(r) || typeof r.name !== 'string' || !Array.isArray(r.items))))
    return 'routines are malformed';
  if (o.profile != null && !isObj(o.profile)) return 'profile is malformed';
  if (o.status != null && (!Array.isArray(o.status) || o.status.some(e => !isObj(e) || typeof e.d !== 'string'))) return 'status is malformed';
  const feat = o.feat ?? o.features;
  if (feat != null && !isObj(feat)) return 'features are malformed';
  return null;
}

/** Parse and validate an export file or legacy backup. Nothing is written. */
export function parseImport(text: string): Check {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Not valid JSON' };
  }
  if (!isObj(v) || v.app !== 'liftlog') return { ok: false, error: 'Not a Lift log file' };
  if (v.format === EXPORT_FORMAT) {
    if (!isObj(v.data)) return { ok: false, error: 'Export has no data' };
    const e = checkDays(v.data.days) || checkRest(v.data);
    if (e) return { ok: false, error: e };
    return { ok: true, data: migrate(structuredClone(v.data)), source: 'export' };
  }
  // legacy backup (Settings → Copy backup)
  const e = checkDays(v.days) || checkRest(v);
  if (e) return { ok: false, error: e };
  const data: AppState = { units: (v.units as AppState['units']) || 'lb', days: structuredClone(v.days) as AppState['days'] };
  if (v.routines) data.routines = structuredClone(v.routines) as Routine[];
  if (v.profile) data.profile = structuredClone(v.profile) as Profile;
  if (v.features) data.feat = structuredClone(v.features) as Record<string, boolean>;
  if (v.status) data.status = structuredClone(v.status) as StatusEntry[];
  return { ok: true, data: migrate(data), source: 'backup' };
}

// ---------- preview ----------
export interface Counts {
  days: number;
  sets: number;
  exercises: number;
  routines: number;
  statusEntries: number;
  bodyweightEntries: number;
  firstDay: string | null;
  lastDay: string | null;
}
export function countDataset(s: AppState): Counts {
  const dates = Object.keys(s.days).sort();
  const sets = Object.values(s.days).flatMap(d => d.sets);
  return {
    days: dates.length,
    sets: sets.length,
    exercises: new Set(sets.map(x => x.ex)).size,
    routines: s.routines ? s.routines.length : 0,
    statusEntries: s.status ? s.status.length : 0,
    bodyweightEntries: s.profile?.log ? s.profile.log.length : 0,
    firstDay: dates[0] ?? null,
    lastDay: dates[dates.length - 1] ?? null,
  };
}

// ---------- merge ----------
function mergeDay(cur: DayLog | undefined, inc: DayLog): DayLog {
  if (!cur) return structuredClone(inc);
  const byId = new Map<string, LoggedSet>(cur.sets.map(s => [s.id, s]));
  for (const s of inc.sets) byId.set(s.id, s);
  const sets = [...byId.values()].sort((a, b) => a.t - b.t);
  const out: DayLog = { sets, rt: inc.rt || cur.rt || '' };
  const note = inc.note || cur.note;
  const dur = inc.dur || cur.dur;
  if (note) out.note = note;
  if (dur) out.dur = dur;
  return out;
}
const byDate = <T extends { d: string }>(a: T[] = [], b: T[] = []) => {
  const m = new Map(a.map(e => [e.d, e]));
  for (const e of b) m.set(e.d, e);
  return [...m.values()].sort((x, y) => (x.d < y.d ? -1 : 1));
};

/** The dataset that results from importing `incoming` into `current`. Neither input is modified. */
export function combine(current: AppState, incoming: AppState, mode: 'merge' | 'replace'): AppState {
  if (mode === 'replace') return structuredClone(incoming);
  const out = structuredClone(current);
  for (const [d, day] of Object.entries(incoming.days)) out.days[d] = mergeDay(out.days[d], day);
  if (incoming.routines) out.routines = structuredClone(incoming.routines);
  if (incoming.profile) {
    const log = byDate(out.profile?.log, incoming.profile.log);
    out.profile = { ...structuredClone(incoming.profile), log };
  }
  if (incoming.feat) out.feat = { ...out.feat, ...incoming.feat };
  if (incoming.status) out.status = byDate(out.status, incoming.status);
  return out;
}
