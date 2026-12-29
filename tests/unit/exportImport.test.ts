import { describe, expect, it } from 'vitest';
import { combine, countDataset, exportDataset, exportJson, parseImport } from '../../src/data/exportImport';
import { Repository } from '../../src/data/repository';
import { migrate, SCHEMA_VERSION } from '../../src/data/schema';
import type { AppState } from '../../src/data/schema';
import { SCENARIOS, TODAY } from '../fixtures/generate';
import { legacyStates, memory } from './repository.test';

describe('legacy round trip: migrate → export → import (replace) is lossless', () => {
  for (const [name, st] of legacyStates())
    it(name, () => {
      const migrated = migrate(structuredClone(st));
      const file = exportJson(migrated, new Date('2026-03-18T14:00:00Z'));
      const parsed = parseImport(file);
      if (!parsed.ok) throw new Error(parsed.error);
      expect(parsed.source).toBe('export');
      expect(parsed.data).toEqual(migrated);
      // write it into an empty repository the way the Settings import does
      const storage = memory();
      const repo = new Repository(storage);
      repo.applyDataset(combine(repo.state as AppState, parsed.data, 'replace'));
      expect(repo.state).toEqual(migrated);
      expect(JSON.parse(storage.m.get('liftlog.v1')!)).toEqual(migrated);
    });
});

describe('export format', () => {
  it('wraps the full state with version info', () => {
    const st = migrate(SCENARIOS.steady());
    const f = exportDataset(st, new Date('2026-03-18T14:00:00Z'));
    expect(f).toMatchObject({ app: 'liftlog', format: 'liftlog-export', version: 1, schemaVersion: SCHEMA_VERSION, exportedAt: '2026-03-18T14:00:00.000Z' });
    expect(f.data).toEqual(st);
    expect(f.data).not.toBe(st);
  });
});

describe('import validation and preview', () => {
  it('accepts a legacy "Copy backup" file', () => {
    const st = SCENARIOS.steady();
    const backup = JSON.stringify({
      app: 'liftlog',
      v: 3,
      units: 'lb',
      days: st.days,
      routines: [{ name: 'A', items: [] }],
      profile: st.profile,
      features: { rir: false },
      status: st.status,
    });
    const p = parseImport(backup);
    if (!p.ok) throw new Error(p.error);
    expect(p.source).toBe('backup');
    expect(p.data).toEqual({
      units: 'lb',
      days: st.days,
      routines: [{ name: 'A', items: [] }],
      profile: st.profile,
      feat: { rir: false },
      status: st.status,
      schemaVersion: 1,
    });
  });

  it('rejects malformed input with a reason', () => {
    const bad: [string, RegExp][] = [
      ['{nope', /Not valid JSON/],
      ['{"app":"other"}', /Not a Lift log file/],
      ['{"app":"liftlog","format":"liftlog-export"}', /no data/],
      ['{"app":"liftlog","days":[]}', /days must be an object/],
      ['{"app":"liftlog","days":{"03/18/2026":{"sets":[]}}}', /bad date key/],
      ['{"app":"liftlog","days":{"2026-03-18":{"sets":[{"id":"a","ex":"X","w":"100","r":5,"t":1}]}}}', /weight and reps/],
      ['{"app":"liftlog","days":{"2026-03-18":{"sets":[{"id":"a","ex":"X","w":100,"r":5,"t":1,"st":"x"}]}}}', /set type/],
      ['{"app":"liftlog","days":{},"units":"stone"}', /units/],
      ['{"app":"liftlog","days":{},"routines":[{"items":[]}]}', /routines/],
    ];
    for (const [text, err] of bad) {
      const p = parseImport(text);
      expect(p.ok, text).toBe(false);
      if (!p.ok) expect(p.error).toMatch(err);
    }
  });

  it('counts for the preview', () => {
    const c = countDataset(migrate(SCENARIOS.steady()));
    expect(c).toMatchObject({ routines: 0, statusEntries: 2, bodyweightEntries: 7 });
    expect(c.days).toBe(Object.keys(SCENARIOS.steady().days).length);
    expect(c.sets).toBe(Object.values(SCENARIOS.steady().days).flatMap(d => d.sets).length);
    expect(c.firstDay! < c.lastDay!).toBe(true);
  });
});

describe('merge', () => {
  const base = (): AppState => ({
    units: 'kg',
    prevMode: 'any',
    days: {
      [TODAY]: {
        sets: [
          { id: 'a', ex: 'X', w: 1, r: 1, t: 1 },
          { id: 'b', ex: 'X', w: 2, r: 2, t: 3 },
        ],
        rt: 'Upper',
        note: 'local',
      },
      '2026-03-01': { sets: [{ id: 'c', ex: 'Y', w: 1, r: 1, t: 1 }], rt: '' },
    },
    status: [{ d: '2026-01-01', goal: 'cut', vac: false, fast: false }],
    feat: { rir: false },
    profile: { sex: 'm', bw: 80, h: 180, bf: 15, log: [{ d: '2026-01-01', bw: 81, bf: 15 }] },
  });
  const incoming = (): AppState => ({
    units: 'lb',
    days: {
      [TODAY]: {
        sets: [
          { id: 'b', ex: 'X', w: 9, r: 9, t: 3 },
          { id: 'n', ex: 'X', w: 3, r: 3, t: 2 },
        ],
        rt: '',
        dur: 40,
      },
      '2026-02-01': { sets: [{ id: 'd', ex: 'Z', w: 1, r: 1, t: 1 }], rt: 'Lower' },
    },
    status: [{ d: '2026-02-01', goal: 'bulk', vac: false, fast: false }],
    feat: { insights: false },
    profile: { sex: 'm', bw: 82, h: 180, bf: 14, log: [{ d: '2026-02-01', bw: 82, bf: 14 }] },
  });

  it('unites days by date and sets by id (incoming wins), keeps device preferences', () => {
    const m = combine(base(), incoming(), 'merge');
    expect(m.days[TODAY].sets.map(s => [s.id, s.w])).toEqual([
      ['a', 1],
      ['n', 3],
      ['b', 9],
    ]);
    expect(m.days[TODAY]).toMatchObject({ rt: 'Upper', note: 'local', dur: 40 });
    expect(Object.keys(m.days).sort()).toEqual(['2026-02-01', '2026-03-01', TODAY].sort());
    expect(m.status!.map(e => e.d)).toEqual(['2026-01-01', '2026-02-01']);
    expect(m.feat).toEqual({ rir: false, insights: false });
    expect(m.profile!.bw).toBe(82);
    expect(m.profile!.log!.map(e => e.d)).toEqual(['2026-01-01', '2026-02-01']);
    expect(m.units).toBe('kg');
    expect(m.prevMode).toBe('any');
  });

  it('never mutates its inputs; replace takes the incoming dataset', () => {
    const b = base(),
      i = incoming();
    const b0 = structuredClone(b),
      i0 = structuredClone(i);
    combine(b, i, 'merge');
    expect(b).toEqual(b0);
    expect(i).toEqual(i0);
    expect(combine(b, i, 'replace')).toEqual(i0);
  });
});
