import { describe, expect, it } from 'vitest';
import { estimateOneRm, parseRir, RIR_CAP } from '../../../src/domain/oneRm';
import { bootLegacy } from '../support';

const L = bootLegacy();

describe('oneRm', () => {
  it('matches legacy e1 over a grid of weight × reps × RIR', () => {
    const rirs = [undefined, null, '', 0, 1, 2, 3, 4, 5, 9, '2', '5'];
    for (const w of [0, 2.5, 45, 100, 137.5, 315])
      for (const r of [0, 1, 2, 5, 8, 12, 20, 30])
        for (const q of rirs) expect(estimateOneRm(w, r, q as never)).toBe(L.e1(w, r, q));
  });

  it('caps RIR at 4 (RIR 4, 5 and 9 give the same estimate)', () => {
    expect(RIR_CAP).toBe(4);
    expect(estimateOneRm(100, 5, 4)).toBe(estimateOneRm(100, 9, 0));
    expect(estimateOneRm(100, 5, 5)).toBe(estimateOneRm(100, 5, 4));
    expect(estimateOneRm(100, 5, 9)).toBe(estimateOneRm(100, 5, 4));
    expect(estimateOneRm(100, 5, 3)).toBeLessThan(estimateOneRm(100, 5, 4));
  });

  it('a single rep to failure is the weight itself; RIR lifts a single above it', () => {
    expect(estimateOneRm(200, 1)).toBe(200);
    expect(estimateOneRm(200, 1, 0)).toBe(200);
    expect(estimateOneRm(200, 1, 1)).toBeCloseTo(200 * (1 + 2 / 30));
    expect(estimateOneRm(200, 0, 1)).toBe(200);
  });

  it('parseRir matches legacy', () => {
    for (const v of ['', null, undefined, 'w', '0', '3', '5', 2]) expect(parseRir(v as never)).toEqual(L.rirOf(v));
  });
});
