/** Pure computations behind the Progress tab cards. */
import { DAY_MS, parseYmd, todayOf, toYmd, weekStart } from './dates';
import { fmt } from './format';
import { EXERCISE_BY_NAME, MUSCLE_GROUPS, creditSet } from './muscles';
import { estimateOneRm } from './oneRm';
import { scoreAt } from './rank';
import { exerciseHistory, workingSets } from './sets';
import type { AppState, DatedSet, DayLog, Days, LoggedSet, Units } from './types';
import { PUSH, PULL } from './insights/rules';

export interface Point {
  x: number;
  y: number;
}
type ScoreFn = (s: LoggedSet) => number;
const e1 = (s: Pick<LoggedSet, 'w' | 'r' | 'rir'>) => estimateOneRm(s.w, s.r, s.rir);

/** Range cut date for `rangeDays` (0 = all time). */
export const rangeCut = (rangeDays: number, now: number) => (rangeDays ? toYmd(new Date(now - rangeDays * DAY_MS)) : '0000');

/** Week-start keys from the cut (or first log) through this week. */
export function weeksFrom(days: Days, cut: string, now: number): string[] {
  const today = todayOf(now);
  const ks: string[] = [];
  const c = weekStart(cut === '0000' ? Object.keys(days).sort()[0] || today : cut);
  const end = weekStart(today);
  while (c <= end) {
    ks.push(toYmd(c));
    c.setDate(c.getDate() + 7);
  }
  return ks;
}

/** Fractional sets per muscle group for dates a..b inclusive. */
export function groupSets(days: Days, a: string, b: string): Record<string, number> {
  const g: Record<string, number> = {};
  for (const d of Object.keys(days)) {
    if (d < a || d > b) continue;
    for (const s of workingSets(days, d)) if (EXERCISE_BY_NAME[s.ex]) creditSet(g, s.ex);
  }
  return g;
}

// ---------- selected-exercise charts ----------
export const topSet = <T extends LoggedSet>(list: T[], score: ScoreFn) => list.reduce((a, s) => (score(s) > score(a) ? s : a));

/** Why the session's top set differs from the previous one, in words. */
export function whyChange(p: LoggedSet | null, c: LoggedSet, score: ScoreFn, units: Units): string {
  if (!p) return 'First session in range';
  const dv = score(c) - score(p);
  if (Math.abs(dv) < 0.05 && p.w === c.w && p.r === c.r) return 'Same top set';
  const bits: string[] = [];
  if (c.w !== p.w) bits.push(`${c.w > p.w ? '+' : '−'}${fmt(Math.abs(c.w - p.w))} ${units}`);
  if (c.r !== p.r) bits.push(`${c.r > p.r ? '+' : '−'}${Math.abs(c.r - p.r)} rep${Math.abs(c.r - p.r) === 1 ? '' : 's'}`);
  if ((c.rir ?? null) !== (p.rir ?? null)) {
    if (c.rir != null && p.rir != null) bits.push(`RIR ${p.rir}→${c.rir}`);
    else bits.push(c.rir != null ? `RIR ${c.rir} logged` : 'no RIR this time');
  }
  let s = bits.join(', ');
  if (c.w === p.w && c.r !== p.r) s += ' at same weight';
  if (c.w === p.w && c.r === p.r && bits.length) s += ' (same weight and reps)';
  return s || 'Same top set';
}

export interface SessionRow {
  d: string;
  t: DatedSet;
  v: number;
  pr: boolean;
  delta: number | null;
  why: string;
  n: number;
}

/** One row per session of `name`: top set, its score, PR flag, change vs previous session. */
export function sessionRows(history: Record<string, DatedSet[]>, name: string, cut: string, score: ScoreFn, units: Units): SessionRow[] {
  const sess: Record<string, DatedSet[]> = {};
  for (const s of history[name]) (sess[s.d] = sess[s.d] || []).push(s);
  const rows: SessionRow[] = [];
  let prevTop: DatedSet | null = null,
    best = 0;
  for (const d of Object.keys(sess).sort()) {
    const t = topSet(sess[d], score);
    const v = score(t);
    const isPR = best > 0 && v > best + 1e-9;
    if (v > best) best = v;
    if (d >= cut) rows.push({ d, t, v, pr: isPR, delta: prevTop ? v - score(prevTop) : null, why: whyChange(prevTop, t, score, units), n: sess[d].length });
    prevTop = t;
  }
  return rows;
}

