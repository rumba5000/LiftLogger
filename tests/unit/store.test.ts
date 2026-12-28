import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../../src/state/store';
import { migrate, SCHEMA_VERSION } from '../../src/state/schema';
import { dayDoc } from '../../src/state/persistence/claudeDb';
import { SCENARIOS, TODAY, type LegacyState } from '../fixtures/generate';
import { mockRuntime, settle } from './mockRuntime';
import { loadLegacy } from './legacyHarness';
import { NOW } from './support';

const memory = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

/** Legacy-format states, including fields and edge cases the generators don't produce. */
function legacyStates(): [string, LegacyState & Record<string, unknown>][] {
  const out: [string, LegacyState & Record<string, unknown>][] = Object.entries(SCENARIOS).map(([k, f]) => [k, f()]);
  out.push([
    'every optional field',
    {
      units: 'kg',
      days: {
        '2025-01-02': {
          sets: [
            { id: 'a', ex: 'Leg Press', w: 100, r: 10, t: 1 },
            { id: 'b', ex: 'Leg Press', w: 50, r: 10, rir: null, wu: true, t: 2 },
            { id: 'c', ex: 'Custom ✓ <b>', w: 0, r: 12, rir: 5, st: 'f', t: 3 },
          ],
          rt: 'Old routine name',
          note: 'note "quoted" <tag>',
          dur: 61,
        },
        '2025-01-03': { sets: [{ id: 'd', ex: 'Butterfly', w: 70.25, r: 8, rir: 0, st: 'd', t: 4 }], rt: '' },
      },
      routines: [{ name: 'X', items: [{ ex: 'Leg Press', sets: 3, w: '', r: '', note: '', rest: 45, ss: true }] }],
      profile: { sex: 'f', bw: 61.5, h: null, bf: null, log: [] },
      feat: { rest: true, rir: false, unknownFlag: true },
      status: [{ d: '2025-01-01', goal: 'none', vac: true, fast: false }],
      prevMode: 'any',
      rkM: false,
      rkH: false,
      pbar: 0,
      someFutureField: { nested: [1, 2] },
    },
  ]);
  return out;
}

describe('schema and legacy round trip', () => {
  for (const [name, st] of legacyStates())
    it(`loads, migrates and saves "${name}" without loss`, () => {
      const raw = JSON.stringify(st);
      const storage = memory({ 'liftlog.v1': raw, 'liftlog.sess': 'null', 'liftlog.clip': '{"from":"2025-01-02","rt":"","sets":[]}' });
      const store = createStore(storage, () => NOW);
      expect(store.state).toEqual({ ...JSON.parse(raw), schemaVersion: SCHEMA_VERSION });
      // loading alone writes nothing (legacy only writes on change)
      expect(storage.m.get('liftlog.v1')).toBe(raw);
      store.persist();
      const saved = JSON.parse(storage.m.get('liftlog.v1')!);
      const { schemaVersion, ...rest } = saved;
      expect(schemaVersion).toBe(SCHEMA_VERSION);
      expect(rest).toEqual(JSON.parse(raw));
      expect(JSON.stringify(rest)).toBe(raw); // key order preserved too
      // second load is a no-op migration
      expect(createStore(storage, () => NOW).state).toEqual(saved);
      expect(store.clip).toEqual({ from: '2025-01-02', rt: '', sets: [] });
    });

  it('invalid stored data falls back to the default like legacy', () => {
    for (const bad of [undefined, 'null', '{}', '[]', '"x"', '{bad json', '{"units":"kg"}'])
      expect(createStore(memory(bad === undefined ? {} : { 'liftlog.v1': bad })).state).toEqual({ units: 'lb', days: {} });
  });

  it('migrate only adds the version stamp', () => {
    const s = { units: 'lb', days: { a: { sets: [], rt: '' } } };
    expect(migrate(structuredClone(s))).toEqual({ ...s, schemaVersion: 1 });
    expect(migrate({ ...s, schemaVersion: 1 })).toEqual({ ...s, schemaVersion: 1 });
  });

  it('day docs keep note and dur, and never carry undefined', () => {
    expect(dayDoc(TODAY, { sets: [], rt: '', note: 'n', dur: 50 })).toEqual({ date: TODAY, sets: [], rt: '', note: 'n', dur: 50 });
    expect(Object.keys(dayDoc(TODAY, { sets: [], rt: 'A' }))).toEqual(['date', 'sets', 'rt']);
    expect(Object.keys(dayDoc(TODAY, { sets: [], rt: undefined as never, note: '', dur: 0 }))).toEqual(['date', 'sets', 'rt']);
  });

  it('session older than 8 hours is discarded and the key is rewritten as null; rest only kept while running', () => {
    const storage = memory({
      'liftlog.sess': JSON.stringify({ day: TODAY, rt: 'A', start: NOW - 9 * 3600e3 }),
      'liftlog.rest': JSON.stringify({ end: NOW - 1, total: 90, label: 'x' }),
    });
    const s = createStore(storage, () => NOW);
    expect(s.session).toBeNull();
    expect(storage.m.get('liftlog.sess')).toBe('null');
    expect(s.rest).toEqual({ end: 0, total: 0, label: '' });
  });
});

