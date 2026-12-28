import { parseYmd } from './dates';
import { fmt } from './format';
import { EXERCISE_BY_NAME, creditSet } from './muscles';
import { estimateOneRm } from './oneRm';
import { workingSets } from './sets';
import type { Days, Units } from './types';

/** In-progress workout ("liftlog.sess"). */
export interface Session {
  day: string;
  rt: string;
  start: number;
}
/** Sessions older than this are discarded on load. */
export const STALE_SESSION_MS = 8 * 3600e3;
/** Durations shorter than this are not stored. */
export const MIN_STORED_MINUTES = 5;

export const sessionMinutes = (s: Session, now: number) => Math.max(1, Math.round((now - s.start) / 60000));

/** Data for the Finish sheet: PRs vs all earlier days, this week's muscle sets vs last week. */
export function finishSummary(days: Days, s: Session, units: Units) {
  const sets = workingSets(days, s.day);
  const prs: string[] = [];
  const seen = new Set<string>();
  for (const x of sets) {
    const before = Object.keys(days)
      .filter(d => d < s.day)
      .flatMap(d => workingSets(days, d).filter(y => y.ex === x.ex));
    const best = Math.max(0, ...before.map(y => estimateOneRm(y.w, y.r, y.rir)));
    const v = estimateOneRm(x.w, x.r, x.rir);
    if (before.length && v > best && !seen.has(x.ex)) {
      seen.add(x.ex);
      prs.push(x.ex + ': ' + fmt(v) + ' ' + units + ' est. 1RM');
    }
  }
  const monday = (d: string) => {
    const x = parseYmd(d);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  };
  const ws = monday(s.day),
    pws = new Date(ws);
  pws.setDate(pws.getDate() - 7);
  const sum = (a: Date, b: Date) => {
    const g: Record<string, number> = {};
    for (const d of Object.keys(days)) {
      const x = parseYmd(d);
      if (x < a || x >= b || (d > s.day && a.getTime() === ws.getTime())) continue;
      for (const y of workingSets(days, d)) if (EXERCISE_BY_NAME[y.ex]) creditSet(g, y.ex);
    }
    return g;
  };
  const thisWeek = sum(ws, new Date(parseYmd(s.day).getTime() + 864e5)),
    lastWeek = sum(pws, ws);
  const hit = [...new Set(sets.flatMap(x => (EXERCISE_BY_NAME[x.ex] ? EXERCISE_BY_NAME[x.ex].primary : [])))];
  const volume = sets.reduce((a, x) => a + x.w * x.r, 0);
  return { sets, prs, thisWeek, lastWeek, hit, volume };
}
