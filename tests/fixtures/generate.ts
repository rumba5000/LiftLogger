/**
 * Deterministic synthetic lifting logs in the legacy persisted format ("liftlog.v1").
 * Pure: no Date.now(), no Math.random(), no host-timezone dependence.
 * Every fixture is anchored to TODAY so tests run against a pinned browser clock.
 */

export const TODAY = '2026-03-18'; // a Wednesday
/** Browser clock for tests: 10:00 local in America/New_York (EDT on this date). */
export const NOW_ISO = '2026-03-18T10:00:00-04:00';
export const TZ = 'America/New_York';

export type SetType = 'n' | 'w' | 'd' | 'f';
export interface LegacySet {
  id: string;
  ex: string;
  w: number;
  r: number;
  rir?: number | null;
  wu?: true;
  st?: 'd' | 'f';
  t: number;
}
export interface LegacyDay {
  sets: LegacySet[];
  rt: string;
  note?: string;
  dur?: number;
}
export interface LegacyState {
  units: 'lb' | 'kg';
  days: Record<string, LegacyDay>;
  routines?: unknown[];
  profile?: {
    sex: string;
    bw: number;
    h: number | null;
    bf: number | null;
    log: { d: string; bw: number; bf: number | null }[];
  };
  feat?: Record<string, boolean>;
  status?: { d: string; goal: string; vac: boolean; fast: boolean }[];
  prevMode?: 'same' | 'any';
  rkM?: boolean;
  rkH?: boolean;
  pbar?: number;
}

// ---------- PRNG + date helpers ----------
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const MS_DAY = 86_400_000;
const toUTC = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUTC = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (date: string, n: number) => fromUTC(toUTC(date) + n * MS_DAY);
/** 0 = Monday ... 6 = Sunday */
export const dowMon = (date: string) => (new Date(toUTC(date)).getUTCDay() + 6) % 7;
const round = (v: number, step: number) => Math.round(v / step) * step;

// ---------- plan ----------
interface Lift {
  ex: string;
  base: number; // starting weight (lb)
  rate: number; // fractional weekly change of working weight
  reps: [number, number];
  sets: number;
  step?: number;
}
const UPPER: Lift[] = [
  { ex: 'Barbell Bench Press - Medium Grip', base: 185, rate: 0.012, reps: [5, 8], sets: 3, step: 5 },
  { ex: 'Butterfly', base: 170, rate: 0.01, reps: [8, 12], sets: 2 },
  { ex: 'Incline Dumbbell Press', base: 60, rate: 0.01, reps: [6, 10], sets: 2, step: 5 },
  { ex: 'Wide-Grip Lat Pulldown', base: 140, rate: 0.01, reps: [7, 10], sets: 2, step: 5 },
  { ex: 'T-Bar Row with Handle', base: 80, rate: 0.012, reps: [7, 10], sets: 2, step: 5 },
  { ex: 'Hammer Curls', base: 30, rate: 0.008, reps: [8, 12], sets: 2, step: 5 },
  { ex: 'Dumbbell Bicep Curl', base: 35, rate: 0.008, reps: [8, 12], sets: 2, step: 5 },
  { ex: 'Triceps Pushdown', base: 55, rate: 0.01, reps: [8, 12], sets: 2, step: 5 },
  { ex: 'Machine Shoulder (Military) Press', base: 110, rate: 0.01, reps: [6, 10], sets: 2, step: 5 },
  { ex: 'Lateral Raise Machine', base: 70, rate: 0.008, reps: [10, 14], sets: 2, step: 5 },
];
const LOWER: Lift[] = [
  { ex: 'Barbell Squat', base: 225, rate: 0.012, reps: [4, 7], sets: 3, step: 5 },
  { ex: 'Barbell Deadlift', base: 275, rate: 0.01, reps: [3, 5], sets: 2, step: 5 },
  { ex: 'Leg Press', base: 300, rate: 0.012, reps: [8, 12], sets: 2, step: 10 },
  { ex: 'Seated Leg Curl', base: 150, rate: 0.01, reps: [8, 12], sets: 2, step: 5 },
  { ex: 'Single-Leg Leg Extension', base: 110, rate: 0.01, reps: [9, 13], sets: 2, step: 5 },
  { ex: 'Standing Calf Raises', base: 200, rate: 0.008, reps: [10, 15], sets: 2, step: 10 },
  { ex: 'Thigh Abductor', base: 150, rate: 0.006, reps: [10, 15], sets: 2, step: 10 },
  { ex: 'Hip Flexor Cable March', base: 20, rate: 0, reps: [12, 15], sets: 1, step: 5 }, // custom (not in library)
];

