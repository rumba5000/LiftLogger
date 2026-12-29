import { describe, expect, it } from 'vitest';
import { insights } from '../../../src/domain/insights';
import { EXERCISE_BY_NAME } from '../../../src/domain/muscles';
import type { AppState, LoggedSet, StatusEntry } from '../../../src/domain/types';
import { SCENARIOS, TODAY, addDays, genDays, mulberry32 } from '../../fixtures/generate';
import { bootLegacy, clone, NOW } from '../support';

const L = bootLegacy();

function parity(st: AppState) {
  L.setS(clone(st));
  const legacy = L.insights();
  const mine = insights(clone(st), NOW);
  expect(mine).toEqual(legacy);
  return mine;
}
const titles = (st: AppState) => (parity(st).list || []).map(i => i.title);

describe('insights parity', () => {
  for (const [name, f] of Object.entries(SCENARIOS)) it(`fixture: ${name}`, () => void parity(f() as AppState));

  it('60 randomized generated logs', () => {
    const rnd = mulberry32(99);
    for (let i = 0; i < 60; i++) {
      const goal = (['bulk', 'cut', 'maint', 'none'] as const)[Math.floor(rnd() * 4)];
      const st: AppState = {
        units: rnd() < 0.5 ? 'lb' : 'kg',
        days: genDays({
          seed: 1000 + i,
          weeks: 3 + Math.floor(rnd() * 12),
          skipChance: rnd() * 0.4,
          shape: (_e, wa) => 1 + (rnd() < 0.5 ? -1 : 1) * 0.01 * Math.max(0, 5 - wa),
          extraSets: wa => (wa < 2 && rnd() < 0.3 ? 2 : 0),
          gap: rnd() < 0.3 ? [addDays(TODAY, -35), addDays(TODAY, -22)] : undefined,
        }),
        status: [{ d: addDays(TODAY, -40), goal, vac: rnd() < 0.2, fast: rnd() < 0.2 }],
        profile: {
          sex: 'm',
          bw: 180,
          h: 180,
          bf: 15,
          log: [
            { d: addDays(TODAY, -30), bw: 180 + (rnd() - 0.5) * 10, bf: 15 },
            { d: addDays(TODAY, -2), bw: 180, bf: 15 },
          ],
        },
      };
      parity(st);
    }
  });
});

// ---------- threshold builders ----------
type E = [daysAgo: number, ex: string, w: number, r: number, rir?: number | null, sets?: number];
function mk(entries: E[], extra: Partial<AppState> = {}): AppState {
  const days: AppState['days'] = {};
  let t = 1;
  for (const [ago, ex, w, r, rir, n = 1] of entries) {
    const d = addDays(TODAY, -ago);
    const day = (days[d] = days[d] || { sets: [], rt: '' });
    for (let k = 0; k < n; k++) {
      const s: LoggedSet = { id: 'x' + t, ex, w, r, t: t++ };
      if (rir !== undefined) s.rir = rir;
      day.sets.push(s);
    }
  }
  return { units: 'lb', days, ...extra };
}
const FILL: E[] = [
  [63, 'Barbell Shrug', 100, 1],
  [60, 'Barbell Shrug', 100, 1],
  [57, 'Barbell Shrug', 100, 1],
];
const series = (ex: string, agos: number[], ws: number[], r = 1, rir?: number | null): E[] => agos.map((a, i) => [a, ex, ws[i], r, rir]);
const LIFTS = ['Barbell Bench Press - Medium Grip', 'Barbell Squat', 'Bent Over Barbell Row', 'Barbell Curl'];

