/** Rest timer bar: end-time based so it survives reloads; the beep is scheduled through Web Audio. */
import { cancelBeep, initAudio, scheduleBeep } from '../platform/audio';
import { NO_REST } from '../state/store';
import { $, isOn, store } from './app';

let interval: ReturnType<typeof setInterval> | null = null;

export function startRest(seconds: number, label: string) {
  if (!(seconds > 0)) return;
  store.setRest({ end: Date.now() + seconds * 1000, total: seconds, label }, 'save');
  scheduleBeep(store.rest.end);
  tickRest();
}
export function stopRest() {
  store.setRest(NO_REST, 'clear');
  cancelBeep();
  tickRest();
}
export function tickRest() {
  const el = $('restbar');
  if (!isOn('rest') && store.rest.end) store.setRest(NO_REST, 'memory');
  const rest = store.rest;
  if (!rest.end) {
    el.hidden = true;
    document.body.classList.remove('resting');
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
    return;
  }
  const left = Math.ceil((rest.end - Date.now()) / 1000);
  el.hidden = false;
  document.body.classList.add('resting');
  if (left <= -20) return stopRest();
  const over = left <= 0;
  el.classList.toggle('over', over);
  $('restT').textContent = over ? 'Rest over' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  $('restL').textContent = over ? 'Next set' : rest.label;
  $('restP').style.width = over ? '100%' : 100 - (left / rest.total) * 100 + '%';
  if (!interval) interval = setInterval(tickRest, 250);
}
export function initRestTimer() {
  $('restbar').onclick = e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    initAudio();
    if (b.dataset.d) {
      const r = store.rest;
      r.end += +b.dataset.d * 1000;
      r.total = Math.max(r.total + +b.dataset.d, 1);
      if (r.end < Date.now()) r.end = Date.now();
      store.setRest(r, 'save');
      scheduleBeep(r.end);
      tickRest();
    } else stopRest();
  };
  tickRest();
}