/** Start/now/change and least-squares weekly trend (% of start per week). */
export function rowsSummary(rows: SessionRow[]) {
  const a = rows[0],
    b = rows[rows.length - 1];
  const change = b.v - a.v;
  const xs = rows.map(r => (parseYmd(r.d).getTime() - parseYmd(a.d).getTime()) / 864e5 / 7),
    ys = rows.map(r => r.v);
  const mx = xs.reduce((p, q) => p + q, 0) / xs.length,
    my = ys.reduce((p, q) => p + q, 0) / ys.length;
  let num = 0,
    den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (ys[i] - my);
    den += (x - mx) ** 2;
  });
  const slope = den ? num / den : 0;
  const ratePct = a.v ? (slope / a.v) * 100 : 0;
  return { first: a, last: b, change, ratePct, hasTrend: rows.length > 2 };
}

export interface ExerciseProgress {
  /** bodyweight-only exercise: scores are reps */
  bodyweight: boolean;
  score: ScoreFn;
  inRange: string[];
  best: Point[];
  top: Point[];
  volume: Point[];
  rows: SessionRow[];
  /** 3-session moving average of row scores */
  average: Point[];
  allTimeBest: number;
  heaviest: number;
  change: number;
  changePct: number;
}

export function exerciseProgress(history: Record<string, DatedSet[]>, name: string, cut: string, units: Units): ExerciseProgress {
  const list = history[name];
  const sess: Record<string, DatedSet[]> = {};
  for (const s of list) (sess[s.d] = sess[s.d] || []).push(s);
  const ds = Object.keys(sess).sort();
  const inRange = ds.filter(d => d >= cut);
  const pt = (d: string, y: number) => ({ x: parseYmd(d).getTime(), y });
  const bodyweight = !Math.max(...list.map(s => s.w));
  const score: ScoreFn = s => (bodyweight ? s.r : e1(s));
  const best = inRange.map(d => pt(d, Math.max(...sess[d].map(score))));
  const top = inRange.map(d => pt(d, Math.max(...sess[d].map(s => s.w))));
  const volume = inRange.map(d =>
    pt(
      d,
      sess[d].reduce((a, s) => a + s.w * s.r, 0),
    ),
  );
  const rows = sessionRows(history, name, cut, score, units);
  const average = rows.map((r, i) => {
    const w = rows.slice(Math.max(0, i - 2), i + 1);
    return { x: parseYmd(r.d).getTime(), y: w.reduce((a, b) => a + b.v, 0) / w.length };
  });
  const change = best.length > 1 ? best[best.length - 1].y - best[0].y : 0;
  const changePct = best.length > 1 ? (change / best[0].y) * 100 : 0;
  return {
    bodyweight,
    score,
    inRange,
    best,
    top,
    volume,
    rows,
    average,
    allTimeBest: Math.max(...list.map(score)),
    heaviest: Math.max(...list.map(s => s.w)),
    change,
    changePct,
  };
}

/** Working sets per week (keys are week-start timestamps, sorted as strings like legacy). */
export function weeklySets(days: Days, cut: string): Point[] {
  const wk: Record<string, number> = {};
  for (const d of Object.keys(days)) {
    if (d < cut) continue;
    const k = weekStart(d).getTime();
    wk[k] = (wk[k] || 0) + workingSets(days, d).length;
  }
  return Object.keys(wk)
    .sort()
    .map(k => ({ x: +k, y: wk[k] }));
}

/** Heaviest weight per rep count (1–12 reps). */
export function repRecords<T extends LoggedSet>(list: T[]): Record<number, T> {
  const rm: Record<number, T> = {};
  for (const s of list) {
    if (s.r > 12) continue;
    if (!rm[s.r] || s.w > rm[s.r].w) rm[s.r] = s;
  }
  return rm;
}
export const TRAINING_PERCENTS = [95, 90, 85, 80, 75, 70, 65, 60];
export const TYPICAL_REPS: Record<number, number> = { 95: 2, 90: 3, 85: 5, 80: 7, 75: 9, 70: 11, 65: 14, 60: 17 };
export const trainingWeight = (best: number, pct: number) => Math.round((best * pct) / 100 / 2.5) * 2.5;

