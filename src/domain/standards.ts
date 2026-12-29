import type { Profile, Units } from './types';

/** b = barbell/free weight, d = per dumbbell, m = machine/cable */
export type LiftKind = 'b' | 'd' | 'm';
export interface Standard {
  exercise: string;
  /** male intermediate ratio × bodyweight at ~176–180 lb */
  ratio: number;
  group: string;
  kind: LiftKind;
  lowerBody: boolean;
  /** v = checked against public community standards, e = estimate */
  source: 'v' | 'e';
}

type Row = [string, number, string, LiftKind, 0 | 1, 'v' | 'e'];
const ROWS: Row[] = [
  ['Barbell Bench Press - Medium Grip', 1.2, 'chest', 'b', 0, 'v'],
  ['Bench Press - Powerlifting', 1.25, 'chest', 'b', 0, 'v'],
  ['Barbell Incline Bench Press - Medium Grip', 1.09, 'chest', 'b', 0, 'v'],
  ['Dumbbell Bench Press', 0.5, 'chest', 'd', 0, 'v'],
  ['Incline Dumbbell Press', 0.47, 'chest', 'd', 0, 'v'],
  ['Butterfly', 1.07, 'chest', 'm', 0, 'v'],
  ['Leverage Chest Press', 1.07, 'chest', 'm', 0, 'v'],
  ['Leverage Incline Chest Press', 0.95, 'chest', 'm', 0, 'e'],
  ['Standing Military Press', 0.75, 'front delts', 'b', 0, 'e'],
  ['Seated Barbell Military Press', 0.72, 'front delts', 'b', 0, 'e'],
  ['Dumbbell Shoulder Press', 0.39, 'front delts', 'd', 0, 'v'],
  ['Machine Shoulder (Military) Press', 0.92, 'front delts', 'm', 0, 'v'],
  ['Leverage Shoulder Press', 0.92, 'front delts', 'm', 0, 'v'],
  ['Side Lateral Raise', 0.15, 'side delts', 'd', 0, 'e'],
  ['Lateral Raise Machine', 0.7, 'side delts', 'm', 0, 'v'],
  ['Bent Over Barbell Row', 0.95, 'upper back', 'b', 0, 'e'],
  ['T-Bar Row with Handle', 0.8, 'upper back', 'b', 0, 'e'],
  ['One-Arm Dumbbell Row', 0.45, 'upper back', 'd', 0, 'e'],
  ['Seated Cable Rows', 0.85, 'upper back', 'm', 0, 'e'],
  ['Reverse Machine Flyes', 0.78, 'rear delts', 'm', 0, 'v'],
  ['Wide-Grip Lat Pulldown', 1.0, 'lats', 'm', 0, 'v'],
  ['Close-Grip Front Lat Pulldown', 1.0, 'lats', 'm', 0, 'v'],
  ['Barbell Deadlift', 1.89, 'lower back', 'b', 1, 'v'],
  ['Barbell Curl', 0.55, 'biceps', 'b', 0, 'e'],
  ['EZ-Bar Curl', 0.55, 'biceps', 'b', 0, 'e'],
  ['Preacher Curl', 0.5, 'biceps', 'b', 0, 'e'],
  ['Dumbbell Bicep Curl', 0.21, 'biceps', 'd', 0, 'e'],
  ['Hammer Curls', 0.22, 'biceps', 'd', 0, 'e'],
  ['Machine Bicep Curl', 0.7, 'biceps', 'm', 0, 'v'],
  ['Close-Grip Barbell Bench Press', 1.05, 'triceps', 'b', 0, 'e'],
  ['Lying Triceps Press', 0.45, 'triceps', 'b', 0, 'e'],
  ['Triceps Pushdown', 0.55, 'triceps', 'm', 0, 'e'],
  ['Triceps Pushdown - Rope Attachment', 0.45, 'triceps', 'm', 0, 'e'],
  ['Cable Rope Overhead Triceps Extension', 0.45, 'triceps', 'm', 0, 'e'],
  ['Machine Triceps Extension', 0.6, 'triceps', 'm', 0, 'e'],
  ['Barbell Squat', 1.62, 'quads', 'b', 1, 'v'],
  ['Barbell Full Squat', 1.62, 'quads', 'b', 1, 'v'],
  ['Front Squat (Clean Grip)', 1.3, 'quads', 'b', 1, 'e'],
  ['Leg Press', 2.75, 'quads', 'm', 1, 'v'],
  ['Leg Extensions', 1.2, 'quads', 'm', 1, 'v'],
  ['Single-Leg Leg Extension', 0.66, 'quads', 'm', 1, 'e'],
  ['Romanian Deadlift', 1.4, 'hamstrings', 'b', 1, 'e'],
  ['Seated Leg Curl', 0.97, 'hamstrings', 'm', 1, 'v'],
  ['Lying Leg Curls', 0.78, 'hamstrings', 'm', 1, 'v'],
  ['Barbell Hip Thrust', 1.7, 'glutes', 'b', 1, 'e'],
  ['Standing Calf Raises', 1.65, 'calves', 'm', 1, 'v'],
  ['Seated Calf Raise', 1.2, 'calves', 'm', 1, 'e'],
  ['Thigh Abductor', 1.2, 'abductors', 'm', 1, 'v'],
  ['Thigh Adductor', 1.3, 'adductors', 'm', 1, 'v'],
];
export const STANDARDS: Standard[] = ROWS.map(([exercise, ratio, group, kind, lower, source]) => ({
  exercise,
  ratio,
  group,
  kind,
  lowerBody: !!lower,
  source,
}));
export const STANDARD_BY_EXERCISE: Record<string, Standard> = Object.fromEntries(STANDARDS.map(s => [s.exercise, s]));

