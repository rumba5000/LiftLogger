/** Wires every screen once, in legacy's order (document-level click handlers run in registration order). */
import { initLog, renderLog, search } from './log/log';
import { initRoutine, renderRoutine } from './log/routine';
import { initSheets } from './log/sheets';
import { initProgress, renderProgress } from './progress/progress';
import { initBody, renderBody } from './body/body';
import { initRank, renderRank } from './rank/rank';
import { initSettings, renderSettings } from './settings/settings';
import { registerScreen } from './render';
import { ui } from './app/store';

export function initScreens(frame: { initTabs(): void; initSheet(): void; initRestTimer(): void }) {
  initLog();
  frame.initTabs();
  initRoutine();
  frame.initSheet();
  frame.initRestTimer();
  initSheets();
  initProgress();
  registerScreen('prog', renderProgress);
  initBody();
  registerScreen('body', renderBody);
  initRank();
  registerScreen('rank', renderRank);
  initSettings();
  registerScreen('more', renderSettings);
  registerScreen('log', () => {
    renderLog();
    renderRoutine();
    if (!ui.picked) search();
  });
}