// ---------- top movers ----------
export interface Mover {
  n: string;
  ch: number;
  bn: number;
  bt: number;
}
/** Best e1RM in the last 4 weeks vs the 4 weeks before. */
export function topMovers(days: Days, now: number): { all: Mover[]; up: Mover[]; down: Mover[] } {
  const h = exerciseHistory(days);
  const a4 = toYmd(new Date(now - 27 * DAY_MS)),
    a8 = toYmd(new Date(now - 55 * DAY_MS));
  const out: Mover[] = [];
  for (const n in h) {
    const l = h[n];
    if (!Math.max(...l.map(s => s.w))) continue;
    const cur = l.filter(s => s.d >= a4),
      then = l.filter(s => s.d >= a8 && s.d < a4);
    if (!cur.length || !then.length) continue;
    const bn = Math.max(...cur.map(e1)),
      bt = Math.max(...then.map(e1));
    out.push({ n, ch: bn / bt - 1, bn, bt });
  }
  out.sort((x, y) => y.ch - x.ch);
  return {
    all: out,
    up: out.filter(x => x.ch > 0.005).slice(0, 3),
    down: out
      .filter(x => x.ch < -0.005)
      .slice(-3)
      .reverse(),
  };
}

// ---------- effort mix ----------
export type EffortWeek = { x: number; k: string } & Partial<Record<'hard' | 'easy' | 'un' | 'warm', number>>;
export function effortWeeks(days: Days, cut: string, now: number): EffortWeek[] {
  const ks = weeksFrom(days, cut, now).slice(-16);
  const weeks: EffortWeek[] = ks.map(k => ({ x: parseYmd(k).getTime(), k }));
  const idx = Object.fromEntries(ks.map((k, i) => [k, i]));
  for (const d of Object.keys(days)) {
    const i = idx[toYmd(weekStart(d))];
    if (i == null) continue;
    for (const s of days[d].sets) {
      const w = weeks[i];
      const k = s.wu ? 'warm' : s.rir == null ? 'un' : s.rir >= 4 ? 'easy' : 'hard';
      w[k] = (w[k] || 0) + 1;
    }
  }
  return weeks;
}

// ---------- muscle distribution ----------
export function muscleDistribution(days: Days, rangeDays: number, now: number) {
  const n = rangeDays || 28;
  const t = todayOf(now),
    a = toYmd(new Date(now - (n - 1) * DAY_MS)),
    pa = toYmd(new Date(now - (2 * n - 1) * DAY_MS)),
    pb = toYmd(new Date(now - n * DAY_MS));
  const cur = groupSets(days, a, t),
    then = groupSets(days, pa, pb);
  const perWeek = 7 / n;
  const groups = MUSCLE_GROUPS.filter(g => cur[g] || then[g]).sort((x, y) => (cur[y] || 0) - (cur[x] || 0));
  const max = Math.max(1, ...groups.map(g => Math.max(cur[g] || 0, then[g] || 0) * perWeek));
  return { n, max, rows: groups.map(g => ({ g, v: (cur[g] || 0) * perWeek, p: (then[g] || 0) * perWeek })) };
}

// ---------- balance over time ----------
export function balanceSeries(days: Days, cut: string, now: number) {
  const ks = weeksFrom(days, cut, now).slice(-16);
  const pushPull: Point[] = [],
    quadsHams: Point[] = [];
  for (const k of ks) {
    const e = toYmd(new Date(parseYmd(k).getTime() + 6 * 864e5));
    const g = groupSets(days, k, e);
    const sum = (a: string[]) => a.reduce((x, m) => x + (g[m] || 0), 0);
    const x = parseYmd(k).getTime();
    if (sum(PUSH) + sum(PULL) >= 2) pushPull.push({ x, y: +(sum(PUSH) / Math.max(0.5, sum(PULL))).toFixed(2) });
    if ((g.quads || 0) + (g.hamstrings || 0) >= 2) quadsHams.push({ x, y: +((g.quads || 0) / Math.max(0.5, g.hamstrings || 0)).toFixed(2) });
  }
  const all = [...pushPull, ...quadsHams];
  const even: Point[] = all.length
    ? [
        { x: Math.min(...all.map(p => p.x)), y: 1 },
        { x: Math.max(...all.map(p => p.x)), y: 1 },
      ]
    : [];
  return { pushPull, quadsHams, even };
}

