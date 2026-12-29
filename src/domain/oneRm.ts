/** Estimated one-rep max: Epley with reps-in-reserve (reps to failure = reps + min(RIR, 4)). */
export const RIR_CAP = 4;

export function estimateOneRm(weight: number, reps: number, rir?: number | string | null): number {
  const toFailure = reps + (rir != null && rir !== '' ? Math.min(+rir, RIR_CAP) : 0);
  return toFailure <= 1 ? weight : weight * (1 + toFailure / 30);
}

/** Parse an RIR form value: '' / null / 'w' mean "not rated". */
export const parseRir = (v: string | number | null | undefined): number | null => (v === '' || v == null || v === 'w' ? null : +v);
