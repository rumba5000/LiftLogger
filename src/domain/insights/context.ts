import { DAY_MS, daysAgo, daysBetween, parseYmd, todayOf, toYmd, weekKey } from '../dates';
import { EXERCISE_BY_NAME, creditSet } from '../muscles';
import { estimateOneRm } from '../oneRm';
import { workingSets } from '../sets';
import { statusAt, type StatusAt } from '../status';
import type { AppState } from '../types';

export interface ExerciseSession {
  d: string;
  /** best e1RM of the session */
  top: number;
  sets: number;
  /** heaviest set (ties: more reps) */
  best: { w: number; r: number } | null;
}
export interface Trend {
  /** change of the last two sessions' average vs the first two */
  pct: number;
  weeks: number;
  n: number;
}
/** Per completed week: _sets, _days, and fractional sets per muscle group. */
export type WeekTotals = Record<string, number> & { _sets: number; _days: number };

export interface InsightContext {
  state: AppState;
  now: number;
  today: string;
  /** dates up to today with at least one set */
  dates: string[];
  ago: (n: number) => string;
  byExercise: Record<string, Record<string, ExerciseSession>>;
  sessions: (name: string) => ExerciseSession[];
  trend: (list: ExerciseSession[]) => Trend | null;
  weekTotals: Record<string, WeekTotals>;
  /** completed week keys from the first logged week up to (not including) this week */
  weeks: string[];
  avgGroup: (group: string, keys: string[]) => number;
  last4: string[];
  last3: string[];
  prev3: string[];
  groupOf: (name: string) => string | undefined;
  /** lifts with ≥3 sessions in the last 28 days spanning ≥2 weeks */
  recent: Record<string, Trend>;
  recentNames: string[];
  down: string[];
  up: string[];
  statusNow: StatusAt;
  cutDays28: number;
  fastDays28: number;
  bulkDays28: number;
}

export const STRENGTH_DOWN = -0.04;
export const STRENGTH_UP = 0.03;

export function buildContext(state: AppState, now: number, dates: string[]): InsightContext {
  const days = state.days;
  const today = todayOf(now);
  const ago = (n: number) => daysAgo(now, n);
  const byExercise: Record<string, Record<string, ExerciseSession>> = {};
  for (const d of dates)
    for (const s of workingSets(days, d)) {
      const e = (byExercise[s.ex] = byExercise[s.ex] || {});
      const r = (e[d] = e[d] || { d, top: 0, sets: 0, best: null });
      const v = estimateOneRm(s.w, s.r, s.rir);
      r.sets++;
      if (v > r.top) r.top = v;
      if (!r.best || s.w > r.best.w || (s.w === r.best.w && s.r > r.best.r)) r.best = { w: s.w, r: s.r };
    }
  const sessions = (n: string) => Object.values(byExercise[n]).sort((a, b) => (a.d < b.d ? -1 : 1));
  const trend = (list: ExerciseSession[]): Trend | null => {
    if (list.length < 3) return null;
    const f = list.slice(0, 2),
      l = list.slice(-2);
    const a = f.reduce((x, y) => x + y.top, 0) / f.length,
      b = l.reduce((x, y) => x + y.top, 0) / l.length;
    return { pct: a ? (b - a) / a : 0, weeks: daysBetween(list[0].d, list[list.length - 1].d) / 7, n: list.length };
  };
  // weekly fractional sets per muscle group (completed weeks only)
  const thisWeek = weekKey(today);
  const weekTotals: Record<string, WeekTotals> = {};
  for (const d of dates) {
    const k = weekKey(d);
    if (k === thisWeek) continue;
    const w = (weekTotals[k] = weekTotals[k] || ({ _sets: 0, _days: 0 } as WeekTotals));
    w._days++;
    for (const s of workingSets(days, d)) {
      w._sets++;
      if (!EXERCISE_BY_NAME[s.ex]) continue;
      creditSet(w, s.ex);
    }
  }
  // fill empty weeks between first and last
  const weeks: string[] = [];
  {
    const c = parseYmd(weekKey(dates[0]));
    const end = parseYmd(thisWeek);
    while (c < end) {
      const k = toYmd(c);
      weeks.push(k);
      if (!weekTotals[k]) weekTotals[k] = { _sets: 0, _days: 0 } as WeekTotals;
      c.setDate(c.getDate() + 7);
    }
  }
  const avgGroup = (g: string, ks: string[]) => (ks.length ? ks.reduce((a, k) => a + (weekTotals[k][g] || 0), 0) / ks.length : 0);
  const groupOf = (n: string) => EXERCISE_BY_NAME[n] && EXERCISE_BY_NAME[n].primary[0];
  const recent: Record<string, Trend> = {};
  for (const n in byExercise) {
    const t = trend(sessions(n).filter(s => s.d >= ago(28)));
    if (t && t.weeks >= 2) recent[n] = t;
  }
  const recentNames = Object.keys(recent);
  const span28: StatusAt[] = [];
  {
    const x = parseYmd(ago(27));
    for (let i = 0; i < 28; i++) {
      span28.push(statusAt(state.status, toYmd(x)));
      x.setDate(x.getDate() + 1);
    }
  }
  return {
    state,
    now,
    today,
    dates,
    ago,
    byExercise,
    sessions,
    trend,
    weekTotals,
    weeks,
    avgGroup,
    last4: weeks.slice(-4),
    last3: weeks.slice(-3),
    prev3: weeks.slice(-6, -3),
    groupOf,
    recent,
    recentNames,
    down: recentNames.filter(n => recent[n].pct <= STRENGTH_DOWN),
    up: recentNames.filter(n => recent[n].pct >= STRENGTH_UP),
    statusNow: statusAt(state.status, today),
    cutDays28: span28.filter(s => s.goal === 'cut').length,
    fastDays28: span28.filter(s => s.fast).length,
    bulkDays28: span28.filter(s => s.goal === 'bulk').length,
  };
}

export { DAY_MS };
