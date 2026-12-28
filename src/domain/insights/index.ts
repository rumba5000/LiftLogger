import { DAY_MS, daysBetween, parseYmd, todayOf } from '../dates';
import { monthDay } from '../format';
import { estimateOneRm } from '../oneRm';
import { workingSets } from '../sets';
import type { AppState } from '../types';
import { buildContext } from './context';
import { RULES, type Insight } from './rules';

export type { Insight, Tone } from './rules';

/** Insights need this span between first and latest log, and this many sessions. */
export const MIN_SPAN_DAYS = 21;
export const MIN_SESSIONS = 6;

export type InsightsResult = { need: string; prog?: number; early?: string; list?: undefined } | { list: Insight[]; need?: undefined };

/** Multi-week pattern insights, sorted by priority (stable). */
export function insights(state: AppState, now: number): InsightsResult {
  const days = state.days;
  const today = todayOf(now);
  const dates = Object.keys(days)
    .filter(d => d <= today && days[d].sets.length)
    .sort();
  if (!dates.length) return { need: 'Log a few weeks of training and patterns will show up here.' };
  const span = daysBetween(dates[0], today);
  if (span < MIN_SPAN_DAYS || dates.length < MIN_SESSIONS) {
    const unlock = new Date(parseYmd(dates[0]).getTime() + MIN_SPAN_DAYS * DAY_MS);
    let prs = 0;
    const best: Record<string, number> = {};
    for (const d of dates)
      for (const s of workingSets(days, d)) {
        const v = estimateOneRm(s.w, s.r, s.rir);
        if (best[s.ex] && v > best[s.ex]) prs++;
        if (!best[s.ex] || v > best[s.ex]) best[s.ex] = v;
      }
    const exCount = Object.keys(days).filter(d => d <= today && workingSets(days, d).length).length
      ? new Set(dates.flatMap(d => workingSets(days, d).map(s => s.ex))).size
      : 0;
    return {
      prog: Math.min(1, span / MIN_SPAN_DAYS),
      early: `So far: ${dates.length} session${dates.length === 1 ? '' : 's'}, ${exCount} exercises, ${prs} PR${prs === 1 ? '' : 's'} since your first log.`,
      need: `Insights compare patterns across weeks, so they need 21+ days between your first and latest logs, plus 6 sessions. Your logs cover ${span} day${span === 1 ? '' : 's'} (${monthDay(dates[0])} to today) with ${dates.length} session${dates.length === 1 ? '' : 's'}, so insights unlock around ${unlock.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}. The week streak up top counts calendar weeks (Mon–Sun) with at least one session, so a few days that cross two week boundaries can already show a 3-week streak.`,
    };
  }
  const out: Insight[] = [];
  const add = (tone: Insight['tone'], title: string, text: string, pri: number) => out.push({ tone, title, text, pri });
  const ctx = buildContext(state, now, dates);
  for (const rule of RULES) rule(ctx, add);
  out.sort((a, b) => b.pri - a.pri);
  return { list: out };
}
