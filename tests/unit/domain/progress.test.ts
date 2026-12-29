import { describe, expect, it } from 'vitest';
import { statusAt, statusDays } from '../../../src/domain/status';
import { exerciseHistory, recentExercises, setKind, withKind } from '../../../src/domain/sets';
import {
  groupSets,
  sessionDuration,
  sessionRows,
  topSet,
  weeksFrom,
  whyChange,
  rangeCut,
  topMovers,
  effortWeeks,
  muscleDistribution,
  balanceSeries,
  durationSeries,
  strengthTrend,
  periodReport,
  personalRecords,
  exercisesByVolume,
  exerciseProgress,
  weeklySets,
} from '../../../src/domain/progress';
import { nextRoutineIndex, previousSets, setTableRows, DEFAULT_ROUTINES, type Pending } from '../../../src/domain/routines';
import { monthCells, weekStreak } from '../../../src/domain/calendar';
import { finishSummary } from '../../../src/domain/session';
import { plateMath } from '../../../src/domain/plates';
import { estimateOneRm } from '../../../src/domain/oneRm';
import { SCENARIOS, TODAY, addDays } from '../../fixtures/generate';
import type { AppState } from '../../../src/domain/types';
import { bootLegacy, clone, NOW } from '../support';

const L = bootLegacy();
const FIX = Object.entries(SCENARIOS).map(([k, f]) => [k, f() as AppState] as const);

describe('status context', () => {
  it('statusAt / statusDays match legacy on every day of the fixtures', () => {
    for (const [, st] of FIX) {
      L.setS(clone(st));
      for (let i = -100; i <= 2; i++) {
        const d = addDays(TODAY, i);
        expect(statusAt(st.status, d)).toEqual(L.statusAt(d));
      }
      for (const key of ['vac', 'fast'] as const)
        expect(statusDays(st.status, addDays(TODAY, -60), TODAY, key)).toBe(L.statusDays(addDays(TODAY, -60), TODAY, key));
    }
  });
});

describe('sets and history', () => {
  it('history, recent, kinds match legacy', () => {
    for (const [, st] of FIX) {
      L.setS(clone(st));
      expect(exerciseHistory(st.days)).toEqual(L.history());
      expect(recentExercises(st.days)).toEqual(L.recent());
    }
    for (const s of [{}, { wu: true }, { st: 'd' }, { st: 'f' }, { wu: true, st: 'd' }] as never[]) expect(setKind(s)).toBe(L.stOf(s));
    for (const k of ['n', 'w', 'd', 'f'] as const)
      expect(withKind({ id: 'a', wu: true, st: 'd' } as never, k)).toEqual(L.withType({ id: 'a', wu: true, st: 'd' }, k));
  });
});

describe('progress helpers parity', () => {
  for (const [name, st] of FIX)
    it(name, () => {
      L.setS(clone(st));
      const h = exerciseHistory(st.days);
      for (const rng of [30, 90, 0]) {
        const cut = rangeCut(rng, NOW);
        expect(weeksFrom(st.days, cut, NOW)).toEqual(L.weeksFrom(cut));
        for (const n of Object.keys(h)) {
          const bw = !Math.max(...h[n].map(s => s.w));
          const score = (s: { w: number; r: number; rir?: number | null }) => (bw ? s.r : estimateOneRm(s.w, s.r, s.rir));
          expect(sessionRows(h, n, cut, score, st.units)).toEqual(L.renderE1x(L.history(), n, cut, score, bw));
          expect(topSet(h[n], score)).toEqual(L.topSet(L.history()[n], score));
        }
      }
      for (const d of Object.keys(st.days)) expect(sessionDuration(st.days[d])).toBe(L.sessDur(d));
      for (const [a, b] of [
        ['2026-01-01', '2026-01-31'],
        ['2026-03-01', TODAY],
        ['0000', '9999'],
      ])
        expect(groupSets(st.days, a, b)).toEqual(L.groupSets(a, b));
    });

  it('whyChange covers weight, reps and RIR changes like legacy', () => {
    L.setS({ units: 'kg', days: {} });
    const sc = (s: { w: number; r: number; rir?: number | null }) => estimateOneRm(s.w, s.r, s.rir);
    const sets = [
      { w: 100, r: 5 },
      { w: 100, r: 5, rir: 2 },
      { w: 102.5, r: 5, rir: 2 },
      { w: 100, r: 6, rir: 1 },
      { w: 100, r: 6 },
      { w: 97.5, r: 4, rir: null },
      { w: 100, r: 5, rir: 3 },
    ] as never[];
    expect(whyChange(null, sets[0], sc, 'kg')).toBe(L.whyChange(null, sets[0], sc));
    for (const p of sets) for (const c of sets) expect(whyChange(p, c, sc, 'kg')).toBe(L.whyChange(p, c, sc));
  });
});

