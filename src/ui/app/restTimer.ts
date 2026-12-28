/** Rest timer bar: end-time based so it survives reloads; the beep is scheduled through Web Audio. */
import { cancelBeep, initAudio, scheduleBeep } from '../../platform/audio';
import { NO_REST } from '../../data/repository';
import { byId, isOn, repo, setText } from './store';

let interval: ReturnType<typeof setInterval> | null = null;

export function startRest(seconds: number, label: string) {
  if (!(seconds > 0)) return;
  repo.setRest({ end: Date.now() + seconds * 1000, total: seconds, label }, 'save');
  scheduleBeep(repo.getRest().end);
  tickRest();
}
export function stopRest() {
  repo.setRest(NO_REST, 'clear');
  cancelBeep();
  tickRest();
}
export function tickRest() {
  const el = byId('restbar');
  if (!isOn('rest') && repo.getRest().end) repo.setRest(NO_REST, 'memory');
  const rest = repo.getRest();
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
  setText('restT', over ? 'Rest over' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
  setText('restL', over ? 'Next set' : rest.label);
  byId('restP').style.width = over ? '100%' : 100 - (left / rest.total) * 100 + '%';
  if (!interval) interval = setInterval(tickRest, 250);
}
export function initRestTimer() {
  byId('restbar').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    initAudio();
    if (b.dataset.d) {
      const r = repo.getRest();
      r.end += +b.dataset.d * 1000;
      r.total = Math.max(r.total + +b.dataset.d, 1);
      if (r.end < Date.now()) r.end = Date.now();
      repo.setRest(r, 'save');
      scheduleBeep(r.end);
      tickRest();
    } else stopRest();
  });
  tickRest();
}
