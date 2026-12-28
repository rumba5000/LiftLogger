/** Tab switching and per-tab render dispatch. Screens register their render functions here. */
import { byId, render, ui, type Tab } from './app/store';

const TABS: Tab[] = ['log', 'prog', 'body', 'rank', 'more'];
const renderers: Partial<Record<Tab, () => void>> = {};
export const registerScreen = (tab: Tab, fn: () => void) => void (renderers[tab] = fn);

/** Re-render the visible tab (legacy render()). */
export function renderAll() {
  render(); // refreshes the .u unit labels
  renderers[ui.tab]?.();
}

/** Same as tapping the tab button. */
export const switchTab = (t: Tab) => byId('tabs').querySelector<HTMLElement>(`[data-t=${t}]`)!.click();

export function initTabs() {
  byId('tabs').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    ui.tab = b.dataset.t as Tab;
    for (const x of byId('tabs').children) x.classList.toggle('on', x === b);
    for (const t of TABS) byId('tab-' + t).hidden = t !== ui.tab;
    byId('hdr').hidden = ui.tab !== 'log';
    renderAll();
    const app = byId('app'),
      header = app.querySelector('header')!;
    if (app.scrollTop > header.offsetHeight) app.scrollTop = header.offsetHeight;
  });
}
