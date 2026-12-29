import { parseYmd, toYmd } from './dates';
import type { Goal, StatusEntry } from './types';

export const GOALS: [Goal, string][] = [
  ['bulk', 'Bulking'],
  ['cut', 'Cutting'],
  ['maint', 'Maintaining'],
  ['none', 'Not tracking calories'],
];
export const GOAL_NAMES = Object.fromEntries(GOALS) as Record<Goal, string>;

export type StatusAt = Omit<StatusEntry, 'd'> & { d: string | null };

/** The status entry in effect on date `d` (latest entry dated on or before it). */
export function statusAt(status: StatusEntry[] | undefined, d: string): StatusAt {
  const list = (status || []).filter(e => e.d <= d).sort((a, b) => (a.d < b.d ? -1 : 1));
  return list.length ? list[list.length - 1] : { d: null, goal: 'none', vac: false, fast: false };
}

/** Number of days from a to b (inclusive) on which `key` was set. */
export function statusDays(status: StatusEntry[] | undefined, a: string, b: string, key: 'vac' | 'fast'): number {
  let n = 0;
  const x = parseYmd(a),
    end = parseYmd(b);
  while (x <= end) {
    if (statusAt(status, toYmd(x))[key]) n++;
    x.setDate(x.getDate() + 1);
  }
  return n;
}
