/** Tab switching, feature-class application and the per-tab render dispatch. */
import { FEATURES } from '../state/features';
import { $, isOn, store, ui, type Tab } from './app';
import { renderBody } from './tabs/body';
import { renderLog, search } from './tabs/log';
import { renderProgress } from './tabs/progress';
import { renderRank } from './tabs/rank';
import { renderRoutine } from './tabs/routine';
import { renderSettings } from './tabs/settings';

const TABS: Tab[] = ['log', 'prog', 'body', 'rank', 'more'];

/** Feature flags hide UI through body classes (no-<flag>) and the Rank tab button. */
export function applyFeatures() {
  for (const f of FEATURES) document.body.classList.toggle('no-' + f.key, !isOn(f.key));
  const rankButton = $('tabs') && $('tabs').querySelector<HTMLElement>('[data-t=rank]');
  if (rankButton) {
    rankButton.hidden = !isOn('rank');
    $('tabs').style.gridTemplateColumns = `repeat(${isOn('rank') ? 5 : 4},1fr)`;
  }
}

/** Re-render the visible tab. */
export function renderAll() {
  for (const u of document.querySelectorAll('.u')) u.textContent = store.state.units;
  if (ui.tab === 'log') {
    renderLog();
    renderRoutine();
    if (!ui.picked) search();
  }
  if (ui.tab === 'prog') renderProgress();
  if (ui.tab === 'body') renderBody();
  if (ui.tab === 'rank') renderRank();
  if (ui.tab === 'more') renderSettings();
}

/** Same as tapping the tab button. */
export const switchTab = (t: Tab) => $('tabs').querySelector<HTMLElement>(`[data-t=${t}]`)!.click();

export function initTabs() {
  $('tabs').onclick = e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    ui.tab = b.dataset.t as Tab;
    for (const x of $('tabs').children) x.classList.toggle('on', x === b);
    for (const t of TABS) $('tab-' + t).hidden = t !== ui.tab;
    $('hdr').hidden = ui.tab !== 'log';
    renderAll();
    const app = $('app'),
      header = app.querySelector('header')!;
    if (app.scrollTop > header.offsetHeight) app.scrollTop = header.offsetHeight;
  };
}
