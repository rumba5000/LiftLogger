import { describe, expect, it } from 'vitest';
import { STANDARDS, thresholds } from '../../../src/domain/standards';
import { confidenceOf, rankData, scoreAt, scoreOf, tierColor, tierName, TIERS, MAX_SCORE } from '../../../src/domain/rank';
import { bandOf, ffmiOf, FFMI_BANDS } from '../../../src/domain/ffmi';
import { SCENARIOS, type LegacyState } from '../../fixtures/generate';
import type { AppState, Profile } from '../../../src/domain/types';
import { bootLegacy, clone, NOW } from '../support';

const L = bootLegacy();
const asLegacyStd = (s: (typeof STANDARDS)[number]) => [s.exercise, s.ratio, s.group, s.kind, s.lowerBody ? 1 : 0, s.source];

describe('standards', () => {
  it('table is identical to legacy', () => {
    expect(STANDARDS.map(asLegacyStd)).toEqual(L.STD);
  });

  it('thresholds match legacy for every lift × sex × units × height setting', () => {
    const profiles: [Profile, 'lb' | 'kg'][] = [
      [{ sex: 'm', bw: 180, h: 178, bf: 15 }, 'lb'],
      [{ sex: 'm', bw: 82, h: 190, bf: 15 }, 'kg'],
      [{ sex: 'm', bw: 250, h: null, bf: null }, 'lb'],
      [{ sex: 'f', bw: 135, h: 150, bf: 25 }, 'lb'],
      [{ sex: 'f', bw: 60, h: 163, bf: 25 }, 'kg'],
      [{ sex: 'm', bw: 150, h: 140, bf: 10 }, 'lb'],
    ];
    for (const [profile, units] of profiles)
      for (const rkH of [undefined, false]) {
        L.setS({ units, days: {}, profile, rkH });
        for (const s of STANDARDS) expect(thresholds(s, profile, units, rkH !== false)).toEqual(L.thresholds(asLegacyStd(s)));
      }
  });

  it('height adjustment is capped at ±8%', () => {
    const s = STANDARDS[0];
    const base = thresholds(s, { sex: 'm', bw: 180, h: 176, bf: null }, 'lb', true)[2];
    expect(thresholds(s, { sex: 'm', bw: 180, h: 100, bf: null }, 'lb', true)[2] / base).toBeCloseTo(1.08, 10);
    expect(thresholds(s, { sex: 'm', bw: 180, h: 250, bf: null }, 'lb', true)[2] / base).toBeCloseTo(0.92, 10);
    expect(thresholds(s, { sex: 'm', bw: 180, h: 250, bf: null }, 'lb', false)[2]).toBe(base);
  });

  it('allometric scaling: doubling bodyweight scales thresholds by 2^0.67', () => {
    const s = STANDARDS[0];
    const a = thresholds(s, { sex: 'm', bw: 100, h: null, bf: null }, 'kg', true)[2];
    const b = thresholds(s, { sex: 'm', bw: 200, h: null, bf: null }, 'kg', true)[2];
    expect(b / a).toBeCloseTo(Math.pow(2, 0.67), 12);
  });
});