/** For each rule: a log that just reaches the threshold and one that just misses it. */
const CASES: { rule: string; title: RegExp; fire: AppState; miss: AppState }[] = [
  {
    rule: '1. several lifts down (pct ≤ −4%)',
    title: /^Several lifts trending down$/,
    fire: mk([...FILL, ...LIFTS.slice(0, 3).flatMap(n => series(n, [27, 20, 13, 6], [100, 100, 96, 96]))]),
    miss: mk([...FILL, ...LIFTS.slice(0, 3).flatMap(n => series(n, [27, 20, 13, 6], [100, 100, 96.5, 96.5]))]),
  },
  {
    rule: '1b. one lift down alone',
    title: /is down while everything else holds$/,
    fire: mk([
      ...FILL,
      ...series(LIFTS[0], [27, 20, 13, 6], [100, 100, 96, 96]),
      ...LIFTS.slice(1).flatMap(n => series(n, [27, 20, 13, 6], [100, 100, 100, 100])),
    ]),
    miss: mk([
      ...FILL,
      ...series(LIFTS[0], [27, 20, 13, 6], [100, 100, 96.5, 96.5]),
      ...LIFTS.slice(1).flatMap(n => series(n, [27, 20, 13, 6], [100, 100, 100, 100])),
    ]),
  },
  {
    rule: '2. stale lift (|pct| < 2% over ≥5 weeks, low volume)',
    title: /: flat with low volume$/,
    fire: mk(series(LIFTS[0], [49, 42, 35, 28, 21, 14, 7], [100, 100, 100, 100, 100, 101.9, 101.9])),
    miss: mk(series(LIFTS[0], [49, 42, 35, 28, 21, 14, 7], [100, 100, 100, 100, 100, 102, 102])),
  },
  {
    rule: '3. PR streak (3 PRs spanning ≥10 days)',
    title: /^PR streak: /,
    fire: mk([...FILL, ...series(LIFTS[0], [40, 30, 20, 15, 10], [100, 100, 101, 102, 103])]),
    miss: mk([...FILL, ...series(LIFTS[0], [40, 30, 19, 15, 10], [100, 100, 101, 102, 103])]),
  },
  {
    rule: '4. reps climbing (+2 reps at same weight over ≥14 days)',
    title: /: reps climbing at /,
    fire: mk([...FILL, [35, LIFTS[0], 100, 5], [25, LIFTS[0], 100, 6], [14, LIFTS[0], 100, 7]]),
    miss: mk([...FILL, [35, LIFTS[0], 100, 5], [25, LIFTS[0], 100, 6], [14, LIFTS[0], 100, 6]]),
  },
  {
    rule: '5a. new exercise (first logged ≤14 days ago)',
    title: /^New: /,
    fire: mk([...FILL, [14, LIFTS[1], 100, 1], [7, LIFTS[1], 100, 1], [40, LIFTS[0], 100, 1]]),
    miss: mk([...FILL, [15, LIFTS[1], 100, 1], [7, LIFTS[1], 100, 1], [40, LIFTS[0], 100, 1]]),
  },
  {
    rule: '5b. dropped exercise (none in 21 days after ≥3 sessions)',
    title: /^Dropped: /,
    fire: mk([...series(LIFTS[0], [60, 50, 40, 22], [100, 100, 100, 100]), ...series(LIFTS[1], [14, 7, 3], [100, 100, 100])]),
    miss: mk([...series(LIFTS[0], [60, 50, 40, 21], [100, 100, 100, 100]), ...series(LIFTS[1], [14, 7, 3], [100, 100, 100])]),
  },
];

// weekly patterns: Monday-based weeks; TODAY is Wednesday (dow 2)
const mon = (weeksAgo: number) => 2 + 7 * weeksAgo; // days ago of that week's Monday
function weekly(perWeek: number[][], ex = LIFTS[0]): E[] {
  // perWeek[i] = sets per session for week i (oldest first), sessions on Mon/Thu
  const out: E[] = [];
  perWeek.forEach((sessions, i) => {
    const wa = perWeek.length - i; // completed weeks ago
    sessions.forEach((n, j) => out.push([mon(wa) - j * 3, ex, 100, 1, undefined, n]));
  });
  return out;
}
CASES.push(
  {
    rule: '6a. light week (≤60% of usual sessions)',
    title: /^Last week was light$/,
    fire: mk(weekly([[1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1]])),
    miss: mk(
      weekly([
        [1, 1],
        [1, 1],
        [1, 1],
        [1, 1],
        [1, 1],
        [1, 1],
        [1, 1],
      ]),
    ),
  },
  {
    rule: '6b. vacation week replaces the light-week warning (≥3 vacation days)',
    title: /^Vacation week$/,
    fire: mk(weekly([[1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1]]), {
      status: [
        { d: addDays(TODAY, -mon(1)), goal: 'none', vac: true, fast: false },
        { d: addDays(TODAY, -mon(1) + 3), goal: 'none', vac: false, fast: false },
      ] as StatusEntry[],
    }),
    miss: mk(weekly([[1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1]]), {
      status: [
        { d: addDays(TODAY, -mon(1)), goal: 'none', vac: true, fast: false },
        { d: addDays(TODAY, -mon(1) + 2), goal: 'none', vac: false, fast: false },
      ] as StatusEntry[],
    }),
  },
  {
    rule: '6c. volume spike (≥1.4× the 6-week mean)',
    title: /^Volume spike last week$/,
    fire: mk(
      weekly([
        [5, 5],
        [5, 5],
        [5, 5],
        [5, 5],
        [5, 5],
        [5, 5],
        [7, 7],
      ]),
    ),
    miss: mk(
      weekly([
        [5, 5],
        [5, 5],
        [5, 5],
        [5, 5],
        [5, 5],
        [5, 5],
        [7, 6],
      ]),
    ),
  },
  {
    rule: '7. consistency streak (≥2 sessions for ≥4 weeks)',
    title: /-week consistency streak$/,
    fire: mk(weekly([[1], [1], [1, 1], [1, 1], [1, 1], [1, 1]])),
    miss: mk(weekly([[1], [1], [1], [1, 1], [1, 1], [1, 1]])),
  },
);

// balance: bench = 2 push credits/set (chest 1 + front delts .5 + triceps .5); pulldown = 2.5 pull (lats 1 + 3 × .5)
const BENCH = 'Barbell Bench Press - Medium Grip',
  PULLDOWN = 'Wide-Grip Lat Pulldown';
