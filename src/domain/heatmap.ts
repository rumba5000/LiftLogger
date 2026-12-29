import { DAY_MS, parseYmd, toYmd } from './dates';
import { EXERCISE_BY_NAME, MUSCLE_GROUPS, PRIMARY_CREDIT, SECONDARY_CREDIT } from './muscles';
import { workingSets } from './sets';
import type { Days } from './types';

/** Sets/week colour steps: 0, <3, <6, <10, 10+. */
export const HEAT_STEPS = [3, 6, 10];
export const heatColor = (v: number) => (v <= 0 ? 'var(--mz)' : v < 3 ? 'var(--h1)' : v < 6 ? 'var(--h2)' : v < 10 ? 'var(--h3)' : 'var(--h4)');

/** Sets per muscle over the last `windowDays`, scaled to a weekly rate. */
export function weeklyMuscleRate(days: Days, windowDays: number, now: number): Record<string, number> {
  const cut = toYmd(new Date(now - (windowDays - 1) * DAY_MS));
  const raw: Record<string, number> = {};
  for (const m of MUSCLE_GROUPS) raw[m] = 0;
  for (const d of Object.keys(days))
    if (d >= cut)
      for (const s of workingSets(days, d)) {
        const x = EXERCISE_BY_NAME[s.ex];
        if (!x) continue;
        for (const m of x.primary) raw[m] += PRIMARY_CREDIT;
        for (const m of x.secondary) raw[m] += SECONDARY_CREDIT;
      }
  const out: Record<string, number> = {};
  for (const m of MUSCLE_GROUPS) out[m] = (raw[m] * 7) / windowDays;
  return out;
}

/** Sets for muscle `m` in the calendar week `offset` weeks ago, and per exercise. */
export function muscleWeek(days: Days, m: string, offset: number, now: number) {
  const n = new Date(now);
  const ws = new Date(n.getFullYear(), n.getMonth(), n.getDate() - ((n.getDay() + 6) % 7) - 7 * offset);
  const we = new Date(ws);
  we.setDate(we.getDate() + 7);
  let v = 0;
  const by: Record<string, number> = {};
  for (const d of Object.keys(days)) {
    const x = parseYmd(d);
    if (x < ws || x >= we) continue;
    for (const s of workingSets(days, d)) {
      const e = EXERCISE_BY_NAME[s.ex];
      if (!e) continue;
      const a = e.primary.includes(m) ? PRIMARY_CREDIT : e.secondary.includes(m) ? SECONDARY_CREDIT : 0;
      if (a) {
        v += a;
        by[s.ex] = (by[s.ex] || 0) + a;
      }
    }
  }
  return { v, by };
}