describe('routines and set table', () => {
  it('next routine, previous sets and set-table rows match legacy', () => {
    for (const [, st] of FIX) {
      const routines = st.routines || DEFAULT_ROUTINES;
      for (const day of [TODAY, addDays(TODAY, -5), addDays(TODAY, -30)]) {
        L.setS(clone(st));
        L.setDay(day);
        expect(nextRoutineIndex(st.days, routines, day)).toBe(L.nextUp());
        for (const r of routines)
          for (const it of r.items) {
            expect(previousSets(st.days, it.ex, r.name, day, st.prevMode)).toEqual(L.prevSets(it.ex, r.name));
            const pendings: Pending[] = [
              { extra: 0, types: [], vals: [] },
              { extra: 2, types: ['w', 'n', 'd', 'f'], vals: [{ w: '50' }, {}, { r: '3', q: '2' }] },
            ];
            for (const p of pendings) {
              L.resetPend();
              L.getPend()[day + '|' + it.ex] = clone(p);
              const lg = L.rowsFor(it, r.name);
              expect(setTableRows(st.days, day, it, r.name, clone(p), true, st.prevMode)).toEqual(lg);
            }
          }
      }
    }
  });
});

describe('characterized outputs on fixtures (rendered values also covered by e2e)', () => {
  for (const [name, st] of FIX)
    it(name, () => {
      const h = exerciseHistory(st.days);
      const names = exercisesByVolume(h);
      const cut = rangeCut(90, NOW);
      expect({
        calendar: monthCells(st.days, 2026, 2),
        streak: weekStreak(st.days, NOW),
        movers: topMovers(st.days, NOW),
        effort: effortWeeks(st.days, cut, NOW),
        dist: muscleDistribution(st.days, 90, NOW),
        balance: balanceSeries(st.days, cut, NOW),
        duration: durationSeries(st.days, cut),
        strength: strengthTrend(st, cut, 180, NOW),
        reportM: periodReport(st.days, 'm', 1, NOW),
        reportY: periodReport(st.days, 'y', 0, NOW),
        prs: personalRecords(h, names),
        weekly: weeklySets(st.days, cut),
        first: names[0] && { ...exerciseProgress(h, names[0], cut, st.units), score: undefined },
      }).toMatchSnapshot();
    });

  it('finish summary on the steady fixture', () => {
    const st = SCENARIOS.steady();
    const d = Object.keys(st.days).sort().pop()!;
    expect(finishSummary(st.days, { day: d, rt: 'Upper', start: 0 }, 'lb')).toMatchSnapshot();
  });

  it('plate math', () => {
    expect(plateMath(227, 45, 'lb')).toEqual({ ok: true, loaded: 225, perSide: [['45', 2]] });
    expect(plateMath(100, 20, 'kg')).toEqual({
      ok: true,
      loaded: 100,
      perSide: [
        ['25', 1],
        ['15', 1],
      ],
    });
    expect(plateMath(45, 45, 'lb')).toEqual({ ok: false, justBar: true });
    expect(plateMath(20, 45, 'lb')).toEqual({ ok: false, justBar: false });
  });
});
