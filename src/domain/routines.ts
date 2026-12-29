import { KIND_LABEL, setKind } from './sets';
import type { Days, LoggedSet, Routine, RoutineItem, SetKind } from './types';

/** Built-in routines used until the user saves their own (weights in lb). */
const DEFAULTS: { name: string; items: [string, number, number, number, string][] }[] = [
  {
    name: 'Upper',
    items: [
      ['Butterfly', 2, 190, 5, 'Chest fly'],
      ['Incline Dumbbell Press', 2, 70, 5, 'Incline chest press'],
      ['Wide-Grip Lat Pulldown', 2, 155, 7, 'Pulldowns'],
      ['T-Bar Row with Handle', 2, 90, 7, '2 plates'],
      ['Hammer Curls', 2, 35, 5, ''],
      ['Dumbbell Bicep Curl', 2, 45, 5, ''],
      ['Cable Rope Overhead Triceps Extension', 2, 65, 7, 'Tricep ext'],
      ['Triceps Pushdown', 2, 65, 7, ''],
      ['Machine Shoulder (Military) Press', 2, 125, 6, ''],
      ['Lateral Raise Machine', 2, 85, 6, ''],
    ],
  },
  {
    name: 'Lower',
    items: [
      ['Leg Press', 2, 230, 6, '2 plates + 25 per side'],
      ['Seated Leg Curl', 2, 175, 7, ''],
      ['Single-Leg Leg Extension', 2, 130, 9, 'Increase weight'],
      ['Standing Calf Raises', 2, 230, 10, 'Calf raise machine'],
      ['Thigh Abductor', 2, 170, 8, ''],
    ],
  },
];
export const DEFAULT_ROUTINES: Routine[] = DEFAULTS.map(r => ({
  name: r.name,
  items: r.items.map(([ex, sets, w, r2, note]) => ({ ex, sets, w, r: r2, note })),
}));

export const DEFAULT_REST_SECONDS = 90;
export const WARMUP_REST_CAP = 60;
export const REST_OPTIONS = [60, 90, 120, 150, 180, 240, 30, 45];

/** Index of the routine after the one most recently logged before `day`. */
export function nextRoutineIndex(days: Days, routines: Routine[], day: string): number {
  const ds = Object.keys(days)
    .filter(d => days[d].rt && d < day)
    .sort();
  if (!ds.length) return 0;
  const i = routines.findIndex(r => r.name === days[ds[ds.length - 1]].rt);
  return i < 0 ? 0 : (i + 1) % routines.length;
}

/** Sets of `ex` from the most recent earlier day (same routine first unless mode is 'any'). */
export function previousSets(days: Days, ex: string, routineName: string | undefined, day: string, prevMode: string | undefined) {
  const all = Object.keys(days)
    .filter(d => d < day && days[d].sets.some(s => s.ex === ex))
    .sort();
  let d: string | null = null;
  if (prevMode !== 'any' && routineName) d = all.filter(x => days[x].rt === routineName).pop() || null;
  if (!d) d = all.pop() || null;
  return d ? { d, sets: days[d].sets.filter(s => s.ex === ex) } : { d: null, sets: [] as LoggedSet[] };
}

/** Unsaved per-exercise edits in the set table (not persisted). */
export interface Pending {
  extra: number;
  types: SetKind[];
  vals: { w?: string; r?: string; q?: string }[];
}
export type SetRow =
  | { done: true; s: LoggedSet; t: SetKind; num: number | string; prev: LoggedSet | undefined }
  | { done: false; k: number; t: SetKind; num: number | string; prev: LoggedSet | undefined; w: number | string; r: number | string; q: string };

/** Rows for one exercise's set table: logged sets first, then pending rows with prefilled values. */
export function setTableRows(
  days: Days,
  day: string,
  item: RoutineItem,
  routineName: string,
  pending: Pending,
  typesOn: boolean,
  prevMode: string | undefined,
) {
  const logged = (days[day] ? days[day].sets : []).filter(s => s.ex === item.ex);
  const working = logged.filter(s => !s.wu).length;
  const nPending = Math.max(0, item.sets - working) + pending.extra;
  const prev = previousSets(days, item.ex, routineName, day, prevMode);
  const lastWorking = logged.filter(s => !s.wu).pop();
  const rows: SetRow[] = [];
  let wn = 0,
    wi = 0,
    ww = 0;
  // match warmups to warmups, working to working
  const prevWarm = prev.sets.filter(s => s.wu),
    prevWork = prev.sets.filter(s => !s.wu);
  const prevFor = (t: SetKind) => (t === 'w' ? prevWarm[wi++] : prevWork[ww++]);
  for (const s of logged) {
    const t = setKind(s);
    if (t !== 'w') wn++;
    rows.push({ done: true, s, t, num: t === 'n' ? wn : KIND_LABEL[t]!, prev: prevFor(t) });
  }
  for (let k = 0; k < nPending; k++) {
    const t: SetKind = typesOn ? pending.types[k] || 'n' : 'n';
    const mp = prevFor(t);
    const pv = mp || (t === 'w' ? null : prevWork[prevWork.length - 1]);
    if (t !== 'w') wn++;
    const v = pending.vals[k] || {};
    const w = v.w ?? (t === 'w' ? (pv ? pv.w : '') : lastWorking ? lastWorking.w : pv ? pv.w : item.w);
    const r = v.r ?? (t === 'w' ? (pv ? pv.r : '') : pv ? pv.r : lastWorking ? lastWorking.r : item.r);
    rows.push({ done: false, k, t, num: t === 'n' ? wn : KIND_LABEL[t]!, prev: mp, w, r, q: v.q ?? '' });
  }
  return { rows, working, prev };
}