const W6 = (n: number) => [[n], [n], [n], [n], [n], [n]];
const twoLifts = (a: string, na: number, b: string, nb: number) => [...weekly(W6(na), a), ...weekly(W6(nb), b)];
CASES.push(
  {
    rule: '8a. push:pull ≥ 1.5',
    title: /^Pushing more than pulling$/,
    fire: mk(twoLifts(BENCH, 15, PULLDOWN, 8)),
    miss: mk(twoLifts(BENCH, 14, PULLDOWN, 8)),
  },
  {
    rule: '8b. quads ≥ 2.2× hamstrings',
    title: /^Quads far ahead of hamstrings$/,
    fire: mk(twoLifts('Leg Extensions', 11, 'Seated Leg Curl', 5)),
    miss: mk(twoLifts('Leg Extensions', 10, 'Seated Leg Curl', 5)),
  },
);

const bwLog = (a: number, b: number) => ({
  profile: {
    sex: 'm' as const,
    bw: b,
    h: 180,
    bf: 15,
    log: [
      { d: addDays(TODAY, -30), bw: a, bf: 15 },
      { d: addDays(TODAY, -2), bw: b, bf: 15 },
    ],
  },
});
const base6 = series(LIFTS[0], [40, 33, 26, 19, 12, 5], [100, 100, 100, 100, 100, 100]);
CASES.push(
  {
    rule: '9a. weight down ≥2% with strength holding',
    title: /^Strength holding while weight drops$/,
    fire: mk(base6, bwLog(200, 196)),
    miss: mk(base6, bwLog(200, 196.2)),
  },
  {
    rule: '9b. cutting but weight not dropping (> −0.5%)',
    title: /^Cutting, but weight isn’t dropping$/,
    fire: mk(base6, { ...bwLog(200, 199.1), status: [{ d: addDays(TODAY, -50), goal: 'cut', vac: false, fast: false }] }),
    miss: mk(base6, { ...bwLog(200, 199), status: [{ d: addDays(TODAY, -50), goal: 'cut', vac: false, fast: false }] }),
  },
  {
    rule: '10. return after a break (gap ≥10 days)',
    title: /^Back after 10 days off$/,
    fire: mk([...FILL, ...[LIFTS[0], LIFTS[1]].flatMap(n => series(n, [40, 35, 30, 20, 15], [100, 100, 100, 98, 99]))]),
    miss: mk([...FILL, ...[LIFTS[0], LIFTS[1]].flatMap(n => series(n, [40, 35, 30, 21, 15], [100, 100, 100, 98, 99]))]),
  },
);

// effort: 20 rated sets in the last 4 weeks, ratings spanning ≥21 days
const effort = (easy: number) => mk(Array.from({ length: 20 }, (_, i) => [27 - Math.round((i * 27) / 19), LIFTS[i % 4], 100 + i, 5, i < easy ? 4 : 2] as E));
const drift = (rirs: number[]) => mk([...FILL, ...[35, 28, 21, 14].map((a, i) => [a, LIFTS[0], 100, 5, rirs[i]] as E)]);
CASES.push(
  { rule: '11a. ≥40% of rated sets far from failure', title: /^Many sets far from failure$/, fire: effort(8), miss: effort(7) },
  { rule: '11b. same load feels harder (RIR −1.5)', title: /is feeling harder$/, fire: drift([3, 3, 2, 1]), miss: drift([3, 3, 2, 2]) },
  { rule: '11c. same load feels easier (RIR +1.5)', title: /is getting easier$/, fire: drift([1, 1, 2, 3]), miss: drift([1, 1, 2, 2]) },
);

describe('insight rule thresholds (each case also checked against legacy)', () => {
  it('balance lifts credit the expected muscles', () => {
    expect(EXERCISE_BY_NAME['Leg Extensions'].primary).toEqual(['quads']);
    expect(EXERCISE_BY_NAME['Seated Leg Curl'].primary).toEqual(['hamstrings']);
    expect(EXERCISE_BY_NAME[PULLDOWN].secondary).toHaveLength(3);
  });
  for (const c of CASES)
    it(c.rule, () => {
      expect(
        titles(c.fire).some(t => c.title.test(t)),
        'fires at threshold: ' + titles(c.fire).join(' | '),
      ).toBe(true);
      expect(
        titles(c.miss).some(t => c.title.test(t)),
        'misses below threshold: ' + titles(c.miss).join(' | '),
      ).toBe(false);
    });

  it('needs 21 days and 6 sessions before insights unlock', () => {
    const five = mk(series(LIFTS[0], [30, 25, 20, 15, 10], [100, 100, 100, 100, 100]));
    expect(parity(five).need).toMatch(/^Insights compare patterns/);
    const short = mk(series(LIFTS[0], [20, 16, 12, 8, 4, 1], [100, 100, 100, 100, 100, 100]));
    expect(parity(short).need).toMatch(/^Insights compare patterns/);
    const ok = mk(series(LIFTS[0], [21, 16, 12, 8, 4, 1], [100, 100, 100, 100, 100, 100]));
    expect(parity(ok).list).toBeDefined();
    expect(parity(mk([])).need).toBe('Log a few weeks of training and patterns will show up here.');
  });
});
