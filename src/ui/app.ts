/** Shared UI plumbing: the store instance, view state, DOM helpers, toast and confirm dialog. */
import { html, render } from 'lit-html';
import { toYmd } from '../domain/dates';
import type { Pending } from '../domain/routines';
import { createStore } from '../state/store';

export const store = createStore();
/** Feature flag check (UI visibility only). */
export const isOn = (key: string) => store.feature(key);
export const todayYmd = () => toYmd(new Date());

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const input = (id: string) => $<HTMLInputElement>(id);

/**
 * Render a template into `el`, replacing whatever was there with fresh DOM.
 * This keeps legacy's innerHTML semantics (inputs reset, focus dropped) rather than lit's DOM reuse.
 */
export function paint(el: Element, tpl: unknown) {
  el.replaceChildren();
  delete (el as unknown as Record<string, unknown>)['_$litPart$'];
  render(tpl, el as HTMLElement);
}

export type Tab = 'log' | 'prog' | 'body' | 'rank' | 'more';
/** View state (not persisted). */
export const ui = {
  tab: 'log' as Tab,
  /** selected day on the Log tab */
  day: todayYmd(),
  /** first day of the month shown in the grid */
  monthView: (() => {
    const d = new Date();
    d.setDate(1);
    return d;
  })(),
  /** exercise picked in "Add a single set" */
  picked: null as string | null,
  equipmentFilter: 'all',
  /** active routine index */
  activeRoutine: null as number | null,
  editingRoutines: false,
  /** id of the set being edited inline */
  editingSet: null as string | null,
  /** routine pick mode: add (i null) or swap item i */
  pickMode: null as { i: number | null } | null,
  /** unsaved set-table edits by "day|exercise" */
  pending: {} as Record<string, Pending>,
};

/** Pending edits for an exercise on the current day (created on first use). */
export const pendingFor = (ex: string) => {
  const k = ui.day + '|' + ex;
  return ui.pending[k] || (ui.pending[k] = { extra: 0, types: [], vals: [] });
};

// ---------- toast ----------
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let undoFn: (() => void) | null = null;
export function undoToast(message: string, fn: () => void) {
  undoFn = fn;
  const t = $('toast');
  paint(t, html`${message + ' '}<button id="undoB" style="min-height:32px;margin-left:8px;background:var(--bg);color:var(--ink)">Undo</button>`);
  t.classList.add('show');
  t.style.pointerEvents = 'auto';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
    t.style.pointerEvents = 'none';
    undoFn = null;
  }, 5000);
  $('undoB').onclick = () => {
    const f = undoFn;
    undoFn = null;
    t.classList.remove('show');
    t.style.pointerEvents = 'none';
    if (f) f();
  };
}
export function toast(message: string) {
  const t = $('toast');
  t.style.pointerEvents = 'none';
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

// ---------- confirm dialog ----------
let pendingConfirm: (() => void) | null = null;
export function ask(message: string, fn: () => void, yes?: string) {
  pendingConfirm = fn;
  $('cmsg').textContent = message;
  $('cyes').textContent = yes || 'Yes';
  $('cyes').style.background = yes ? 'var(--acc)' : '';
  $('confirm').hidden = false;
  $('confirm').style.display = 'grid';
}
export function initConfirm() {
  $('cno').onclick = () => {
    pendingConfirm = null;
    $('confirm').hidden = true;
    $('confirm').style.display = 'none';
  };
  $('cyes').onclick = () => {
    const f = pendingConfirm;
    pendingConfirm = null;
    $('confirm').hidden = true;
    $('confirm').style.display = 'none';
    if (f) f();
  };
}