export interface GenOptions {
  seed?: number;
  weeks?: number;
  /** weekday indexes (0=Mon) that are training days */
  days?: number[];
  skipChance?: number;
  /** multiplier on the planned weight for a session `weeksAgo` before today for exercise `ex` */
  shape?: (ex: string, weeksAgo: number) => number;
  /** extra working sets per exercise for sessions this many weeks ago */
  extraSets?: (weeksAgo: number) => number;
  rirOverride?: (ex: string, weeksAgo: number, rir: number | null) => number | null;
  excludeAfter?: Record<string, string>; // ex -> last date it may appear
  includeFrom?: Record<string, string>; // ex -> first date it may appear
  gap?: [string, string]; // inclusive date range with no sessions
}

export function genDays(o: GenOptions = {}): Record<string, LegacyDay> {
  const rnd = mulberry32(o.seed ?? 42);
  const weeks = o.weeks ?? 12;
  const train = o.days ?? [0, 1, 3, 4];
  const start = addDays(TODAY, -weeks * 7);
  const days: Record<string, LegacyDay> = {};
  let idn = 0;
  let upper = true;
  for (let d = start; d < TODAY; d = addDays(d, 1)) {
    if (!train.includes(dowMon(d))) continue;
    if (o.gap && d >= o.gap[0] && d <= o.gap[1]) continue;
    if (rnd() < (o.skipChance ?? 0.08)) continue;
    const plan = upper ? UPPER : LOWER;
    const rt = upper ? 'Upper' : 'Lower';
    upper = !upper;
    const wk = (toUTC(d) - toUTC(start)) / MS_DAY / 7;
    const weeksAgo = (toUTC(TODAY) - toUTC(d)) / MS_DAY / 7;
    let t = toUTC(d) + 22 * 3_600_000 + Math.floor(rnd() * 3_600_000); // ~18:00 New York
    const sets: LegacySet[] = [];
    plan.forEach((lift, li) => {
      if (o.excludeAfter?.[lift.ex] && d > o.excludeAfter[lift.ex]) return;
      if (o.includeFrom?.[lift.ex] && d < o.includeFrom[lift.ex]) return;
      const step = lift.step ?? 5;
      const mult = o.shape ? o.shape(lift.ex, weeksAgo) : 1;
      const w = round(lift.base * (1 + lift.rate * wk) * mult * (0.98 + rnd() * 0.04), step);
      if (li === 0) {
        sets.push({ id: 'f' + (idn++).toString(36), ex: lift.ex, w: round(w * 0.5, step), r: 10, rir: null, wu: true, t });
        t += 90_000;
      }
      const n = lift.sets + (o.extraSets ? o.extraSets(weeksAgo) : 0);
      for (let k = 0; k < n; k++) {
        const r = lift.reps[0] + Math.floor(rnd() * (lift.reps[1] - lift.reps[0] + 1)) - (k > 1 ? 1 : 0);
        const roll = rnd();
        let rir: number | null | undefined = roll < 0.12 ? undefined : roll < 0.2 ? null : Math.floor(rnd() * 4);
        if (o.rirOverride) rir = o.rirOverride(lift.ex, weeksAgo, rir ?? null);
        const s: LegacySet = { id: 'f' + (idn++).toString(36), ex: lift.ex, w, r: Math.max(1, r), t };
        if (rir !== undefined) s.rir = rir;
        if (k === n - 1 && lift.ex.includes('Curl') && rnd() < 0.5) {
          s.st = 'd';
          s.w = round(w * 0.7, step);
        } else if (k === n - 1 && rnd() < 0.1) {
          s.st = 'f';
          s.rir = 0;
        }
        sets.push(s);
        t += 120_000 + Math.floor(rnd() * 60_000);
      }
    });
    if (!sets.length) continue;
    const day: LegacyDay = { sets, rt };
    if (rnd() < 0.15) day.note = 'Felt ' + (rnd() < 0.5 ? 'strong' : 'tired') + ' today';
    if (rnd() < 0.3) day.dur = 45 + Math.floor(rnd() * 40);
    days[d] = day;
  }
  return days;
}

