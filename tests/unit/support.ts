import { vi } from 'vitest';
import { NOW_ISO } from '../fixtures/generate';
import { loadLegacy, type Legacy } from './legacyHarness';

export const NOW = new Date(NOW_ISO).getTime();

/** Pin Date to the fixture clock and boot legacy once for the file. */
export function bootLegacy(): Legacy {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  return loadLegacy();
}

/** Deep-clone so legacy and the domain module never share mutable input. */
export const clone = <T>(v: T): T => structuredClone(v);
