import type { DatedSet, Days, LoggedSet, SetKind } from './types';

export const setKind = (s: Pick<LoggedSet, 'wu' | 'st'>): SetKind => (s.wu ? 'w' : s.st || 'n');
export const NEXT_KIND: Record<SetKind, SetKind> = { n: 'w', w: 'd', d: 'f', f: 'n' };
export const KIND_NAME: Record<SetKind, string> = { n: 'Working', w: 'Warmup', d: 'Drop set', f: 'Failure set' };
export const KIND_LABEL: Partial<Record<SetKind, string>> = { w: 'W', d: 'D', f: 'F' };

/** Set the kind flags on a set object in place (wu / st), removing stale ones. */
export function withKind<T extends Partial<LoggedSet>>(o: T, kind: SetKind): T {
  delete o.wu;
  delete o.st;
  if (kind === 'w') o.wu = true;
  else if (kind === 'd' || kind === 'f') o.st = kind;
  return o;
}

/** Working sets of a day: warmups are excluded from every statistic. */
export const workingSets = (days: Days, d: string): LoggedSet[] => (days[d] ? days[d].sets.filter(s => !s.wu) : []);

/** Working sets per exercise, oldest first, each tagged with its date. */
export function exerciseHistory(days: Days): Record<string, DatedSet[]> {
  const h: Record<string, DatedSet[]> = {};
  for (const d of Object.keys(days).sort()) for (const s of workingSets(days, d)) (h[s.ex] = h[s.ex] || []).push({ ...s, d });
  return h;
}

/** Exercise names, most recently logged first (warmups included). */
export function recentExercises(days: Days): string[] {
  const seen: string[] = [];
  for (const d of Object.keys(days).sort().reverse()) for (const s of days[d].sets) if (!seen.includes(s.ex)) seen.push(s.ex);
  return seen;
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
