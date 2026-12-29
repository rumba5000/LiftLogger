import { describe, expect, it } from 'vitest';
import { EXERCISE_BY_NAME, LIBRARY, MUSCLE_GROUPS, groupLabel, mapExerciseToGroups } from '../../../src/domain/muscles';
import { heatColor, weeklyMuscleRate, muscleWeek } from '../../../src/domain/heatmap';
import { SCENARIOS } from '../../fixtures/generate';
import { bootLegacy, NOW } from '../support';

const L = bootLegacy();

/** Hand-checked mappings for common lifts: primary = 1 set, secondary = 0.5. */
const AUDIT: [string, string[], string[]][] = [
  ['Barbell Bench Press - Medium Grip', ['chest'], ['front delts', 'triceps']],
  ['Barbell Squat', ['quads'], ['calves', 'glutes', 'hamstrings', 'lower back', 'adductors']],
  ['Barbell Deadlift', ['lower back'], ['calves', 'forearms', 'glutes', 'hamstrings', 'lats', 'upper back', 'quads', 'traps']],
  ['Bent Over Barbell Row', ['upper back'], ['biceps', 'lats', 'rear delts']],
  ['Wide-Grip Lat Pulldown', ['lats'], ['biceps', 'upper back', 'rear delts']],
  ['Pullups', ['lats'], ['biceps', 'upper back']],
  ['Barbell Curl', ['biceps'], ['forearms']],
  ['Hammer Curls', ['biceps'], ['forearms']],
  ['Side Lateral Raise', ['side delts'], ['traps']],
  ['Face Pull', ['rear delts'], ['upper back']],
  ['Romanian Deadlift', ['hamstrings'], ['calves', 'glutes', 'lower back']],
  ['Barbell Hip Thrust', ['glutes'], ['calves', 'hamstrings']],
  ['Barbell Shrug', ['traps'], []],
  ['Standing Calf Raises', ['calves'], []],
  ['Seated Leg Curl', ['hamstrings'], []],
  ['Triceps Pushdown', ['triceps'], []],
  ['Machine Shoulder (Military) Press', ['front delts'], ['side delts', 'triceps']],
  ['Butterfly', ['chest'], ['front delts']],
  ['Leg Press', ['quads'], ['calves', 'glutes', 'hamstrings', 'adductors']],
  ['Lateral Raise Machine', ['side delts'], ['traps']],
  ['Thigh Abductor', ['abductors'], ['glutes']],
  ['Plank', ['abs'], ['obliques']],
  ['Russian Twist', ['obliques'], ['lower back']],
];

describe('muscle mapping', () => {
  it('library has 764 source exercises + the added Lateral Raise Machine', () => {
    expect(LIBRARY).toHaveLength(765);
    expect(LIBRARY.map(e => e.name)).toEqual(L.EX.map((e: { n: string }) => e.n));
  });

  it('every exercise maps to the same groups as legacy (order included)', () => {
    for (let i = 0; i < LIBRARY.length; i++) {
      expect([LIBRARY[i].primary, LIBRARY[i].secondary], LIBRARY[i].name).toEqual([L.EX[i].gp, L.EX[i].gs]);
      expect(LIBRARY[i].equipment).toBe(L.EX[i].e);
    }
  });

  it('audit list: hand-checked lifts map as expected', () => {
    for (const [name, p, s] of AUDIT) {
      const e = EXERCISE_BY_NAME[name];
      expect(e, name).toBeDefined();
      expect([...e.primary].sort(), name).toEqual([...p].sort());
      expect([...e.secondary].sort(), name).toEqual([...s].sort());
    }
  });

  it('full mapping is pinned (review diffs here when the mapping changes)', () => {
    expect(LIBRARY.map(e => `${e.name} | ${e.primary.join(',')} | ${e.secondary.join(',')}`).join('\n')).toMatchSnapshot();
  });

  it('only the 20 groups are produced; no group is both primary and secondary', () => {
    expect(MUSCLE_GROUPS).toHaveLength(20);
    expect([...MUSCLE_GROUPS]).toEqual(L.GROUPS);
    for (const e of LIBRARY) {
      for (const g of [...e.primary, ...e.secondary]) expect(MUSCLE_GROUPS as readonly string[]).toContain(g);
      for (const g of e.primary) expect(e.secondary).not.toContain(g);
    }
  });

  it('labels and pattern edge cases match legacy', () => {
    for (const g of MUSCLE_GROUPS) expect(groupLabel(g)).toBe(L.gl(g));
    const cases: [string, string[], string[]][] = [
      ['Upright Row', ['shoulders'], ['traps']],
      ['Narrow Stance Squat', ['quadriceps'], []],
      ['Jump Squat', ['quadriceps'], []],
      ['Single-Leg Deadlift', ['hamstrings'], []],
      ['Reverse Curl', ['biceps'], []],
      ['Nordic Curl', ['hamstrings'], []],
      ['Cable Pullover', ['lats'], []],
      ['Dumbbell Front Raise', ['shoulders'], []],
      ['Some Row Throw', ['shoulders'], ['shoulders']],
      ['Pallof Press', ['abdominals'], ['shoulders']],
      ['Dips', ['triceps'], ['shoulders', 'chest']],
    ];
    for (const [n, p, s] of cases) {
      const lg = L.mapEx(n, p, s);
      expect(mapExerciseToGroups(n, p, s), n).toEqual({ primary: lg.p, secondary: lg.s });
    }
  });

  it('heat colour steps match legacy at every edge', () => {
    for (const v of [-1, 0, 0.01, 2.99, 3, 5.99, 6, 9.99, 10, 25]) expect(heatColor(v)).toBe(L.heat(v));
  });

  it('heatmap rates and per-week muscle sets are stable on fixtures', () => {
    const st = SCENARIOS.steady();
    const out = [3, 7, 14, 30].map(w => weeklyMuscleRate(st.days, w, NOW));
    expect(out).toMatchSnapshot();
    expect(muscleWeek(st.days, 'chest', 0, NOW)).toMatchSnapshot();
    expect(muscleWeek(st.days, 'chest', 1, NOW)).toMatchSnapshot();
  });
});
