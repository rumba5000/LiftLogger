/* Insight rules, in the exact legacy evaluation order. Each adds zero or more insights. */
import { DAY_MS, daysBetween, parseYmd, toYmd } from '../dates';
import { fmt, pctSigned as pctS } from '../format';
import { groupLabel } from '../muscles';
import { workingSets } from '../sets';
import { statusDays } from '../status';
import type { DatedSet } from '../types';
import type { InsightContext } from './context';

export type Tone = 'win' | 'watch' | 'note';
export interface Insight {
  tone: Tone;
  title: string;
  text: string;
  /** priority: higher shows first */
  pri: number;
}
export type Add = (tone: Tone, title: string, text: string, pri: number) => void;
export type Rule = (c: InsightContext, add: Add) => void;

export const PUSH = ['chest', 'front delts', 'side delts', 'triceps'];
export const PULL = ['lats', 'upper back', 'rear delts', 'biceps'];
const MAJOR = ['chest', 'lats', 'upper back', 'side delts', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps', 'calves'];

/** 1. Fatigue / under-recovery: several lifts trending down, or one lift down alone. */
export const fatigueRule: Rule = (c, add) => {
  const { recent, recentNames: rn, down, up, weekTotals: wk, last3, prev3, cutDays28: cut28, fastDays28: fast28 } = c;
  const volNow = last3.reduce((a, k) => a + wk[k]._sets, 0) / Math.max(1, last3.length);
  const volPrev = prev3.length ? prev3.reduce((a, k) => a + wk[k]._sets, 0) / prev3.length : 0;
  if (rn.length >= 3 && (down.length >= 3 || (down.length >= 2 && down.length >= rn.length * 0.4))) {
    const hiVol = down.filter(n => c.avgGroup(c.groupOf(n)!, last3) >= 14);
    const spike = volPrev > 0 && volNow >= volPrev * 1.25;
    add(
      'watch',
      'Several lifts trending down',
      `${down.length} of your ${rn.length} regularly logged lifts dropped over the last ${Math.round(Math.max(...down.map(n => recent[n].weeks)))} weeks (${down
        .slice(0, 3)
        .map(n => n + ' ' + pctS(recent[n].pct))
        .join(', ')}). ` +
        (spike || hiVol.length
          ? `Weekly volume is ${spike ? `up ${pctS(volNow / volPrev - 1)} on the 3 weeks before` : 'high for the muscles involved'}, which fits fatigue building faster than you recover. A lighter week usually brings the numbers back above where they were. `
          : 'Overall weekly volume hasn’t jumped, so look outside the gym first. ') +
        (cut28 >= 14
          ? 'You’ve been cutting for most of this stretch, and a calorie deficit alone can explain a small strength dip. Watch whether it keeps sliding. '
          : '') +
        (fast28 >= 7
          ? 'You were fasting for part of it, and training low on food and fluids commonly costs reps. Compare sessions done fed versus fasted. '
          : '') +
        (cut28 < 14 && fast28 < 7
          ? 'Rule out sleep, eating less, stress, illness, or a different gym’s machines before blaming the program.'
          : 'Also rule out sleep, stress, illness or different machines.'),
      cut28 >= 14 || fast28 >= 7 ? 6 : 10,
    );
  } else if (down.length === 1 && rn.length >= 4 && up.length + rn.filter(n => Math.abs(recent[n].pct) < 0.03).length >= rn.length - 1) {
    const n = down[0];
    add(
      'watch',
      `${n} is down while everything else holds`,
      `It fell ${pctS(recent[n].pct)} over ${Math.round(recent[n].weeks)} weeks while your other lifts held or rose. When one lift drops alone the cause is usually local: technique, a sore joint, a different machine, or where it falls in the session. It’s rarely a recovery problem.`,
      8,
    );
  }
};

/** 2. Under-stimulus / stale lift (≥5 weeks flat). */
export const staleRule: Rule = (c, add) => {
  for (const n in c.byExercise) {
    const t = c.trend(c.sessions(n).filter(s => s.d >= c.ago(56)));
    if (!t || t.weeks < 5 || t.n < 4 || Math.abs(t.pct) >= 0.02 || c.down.includes(n)) continue;
    const g = c.groupOf(n);
    const v = g ? c.avgGroup(g, c.weeks.slice(-Math.ceil(t.weeks))) : 0;
    if (g && v < 8)
      add(
        'watch',
        `${n}: flat with low volume`,
        `Est. 1RM has barely moved (${pctS(t.pct)}) over ${Math.round(t.weeks)} weeks while ${groupLabel(g).toLowerCase()} averaged only ${fmt(v)} sets a week. Low volume plus a long plateau points to too little stimulus. Check effort first, since easy sets count the same in the log, then try adding 2–4 hard sets a week for this muscle.`,
        7,
      );
    else if (c.up.length >= 2)
      add(
        'note',
        `${n} has gone stale`,
        `It’s been flat (${pctS(t.pct)}) for ${Math.round(t.weeks)} weeks while your other lifts keep rising and ${g ? groupLabel(g).toLowerCase() + ' volume is reasonable (' + fmt(v) + ' sets/week)' : 'volume is reasonable'}. That points at the exercise, not the program. A new rep range or a variation often gets it moving again.`,
        5,
      );
  }
};

/** 3. PR streak: ≥3 consecutive session PRs spanning ≥10 days, latest within 14 days. */
export const prStreakRule: Rule = (c, add) => {
  for (const n in c.byExercise) {
    const l = c.sessions(n);
    if (l.length < 4) continue;
    let best = 0,
      streak = 0,
      start: string | null = null;
    const flags = l.map(s => {
      const pr = s.top > best * 1.0001 && best > 0;
      if (s.top > best) best = s.top;
      return pr;
    });
    for (let i = l.length - 1; i >= 0 && flags[i]; i--) {
      streak++;
      start = l[i].d;
    }
    if (streak >= 3 && daysBetween(start!, l[l.length - 1].d) >= 10 && l[l.length - 1].d >= c.ago(14))
      add(
        'win',
        `PR streak: ${n}`,
        `A new best estimated 1RM in each of your last ${streak} sessions, over ${Math.round(daysBetween(start!, l[l.length - 1].d) / 7)} weeks (now ${fmt(l[l.length - 1].top)} ${c.state.units}). Whatever you’re doing for this lift is working, so keep it steady rather than piling on more.`,
        6,
      );
  }
};

/** 4. Reps climbing at the same weight (+2 reps over ≥14 days, last 6 weeks). */
export const repsClimbingRule: Rule = (c, add) => {
  for (const n in c.byExercise) {
    const l = c.sessions(n).filter(s => s.d >= c.ago(42) && s.best);
    if (l.length < 3) continue;
    const w = l[l.length - 1].best!.w;
    const same = l.filter(s => s.best!.w === w);
    if (same.length >= 3 && daysBetween(same[0].d, same[same.length - 1].d) >= 14 && same[same.length - 1].best!.r - same[0].best!.r >= 2)
      add(
        'win',
        `${n}: reps climbing at ${fmt(w)} ${c.state.units}`,
        `You went from ${same[0].best!.r} to ${same[same.length - 1].best!.r} reps at the same weight over ${Math.round(daysBetween(same[0].d, same[same.length - 1].d) / 7)} weeks. That’s real progress even though the weight hasn’t changed, and it’s probably time to go up.`,
        4,
      );
  }
};

/** 5. Exercises added (first logged ≤14 days ago) / dropped (not in 21 days after ≥3 sessions). */
export const addedDroppedRule: Rule = (c, add) => {
  for (const n in c.byExercise) {
    const l = c.sessions(n);
    const first = l[0].d,
      last = l[l.length - 1].d;
    if (first >= c.ago(14) && daysBetween(c.dates[0], first) >= 21)
      add(
        'note',
        `New: ${n}`,
        `First logged ${daysBetween(first, c.today)} days ago${l.length > 1 ? ` (${l.length} sessions so far)` : ''}. Expect fast early gains as you learn the movement, so don’t read its early chart as muscle growth.` +
          (c.groupOf(n) ? ` It adds to your ${groupLabel(c.groupOf(n)!).toLowerCase()} volume.` : ''),
        3,
      );
    const before = l.filter(s => s.d < c.ago(21) && s.d >= c.ago(70));
    if (last < c.ago(21) && before.length >= 3) {
      const g = c.groupOf(n);
      const vNow = g ? c.avgGroup(g, c.last3) : 0,
        vThen = g ? c.avgGroup(g, c.weeks.slice(-8, -3)) : 0;
      add(
        'note',
        `Dropped: ${n}`,
        `You logged it ${before.length} times before, but not in ${daysBetween(last, c.today)} days.` +
          (g
            ? ` ${groupLabel(g)} volume went from about ${fmt(vThen)} to ${fmt(vNow)} sets a week${vNow < vThen * 0.7 ? ', so check that something else is covering it' : ''}.`
            : ''),
        vNow < vThen * 0.7 ? 6 : 3,
      );
    }
  }
};

/** 6. Inconsistent last week vs 6-week baseline (vacation-aware), and volume spikes. */
export const lightWeekRule: Rule = (c, add) => {
  const { weeks: wks, weekTotals: wk } = c;
  if (wks.length < 4) return;
  const lk = wks[wks.length - 1];
  const base = wks.slice(-7, -1);
  const avgDays = base.reduce((a, k) => a + wk[k]._days, 0) / base.length;
  const lkEnd = toYmd(new Date(parseYmd(lk).getTime() + 6 * DAY_MS));
  const vacLk = statusDays(c.state.status, lk, lkEnd, 'vac');
  if (avgDays >= 2 && wk[lk]._days <= avgDays * 0.6 && vacLk >= 3)
    add(
      'note',
      'Vacation week',
      `${wk[lk]._days} session${wk[lk]._days === 1 ? '' : 's'} last week while you were marked on vacation. Not counted against your consistency. Expect the first session back to feel a bit rusty.`,
      2,
    );
  else if (avgDays >= 2 && wk[lk]._days <= avgDays * 0.6)
    add(
      'watch',
      'Last week was light',
      `${wk[lk]._days} session${wk[lk]._days === 1 ? '' : 's'} against your usual ${fmt(avgDays)} a week over the past ${base.length} weeks. One light week won’t cost you anything and can even work as a deload. If it repeats, weekly volume is what drops, and that’s what drives growth.`,
      5,
    );
  const vols = base.map(k => wk[k]._sets);
  const mean = vols.reduce((a, b) => a + b, 0) / vols.length;
  if (mean > 0 && wk[lk]._sets >= mean * 1.4 && wk[lk]._days >= 2)
    add(
      'watch',
      'Volume spike last week',
      `${wk[lk]._sets} sets, ${pctS(wk[lk]._sets / mean - 1)} over your ${base.length}-week average. Big jumps raise fatigue faster than fitness. Watch whether your next sessions dip.`,
      6,
    );
};

/** 7. Consistency streak: ≥2 sessions every week for ≥4 weeks. */
export const consistencyRule: Rule = (c, add) => {
  let st = 0;
  for (let i = c.weeks.length - 1; i >= 0 && c.weekTotals[c.weeks[i]]._days >= 2; i--) st++;
  if (st >= 4)
    add(
      'win',
      `${st}-week consistency streak`,
      `At least 2 sessions every week for ${st} straight weeks. Consistency is what keeps weekly volume steady, and that matters more than any single session.`,
      4,
    );
};

/** 8. Balance over the last 4 weeks: push:pull, quads:hamstrings, barely trained majors. */
export const balanceRule: Rule = (c, add) => {
  const { last4, avgGroup } = c;
  if (last4.length < 3) return;
  const push = PUSH.reduce((a, g) => a + avgGroup(g, last4), 0),
    pull = PULL.reduce((a, g) => a + avgGroup(g, last4), 0);
  if (push + pull >= 10) {
    const r = push / Math.max(pull, 0.1);
    if (r >= 1.5 || r <= 0.67)
      add(
        'note',
        r > 1 ? 'Pushing more than pulling' : 'Pulling more than pushing',
        `Over 4 weeks: ${fmt(push)} push vs ${fmt(pull)} pull sets a week. A lasting gap is a common setup for shoulder problems. Evening it out doesn’t need to be exact.`,
        4,
      );
  }
  const q = avgGroup('quads', last4),
    h = avgGroup('hamstrings', last4);
  if (q + h >= 8 && (q >= h * 2.2 || h >= q * 2.2))
    add(
      'note',
      q > h ? 'Quads far ahead of hamstrings' : 'Hamstrings far ahead of quads',
      `${fmt(q)} vs ${fmt(h)} sets a week over 4 weeks. Worth evening out, since the weaker side of the knee tends to get neglected.`,
      3,
    );
  const low = MAJOR.filter(g => avgGroup(g, last4) < 2);
  const total = last4.reduce((a, k) => a + c.weekTotals[k]._sets, 0) / last4.length;
  if (total >= 20 && low.length && low.length <= 4)
    add(
      'note',
      'Barely trained lately',
      `${low.map(groupLabel).join(', ')}: under 2 sets a week over the last 4 weeks. Fine if that’s on purpose. If not, they’re not getting much growth stimulus.`,
      2,
    );
};

/** 9. Bodyweight context (profile log over 6 weeks) vs goal and strength. */
export const bodyweightRule: Rule = (c, add) => {
  const p = c.state.profile;
  const log = ((p && p.log) || []).filter(e => e.d >= c.ago(42)).sort((a, b) => (a.d < b.d ? -1 : 1));
  if (!(log.length >= 2 && daysBetween(log[0].d, log[log.length - 1].d) >= 21)) return;
  const { recent, recentNames: rn } = c;
  const ch = (log[log.length - 1].bw - log[0].bw) / log[0].bw;
  const med = rn.length ? rn.map(n => recent[n].pct).sort((a, b) => a - b)[Math.floor(rn.length / 2)] : 0;
  const wks = Math.round(daysBetween(log[0].d, log[log.length - 1].d) / 7);
  if (ch <= -0.02 && med < 0.02 && med > -0.06)
    add(
      'note',
      med >= -0.02 ? 'Strength holding while weight drops' : 'Small strength dip while weight drops',
      `Bodyweight ${pctS(ch)} over ${wks} weeks, and your typical lift ${pctS(med)}. ` +
        (med >= -0.02
          ? 'Holding strength during a cut is a good result, not a plateau.'
          : 'A small dip is normal when you’re eating less. It’s worth watching only if it keeps growing.'),
      3,
    );
  const g = c.statusNow.goal;
  if (g === 'cut' && ch > -0.005)
    add(
      'watch',
      'Cutting, but weight isn’t dropping',
      `Marked as cutting, but bodyweight moved ${pctS(ch)} over ${wks} weeks. Either the deficit is smaller than planned or water and food timing are hiding it. Weigh in at the same time of day for a cleaner trend.`,
      5,
    );
  if (g === 'bulk' && ch < 0.005)
    add(
      'watch',
      'Bulking, but weight isn’t rising',
      `Marked as bulking, but bodyweight moved ${pctS(ch)}. Without a surplus, the extra muscle you’re eating for is unlikely to show up.` +
        (med < 0.02 ? ' Your lifts are flat too, which fits.' : ''),
      6,
    );
  if (g === 'maint' && Math.abs(ch) >= 0.03)
    add('note', 'Maintenance is drifting', `Marked as maintaining, but bodyweight moved ${pctS(ch)}. That may be intentional, or a sign intake changed.`, 3);
  if (ch >= 0.02 && med >= 0.03)
    add(
      'win',
      'Gaining weight and strength together',
      `Bodyweight ${pctS(ch)} and your typical lift ${pctS(med)}. Check FFMI on the Rank tab to see how much of the gain is lean mass.`,
      3,
    );
};

/** 10. Return after a break of ≥10 days within the last 6 weeks; also bulking with flat lifts. */
export const breakRule: Rule = (c, add) => {
  const { dates, byExercise: ex } = c;
  for (let i = 1; i < dates.length; i++) {
    const gap = daysBetween(dates[i - 1], dates[i]);
    if (gap < 10 || dates[i] < c.ago(42)) continue;
    const pre = dates[i - 1],
      post = dates.slice(i, i + 3);
    const deltas: number[] = [];
    for (const n in ex) {
      const b =
        ex[n][pre] ||
        c
          .sessions(n)
          .filter(s => s.d <= pre)
          .pop();
      const a = post.map(d => ex[n][d]).find(Boolean);
      if (b && a) deltas.push(a.top / b.top - 1);
    }
    if (deltas.length >= 2) {
      const m = deltas.sort((a, b) => a - b)[Math.floor(deltas.length / 2)];
      const vacGap = statusDays(c.state.status, dates[i - 1], dates[i], 'vac') >= gap / 2;
      add(
        'note',
        `Back after ${gap} days off${vacGap ? ' (vacation)' : ''}`,
        `Your first sessions back were ${pctS(m)} against right before the break on the same lifts. Strength lost over a short break is mostly fatigue and rustiness, and it usually comes back within a couple of weeks.`,
        3,
      );
    }
  }
  if (c.bulkDays28 >= 21 && c.recentNames.length >= 3 && c.up.length === 0 && c.down.length === 0)
    add(
      'note',
      'Bulking with flat lifts',
      `You’ve been marked as bulking for most of the last 4 weeks, but none of your regular lifts rose. Check that you’re really in a surplus, since a weekly weigh-in shows it fastest, and that sets are taken close to failure.`,
      5,
    );
};

/** 11. Effort (RIR), only once ratings span 3+ weeks: effort mix and same-load effort drift. */
export const effortRule: Rule = (c, add) => {
  const { dates } = c;
  const days = c.state.days;
  const rated: DatedSet[] = [];
  for (const d of dates) if (d >= c.ago(42)) for (const s of workingSets(days, d)) if (s.rir != null) rated.push({ ...s, d });
  if (!(rated.length && daysBetween(rated[0].d, rated[rated.length - 1].d) >= 21)) return;
  const r4 = dates.filter(d => d >= c.ago(28)).flatMap(d => workingSets(days, d));
  const rr = r4.filter(s => s.rir != null);
  if (rr.length >= 12 && rr.length >= r4.length * 0.4) {
    const easy = rr.filter(s => s.rir! >= 4).length / rr.length,
      hard = rr.filter(s => s.rir! <= 3).length / rr.length,
      fail = rr.filter(s => s.rir === 0).length / rr.length;
    if (easy >= 0.4)
      add(
        'watch',
        'Many sets far from failure',
        `${Math.round(easy * 100)}% of your rated sets over 4 weeks ended with 4+ reps left. Research suggests strength gains hold up at that distance, but muscle growth tends to improve when sets end closer to failure. Your weekly set counts probably overstate the stimulus.`,
        7,
      );
    else if (fail >= 0.5)
      add(
        'note',
        'Most sets taken to failure',
        `${Math.round(fail * 100)}% of rated sets over 4 weeks were at RIR 0. Studies are mixed on whether full failure beats stopping 1–2 reps short for growth, and it costs more fatigue, so try it on your last set of each exercise.`,
        4,
      );
    else if (hard >= 0.7)
      add(
        'win',
        'Effort is where it should be',
        `${Math.round(hard * 100)}% of rated sets over 4 weeks ended within 0–3 reps of failure. Your weekly set counts are a fair measure of what you’re actually doing.`,
        2,
      );
  }
  // same load + reps, effort shifting over weeks
  type Drift = { n: string; k: string; a: number; b: number; wk_: number };
  const harder: Drift[] = [],
    easier: Drift[] = [];
  const byEx: Record<string, DatedSet[]> = {};
  for (const s of rated) (byEx[s.ex] = byEx[s.ex] || []).push(s);
  for (const n in byEx) {
    const l = byEx[n];
    const key = (s: DatedSet) => s.w + 'x' + s.r;
    const groups: Record<string, DatedSet[]> = {};
    for (const s of l) (groups[key(s)] = groups[key(s)] || []).push(s);
    for (const k in groups) {
      const g = groups[k];
      if (g.length < 3 || daysBetween(g[0].d, g[g.length - 1].d) < 14) continue;
      const a = (g[0].rir! + (g[1] ? g[1].rir! : g[0].rir!)) / 2,
        b = (g[g.length - 1].rir! + g[g.length - 2].rir!) / 2;
      const wk_ = Math.round(daysBetween(g[0].d, g[g.length - 1].d) / 7);
      if (a - b >= 1.5) harder.push({ n, k, a, b, wk_ });
      else if (b - a >= 1.5) easier.push({ n, k, a, b, wk_ });
      break;
    }
  }
  const one = (x: Drift, dir: string) => `Same ${x.k.replace('x', ' × ')}, but RIR ${dir} from about ${fmt(x.a)} to ${fmt(x.b)} over ${x.wk_} weeks.`;
  const cut28 = c.cutDays28,
    fast28 = c.fastDays28;
  if (harder.length >= 3)
    add(
      'watch',
      `${harder.length} lifts feel harder at the same weight`,
      `${harder
        .slice(0, 4)
        .map(x => x.n)
        .join(
          ', ',
        )}${harder.length > 4 ? ' and more' : ''}: same weight and reps, but you’re rating them closer to failure than a few weeks ago. When this shows up across many lifts at once, it usually means fatigue is building up, and it often appears before the numbers drop. ` +
        (cut28 >= 14
          ? 'You’re cutting, which makes this more likely and recovery slower. A lighter week or a short diet break are both reasonable.'
          : fast28 >= 7
            ? 'You’ve been fasting part of this time, so compare fed and fasted sessions before changing the program.'
            : 'A lighter week is the usual fix.'),
      9,
    );
  else
    for (const x of harder)
      add(
        'watch',
        `${x.n} is feeling harder`,
        one(x, 'fell') +
          ' Harder at the same load is an early fatigue sign that often shows before the numbers drop. If it’s only this lift, check technique, the machine, or a sore joint.',
        6,
      );
  if (easier.length >= 3)
    add(
      'win',
      `${easier.length} lifts getting easier`,
      `${easier
        .slice(0, 4)
        .map(x => x.n)
        .join(', ')}: same weight and reps, rated further from failure than before. You’re stronger than the weights show, so it’s time to add load.`,
      5,
    );
  else for (const x of easier) add('win', `${x.n} is getting easier`, one(x, 'rose') + ' You’re stronger than the weight shows, so it’s time to add load.', 5);
};

/** Evaluation order matters: insights with equal priority keep this order. */
export const RULES: Rule[] = [
  fatigueRule,
  staleRule,
  prStreakRule,
  repsClimbingRule,
  addedDroppedRule,
  lightWeekRule,
  consistencyRule,
  balanceRule,
  bodyweightRule,
  breakRule,
  effortRule,
];
