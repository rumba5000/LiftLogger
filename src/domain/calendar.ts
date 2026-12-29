import { pad2, parseYmd, todayOf, toYmd, weekKey } from './dates';
import { workingSets } from './sets';
import type { Days } from './types';

/** Heat level 0–4 from working sets in a day. */
export const dayLevel = (sets: number) => (sets ? (sets < 8 ? 1 : sets < 14 ? 2 : sets < 20 ? 3 : 4) : 0);

export function monthCells(days: Days, year: number, month: number) {
  const leadingBlanks = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  let daysWithSets = 0;
  const cells = [];
  for (let i = 1; i <= count; i++) {
    const d = year + '-' + pad2(month + 1) + '-' + pad2(i);
    const sets = workingSets(days, d).length;
    if (days[d] && days[d].sets.length) daysWithSets++;
    cells.push({ d, day: i, sets, level: dayLevel(sets), rt: sets && days[d].rt ? days[d].rt : '' });
  }
  return { leadingBlanks, cells, daysWithSets };
}

/** Consecutive Monday-weeks with ≥1 logged day, ending this week or last week. */
export function weekStreak(days: Days, now: number): number {
  const weeks = new Set(Object.keys(days).map(weekKey));
  const c = parseYmd(weekKey(todayOf(now)));
  let streak = 0;
  if (!weeks.has(toYmd(c))) c.setDate(c.getDate() - 7);
  while (weeks.has(toYmd(c))) {
    streak++;
    c.setDate(c.getDate() - 7);
  }
  return streak;
}
