/** Boot: render the static shell, wire every tab, then paint and connect to the claude.ai runtime. */
import './ui/theme.css';
import { html, render } from 'lit-html';
import { initDownloads } from './platform/downloads';
import { fitViewport } from './platform/viewport';
import { setWakeLock } from './platform/wakeLock';
import { $, isOn, initConfirm, store, todayYmd } from './ui/app';
import { initSheet } from './ui/components/Sheet';
import { applyFeatures, initTabs, renderAll } from './ui/render';
import { initRestTimer, tickRest } from './ui/restTimer';
import { initSheets } from './ui/sheets';
import { initBody } from './ui/tabs/body';
import { grid, initLog } from './ui/tabs/log';
import {
  bodyMarkup,
  confirmMarkup,
  headerMarkup,
  logMarkup,
  progressMarkup,
  rankMarkup,
  restBarMarkup,
  settingsMarkup,
  sheetMarkup,
  tabBarMarkup,
  toastMarkup,
} from './ui/tabs/markup';
import { initProgress } from './ui/tabs/progress';
import { initRank } from './ui/tabs/rank';
import { initRoutine } from './ui/tabs/routine';
import { initSettings } from './ui/tabs/settings';

render(
  html`<div id="app">
${headerMarkup}

<main class="wrap">
${logMarkup}

${progressMarkup}

${bodyMarkup}

${rankMarkup}
${settingsMarkup}
</main>
</div>

${restBarMarkup}
${sheetMarkup}
${tabBarMarkup}
${toastMarkup}
${confirmMarkup}`,
  document.body,
);

// Wiring order follows legacy so document-level click handlers run in the same order.
initLog();
initTabs();
initRoutine();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    const s = store.session;
    if (s && s.day === todayYmd() && isOn('session') && isOn('wake')) setWakeLock(true);
    tickRest();
  }
});
initSheet();
initRestTimer();
initSheets();
initProgress();
initBody();
initRank();
initSettings();
initConfirm();
fitViewport();
applyFeatures();
grid();
renderAll();

// Cloud sync (claude.ai artifact runtime). Silently local-only elsewhere.
(async () => {
  await initDownloads();
  await store.connectCloud({
    onSynced: () => ($('syncNote').textContent = 'Synced to your Claude account, so it follows you across devices. Keep a backup anyway.'),
    onFeatures: applyFeatures,
    onRemote: () => {
      grid();
      renderAll();
    },
  });
})();
