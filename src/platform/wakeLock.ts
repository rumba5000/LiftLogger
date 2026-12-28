/** Screen wake lock during a workout (no-op where unsupported or when the page is hidden). */
let lock: { release(): Promise<unknown> } | null = null;

export async function setWakeLock(on: boolean) {
  try {
    const nav = navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<unknown> }> } };
    if (on && nav.wakeLock && document.visibilityState === 'visible') lock = await nav.wakeLock.request('screen');
    else if (!on && lock) {
      await lock.release();
      lock = null;
    }
  } catch {
    /* denied or unsupported */
  }
}
