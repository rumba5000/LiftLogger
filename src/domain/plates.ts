import type { Units } from './types';

export const PLATES: Record<Units, number[]> = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };
export const BAR_OPTIONS: Record<Units, [number, string][]> = {
  kg: [
    [20, 'Barbell 20'],
    [15, 'Barbell 15'],
    [0, 'Plate-loaded (plates only)'],
  ],
  lb: [
    [45, 'Barbell 45'],
    [35, 'Barbell 35'],
    [0, 'Plate-loaded (plates only)'],
  ],
};

/** Greedy per-side plates for `target`, never going over. */
export function plateMath(target: number, bar: number, units: Units) {
  if (!(target > bar)) return { ok: false as const, justBar: target === bar };
  let side = (target - bar) / 2;
  const use: number[] = [];
  for (const p of PLATES[units])
    while (side >= p - 1e-9) {
      use.push(p);
      side -= p;
    }
  const loaded = bar + use.reduce((a, b) => a + b, 0) * 2;
  const counts: Record<string, number> = {};
  for (const p of use) counts[p] = (counts[p] || 0) + 1;
  return { ok: true as const, loaded, perSide: Object.entries(counts).sort((a, b) => +b[0] - +a[0]) };
}
