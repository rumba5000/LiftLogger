import { DAY_MS, toYmd, parseYmd } from './dates';
import { estimateOneRm, RIR_CAP } from './oneRm';
import { exerciseHistory } from './sets';
import { STANDARD_BY_EXERCISE, thresholds, type LiftKind, type Standard } from './standards';
import type { AppState, DatedSet } from './types';

export const TIERS: [string, string][] = [
  ['Beginner', '#8e8e93'],
  ['Novice', '#30d158'],
  ['Intermediate', '#0a84ff'],
  ['Advanced', '#bf5af2'],
  ['Elite', '#ff9f0a'],
  ['World Class', '#fa114f'],
];
export const ROMAN = ['I', 'II', 'III'];
/** 6 tiers × 3 levels */
export const STEPS = 18;
export const MAX_SCORE = 17.999;

/** Position on the 0..18 ladder: each tier spans 3 steps, linear between boundaries. */
export function scoreOf(e1rm: number, bounds: number[]): number {
  if (e1rm <= bounds[0]) return 0;
  for (let k = 0; k < 6; k++) if (e1rm < bounds[k + 1]) return k * 3 + (3 * (e1rm - bounds[k])) / (bounds[k + 1] - bounds[k]);
  return MAX_SCORE;
}
export const tierName = (score: number) => {
  const s = Math.min(17, Math.floor(score));
  return TIERS[Math.floor(s / 3)][0] + ' ' + ROMAN[s % 3];
};
export const tierColor = (score: number) => TIERS[Math.min(5, Math.floor(Math.min(17.99, score) / 3))][1];

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';
export function confidenceOf(std: Standard, best: Pick<DatedSet, 'r' | 'rir'>): { level: ConfidenceLevel; why: string[] } {
  let points = std.kind === 'm' ? 1.5 : std.kind === 'd' ? 2.5 : 3;
  const why: string[] = [];
  if (std.kind === 'm') why.push('machine (brand-dependent)');
  if (std.source === 'e') {
    points -= 1;
    why.push('estimated standard');
  } else why.push('checked standard');
  const toFailure = best.r + (best.rir != null ? Math.min(best.rir, RIR_CAP) : 0);
  if (toFailure > 12) {
    points -= 1;
    why.push(`from a ${best.r}-rep set`);
  } else if (toFailure > 8) {
    points -= 0.5;
    why.push(`from a ${best.r}-rep set`);
  }
  if (best.rir == null && toFailure > 3) {
    points -= 0.25;
    why.push('no RIR');
  }
  return { level: points >= 2.5 ? 'High' : points >= 1.5 ? 'Medium' : 'Low', why };
}

export interface RankedLift {
  name: string;
  e1rm: number;
  bounds: number[];
  score: number;
  group: string;
  kind: LiftKind;
  source: 'v' | 'e';
  date: string;
  reps: number;
  confidence: { level: ConfidenceLevel; why: string[] };
}
export interface RankResult {
  lifts: RankedLift[];
  /** best lift per muscle group */
  byGroup: Record<string, RankedLift>;
  /** average of group scores, null if nothing ranked */
  overall: number | null;
}

const e1 = (s: Pick<DatedSet, 'w' | 'r' | 'rir'>) => estimateOneRm(s.w, s.r, s.rir);

/** Rank from best e1RM per ranked lift within `windowDays` (0 = all time). Null without sex + bodyweight. */
export function rankData(state: AppState, windowDays: number, now: number): RankResult | null {
  const p = state.profile;
  if (!p || !p.sex || !(p.bw > 0)) return null;
  const cut = windowDays ? toYmd(new Date(now - windowDays * DAY_MS)) : '0000';
  const h = exerciseHistory(state.days);
  const lifts: RankedLift[] = [];
  for (const name in h) {
    const std = STANDARD_BY_EXERCISE[name];
    if (!std) continue;
    if (std.kind === 'm' && state.rkM === false) continue;
    let best: DatedSet | null = null;
    for (const x of h[name]) if (x.d >= cut && x.w > 0 && (!best || e1(x) > e1(best))) best = x;
    if (!best) continue;
    const v = e1(best),
      bounds = thresholds(std, p, state.units, state.rkH !== false),
      score = scoreOf(v, bounds);
    lifts.push({
      name,
      e1rm: v,
      bounds,
      score,
      group: std.group,
      kind: std.kind,
      source: std.source,
      date: best.d,
      reps: best.r,
      confidence: confidenceOf(std, best),
    });
  }
  const byGroup: Record<string, RankedLift> = {};
  for (const l of lifts) if (!byGroup[l.group] || l.score > byGroup[l.group].score) byGroup[l.group] = l;
  const gs = Object.values(byGroup);
  const overall = gs.length ? gs.reduce((a, l) => a + l.score, 0) / gs.length : null;
  return { lifts: lifts.sort((a, b) => b.score - a.score), byGroup, overall };
}

/** Overall score using data up to `end` within `windowDays` before it (for the trend chart). */
export function scoreAt(state: AppState, end: string, windowDays: number): number | null {
  const p = state.profile;
  if (!p || !p.sex || !(p.bw > 0)) return null;
  const start = toYmd(new Date(parseYmd(end).getTime() - (windowDays || 180) * DAY_MS));
  const h = exerciseHistory(state.days);
  const grp: Record<string, number> = {};
  for (const name in h) {
    const std = STANDARD_BY_EXERCISE[name];
    if (!std || (std.kind === 'm' && state.rkM === false)) continue;
    let best = 0;
    for (const x of h[name]) if (x.d <= end && x.d >= start && x.w > 0) best = Math.max(best, e1(x));
    if (!best) continue;
    const sc = scoreOf(best, thresholds(std, p, state.units, state.rkH !== false));
    if (grp[std.group] == null || sc > grp[std.group]) grp[std.group] = sc;
  }
  const v = Object.values(grp);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