/** Beginner..Elite as multiples of the intermediate standard. */
export const SPREAD = { m: [0.5, 0.73, 1, 1.33, 1.7], f: [0.37, 0.64, 1, 1.45, 1.93] };
/** machines: wider spread in community data */
export const SPREAD_MACHINE = { m: [0.37, 0.62, 1, 1.47, 2.0], f: [0.3, 0.58, 1, 1.5, 2.05] };
export const ALLOMETRIC_EXPONENT = 0.67;
/** height factor bounds (±8%) */
export const HEIGHT_FACTOR_MIN = 0.92;
export const HEIGHT_FACTOR_MAX = 1.08;
export const LB_PER_KG = 2.2046;

export const toKg = (w: number, units: Units) => (units === 'kg' ? w : w / LB_PER_KG);

/**
 * Seven tier boundaries (Beginner start .. World Class top) in the user's units:
 * ratio × reference bodyweight × (bw / ref)^0.67, optional height factor capped at ±8%.
 */
export function thresholds(std: Standard, profile: Profile, units: Units, heightAdjust: boolean): number[] {
  const sex = profile.sex as 'm' | 'f';
  const ratio = std.ratio * (sex === 'f' ? (std.lowerBody ? 0.78 : 0.62) : 1);
  const refKg = sex === 'f' ? 65 : 81.6,
    bwKg = toKg(profile.bw, units);
  let base = ratio * refKg * Math.pow(bwKg / refKg, ALLOMETRIC_EXPONENT);
  if (heightAdjust && profile.h) {
    const refHeight = sex === 'f' ? 163 : 176;
    base *= Math.min(HEIGHT_FACTOR_MAX, Math.max(HEIGHT_FACTOR_MIN, Math.sqrt(refHeight / profile.h)));
  }
  if (units !== 'kg') base *= LB_PER_KG;
  const [beginner, novice, intermediate, advanced, elite] = (std.kind === 'm' ? SPREAD_MACHINE : SPREAD)[sex].map(k => k * base);
  const gap = elite - advanced;
  return [0.5 * beginner, novice, intermediate, advanced, elite, elite + gap, elite + 2 * gap];
}
