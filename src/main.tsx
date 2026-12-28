/** Boot: render the app shell with React, wire each screen, first paint, then connect the artifact runtime. */
import './theme/tokens.css';
import './theme/app.css';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { initDownloads } from './platform/downloads';
import { fitViewport } from './platform/viewport';
import { setWakeLock } from './platform/wakeLock';
import { App, applyFeatures, initConfirm, initSheet } from './ui/app/frame';
import { initRestTimer, tickRest } from './ui/app/restTimer';
import { isOn, repo, setText, todayYmd } from './ui/app/store';
import { initScreens } from './ui/screens';
import { initTabs, renderAll } from './ui/render';
import { grid } from './ui/log/log';

// Mount synchronously so the static markup exists before wiring (legacy markup was in the HTML).
flushSync(() => createRoot(document.body).render(<App />));

function boot() {
  initScreens({ initTabs, initSheet, initRestTimer });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const s = repo.getSession();
      if (s && s.day === todayYmd() && isOn('session') && isOn('wake')) void setWakeLock(true);
      tickRest();
    }
  });
  initConfirm();
  fitViewport();
  applyFeatures();
  grid();
  renderAll();
  // Cloud sync through the claude.ai artifact runtime; silently local-only elsewhere.
  void (async () => {
    await initDownloads();
    await repo.connectRemote({
      onSynced: () => setText('syncNote', 'Synced to your Claude account, so it follows you across devices. Keep a backup anyway.'),
      onFeatures: applyFeatures,
    });
  })();
  repo.subscribe(source => {
    if (source !== 'remote') return;
    grid();
    renderAll();
  });
}
boot();
