/** App frame: root component, toast, confirm dialog, bottom sheet, tab bar and feature classes. */
import type { ReactNode } from 'react';
import { useReducer } from 'react';
import { FEATURES } from '../../domain/features';
import { BodyMarkup } from '../body/markup';
import { HeaderMarkup, LogMarkup } from '../log/markup';
import { ProgressMarkup } from '../progress/markup';
import { RankMarkup } from '../rank/markup';
import { SettingsMarkup } from '../settings/markup';
import { ConfirmMarkup, RestBarMarkup, SheetMarkup, TabBarMarkup, ToastMarkup } from './frameMarkup';
import { byId, isOn, paint, propsFor, setRenderer, setText } from './store';

export function App() {
  const [, force] = useReducer((n: number) => n + 1, 0);
  setRenderer(force);
  const p = propsFor;
  return (
    <>
      <div id="app">
        <HeaderMarkup p={p} />
        <main className="wrap">
          <LogMarkup p={p} />
          <ProgressMarkup p={p} />
          <BodyMarkup p={p} />
          <RankMarkup p={p} />
          <SettingsMarkup p={p} />
        </main>
      </div>
      <RestBarMarkup p={p} />
      <SheetMarkup p={p} />
      <TabBarMarkup p={p} />
      <ToastMarkup p={p} />
      <ConfirmMarkup p={p} />
    </>
  );
}

/** Feature flags hide UI through body classes (no-<flag>) and the Rank tab button. */
export function applyFeatures() {
  for (const f of FEATURES) document.body.classList.toggle('no-' + f.key, !isOn(f.key));
  const rankButton = byId('tabs') && byId('tabs').querySelector<HTMLElement>('[data-t=rank]');
  if (rankButton) {
    rankButton.hidden = !isOn('rank');
    byId('tabs').style.gridTemplateColumns = `repeat(${isOn('rank') ? 5 : 4},1fr)`;
  }
}

// ---------- toast ----------
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let undoFn: (() => void) | null = null;
export function undoToast(message: string, fn: () => void) {
  undoFn = fn;
  const t = byId('toast');
  const undo = () => {
    const f = undoFn;
    undoFn = null;
    t.classList.remove('show');
    t.style.pointerEvents = 'none';
    if (f) f();
  };
  paint(
    'toast',
    <>
      {message + ' '}
      <button id="undoB" style={{ minHeight: '32px', marginLeft: '8px', background: 'var(--bg)', color: 'var(--ink)' }} onClick={undo}>
        Undo
      </button>
    </>,
  );
  t.classList.add('show');
  t.style.pointerEvents = 'auto';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
    t.style.pointerEvents = 'none';
    undoFn = null;
  }, 5000);
}
export function toast(message: string) {
  const t = byId('toast');
  t.style.pointerEvents = 'none';
  paint('toast', message);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

// ---------- confirm dialog ----------
let pendingConfirm: (() => void) | null = null;
export function ask(message: string, fn: () => void, yes?: string) {
  pendingConfirm = fn;
  setText('cmsg', message);
  setText('cyes', yes || 'Yes');
  byId('cyes').style.background = yes ? 'var(--acc)' : '';
  byId('confirm').hidden = false;
  byId('confirm').style.display = 'grid';
}
function closeConfirm() {
  pendingConfirm = null;
  byId('confirm').hidden = true;
  byId('confirm').style.display = 'none';
}
export function initConfirm() {
  byId('cno').addEventListener('click', closeConfirm);
  byId('cyes').addEventListener('click', () => {
    const f = pendingConfirm;
    closeConfirm();
    if (f) f();
  });
}

// ---------- bottom sheet ----------
export function openSheet(content: ReactNode) {
  const s = byId('sheet');
  paint('sheetIn', content);
  s.hidden = false;
  s.style.display = 'flex';
  byId('sheetIn').scrollTop = 0;
}
export function closeSheet() {
  byId('sheet').hidden = true;
  byId('sheet').style.display = 'none';
}
export function initSheet() {
  document.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    if (t.id === 'sheet' || t.closest('#sheetX')) closeSheet();
  });
}