// ---------- duration ----------
/** Minutes: stored duration, else first→last set timestamps + 2 min (3+ sets, 8–240 min). */
export function sessionDuration(day: DayLog): number | null {
  if (day.dur) return day.dur;
  const ts = day.sets.map(s => s.t).filter(Boolean);
  if (ts.length < 3) return null;
  const m = (Math.max(...ts) - Math.min(...ts)) / 60000 + 2;
  return m >= 8 && m <= 240 ? Math.round(m) : null;
}
export function durationSeries(days: Days, cut: string) {
  const points: Point[] = [],
    density: number[] = [];
  for (const d of Object.keys(days).sort()) {
    if (d < cut) continue;
    const m = sessionDuration(days[d]);
    if (!m) continue;
    points.push({ x: parseYmd(d).getTime(), y: m });
    density.push(workingSets(days, d).length / (m / 60));
  }
  return { points, density };
}

// ---------- strength trend ----------
/** Overall rank score +1 per week (so the axis starts at 1). */
export function strengthTrend(state: AppState, cut: string, rankWindow: number, now: number): Point[] {
  const pts: Point[] = [];
  for (const k of weeksFrom(state.days, cut, now).slice(-26)) {
    const e = toYmd(new Date(Math.min(now, parseYmd(k).getTime() + 6 * 864e5)));
    const v = scoreAt(state, e, rankWindow || 180);
    if (v != null) pts.push({ x: parseYmd(k).getTime(), y: +(v + 1).toFixed(2) });
  }
  return pts;
}

// ---------- report ----------
export function periodReport(days: Days, mode: 'm' | 'y', offset: number, now: number) {
  const n = new Date(now);
  let a: string, b: string, pa: string, pb: string, label: string;
  if (mode === 'm') {
    const s = new Date(n.getFullYear(), n.getMonth() - offset, 1),
      e = new Date(n.getFullYear(), n.getMonth() - offset + 1, 0);
    const ps = new Date(n.getFullYear(), n.getMonth() - offset - 1, 1),
      pe = new Date(n.getFullYear(), n.getMonth() - offset, 0);
    a = toYmd(s);
    b = toYmd(e);
    pa = toYmd(ps);
    pb = toYmd(pe);
    label = s.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  } else {
    const y = n.getFullYear() - offset;
    a = y + '-01-01';
    b = y + '-12-31';
    pa = y - 1 + '-01-01';
    pb = y - 1 + '-12-31';
    label = String(y);
  }
  const stat = (x: string, y: string) => {
    const ds = Object.keys(days).filter(d => d >= x && d <= y && workingSets(days, d).length);
    let sets = 0,
      vol = 0;
    for (const d of ds)
      for (const s of workingSets(days, d)) {
        sets++;
        vol += s.w * s.r;
      }
    return { n: ds.length, sets, vol };
  };
  const cur = stat(a, b),
    prev = stat(pa, pb);
  let prs = 0;
  const gain: Record<string, number> = {},
    best: Record<string, number> = {};
  for (const d of Object.keys(days).sort()) {
    if (d > b) break;
    for (const s of workingSets(days, d)) {
      const v = e1(s);
      if (d >= a && best[s.ex] && v > best[s.ex] + 1e-9) {
        prs++;
        gain[s.ex] = (gain[s.ex] || 0) + (v - best[s.ex]);
      }
      if (!best[s.ex] || v > best[s.ex]) best[s.ex] = v;
    }
  }
  const g = groupSets(days, a, b);
  const topMuscle = Object.entries(g).sort((x, y) => y[1] - x[1])[0] as [string, number] | undefined;
  const topGains = Object.entries(gain)
    .sort((x, y) => y[1] - x[1])
    .slice(0, 3);
  return { label, cur, prev, prs, topGains, topMuscle };
}

// ---------- personal records table ----------
export function personalRecords(history: Record<string, DatedSet[]>, names: string[]) {
  return names
    .map(n => {
      let b: DatedSet | null = null;
      for (const s of history[n]) if (!b || e1(s) > e1(b)) b = s;
      const heaviest = Math.max(...history[n].map(s => s.w));
      if (!heaviest) b = history[n].reduce((a, s) => (s.r > a.r ? s : a));
      return { name: n, best: b!, heaviest, key: heaviest ? e1(b!) : -1 / b!.r };
    })
    .sort((a, b) => b.key - a.key);
}

/** Exercise names ordered by number of logged working sets (most first). */
export const exercisesByVolume = (history: Record<string, DatedSet[]>) => Object.keys(history).sort((a, b) => history[b].length - history[a].length);