describe('tiers and score', () => {
  const b = [50, 80, 100, 130, 170, 210, 250];
  it('scoreOf matches legacy at and around every boundary', () => {
    const xs = [0, 49.99, 50, 50.01, 65, 79.99, 80, 80.01, 99.999, 100, 129.99, 130, 169.99, 170, 209.99, 210, 249.99, 250, 1000];
    for (const x of xs) expect(scoreOf(x, b)).toBe(L.scoreOf(x, b));
  });
  it('tier edges: each tier is 3 steps; 18 steps; capped below 18', () => {
    expect(scoreOf(50, b)).toBe(0);
    expect(scoreOf(80, b)).toBe(3);
    expect(scoreOf(100, b)).toBe(6);
    expect(scoreOf(250, b)).toBe(MAX_SCORE);
    expect(tierName(0)).toBe('Beginner I');
    expect(tierName(2.999)).toBe('Beginner III');
    expect(tierName(3)).toBe('Novice I');
    expect(tierName(MAX_SCORE)).toBe('World Class III');
    expect(tierName(42)).toBe('World Class III');
    for (const sc of [0, 0.5, 2.999, 3, 5.99, 6, 8.999, 9, 12, 15, 17, 17.98, 17.99, 17.999, 20])
      expect([tierName(sc), tierColor(sc)]).toEqual([L.tierName(sc), L.tierCol(sc)]);
    expect(TIERS).toEqual(L.TIERS);
  });
  it('confidence labels match legacy across kinds, sources, reps and RIR', () => {
    for (const s of STANDARDS)
      for (const r of [1, 3, 4, 8, 9, 12, 13, 20])
        for (const rir of [undefined, null, 0, 2, 4, 7]) {
          const best = { r, rir } as never;
          const lg = L.confOf(asLegacyStd(s), best);
          expect(confidenceOf(s, best)).toEqual({ level: lg.lvl, why: lg.why });
        }
  });
});

type LegacyLift = {
  n: string;
  v: number;
  b: number[];
  sc: number;
  grp: string;
  kind: string;
  src: string;
  d: string;
  reps: number;
  cf: { lvl: string; why: string[] };
};
const mapLift = (l: LegacyLift) => ({
  name: l.n,
  e1rm: l.v,
  bounds: l.b,
  score: l.sc,
  group: l.grp,
  kind: l.kind,
  source: l.src,
  date: l.d,
  reps: l.reps,
  confidence: { level: l.cf.lvl, why: l.cf.why },
});

describe('rankData / scoreAt parity on fixtures', () => {
  const states: [string, LegacyState][] = Object.entries(SCENARIOS).map(([k, f]) => [k, f()]);
  states.push(['steady-no-machines-no-height', { ...SCENARIOS.steady(), rkM: false, rkH: false }]);
  for (const [name, st] of states)
    for (const win of [90, 180, 0])
      it(`${name}, window ${win}`, () => {
        L.setS(clone(st));
        L.setRkWin(win);
        const lg = L.rankData();
        const mine = rankData(clone(st) as AppState, win, NOW);
        if (!lg) return expect(mine).toBeNull();
        expect(mine!.overall).toBe(lg.overall);
        expect(mine!.lifts).toEqual(lg.lifts.map(mapLift));
        expect(Object.keys(mine!.byGroup)).toEqual(Object.keys(lg.grp));
        for (const end of ['2026-01-05', '2026-02-20', '2026-03-18'])
          for (const w of [90, 180]) expect(scoreAt(clone(st) as AppState, end, w)).toBe(L.scoreAt(end, w));
      });
});

describe('FFMI', () => {
  it('matches legacy over a grid, and uses the 6.3 normalisation', () => {
    for (const units of ['lb', 'kg'] as const)
      for (const bw of [55, 80, 150, 200])
        for (const bf of [5, 15, 30])
          for (const h of [150, 175, 195]) {
            L.setS({ units, days: {} });
            expect(ffmiOf(bw, bf, h, units)).toEqual(L.ffmiOf(bw, bf, h));
          }
    const f = ffmiOf(80, 10, 180, 'kg');
    expect(f.norm).toBe(f.raw);
    const g = ffmiOf(80, 10, 170, 'kg');
    expect(g.norm - g.raw).toBeCloseTo(6.3 * 0.1, 12);
  });
  it('band edges match legacy', () => {
    for (const sex of ['m', 'f'] as const)
      for (const [edge] of FFMI_BANDS[sex]) for (const v of [edge - 0.001, edge, edge + 0.001]) expect(bandOf(v, sex)).toEqual(L.bandOf(v, sex));
    expect(bandOf(30, 'm')).toEqual({ k: 5, frac: 1 });
    expect(bandOf(10, 'm')).toEqual({ k: 0, frac: 0 });
  });
});