describe('store writes match legacy (local storage and cloud ops)', () => {
  afterEach(() => vi.useRealTimers());
  for (const [name, st] of legacyStates().slice(0, 3))
    it(name, async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);
      const d0 = Object.keys(st.days).sort().pop()!;
      const remote = { [`data/users/u1/${d0}`]: { date: d0, sets: [{ id: 'r', ex: 'Leg Press', w: 1, r: 1, t: 1 }], rt: 'Lower', note: 'remote', dur: 33 } };
      const legacyRt = mockRuntime(remote),
        mineRt = mockRuntime(remote);
      const raw = JSON.stringify(st);
      const L = loadLegacy({ ls: { 'liftlog.v1': raw }, claude: legacyRt.claude });
      (globalThis as { claude?: unknown }).claude = mineRt.claude;
      const storage = memory({ 'liftlog.v1': raw });
      const store = createStore(storage);
      await store.connectCloud({ onSynced() {}, onFeatures() {}, onRemote() {} });
      await settle();
      const set = { id: 'n1', ex: 'Butterfly', w: 100, r: 8, rir: 2, t: NOW };
      const ops: [(l: typeof L) => void, () => void][] = [
        [l => l.setDay_(TODAY, [set], 'Upper'), () => store.setDay(TODAY, [set], 'Upper')],
        [
          l => {
            l.getS().days[TODAY].dur = 40;
            l.pushDay(TODAY);
          },
          () => {
            store.state.days[TODAY].dur = 40;
            store.pushDay(TODAY);
          },
        ],
        [
          l => {
            l.getS().days[TODAY].note = 'n';
            l.pushDay(TODAY);
          },
          () => {
            store.state.days[TODAY].note = 'n';
            store.pushDay(TODAY);
          },
        ],
        [l => l.setDay_(TODAY, [set, { ...set, id: 'n2' }]), () => store.setDay(TODAY, [set, { ...set, id: 'n2' }])],
        [l => l.saveR([{ name: 'Q', items: [] }]), () => store.saveRoutines([{ name: 'Q', items: [] }])],
        [l => l.saveP({ sex: 'm', bw: 1, h: null, bf: null, log: [] }), () => store.saveProfile({ sex: 'm', bw: 1, h: null, bf: null, log: [] })],
        [
          l => {
            l.getS().status = [{ d: TODAY, goal: 'cut', vac: false, fast: false }];
            l.persist();
            l.saveStatus();
          },
          () => {
            store.state.status = [{ d: TODAY, goal: 'cut', vac: false, fast: false }];
            store.persist();
            store.saveStatus();
          },
        ],
        [
          l => {
            l.getS().feat = { ...l.getS().feat, rir: false };
            l.persist();
            l.saveFeat();
          },
          () => store.toggleFeature('rir'),
        ],
        [l => l.setDay_(TODAY, []), () => store.setDay(TODAY, [])],
      ];
      for (const [legacyOp, mineOp] of ops) {
        legacyOp(L);
        mineOp();
        await settle();
        expect(mineRt.log).toEqual(legacyRt.log);
        const { schemaVersion: _v, ...mine } = JSON.parse(storage.m.get('liftlog.v1')!);
        expect(mine).toEqual(JSON.parse(L.storage.get('liftlog.v1')));
      }
      expect(mineRt.log.length).toBeGreaterThan(Object.keys(st.days).length);
      expect(mineRt.log.filter(x => x.path.endsWith(TODAY)).map(x => x.op)).toEqual(['set', 'set', 'set', 'set', 'delete']);
      expect(store.state.days[d0].note).toBe('remote');
      // remote change applied the same way
      for (const rt of [legacyRt, mineRt])
        rt.docs.set('data/users/u1/2020-01-01', { date: '2020-01-01', sets: [{ id: 'z', ex: 'Butterfly', w: 5, r: 5, t: 5 }], rt: '', extra: 'dropped' });
      legacyRt.emit('data/users/u1');
      mineRt.emit('data/users/u1');
      const { schemaVersion: _v, ...mine } = JSON.parse(storage.m.get('liftlog.v1')!);
      expect(mine).toEqual(JSON.parse(L.storage.get('liftlog.v1')));
      expect(store.state.days['2020-01-01']).toEqual({ sets: [{ id: 'z', ex: 'Butterfly', w: 5, r: 5, t: 5 }], rt: '' });
      delete (globalThis as { claude?: unknown }).claude;
    });
});
