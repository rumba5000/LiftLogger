import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SCENARIOS, TODAY, addDays, dowMon } from '../fixtures/generate';

const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);

describe('fixture generators', () => {
  for (const [name, fn] of Object.entries(SCENARIOS)) {
    it(`${name} is deterministic`, () => {
      expect(fn()).toEqual(fn());
      expect(hash(fn())).toMatchSnapshot();
    });
  }

  it('steady covers 12 weeks before today and only legacy set fields', () => {
    const days = Object.keys(SCENARIOS.steady().days).sort();
    expect(days[0] >= addDays(TODAY, -84)).toBe(true);
    expect(days.at(-1)! < TODAY).toBe(true);
    const keys = new Set(Object.values(SCENARIOS.steady().days).flatMap(d => d.sets.flatMap(s => Object.keys(s))));
    expect([...keys].sort()).toEqual(['ex', 'id', 'r', 'rir', 'st', 't', 'w', 'wu']);
  });

  it('date helpers are timezone independent', () => {
    expect(dowMon(TODAY)).toBe(2);
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09'); // across US DST start
  });
});
