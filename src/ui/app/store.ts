/**
 * UI runtime: the repository instance, view state (not persisted) and the view model React renders.
 *
 * Legacy updated the page two ways: it rebuilt containers with innerHTML, and it set text/hidden/class
 * on static elements. The React port keeps those semantics:
 *  - `paint(id, jsx)` replaces a container's children. They are remounted with fresh DOM (inputs reset,
 *    focus dropped) and stay as painted until painted again, exactly like innerHTML.
 *  - `setText` / `setHidden` / `setClass` / `setStyle` / `setAttr` describe the static elements.
 * Rendering is flushed synchronously, so a handler can focus or scroll right after painting, as legacy did.
 */
import type { CSSProperties, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { toYmd } from '../../domain/dates';
import type { Pending } from '../../domain/routines';
import { Repository } from '../../data/repository';
import type { ElementProps } from './markup';

export const repo = new Repository();
/** Feature flag check (UI visibility only). */
export const isOn = (key: string) => repo.feature(key);
export const todayYmd = () => toYmd(new Date());

export type Tab = 'log' | 'prog' | 'body' | 'rank' | 'more';
export const ui = {
  tab: 'log' as Tab,
  day: todayYmd(),
  monthView: (() => {
    const d = new Date();
    d.setDate(1);
    return d;
  })(),
  picked: null as string | null,
  equipmentFilter: 'all',
  activeRoutine: null as number | null,
  editingRoutines: false,
  editingSet: null as string | null,
  pickMode: null as { i: number | null } | null,
  /** Rank window in days (0 = all time); the strength-trend chart uses it too */
  rankWindow: 180,
  /** unsaved set-table edits by "day|exercise" */
  pending: {} as Record<string, Pending>,
};
export const pendingFor = (ex: string) => {
  const k = ui.day + '|' + ex;
  return ui.pending[k] || (ui.pending[k] = { extra: 0, types: [], vals: [] });
};

// ---------- view model ----------
const view = {
  slot: new Map<string, ReactNode>(),
  version: new Map<string, number>(),
  text: new Map<string, string>(),
  hidden: new Map<string, boolean>(),
  cls: new Map<string, string>(),
  style: new Map<string, CSSProperties>(),
  attr: new Map<string, Record<string, unknown>>(),
};

/** Props for element `id` in the generated markup. */
export function propsFor(id: string): ElementProps | undefined {
  let p: ElementProps | undefined;
  const set = (k: string, v: unknown) => ((p = p || {}), (p[k] = v));
  if (view.slot.has(id)) {
    set('children', view.slot.get(id));
    set('freshKey', view.version.get(id) || 0);
  } else if (view.text.has(id)) set('children', view.text.get(id));
  if (view.hidden.has(id)) set('hidden', view.hidden.get(id));
  if (view.cls.has(id)) set('className', view.cls.get(id));
  if (view.style.has(id)) set('style', view.style.get(id));
  const a = view.attr.get(id);
  if (a) for (const k in a) set(k, a[k]);
  return p;
}

let renderApp: (() => void) | null = null;
let queued = false;
export const setRenderer = (fn: () => void) => void (renderApp = fn);
/** Render now, synchronously when possible. */
export function render() {
  queued = false;
  if (!renderApp) return;
  try {
    flushSync(renderApp);
  } catch {
    renderApp();
  }
}
const later = () => {
  if (!queued) {
    queued = true;
    queueMicrotask(() => queued && render());
  }
};

/** Self-rendering containers (<Slot>) inside painted content; they re-render on their own. */
const slotRenderers = new Map<string, () => void>();
export const registerSlot = (id: string, fn: () => void) => (slotRenderers.set(id, fn), () => void slotRenderers.delete(id));
export const slotContent = (id: string) => ({ node: view.slot.get(id), version: view.version.get(id) || 0 });

/** Replace a container's children (fresh DOM), and render now. */
export function paint(id: string, node: ReactNode) {
  view.slot.set(id, node);
  view.version.set(id, (view.version.get(id) || 0) + 1);
  const own = slotRenderers.get(id);
  if (!own) return render();
  try {
    flushSync(own);
  } catch {
    own();
  }
}
export const setText = (id: string, text: string) => (view.text.set(id, text), later());
export const setHidden = (id: string, hidden: boolean) => (view.hidden.set(id, hidden), later());
export const setClass = (id: string, className: string) => (view.cls.set(id, className), later());
export const setStyle = (id: string, style: CSSProperties) => (view.style.set(id, style), later());
export const setAttr = (id: string, attrs: Record<string, unknown>) => (view.attr.set(id, { ...view.attr.get(id), ...attrs }), later());
export const textOf = (id: string) => view.text.get(id);

export const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const input = (id: string) => byId<HTMLInputElement>(id);
