/**
 * Rest-timer beep through Web Audio. iOS only allows audio started from a tap, so the context is
 * created/resumed on taps (initAudio) and the beep is scheduled ahead for the timer's end time.
 */
let ctx: AudioContext | null = null;
let osc: OscillatorNode | null = null;

export function initAudio() {
  try {
    if (!ctx) {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) ctx = new AudioCtor();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  } catch {
    /* no audio */
  }
}

/** Schedule a double beep at wall-clock time `end` (ms); replaces any scheduled beep. */
export function scheduleBeep(end: number) {
  try {
    if (osc) {
      osc.stop();
      osc = null;
    }
    if (!ctx || !end) return;
    const t = ctx.currentTime + Math.max(0, (end - Date.now()) / 1000);
    osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.value = 880;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.25, t + 0.02);
    g.gain.setValueAtTime(0.25, t + 0.18);
    g.gain.linearRampToValueAtTime(0, t + 0.22);
    g.gain.setValueAtTime(0, t + 0.32);
    g.gain.linearRampToValueAtTime(0.25, t + 0.34);
    g.gain.setValueAtTime(0.25, t + 0.5);
    g.gain.linearRampToValueAtTime(0, t + 0.54);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.6);
  } catch {
    /* ignore */
  }
}
export function cancelBeep() {
  if (osc) {
    try {
      osc.stop();
    } catch {
      /* already stopped */
    }
    osc = null;
  }
}