const profileLog = (bw0: number, bwPerWeek: number, weeks: number, bf: number) =>
  Array.from({ length: Math.floor(weeks / 2) + 1 }, (_, i) => ({
    d: addDays(TODAY, -weeks * 7 + i * 14),
    bw: Math.round((bw0 + bwPerWeek * i * 2) * 10) / 10,
    bf,
  }));

// ---------- scenarios ----------
/** 12 weeks of healthy Upper/Lower training with profile, status and notes. */
export function steady(): LegacyState {
  return {
    units: 'lb',
    days: genDays({ seed: 7 }),
    profile: { sex: 'm', bw: 182, h: 178, bf: 15, log: profileLog(178, 0.35, 12, 15) },
    status: [
      { d: addDays(TODAY, -84), goal: 'bulk', vac: false, fast: false },
      { d: addDays(TODAY, -20), goal: 'maint', vac: false, fast: false },
    ],
  };
}

/** Lifts slide over the last 4 weeks while volume spikes and the user is cutting and fasting. */
export function fatigue(): LegacyState {
  return {
    units: 'lb',
    days: genDays({
      seed: 11,
      days: [0, 1, 3, 4, 5],
      skipChance: 0,
      shape: (_ex, wa) => (wa < 4 ? 1 - (4 - wa) * 0.03 : 1),
      extraSets: wa => (wa < 3 ? 2 : 0),
      rirOverride: (_ex, wa, r) => (r == null ? r : wa < 4 ? Math.max(0, r - 2) : Math.min(4, r + 1)),
    }),
    profile: { sex: 'm', bw: 176, h: 183, bf: 18, log: profileLog(182, -0.5, 12, 18) },
    status: [
      { d: addDays(TODAY, -60), goal: 'cut', vac: false, fast: false },
      { d: addDays(TODAY, -21), goal: 'cut', vac: false, fast: true },
    ],
  };
}

/** Plateaus, a dropped and a new exercise, a break, a vacation week, kg units. */
export function mixed(): LegacyState {
  const days = genDays({
    seed: 23,
    skipChance: 0.05,
    shape: (ex, wa) => (ex === 'Leg Press' || ex === 'Butterfly' ? 1 / (1 + 0.012 * (12 - wa)) : 1),
    excludeAfter: { 'Thigh Abductor': addDays(TODAY, -30) },
    includeFrom: { 'Hip Flexor Cable March': addDays(TODAY, -10) },
    gap: [addDays(TODAY, -40), addDays(TODAY, -27)],
  });
  // last completed week: only one session (vacation)
  const lastMon = addDays(TODAY, -dowMon(TODAY) - 7);
  for (let i = 1; i < 7; i++) delete days[addDays(lastMon, i)];
  return {
    units: 'kg',
    days,
    profile: { sex: 'f', bw: 64, h: 165, bf: 24, log: profileLog(66, -0.25, 12, 24) },
    status: [
      { d: addDays(TODAY, -50), goal: 'cut', vac: false, fast: false },
      { d: lastMon, goal: 'cut', vac: true, fast: false },
      { d: addDays(lastMon, 7), goal: 'cut', vac: false, fast: false },
    ],
    feat: { rest: true },
    prevMode: 'any',
  };
}

/** Under 21 days of logs: insights show the progress bar. */
export function early(): LegacyState {
  return { units: 'lb', days: genDays({ seed: 3, weeks: 2, skipChance: 0 }) };
}

export function empty(): LegacyState {
  return { units: 'lb', days: {} };
}

export const SCENARIOS = { steady, fatigue, mixed, early, empty } as const;
export type ScenarioName = keyof typeof SCENARIOS;
