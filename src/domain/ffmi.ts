import { toKg } from './standards';
import type { Sex, Units } from './types';

/** Kouri et al. (1995) height normalization to 1.8 m. */
export const FFMI_HEIGHT_COEFFICIENT = 6.3;
export const FFMI_BANDS: Record<Sex, [number, string?][]> = {
  m: [[0, 'Below average'], [18, 'Average'], [20, 'Good'], [22, 'Excellent'], [24, 'Elite natural'], [25, 'Exceptional'], [27]],
  f: [[0, 'Below average'], [15, 'Average'], [17, 'Good'], [18, 'Excellent'], [19.4, 'Elite natural'], [21.5, 'Exceptional'], [23]],
};
export const FFMI_COLORS = ['#8e8e93', '#30d158', '#0a84ff', '#bf5af2', '#ff9f0a', '#fa114f'];

export function ffmiOf(bodyweight: number, bodyFatPct: number, heightCm: number, units: Units) {
  const kg = toKg(bodyweight, units),
    m = heightCm / 100,
    lean = kg * (1 - bodyFatPct / 100);
  const raw = lean / (m * m);
  return { lean, raw, norm: raw + FFMI_HEIGHT_COEFFICIENT * (1.8 - m), fat: kg - lean };
}

export function bandOf(value: number, sex: Sex) {
  const b = FFMI_BANDS[sex];
  let k = 0;
  for (let i = 0; i < 6; i++) if (value >= b[i][0]) k = i;
  const lo = k ? b[k][0] : b[1][0] - 2,
    hi = b[k + 1][0];
  return { k, frac: Math.max(0, Math.min(1, (value - lo) / (hi - lo))) };
}

/** Extra lean kg needed to reach normalized FFMI `target` at this height. */
export const leanNeededFor = (target: number, heightCm: number, currentLeanKg: number) =>
  (target - FFMI_HEIGHT_COEFFICIENT * (1.8 - heightCm / 100)) * (heightCm / 100) ** 2 - currentLeanKg;
